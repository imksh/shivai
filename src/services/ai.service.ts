import { initLlama, LlamaContext } from "llama.rn";

/**
 * Token flush interval in milliseconds.
 *
 * Instead of calling onToken on every raw token (up to 50/sec on fast models),
 * we accumulate tokens in a buffer and flush at ~60fps (every 16ms).
 * This drastically reduces the number of React re-renders during streaming
 * while keeping the UI feel smooth and responsive.
 */
const TOKEN_FLUSH_INTERVAL_MS = 50;

class AIService {
  private context: LlamaContext | null = null;
  private isInitializing = false;

  // Token batching state
  private tokenBuffer = "";
  private flushTimer: ReturnType<typeof setInterval> | null = null;
  private pendingOnToken: ((tokens: string) => void) | null = null;

  private currentModelPath: string | null = null;

  public get isLoaded() {
    return this.context !== null;
  }

  async loadModel(modelPath: string) {
    if (this.currentModelPath === modelPath && this.context) {
      console.log("Model is already loaded into memory:", modelPath);
      return;
    }
    if (this.isInitializing) {
      throw new Error("An AI model is already initializing. Please wait a moment.");
    }
    try {
      this.isInitializing = true;
      if (this.context) {
        this.stop();
        await this.context.release();
        this.context = null;
        this.currentModelPath = null;
      }

      this.context = await initLlama({
        model: modelPath,
        // 2048 token context window — halves memory bandwidth and attention compute on mobile ARM SoCs
        n_ctx: 2048,
        // Single user app: allocate 1 sequence slot instead of default 8 (saves 8x KV cache RAM footprint!)
        n_parallel: 1,
        // Offload all possible layers to GPU (Metal on iOS, Vulkan on Android if available)
        n_gpu_layers: 99,
        // 4 threads targets the 4 high-performance cores (1 Prime + 3 Big cores) on ARM SoCs
        n_threads: 4,
        // 256 batch size fits cleanly in L2/L3 mobile CPU cache during prompt prefill (faster TTFT)
        n_batch: 256,
        n_ubatch: 256,
        // Lock model weights in RAM to prevent Android OS ZRAM thrashing/page faults during token generation
        use_mlock: true,
        use_mmap: true,
        // Enable seamless context shifting for longer conversations without slowdowns
        ctx_shift: true,
      });
      this.currentModelPath = modelPath;
      console.log("Model loaded successfully");
    } catch (error) {
      console.error("Failed to load model", error);
      this.currentModelPath = null;
      throw error;
    } finally {
      this.isInitializing = false;
    }
  }

  /**
   * Start the flush timer that drains the token buffer at ~60fps.
   * Calling the onToken callback at 60fps instead of on every raw token
   * reduces React re-renders by up to 10x on fast models.
   */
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
    // Flush any remaining tokens immediately
    if (this.tokenBuffer.length > 0 && this.pendingOnToken) {
      this.pendingOnToken(this.tokenBuffer);
      this.tokenBuffer = "";
    }
    this.pendingOnToken = null;
  }

  private getChatTemplateOverride(): string | undefined {
    if (!this.currentModelPath) return undefined;
    const path = this.currentModelPath.toLowerCase();
    
    // TinyLlama (Zephyr-style) template
    if (path.includes("tinyllama")) {
      return `{% for message in messages %}{% if message['role'] == 'user' %}{{ '<|user|>\n' + message['content'] + '</s>\n' }}{% elif message['role'] == 'system' %}{{ '<|system|>\n' + message['content'] + '</s>\n' }}{% elif message['role'] == 'assistant' %}{{ '<|assistant|>\n'  + message['content'] + '</s>\n' }}{% endif %}{% if loop.last %}{{ '<|assistant|>\n' }}{% endif %}{% endfor %}`;
    }
    
    // Phi-3 template
    if (path.includes("phi-3")) {
      return `{{ bos_token }}{% for message in messages %}{% if (message['role'] == 'user') %}{{'<|user|>\n' + message['content'] + '<|end|>\n'}}{% elif (message['role'] == 'assistant') %}{{'<|assistant|>\n' + message['content'] + '<|end|>\n'}}{% elif (message['role'] == 'system') %}{{'<|system|>\n' + message['content'] + '<|end|>\n'}}{% endif %}{% endfor %}{{ '<|assistant|>\n' }}`;
    }

    // Llama-3 template
    if (path.includes("llama-3")) {
      return `{{ bos_token }}{% for message in messages %}{% if (message['role'] == 'user') %}{{ '<|start_header_id|>user<|end_header_id|>\n\n' + message['content'] + '<|eot_id|>' }}{% elif (message['role'] == 'system') %}{{ '<|start_header_id|>system<|end_header_id|>\n\n' + message['content'] + '<|eot_id|>' }}{% elif (message['role'] == 'assistant') %}{{ '<|start_header_id|>assistant<|end_header_id|>\n\n' + message['content'] + '<|eot_id|>' }}{% endif %}{% endfor %}{{ '<|start_header_id|>assistant<|end_header_id|>\n\n' }}`;
    }

    // ChatML template (Qwen, SmolLM2)
    if (path.includes("qwen") || path.includes("smollm")) {
      return `{% for message in messages %}{{'<|im_start|>' + message['role'] + '\n' + message['content'] + '<|im_end|>\n'}}{% endfor %}{{'<|im_start|>assistant\n'}}`;
    }

    return undefined; // Let llama.rn extract it from the GGUF metadata
  }

  async generateResponse(
    messages: { role: string; content: string }[],
    onToken: (token: string) => void,
    onComplete: () => void,
  ) {
    if (!this.context) {
      throw new Error("Model not loaded");
    }

    this.tokenBuffer = "";
    this.startFlushTimer(onToken);

    try {
      await this.context.completion(
        {
          messages, // llama.rn will automatically apply the model's native Jinja template!
          chat_template: this.getChatTemplateOverride(), // Forces correct tags even if GGUF metadata is missing
          // Cap at 800 tokens for faster completion loops
          n_predict: 800,
          // Force 4 threads during completion to ensure fast core usage
          n_threads: 4,
          // Low temperature (0.2) forces small models to be highly factual and to the point
          temperature: 0.2,
          // Restrict token probability tail to prevent wandering off-topic
          top_k: 40,
          top_p: 0.85,
          // Penalize repeating phrases to stop small models from getting stuck in loops
          penalty_repeat: 1.15,
          penalty_freq: 0.05,
          // Disable extra probability calculations to save CPU cycles
          n_probs: 0,
        },
        (data) => {
          if (data.token) {
            // Accumulate into buffer — the flush timer drains it at ~60fps
            this.tokenBuffer += data.token;
          }
        },
      );
    } catch (error) {
      console.error("Inference error", error);
      throw error;
    } finally {
      this.stopFlushTimer();
      onComplete();
    }
  }

  stop() {
    if (this.context) {
      this.context.stopCompletion();
    }
    // Flush whatever accumulated before stop
    this.stopFlushTimer();
  }

  async release() {
    this.stopFlushTimer();
    if (this.context) {
      await this.context.release();
      this.context = null;
      this.currentModelPath = null;
    }
  }
}

export const aiService = new AIService();
