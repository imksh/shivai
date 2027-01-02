import type { LocalAiPerformanceMode } from "../store/useModelStore";
import { appLog } from "../store/useLogStore";
import type {
  Backend,
  LiteRTLMInstance,
  MultimodalPart,
} from "react-native-litert-lm";

const TOKEN_FLUSH_INTERVAL_MS = 100;

interface LiteRtPreset {
  maxContextTokens: number;
  maxOutputTokens: number;
}

const LITERT_PRESETS: Record<LocalAiPerformanceMode, LiteRtPreset> = {
  fast: { maxContextTokens: 1536, maxOutputTokens: 384 },
  balanced: { maxContextTokens: 2048, maxOutputTokens: 512 },
  quality: { maxContextTokens: 4096, maxOutputTokens: 800 },
};

type LiteRtModule = typeof import("react-native-litert-lm");

function getLiteRtModule(): LiteRtModule {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require("react-native-litert-lm") as LiteRtModule;
  } catch (error: any) {
    throw new Error(
      `Google LiteRT-LM native module is not linked in this build (${error?.message || "rebuild required"}). Run "npm run android" to rebuild.`,
    );
  }
}

class LiteRtService {
  private instance: LiteRTLMInstance | null = null;
  private isInitializing = false;
  private currentModelPath: string | null = null;
  private loadedMode: LocalAiPerformanceMode | null = null;
  private activeBackend: Backend = "cpu";
  private supportsVision = false;
  private lastTps: number | null = null;
  private lastTtftMs: number | null = null;
  private activeSessionId: string | null = null;
  private activeSystemPrompt: string | null = null;
  private activeTurnCount = 0;

  private tokenBuffer = "";
  private flushTimer: ReturnType<typeof setInterval> | null = null;
  private pendingOnToken: ((tokens: string) => void) | null = null;

  public get isLoaded() {
    return Boolean(this.instance?.isReady());
  }

  public get canAcceptVision() {
    return this.isLoaded && this.supportsVision;
  }

  public getTelemetry() {
    return {
      backend: this.activeBackend,
      supportsVision: this.supportsVision,
      lastTps: this.lastTps,
      lastTtftMs: this.lastTtftMs,
    };
  }

  async loadModel(modelPath: string, mode: LocalAiPerformanceMode) {
    if (
      this.currentModelPath === modelPath &&
      this.loadedMode === mode &&
      this.instance?.isReady()
    ) {
      appLog.debug("LiteRT", "Model already loaded in memory", {
        modelPath,
        mode,
      });
      return;
    }

    if (this.isInitializing) {
      throw new Error(
        "A LiteRT model is already initializing. Please wait a moment.",
      );
    }

    const startedAt = Date.now();
    const preset = LITERT_PRESETS[mode];

    try {
      this.isInitializing = true;
      await this.release();

      const mod = getLiteRtModule();
      const localPath = modelPath.startsWith("file://")
        ? decodeURIComponent(modelPath.slice("file://".length))
        : modelPath;

      let chosenBackend: Backend = "gpu";
      let visionEnabled = false;

      try {
        const info = await mod.inspectModel(localPath);
        const rec = mod.recommendBackend(info);
        chosenBackend = rec.backend;
        visionEnabled = Boolean(info.modalities?.vision);

        appLog.info("LiteRT", "Inspected LiteRT bundle", {
          backend: rec.backend,
          candidates: rec.candidates,
          modalities: info.modalities,
          reason: rec.reason,
        });
      } catch (inspectErr: any) {
        appLog.warn(
          "LiteRT",
          `Model inspection skipped: ${inspectErr?.message || "unknown"}`,
        );
      }

      const llm = mod.createLLM();
      await llm.loadModel(modelPath, {
        backend: chosenBackend,
        maxContextTokens: preset.maxContextTokens,
        maxOutputTokens: preset.maxOutputTokens,
        temperature: 0.45,
        topK: 40,
        topP: 0.9,
        thinking: { enabled: false },
        activationDataType: "f16",
        maxVisionTokensPerImage: visionEnabled ? 280 : undefined,
        numThreads: mode === "quality" ? 6 : 4,
      });

      this.instance = llm;
      this.currentModelPath = modelPath;
      this.loadedMode = mode;
      this.activeBackend = chosenBackend;
      this.supportsVision = visionEnabled;
      this.activeSessionId = null;
      this.activeSystemPrompt = null;
      this.activeTurnCount = 0;

      appLog.info("LiteRT", `Model ready in ${Date.now() - startedAt}ms`, {
        backend: chosenBackend,
        visionEnabled,
        mode,
      });
    } catch (error: any) {
      appLog.error(
        "LiteRT",
        `Failed to load LiteRT model: ${error?.message || "Unknown"}`,
        error,
      );
      await this.release();
      throw error;
    } finally {
      this.isInitializing = false;
    }
  }

