import {
  getBackendDevicesInfo,
  initLlama,
  LlamaContext,
  type NativeBackendDeviceInfo,
} from "llama.rn";
import * as Device from "expo-device";
import {
  type LocalAiPerformanceMode,
  useModelStore,
} from "../store/useModelStore";
import { detectModelEngine, type ModelEngine } from "../config/models";
import { appLog } from "../store/useLogStore";
import { litertService } from "./litert.service";

/**
 * Token flush interval in milliseconds (~10 flushes/sec).
 * Reduces full-message Markdown re-renders during mobile CPU/GPU inference.
 */
const TOKEN_FLUSH_INTERVAL_MS = 100;

export interface PerformancePresetConfig {
  n_ctx: number;
  n_batch: number;
  n_ubatch: number;
  n_predict: number;
  n_threads: number;
  historyTurns: number;
}

export interface LocalRuntimeInfo {
  engine: ModelEngine | null;
  backendLabel: string;
  gpuActive: boolean;
  supportsVision: boolean;
  lastTps: number | null;
  lastTtftMs: number | null;
}

export const PERFORMANCE_PRESETS: Record<
  LocalAiPerformanceMode,
  PerformancePresetConfig
> = {
  fast: {
    n_ctx: 1024,
    n_batch: 256,
    n_ubatch: 128,
    n_predict: 384,
    n_threads: 4,
    historyTurns: 6,
  },
  balanced: {
    n_ctx: 1536,
    n_batch: 512,
    n_ubatch: 256,
    n_predict: 512,
    n_threads: 4,
    historyTurns: 8,
  },
  quality: {
    n_ctx: 2048,
    n_batch: 512,
    n_ubatch: 256,
    n_predict: 800,
    n_threads: 6,
    historyTurns: 10,
  },
};

export function getDeviceTotalMemoryGb(): number | null {
  if (!Device.totalMemory) return null;
  return Math.round((Device.totalMemory / 1024 ** 3) * 10) / 10;
}

function classifyBackendDevices(devices: NativeBackendDeviceInfo[]) {
  const hasGpu = devices.some(
    (d) =>
      d.type === "gpu" ||
      /opencl|adreno|metal|gpu/i.test(`${d.backend} ${d.deviceName}`),
  );
  const htpDevice = devices.find((d) =>
    /htp|hexagon|npu/i.test(`${d.backend} ${d.deviceName}`),
  );
  return { hasGpu, htpDevice };
}

class AIService {
  private context: LlamaContext | null = null;
  private activeEngine: ModelEngine | null = null;
  private isInitializing = false;

  // Token batching state
  private tokenBuffer = "";
  private flushTimer: ReturnType<typeof setInterval> | null = null;
  private pendingOnToken: ((tokens: string) => void) | null = null;

  private currentModelPath: string | null = null;
  private loadedMode: LocalAiPerformanceMode | null = null;
  private llamaLastTps: number | null = null;
  private llamaLastTtftMs: number | null = null;
  private llamaBackendLabel = "CPU";

  public get isLoaded() {
    if (this.activeEngine === "litert") {
      return litertService.isLoaded;
    }
    return this.context !== null;
  }

  public get canAcceptVision() {
    return this.activeEngine === "litert" && litertService.canAcceptVision;
  }

  public getRuntimeInfo(): LocalRuntimeInfo {
    if (this.activeEngine === "litert" && litertService.isLoaded) {
      const telemetry = litertService.getTelemetry();
      return {
        engine: "litert",
        backendLabel: `LiteRT (${telemetry.backend.toUpperCase()})`,
        gpuActive: telemetry.backend !== "cpu",
        supportsVision: telemetry.supportsVision,
        lastTps: telemetry.lastTps,
        lastTtftMs: telemetry.lastTtftMs,
      };
    }

    if (this.context) {
      return {
        engine: "llama",
        backendLabel: this.llamaBackendLabel,
        gpuActive: this.context.gpu,
        supportsVision: false,
        lastTps: this.llamaLastTps,
        lastTtftMs: this.llamaLastTtftMs,
      };
    }

    return {
      engine: null,
      backendLabel: "Not Loaded",
      gpuActive: false,
      supportsVision: false,
      lastTps: null,
      lastTtftMs: null,
    };
  }

  public getHistoryTurnLimit(): number {
    const mode = useModelStore.getState().performanceMode;
    return PERFORMANCE_PRESETS[mode].historyTurns;
  }

