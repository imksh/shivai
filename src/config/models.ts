export type ModelEngine = "llama" | "litert";

export type ModelCategory =
  "recommended" | "google" | "chat" | "coding" | "compact";

export type ModelCapability = "fast" | "vision" | "coding" | "compact";

export interface AvailableModel {
  id: string;
  name: string;
  size: string;
  filename: string;
  engine: ModelEngine;
  category: ModelCategory;
  capabilities?: ModelCapability[];
  speedDots: 1 | 2 | 3;
  sizeGb: number;
  description: string;
  url: string;
}

export const AVAILABLE_MODELS: AvailableModel[] = [
  {
    id: "gemma-4-e2b-litert",
    name: "Gemma 4 E2B Mobile (LiteRT)",
    size: "2.48 GB",
    filename: "gemma-4-E2B-it.litertlm",
    engine: "litert",
    category: "google",
    capabilities: ["fast", "vision"],
    speedDots: 3,
    sizeGb: 2.48,
    description:
      "Google's on-device runtime with GPU/NPU acceleration and native photo understanding (6GB+ RAM).",
    url: "https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm/resolve/ee5aff3ceb300961612fa38b314dd4ff8dfabea0/gemma-4-E2B-it.litertlm",
  },
  {
    id: "lfm2.5-1.2b-instruct",
    name: "LFM2.5 1.2B Instruct",
    size: "731 MB",
    filename: "LFM2.5-1.2B-Instruct-Q4_K_M.gguf",
    engine: "llama",
    category: "recommended",
    capabilities: ["fast"],
    speedDots: 3,
    sizeGb: 0.73,
    description:
      "Liquid AI hybrid architecture built for ultra-fast mobile chat and low RAM usage (4GB+ RAM).",
    url: "https://huggingface.co/LiquidAI/LFM2.5-1.2B-Instruct-GGUF/resolve/main/LFM2.5-1.2B-Instruct-Q4_K_M.gguf",
  },
  {
    id: "gemma-3-1b-it",
    name: "Gemma 3 1B IT",
    size: "806 MB",
    filename: "google_gemma-3-1b-it-Q4_K_M.gguf",
    engine: "llama",
    category: "google",
    capabilities: ["fast"],
    speedDots: 3,
    sizeGb: 0.81,
    description:
      "Compact Google Gemma 3 model for quick offline answers and everyday tasks (4GB+ RAM).",
    url: "https://huggingface.co/bartowski/google_gemma-3-1b-it-GGUF/resolve/main/google_gemma-3-1b-it-Q4_K_M.gguf",
  },
  {
    id: "bonsai-2-4b-q2",
    name: "Bonsai 2 4B (Q2_0)",
    size: "1.21 GB",
    filename: "Ternary-Bonsai-2-4B-Q2_0.gguf",
    engine: "llama",
    category: "recommended",
    capabilities: ["fast"],
    speedDots: 3,
    sizeGb: 1.21,
    description:
      "Ultra-compact 4B-class responses in a 1.21 GB download for higher quality with fast bandwidth (6GB+ RAM).",
    url: "https://huggingface.co/prism-ml/Ternary-Bonsai-2-4B-gguf/resolve/main/Ternary-Bonsai-2-4B-Q2_0.gguf",
  },
  {
    id: "qwen2.5-1.5b-instruct",
    name: "Qwen 2.5 (1.5B Instruct)",
    size: "1.1 GB",
    filename: "qwen2.5-1.5b-instruct-q4_k_m.gguf",
    engine: "llama",
    category: "chat",
    capabilities: ["fast", "coding"],
    speedDots: 3,
    sizeGb: 1.1,
    description:
      "Sweet-spot 1.5B model balancing quick mobile speed with strong general knowledge and coding (4GB+ RAM).",
    url: "https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_k_m.gguf",
  },
  {
    id: "llama-3.2-1b-instruct",
    name: "Llama 3.2 (1B Instruct)",
    size: "808 MB",
    filename: "Llama-3.2-1B-Instruct-Q4_K_M.gguf",
    engine: "llama",
    category: "chat",
    capabilities: ["fast"],
    speedDots: 3,
    sizeGb: 0.81,
    description:
      "Lightweight multilingual Meta Llama model tuned for fast mobile chat and summaries (4GB+ RAM).",
    url: "https://huggingface.co/bartowski/Llama-3.2-1B-Instruct-GGUF/resolve/main/Llama-3.2-1B-Instruct-Q4_K_M.gguf",
  },
  {
    id: "gemma-4-e2b-gguf",
    name: "Gemma 4 E2B IT (GGUF)",
    size: "3.1 GB",
    filename: "gemma-4-E2B-it-Q4_K_M.gguf",
    engine: "llama",
    category: "google",
    capabilities: ["coding"],
    speedDots: 2,
    sizeGb: 3.1,
    description:
      "Google Gemma 4 E2B in standard GGUF format for llama.rn OpenCL/CPU inference (8GB+ RAM).",
    url: "https://huggingface.co/unsloth/gemma-4-E2B-it-GGUF/resolve/main/gemma-4-E2B-it-Q4_K_M.gguf",
  },
  {
    id: "phi-4-mini-instruct",
    name: "Phi-4 Mini (3.8B)",
    size: "2.49 GB",
    filename: "Phi-4-mini-instruct-Q4_K_M.gguf",
    engine: "llama",
    category: "coding",
    capabilities: ["coding"],
    speedDots: 2,
    sizeGb: 2.49,
    description:
      "Microsoft Phi-4 Mini for math, coding, and step-by-step reasoning (6GB+ RAM).",
    url: "https://huggingface.co/unsloth/Phi-4-mini-instruct-GGUF/resolve/main/Phi-4-mini-instruct-Q4_K_M.gguf",
  },
  {
    id: "qwen2.5-3b-instruct",
    name: "Qwen 2.5 (3B Instruct)",
    size: "2.0 GB",
    filename: "qwen2.5-3b-instruct.gguf",
    engine: "llama",
    category: "coding",
    capabilities: ["coding"],
    speedDots: 2,
    sizeGb: 2.0,
    description:
      "Strong 3B model with great reasoning and coding capabilities. Suitable for high-end phones (6GB+ RAM).",
    url: "https://huggingface.co/bartowski/Qwen2.5-3B-Instruct-GGUF/resolve/main/Qwen2.5-3B-Instruct-Q4_K_M.gguf",
  },
  {
    id: "llama-3.2-3b-instruct",
    name: "Llama 3.2 (3B Instruct)",
    size: "2.1 GB",
    filename: "llama-3.2-3b-instruct.gguf",
    engine: "llama",
    category: "chat",
    capabilities: [],
    speedDots: 2,
    sizeGb: 2.1,
    description:
      "Multilingual model by Meta, optimized for dialogue and summarization. Suitable for high-end phones (6GB+ RAM).",
    url: "https://huggingface.co/bartowski/Llama-3.2-3B-Instruct-GGUF/resolve/main/Llama-3.2-3B-Instruct-Q4_K_M.gguf",
  },
  {
    id: "phi-3-mini",
    name: "Phi-3 Mini (4K)",
    size: "2.3 GB",
    filename: "phi-3-mini.gguf",
    engine: "llama",
    category: "coding",
    capabilities: ["coding"],
    speedDots: 2,
    sizeGb: 2.3,
    description:
      "Fast and lightweight model suitable for general chat and reasoning. Suitable for high-end phones (6GB+ RAM).",
    url: "https://huggingface.co/microsoft/Phi-3-mini-4k-instruct-gguf/resolve/main/Phi-3-mini-4k-instruct-q4.gguf",
  },
  {
    id: "tinyllama-1.1b-chat",
    name: "TinyLlama 1.1B (Chat)",
    size: "637 MB",
    filename: "tinyllama-1.1b-chat.gguf",
    engine: "llama",
    category: "compact",
    capabilities: ["fast", "compact"],
    speedDots: 3,
    sizeGb: 0.64,
    description:
      "Ultra-fast and lightweight model, optimized for lightning-speed mobile CPU inference. Suitable for mid-range phones (4GB+ RAM).",
    url: "https://huggingface.co/TheBloke/TinyLlama-1.1B-Chat-v1.0-GGUF/resolve/main/tinyllama-1.1b-chat-v1.0.Q4_K_M.gguf",
  },
  {
    id: "qwen2.5-0.5b-instruct",
    name: "Qwen 2.5 (0.5B Instruct)",
    size: "400 MB",
    filename: "qwen2.5-0.5b-instruct.gguf",
    engine: "llama",
    category: "compact",
    capabilities: ["fast", "compact"],
    speedDots: 3,
    sizeGb: 0.4,
    description:
      "Fast and lightweight model by Alibaba, excellent for general chat. Suitable for budget to mid-range phones (3GB+ RAM).",
    url: "https://huggingface.co/bartowski/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/Qwen2.5-0.5B-Instruct-Q4_K_M.gguf",
  },
  {
    id: "smollm2-360m-instruct",
    name: "SmolLM2 (360M Instruct)",
    size: "270 MB",
    filename: "smollm2-360m-instruct.gguf",
    engine: "llama",
    category: "compact",
    capabilities: ["fast", "compact"],
    speedDots: 3,
    sizeGb: 0.27,
    description:
      "Lightweight and capable model for efficient on-device inference. Suitable for budget phones (3GB+ RAM).",
    url: "https://huggingface.co/bartowski/SmolLM2-360M-Instruct-GGUF/resolve/main/SmolLM2-360M-Instruct-Q4_K_M.gguf",
  },
  {
    id: "smollm2-135m-instruct",
    name: "SmolLM2 (135M Instruct)",
    size: "140 MB",
    filename: "smollm2-135m-instruct.gguf",
    engine: "llama",
    category: "compact",
    capabilities: ["fast", "compact"],
    speedDots: 3,
    sizeGb: 0.14,
    description:
      "Extremely lightweight and fast model for basic tasks. Suitable for entry-level and older phones (2GB+ RAM).",
    url: "https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF/resolve/main/SmolLM2-135M-Instruct-Q4_K_M.gguf",
  },
  {
    id: "llama-3-8b",
    name: "Llama 3 (8B Instruct)",
    size: "4.7 GB",
    filename: "llama-3-8b.gguf",
    engine: "llama",
    category: "coding",
    capabilities: [],
    speedDots: 1,
    sizeGb: 4.7,
    description:
      "Highly capable model by Meta, quantized for mobile. Suitable for flagship phones (8GB+ RAM).",
    url: "https://huggingface.co/QuantFactory/Meta-Llama-3-8B-Instruct-GGUF/resolve/main/Meta-Llama-3-8B-Instruct.Q4_K_M.gguf",
  },
];

export function detectModelEngine(
  pathOrUrl: string,
  explicitEngine?: ModelEngine,
): ModelEngine {
  if (explicitEngine) return explicitEngine;
  const clean = pathOrUrl.split("?")[0].toLowerCase();
  if (clean.endsWith(".litertlm") || clean.endsWith(".task")) {
    return "litert";
  }
  return "llama";
}

export function getModelFileName(model: {
  id: string;
  filename?: string;
  url?: string;
  engine?: ModelEngine;
}): string {
  if (model.filename) return model.filename;
  const engine = detectModelEngine(model.url || model.id, model.engine);
  return engine === "litert" ? `${model.id}.litertlm` : `${model.id}.gguf`;
}