  private startFlushTimer(onToken: (tokens: string) => void) {
    this.pendingOnToken = onToken;
    this.flushTimer = setInterval(() => {
      if (this.tokenBuffer.length > 0) {
        const batch = this.tokenBuffer;
        this.tokenBuffer = "";
        this.pendingOnToken?.(batch);
      }
    }, TOKEN_FLUSH_INTERVAL_MS);
  }

  private stopFlushTimer() {
    if (this.flushTimer !== null) {
      clearInterval(this.flushTimer);
      this.flushTimer = null;
    }
    if (this.tokenBuffer.length > 0 && this.pendingOnToken) {
      this.pendingOnToken(this.tokenBuffer);
      this.tokenBuffer = "";
    }
    this.pendingOnToken = null;
  }

  async generateResponse(
    messages: { role: string; content: string }[],
    onToken: (token: string) => void,
    onComplete: () => void,
    options?: {
      temperature?: number;
      maxOutputTokens?: number;
      imagePath?: string;
      sessionId?: string | null;
    },
  ) {
    if (!this.instance || !this.instance.isReady()) {
      throw new Error("LiteRT model not loaded");
    }

    const systemMsg = messages.find((m) => m.role === "system")?.content ?? "";
    const nonSystem = messages.filter((m) => m.role !== "system");
    const lastUserMsg = nonSystem[nonSystem.length - 1];
    const priorHistory = nonSystem.slice(0, -1).map((m) => ({
      role: m.role === "assistant" ? ("model" as const) : ("user" as const),
      content: m.content,
    }));

    const sessionKey = options?.sessionId ?? null;
    const isSameConversation =
      this.activeSessionId === sessionKey &&
      this.activeSystemPrompt === systemMsg &&
      this.activeTurnCount === priorHistory.length;

    if (!isSameConversation) {
      this.instance.resetConversation(
        priorHistory.length > 0 ? JSON.stringify(priorHistory) : undefined,
        systemMsg || undefined,
      );
      this.activeSessionId = sessionKey;
      this.activeSystemPrompt = systemMsg;
      this.activeTurnCount = priorHistory.length;
    }

    const parts: MultimodalPart[] = [];
    if (options?.imagePath && this.supportsVision) {
      parts.push({ type: "image", path: options.imagePath });
    }
    parts.push({ type: "text", text: lastUserMsg?.content || "" });

    this.tokenBuffer = "";
    this.startFlushTimer(onToken);

    try {
      await this.instance.execute(
        parts,
        (token, done) => {
          if (token) {
            this.tokenBuffer += token;
          }
          if (done) {
            this.stopFlushTimer();
          }
        },
        {
          maxOutputTokens: options?.maxOutputTokens,
          thinking: { enabled: false },
          repetitionPenalty: 1.08,
        },
      );

      this.activeTurnCount = priorHistory.length + 2;

      const stats = this.instance.getStats();
      this.lastTps = Math.round((stats.tokensPerSecond || 0) * 10) / 10;
      this.lastTtftMs = Math.round(stats.timeToFirstToken || 0);

      appLog.info("LiteRT", "Generation complete", {
        backend: this.activeBackend,
        tokensPerSecond: this.lastTps,
        ttftMs: this.lastTtftMs,
        totalTimeMs: Math.round(stats.totalTime || 0),
        completionTokens: stats.completionTokens,
      });

      this.stopFlushTimer();
      onComplete();
    } catch (error: any) {
      this.stopFlushTimer();
      this.activeSessionId = null;
      this.activeSystemPrompt = null;
      this.activeTurnCount = 0;
      appLog.error(
        "LiteRT",
        `Inference error: ${error?.message || "Unknown"}`,
        error,
      );
      throw error;
    }
  }

  stop() {
    this.stopFlushTimer();
    if (this.instance?.isReady()) {
      try {
        this.instance.resetConversation();
        this.activeSessionId = null;
        this.activeSystemPrompt = null;
        this.activeTurnCount = 0;
      } catch {
        // ignore cancel error
      }
    }
  }

  async release() {
    this.stopFlushTimer();
    if (this.instance) {
      try {
        if (this.instance.isReady()) {
          await this.instance.unload();
        }
        this.instance.close();
      } catch {
        // ignore unload errors
      }
      this.instance = null;
    }
    this.currentModelPath = null;
    this.loadedMode = null;
    this.supportsVision = false;
    this.activeSessionId = null;
    this.activeSystemPrompt = null;
    this.activeTurnCount = 0;
  }
}

export const litertService = new LiteRtService();