  async loadModel(
    modelPath: string,
    modeOverride?: LocalAiPerformanceMode,
    engineOverride?: ModelEngine,
  ) {
    const mode = modeOverride ?? useModelStore.getState().performanceMode;
    const engine = detectModelEngine(modelPath, engineOverride);

    if (engine === "litert") {
      if (this.context) {
        await this.releaseLlamaOnly();
      }
      this.activeEngine = "litert";
      await litertService.loadModel(modelPath, mode);
      this.currentModelPath = modelPath;
      this.loadedMode = mode;
      return;
    }

    if (
      this.activeEngine === "llama" &&
      this.currentModelPath === modelPath &&
      this.loadedMode === mode &&
      this.context
    ) {
      appLog.debug("LocalAI", "Model already loaded in memory", {
        modelPath,
        mode,
      });
      return;
    }
    if (this.isInitializing) {
      throw new Error(
        "An AI model is already initializing. Please wait a moment.",
      );
    }

    const preset = PERFORMANCE_PRESETS[mode];
    const deviceRamGb = getDeviceTotalMemoryGb();
    const startedAt = Date.now();

    try {
      this.isInitializing = true;
      await litertService.release();
      await this.releaseLlamaOnly();

      let backendDevices: NativeBackendDeviceInfo[] = [];
      try {
        backendDevices = await getBackendDevicesInfo();
      } catch {
        // Fallback safely if device query is unavailable
      }
      const { hasGpu, htpDevice } = classifyBackendDevices(backendDevices);

      appLog.info("LocalAI", `Loading GGUF (${mode} preset)`, {
        n_ctx: preset.n_ctx,
        n_batch: preset.n_batch,
        n_threads: preset.n_threads,
        deviceRamGb,
        detectedGpu: hasGpu,
        detectedHtp: htpDevice?.deviceName,
      });

      this.context = await initLlama({
        model: modelPath,
        n_ctx: preset.n_ctx,
        // Single user app: allocate 1 sequence slot instead of default 8 (saves 8x KV cache RAM)
        n_parallel: 1,
        n_gpu_layers: hasGpu ? 99 : 0,
        n_threads: preset.n_threads,
        n_batch: preset.n_batch,
        n_ubatch: preset.n_ubatch,
        // Quantized V cache helps on GPU/OpenCL; on ARM CPU-only fallback f16 avoids scalar dequant overhead
        cache_type_k: "q8_0",
        cache_type_v: hasGpu ? "q8_0" : "f16",
        flash_attn_type: hasGpu ? "auto" : "on",
        // Keep mlock disabled so Android 8 GB devices don't trigger LMK / ZRAM thrashing
        use_mlock: false,
        use_mmap: true,
        ctx_shift: true,
      });

      this.activeEngine = "llama";
      this.currentModelPath = modelPath;
      this.loadedMode = mode;
      this.llamaLastTps = null;
      this.llamaLastTtftMs = null;
      this.llamaBackendLabel = this.context.gpu
        ? "OpenCL GPU"
        : `CPU (${preset.n_threads}T)`;

      appLog.info("LocalAI", `Model ready in ${Date.now() - startedAt}ms`, {
        gpu: this.context.gpu,
        reasonNoGPU: this.context.reasonNoGPU || undefined,
        backendLabel: this.llamaBackendLabel,
      });
    } catch (error: any) {
      appLog.error(
        "LocalAI",
        `Failed to load model: ${error?.message || "Unknown"}`,
        error,
      );
      this.activeEngine = null;
      this.currentModelPath = null;
      this.loadedMode = null;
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

  private getChatTemplateOverride(): string | undefined {
    if (!this.currentModelPath) return undefined;
    const path = this.currentModelPath.toLowerCase();

    // Let modern architectures (Gemma 3/4, LFM2/2.5, Qwen 3/3.5, Bonsai, Phi-4) use embedded GGUF Jinja templates
    if (
      path.includes("gemma") ||
      path.includes("lfm") ||
      path.includes("bonsai") ||
      path.includes("phi-4") ||
      path.includes("qwen3")
    ) {
      return undefined;
    }

    if (path.includes("tinyllama")) {
      return `{% for message in messages %}{% if message['role'] == 'user' %}{{ '<|user|>\n' + message['content'] + '</s>\n' }}{% elif message['role'] == 'system' %}{{ '<|system|>\n' + message['content'] + '</s>\n' }}{% elif message['role'] == 'assistant' %}{{ '<|assistant|>\n'  + message['content'] + '</s>\n' }}{% endif %}{% if loop.last %}{{ '<|assistant|>\n' }}{% endif %}{% endfor %}`;
    }

    if (path.includes("phi-3")) {
      return `{{ bos_token }}{% for message in messages %}{% if (message['role'] == 'user') %}{{'<|user|>\n' + message['content'] + '<|end|>\n'}}{% elif (message['role'] == 'assistant') %}{{'<|assistant|>\n' + message['content'] + '<|end|>\n'}}{% elif (message['role'] == 'system') %}{{'<|system|>\n' + message['content'] + '<|end|>\n'}}{% endif %}{% endfor %}{{ '<|assistant|>\n' }}`;
    }

    if (path.includes("llama-3")) {
      return `{{ bos_token }}{% for message in messages %}{% if (message['role'] == 'user') %}{{ '<|start_header_id|>user<|end_header_id|>\n\n' + message['content'] + '<|eot_id|>' }}{% elif (message['role'] == 'system') %}{{ '<|start_header_id|>system<|end_header_id|>\n\n' + message['content'] + '<|eot_id|>' }}{% elif (message['role'] == 'assistant') %}{{ '<|start_header_id|>assistant<|end_header_id|>\n\n' + message['content'] + '<|eot_id|>' }}{% endif %}{% endfor %}{{ '<|start_header_id|>assistant<|end_header_id|>\n\n' }}`;
    }

    if (path.includes("qwen") || path.includes("smollm")) {
      return `{% for message in messages %}{{'<|im_start|>' + message['role'] + '\n' + message['content'] + '<|im_end|>\n'}}{% endfor %}{{'<|im_start|>assistant\n'}}`;
    }

    return undefined;
  }

  private getStopTokens(): string[] {
    const path = this.currentModelPath?.toLowerCase() ?? "";
    if (path.includes("gemma")) {
      return ["<end_of_turn>", "<eos>"];
    }
    if (path.includes("lfm") || path.includes("bonsai")) {
      return ["<|im_end|>", "<|endoftext|>"];
    }
    if (path.includes("qwen") || path.includes("smollm")) {
      return ["<|im_end|>", "<|im_start|>", "<|endoftext|>"];
    }
    if (path.includes("llama-3")) {
      return ["<|eot_id|>", "<|start_header_id|>"];
    }
    if (path.includes("phi-4")) {
      return ["<|end|>", "<|im_end|>", "<|endoftext|>"];
    }
    if (path.includes("phi-3")) {
      return ["<|end|>", "<|user|>"];
    }
    if (path.includes("tinyllama")) {
      return ["</s>", "<|user|>"];
    }
    return [
      "<|im_end|>",
      "<end_of_turn>",
      "<|eot_id|>",
      "<|end|>",
      "</s>",
      "<|endoftext|>",
    ];
  }

  async generateResponse(
    messages: { role: string; content: string }[],
    onToken: (token: string) => void,
    onComplete: () => void,
    options?: {
      temperature?: number;
      imagePath?: string;
      sessionId?: string | null;
    },
  ) {
    const mode = useModelStore.getState().performanceMode;
    const preset = PERFORMANCE_PRESETS[mode];

    if (this.activeEngine === "litert" && litertService.isLoaded) {
      await litertService.generateResponse(messages, onToken, onComplete, {
        temperature: options?.temperature,
        maxOutputTokens: preset.n_predict,
        imagePath: options?.imagePath,
        sessionId: options?.sessionId,
      });
      return;
    }

    if (!this.context) {
      throw new Error("Model not loaded");
    }

    const temperature = options?.temperature ?? 0.45;

    this.tokenBuffer = "";
    this.startFlushTimer(onToken);

    try {
      const result = await this.context.completion(
        {
          messages,
          chat_template: this.getChatTemplateOverride(),
          stop: this.getStopTokens(),
          // Skip Jinja PEG/tool parsing and hidden reasoning loops for speed
          enable_thinking: false,
          force_pure_content: true,
          n_predict: preset.n_predict,
          n_threads: preset.n_threads,
          temperature,
          top_k: 40,
          top_p: 0.9,
          min_p: 0.05,
          penalty_last_n: 64,
          penalty_repeat: 1.12,
          penalty_freq: 0.05,
          n_probs: 0,
        },
        (data) => {
          if (data.token) {
            this.tokenBuffer += data.token;
          }
        },
      );

      if (result?.timings) {
        this.llamaLastTps =
          Math.round(result.timings.predicted_per_second * 10) / 10;
        this.llamaLastTtftMs = Math.round(result.timings.prompt_ms || 0);
        appLog.info("LocalAI", "Generation complete", {
          mode,
          backend: this.llamaBackendLabel,
          promptTokens: result.timings.prompt_n,
          promptTps: Math.round(result.timings.prompt_per_second * 10) / 10,
          predictedTokens: result.timings.predicted_n,
          predictedTps: this.llamaLastTps,
          cachedTokens: result.timings.cache_n,
        });
      }

      this.stopFlushTimer();
      onComplete();
    } catch (error: any) {
      this.stopFlushTimer();
      appLog.error(
        "LocalAI",
        `Inference error: ${error?.message || "Unknown"}`,
        error,
      );
      throw error;
    }
  }

  stop() {
    if (this.activeEngine === "litert") {
      litertService.stop();
      return;
    }
    if (this.context) {
      this.context.stopCompletion();
    }
    this.stopFlushTimer();
  }

  private async releaseLlamaOnly() {
    this.stopFlushTimer();
    if (this.context) {
      await this.context.release();
      this.context = null;
      this.currentModelPath = null;
      this.loadedMode = null;
      this.llamaLastTps = null;
      this.llamaLastTtftMs = null;
      this.llamaBackendLabel = "CPU";
    }
  }

  async release() {
    await this.releaseLlamaOnly();
    await litertService.release();
    this.activeEngine = null;
    this.currentModelPath = null;
    this.loadedMode = null;
  }
}

export const aiService = new AIService();
