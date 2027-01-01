import { initLlama, LlamaContext } from "llama.rn";
import * as Device from "expo-device";
import {
  type LocalAiPerformanceMode,
  useModelStore,
} from "../store/useModelStore";
import { appLog } from "../store/useLogStore";

/**
 * Token flush interval in milliseconds (~12.5 flushes/sec).
 * Reduces full-message Markdown re-renders during mobile CPU inference.
 */
const TOKEN_FLUSH_INTERVAL_MS = 80;

export interface PerformancePresetConfig {
  n_ctx: number;
  n_batch: number;
  n_ubatch: number;
  n_predict: number;
  n_threads: number;
  historyTurns: number;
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
    historyTurns: 4,
  },
  balanced: {
    n_ctx: 1536,
    n_batch: 512,
    n_ubatch: 256,
    n_predict: 512,
    n_threads: 4,
    historyTurns: 6,
  },
  quality: {
    n_ctx: 2048,
    n_batch: 512,
    n_ubatch: 256,
    n_predict: 800,
    n_threads: 6,
    historyTurns: 8,
  },
};

export function getDeviceTotalMemoryGb(): number | null {
  if (!Device.totalMemory) return null;
  return Math.round((Device.totalMemory / 1024 ** 3) * 10) / 10;
}

class AIService {
  private context: LlamaContext | null = null;
  private isInitializing = false;

  // Token batching state
  private tokenBuffer = "";
  private flushTimer: ReturnType<typeof setInterval> | null = null;
  private pendingOnToken: ((tokens: string) => void) | null = null;

  private currentModelPath: string | null = null;
  private loadedMode: LocalAiPerformanceMode | null = null;

  public get isLoaded() {
    return this.context !== null;
  }

  public getHistoryTurnLimit(): number {
    const mode = useModelStore.getState().performanceMode;
    return PERFORMANCE_PRESETS[mode].historyTurns;
  }

  async loadModel(modelPath: string, modeOverride?: LocalAiPerformanceMode) {
    const mode = modeOverride ?? useModelStore.getState().performanceMode;
    if (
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
      if (this.context) {
        this.stop();
        await this.context.release();
        this.context = null;
        this.currentModelPath = null;
        this.loadedMode = null;
      }

      appLog.info("LocalAI", `Loading GGUF (${mode} preset)`, {
        n_ctx: preset.n_ctx,
        n_batch: preset.n_batch,
        n_threads: preset.n_threads,
        deviceRamGb,
      });

      this.context = await initLlama({
        model: modelPath,
        n_ctx: preset.n_ctx,
        // Single user app: allocate 1 sequence slot instead of default 8 (saves 8x KV cache RAM)
        n_parallel: 1,
        n_gpu_layers: 99,
        n_threads: preset.n_threads,
        n_batch: preset.n_batch,
        n_ubatch: preset.n_ubatch,
        // Quantized KV cache halves KV RAM footprint and memory bandwidth
        cache_type_k: "q8_0",
        cache_type_v: "q8_0",
        flash_attn_type: "auto",
        // Keep mlock disabled so Android 8 GB devices don't trigger LMK / ZRAM thrashing
        use_mlock: false,
        use_mmap: true,
        ctx_shift: true,
      });

      this.currentModelPath = modelPath;
      this.loadedMode = mode;

      appLog.info("LocalAI", `Model ready in ${Date.now() - startedAt}ms`, {
        gpu: this.context.gpu,
        reasonNoGPU: this.context.reasonNoGPU || undefined,
      });
    } catch (error: any) {
      appLog.error(
        "LocalAI",
        `Failed to load model: ${error?.message || "Unknown"}`,
        error,
      );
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
    if (path.includes("qwen") || path.includes("smollm")) {
      return ["<|im_end|>", "<|im_start|>"];
    }
    if (path.includes("llama-3")) {
      return ["<|eot_id|>", "<|start_header_id|>"];
    }
    if (path.includes("phi-3")) {
      return ["<|end|>", "<|user|>"];
    }
    if (path.includes("tinyllama")) {
      return ["</s>", "<|user|>"];
    }
    return ["<|im_end|>", "<|eot_id|>", "<|end|>", "</s>"];
  }

  async generateResponse(
    messages: { role: string; content: string }[],
    onToken: (token: string) => void,
    onComplete: () => void,
    options?: { temperature?: number },
  ) {
    if (!this.context) {
      throw new Error("Model not loaded");
    }

    const mode = useModelStore.getState().performanceMode;
    const preset = PERFORMANCE_PRESETS[mode];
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
        appLog.info("LocalAI", "Generation complete", {
          mode,
          promptTokens: result.timings.prompt_n,
          promptTps: Math.round(result.timings.prompt_per_second * 10) / 10,
          predictedTokens: result.timings.predicted_n,
          predictedTps:
            Math.round(result.timings.predicted_per_second * 10) / 10,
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
    if (this.context) {
      this.context.stopCompletion();
    }
    this.stopFlushTimer();
  }

  async release() {
    this.stopFlushTimer();
    if (this.context) {
      await this.context.release();
      this.context = null;
      this.currentModelPath = null;
      this.loadedMode = null;
    }
  }
}

export const aiService = new AIService();
