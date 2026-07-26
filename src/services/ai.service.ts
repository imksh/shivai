import { initLlama, LlamaContext } from 'llama.rn';

class AIService {
  private context: LlamaContext | null = null;
  private isInitializing = false;

  async loadModel(modelPath: string) {
    if (this.isInitializing) return;
    try {
      this.isInitializing = true;
      if (this.context) {
        await this.context.release();
        this.context = null;
      }
      
      this.context = await initLlama({
        model: modelPath,
        use_mlock: true,
        n_ctx: 2048,
        n_gpu_layers: 0, // Set to higher value if Metal/CoreML is used
      });
      console.log('Model loaded successfully');
    } catch (error) {
      console.error('Failed to load model', error);
      throw error;
    } finally {
      this.isInitializing = false;
    }
  }

  async generateResponse(
    prompt: string, 
    onToken: (token: string) => void,
    onComplete: () => void
  ) {
    if (!this.context) {
      throw new Error('Model not loaded');
    }

    try {
      await this.context.completion({
        prompt,
        n_predict: 512,
        temperature: 0.7,
      }, (data) => {
        if (data.token) {
          onToken(data.token);
        }
      });
      onComplete();
    } catch (error) {
      console.error('Inference error', error);
      throw error;
    }
  }

  async release() {
    if (this.context) {
      await this.context.release();
      this.context = null;
    }
  }
}

export const aiService = new AIService();
