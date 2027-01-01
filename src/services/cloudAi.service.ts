import { type CloudAiProvider, maskApiKey } from "../store/useCloudAiStore";
import { appLog } from "../store/useLogStore";

export interface CloudChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface CloudProviderModelOption {
  id: string;
  label: string;
}

export interface CloudProviderMetadata {
  id: CloudAiProvider;
  name: string;
  shortLabel: string;
  isImplemented: boolean;
  keyPlaceholder: string;
  keyPrefixHint: string;
  consoleUrl: string;
  consoleButtonLabel: string;
  defaultModel: string;
  fallbackModel?: string;
  models: CloudProviderModelOption[];
  guideSteps: string[];
  guideNote: string;
}

export const CLOUD_PROVIDER_META: Record<
  CloudAiProvider,
  CloudProviderMetadata
> = {
  groq: {
    id: "groq",
    name: "Groq",
    shortLabel: "Groq",
    isImplemented: true,
    keyPlaceholder: "gsk_...",
    keyPrefixHint: "Starts with gsk_",
    consoleUrl: "https://console.groq.com/keys",
    consoleButtonLabel: "Open Groq Console",
    defaultModel: "openai/gpt-oss-120b",
    fallbackModel: "openai/gpt-oss-20b",
    models: [
      { id: "openai/gpt-oss-120b", label: "GPT-OSS 120B" },
      { id: "openai/gpt-oss-20b", label: "GPT-OSS 20B" },
      { id: "llama-3.3-70b-versatile", label: "Llama 3.3 70B" },
    ],
    guideSteps: [
      "Open the Groq Console (console.groq.com/keys) and sign in with Google, GitHub, or email.",
      "Tap 'Create API Key' and enter a label such as 'ShivAi'.",
      "Copy the generated secret key (it starts with gsk_) right away, as it is only shown once.",
      "Return to ShivAi, paste the key into the API Key field, and tap 'Verify & Save'.",
    ],
    guideNote:
      "Groq offers a generous free tier with ultra-fast inference. Your key is saved only on this device.",
  },
  openai: {
    id: "openai",
    name: "ChatGPT (OpenAI)",
    shortLabel: "ChatGPT",
    isImplemented: false,
    keyPlaceholder: "sk-...",
    keyPrefixHint: "Starts with sk-",
    consoleUrl: "https://platform.openai.com/api-keys",
    consoleButtonLabel: "Open OpenAI Platform",
    defaultModel: "gpt-4o-mini",
    models: [
      { id: "gpt-4o-mini", label: "GPT-4o Mini" },
      { id: "gpt-4o", label: "GPT-4o" },
    ],
    guideSteps: [
      "Open the OpenAI Platform (platform.openai.com/api-keys) and sign in.",
      "Go to API Keys and click 'Create new secret key'.",
      "Copy the generated key (starts with sk-) and ensure your OpenAI account has API credits.",
      "OpenAI support is coming soon in ShivAi — Groq is ready to use right now.",
    ],
    guideNote:
      "Note: A ChatGPT Plus subscription is separate from OpenAI API billing.",
  },
  gemini: {
    id: "gemini",
    name: "Gemini (Google)",
    shortLabel: "Gemini",
    isImplemented: false,
    keyPlaceholder: "AIza...",
    keyPrefixHint: "Starts with AIza",
    consoleUrl: "https://aistudio.google.com/apikey",
    consoleButtonLabel: "Open Google AI Studio",
    defaultModel: "gemini-2.0-flash",
    models: [
      { id: "gemini-2.0-flash", label: "Gemini 2.0 Flash" },
      { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash" },
    ],
    guideSteps: [
      "Open Google AI Studio (aistudio.google.com/apikey) and sign in with your Google account.",
      "Click 'Create API key' and choose or create a Google Cloud project.",
      "Copy the generated key (starts with AIza).",
      "Gemini support is coming soon in ShivAi — Groq is ready to use right now.",
    ],
    guideNote:
      "Google AI Studio provides a free tier for Gemini API keys in supported regions.",
  },
};

export const CLOUD_PROVIDER_LIST: CloudProviderMetadata[] = [
  CLOUD_PROVIDER_META.groq,
  CLOUD_PROVIDER_META.openai,
  CLOUD_PROVIDER_META.gemini,
];

export interface CloudCompletionOptions {
  apiKey: string;
  model?: string;
  messages: CloudChatMessage[];
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
  onModelResolved?: (
    resolvedModel: string,
    availableModels: CloudProviderModelOption[],
  ) => void;
}

export interface CloudProviderAdapter {
  isImplemented: boolean;
  generateCompletion: (options: CloudCompletionOptions) => Promise<string>;
  validateKey: (apiKey: string) => Promise<CloudProviderModelOption[]>;
}

class ProviderApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function parseErrorMessage(
  response: Response,
  fallbackPrefix: string,
): Promise<string> {
  const raw = await response.text().catch(() => "");
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as {
        error?: { message?: string };
        message?: string;
      };
      const msg = parsed?.error?.message || parsed?.message;
      if (msg) return msg;
    } catch {
      // Non-JSON error body
    }
  }
  return `${fallbackPrefix} (${response.status}): ${raw || response.statusText || "Request failed"}`;
}

const REQUEST_TIMEOUT_MS = 45000;

async function callGroqCompletions({
  apiKey,
  model,
  messages,
  temperature = 0.7,
  maxTokens = 2048,
  signal,
}: CloudCompletionOptions & { model: string }): Promise<string> {
  const startedAt = Date.now();
  const url = "https://api.groq.com/openai/v1/chat/completions";

  appLog.info("CloudAI", `POST Groq (${model})`, {
    messagesCount: messages.length,
    key: maskApiKey(apiKey),
    temperature,
    maxTokens,
  });

  let timedOut = false;
  const timeoutController = new AbortController();
  const timeoutId = setTimeout(() => {
    timedOut = true;
    timeoutController.abort();
  }, REQUEST_TIMEOUT_MS);

  const onExternalAbort = () => timeoutController.abort();
  signal?.addEventListener("abort", onExternalAbort);

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature,
        max_tokens: maxTokens,
        ...(model.startsWith("openai/gpt-oss")
          ? { reasoning_effort: "low" }
          : {}),
      }),
      signal: timeoutController.signal,
    });
  } catch (err: any) {
    clearTimeout(timeoutId);
    signal?.removeEventListener("abort", onExternalAbort);
    if (timedOut) {
      appLog.error(
        "CloudAI",
        `Groq request timed out after ${REQUEST_TIMEOUT_MS}ms`,
        { model },
      );
      throw new Error(
        "Groq request timed out. Check your internet connection and try again.",
      );
    }
    appLog.error(
      "CloudAI",
      `Groq network error: ${err?.message || "Unknown fetch error"}`,
      {
        model,
        name: err?.name,
      },
    );
    throw err;
  }

  clearTimeout(timeoutId);
  signal?.removeEventListener("abort", onExternalAbort);

  const elapsedMs = Date.now() - startedAt;

  if (!response.ok) {
    const message = await parseErrorMessage(response, "Groq API error");
    appLog.error(
      "CloudAI",
      `Groq HTTP ${response.status} (${elapsedMs}ms): ${message}`,
      {
        model,
        status: response.status,
      },
    );
    throw new ProviderApiError(response.status, message);
  }

  const data = (await response.json()) as {
    choices?: {
      message?: { content?: string | null; reasoning?: string | null };
      finish_reason?: string;
    }[];
  };
  const choice = data?.choices?.[0];
  const content = choice?.message?.content?.trim();
  if (!content) {
    appLog.error("CloudAI", `Empty content in Groq response (${elapsedMs}ms)`, {
      model,
      finishReason: choice?.finish_reason,
      hasReasoning: Boolean(choice?.message?.reasoning),
    });
    throw new Error("Empty response received from Groq API.");
  }

  appLog.info(
    "CloudAI",
    `Groq 200 OK in ${elapsedMs}ms (${content.length} chars)`,
    {
      model,
      finishReason: choice?.finish_reason,
    },
  );
  return content;
}

const GROQ_PREFERRED_MODEL_ORDER = [
  "openai/gpt-oss-120b",
  "openai/gpt-oss-20b",
  "llama-3.3-70b-versatile",
  "qwen/qwen3-32b",
  "meta-llama/llama-4-scout-17b-16e-instruct",
  "llama-3.1-8b-instant",
];

const NON_CHAT_MODEL_PATTERN =
  /(whisper|tts|playai|guard|safeguard|orpheus|distil-whisper)/i;

function formatGroqModelLabel(id: string): string {
  const short = id.includes("/") ? id.split("/").pop() || id : id;
  return short
    .split("-")
    .map((part) =>
      part.length <= 3
        ? part.toUpperCase()
        : part[0].toUpperCase() + part.slice(1),
    )
    .join(" ");
}

async function fetchGroqChatModels(
  apiKey: string,
  signal?: AbortSignal,
): Promise<CloudProviderModelOption[]> {
  const response = await fetch("https://api.groq.com/openai/v1/models", {
    method: "GET",
    headers: {
      Authorization: `Bearer ${apiKey.trim()}`,
    },
    signal,
  });

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      appLog.warn(
        "CloudAI",
        `Groq key validation rejected (${response.status})`,
      );
      throw new ProviderApiError(
        response.status,
        "Invalid Groq API key. Please check and try again.",
      );
    }
    const message = await parseErrorMessage(
      response,
      "Groq models fetch failed",
    );
    appLog.error(
      "CloudAI",
      `Groq /models failed (${response.status}): ${message}`,
    );
    throw new ProviderApiError(response.status, message);
  }

  const payload = (await response.json()) as {
    data?: { id?: string; active?: boolean }[];
  };
  const rawModels = (payload?.data ?? [])
    .filter(
      (m) => m?.id && m.active !== false && !NON_CHAT_MODEL_PATTERN.test(m.id),
    )
    .map((m) => m.id!);

  const sortedIds = [...new Set(rawModels)].sort((a, b) => {
    const idxA = GROQ_PREFERRED_MODEL_ORDER.indexOf(a);
    const idxB = GROQ_PREFERRED_MODEL_ORDER.indexOf(b);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return a.localeCompare(b);
  });

  const options = sortedIds.map((id) => ({
    id,
    label: formatGroqModelLabel(id),
  }));

  appLog.info("CloudAI", `Loaded ${options.length} active Groq chat models`, {
    topModels: options.slice(0, 5).map((m) => m.id),
  });
  return options;
}

const groqAdapter: CloudProviderAdapter = {
  isImplemented: true,
  generateCompletion: async (options) => {
    const primaryModel =
      options.model?.trim() || CLOUD_PROVIDER_META.groq.defaultModel;
    const fallbackModel = CLOUD_PROVIDER_META.groq.fallbackModel;

    try {
      return await callGroqCompletions({ ...options, model: primaryModel });
    } catch (error: any) {
      // Never retry on user cancellation, invalid key, or rate limiting
      const isAbort = error?.name === "AbortError";
      const isAuthOrQuota =
        error instanceof ProviderApiError &&
        (error.status === 401 || error.status === 403 || error.status === 429);

      if (!isAbort && !isAuthOrQuota) {
        let liveModels: CloudProviderModelOption[] = [];
        try {
          liveModels = await fetchGroqChatModels(
            options.apiKey,
            options.signal,
          );
        } catch {
          // Ignore /models fetch error and fall back to static fallback if available
        }

        const nextModel =
          liveModels.find((m) => m.id !== primaryModel)?.id ||
          (fallbackModel && primaryModel !== fallbackModel
            ? fallbackModel
            : undefined);

        if (nextModel) {
          appLog.warn(
            "CloudAI",
            `Model ${primaryModel} failed, retrying with ${nextModel}`,
            {
              error: error?.message,
              availableCount: liveModels.length,
            },
          );
          options.onModelResolved?.(nextModel, liveModels);
          return await callGroqCompletions({ ...options, model: nextModel });
        }
      }
      throw error;
    }
  },
  validateKey: async (apiKey) => {
    const trimmed = apiKey.trim();
    if (!trimmed) {
      throw new Error("Please enter a Groq API key.");
    }
    appLog.info("CloudAI", "Validating Groq API key", {
      key: maskApiKey(trimmed),
    });
    const models = await fetchGroqChatModels(trimmed);
    appLog.info("CloudAI", "Groq API key verified successfully", {
      availableModels: models.length,
    });
    return models;
  },
};

function createComingSoonAdapter(providerName: string): CloudProviderAdapter {
  const unsupportedMessage = `${providerName} integration is coming soon. Please use Groq for now.`;
  return {
    isImplemented: false,
    generateCompletion: async () => {
      throw new Error(unsupportedMessage);
    },
    validateKey: async () => {
      throw new Error(unsupportedMessage);
    },
  };
}

export const CLOUD_PROVIDER_ADAPTERS: Record<
  CloudAiProvider,
  CloudProviderAdapter
> = {
  groq: groqAdapter,
  openai: createComingSoonAdapter("ChatGPT (OpenAI)"),
  gemini: createComingSoonAdapter("Gemini"),
};

export interface GenerateCloudResponseParams {
  provider: CloudAiProvider;
  apiKey: string;
  model?: string;
  messages: CloudChatMessage[];
  temperature?: number;
  maxTokens?: number;
  onToken: (token: string) => void;
  onComplete: () => void;
  onModelResolved?: (
    resolvedModel: string,
    availableModels: CloudProviderModelOption[],
  ) => void;
}

class CloudAIService {
  private activeAbortController: AbortController | null = null;

  public isProviderImplemented(provider: CloudAiProvider): boolean {
    return CLOUD_PROVIDER_ADAPTERS[provider]?.isImplemented ?? false;
  }

  public async validateKey(
    provider: CloudAiProvider,
    apiKey: string,
  ): Promise<CloudProviderModelOption[]> {
    const adapter = CLOUD_PROVIDER_ADAPTERS[provider];
    if (!adapter || !adapter.isImplemented) {
      const label = CLOUD_PROVIDER_META[provider]?.name ?? provider;
      throw new Error(`${label} is not supported yet. Please select Groq.`);
    }
    return await adapter.validateKey(apiKey);
  }

  public async generateResponse({
    provider,
    apiKey,
    model,
    messages,
    temperature = 0.7,
    maxTokens = 2048,
    onToken,
    onComplete,
    onModelResolved,
  }: GenerateCloudResponseParams): Promise<void> {
    const trimmedKey = apiKey?.trim();
    if (!trimmedKey) {
      throw new Error(
        "Cloud AI API key is not configured. Add it in Profile → AI Settings.",
      );
    }

    const adapter = CLOUD_PROVIDER_ADAPTERS[provider];
    if (!adapter || !adapter.isImplemented) {
      const label = CLOUD_PROVIDER_META[provider]?.name ?? provider;
      throw new Error(`${label} is not supported yet. Please select Groq.`);
    }

    this.stop();
    const controller = new AbortController();
    this.activeAbortController = controller;

    try {
      const content = await adapter.generateCompletion({
        apiKey: trimmedKey,
        model,
        messages,
        temperature,
        maxTokens,
        signal: controller.signal,
        onModelResolved,
      });

      if (!controller.signal.aborted && content) {
        onToken(content);
        onComplete();
      }
    } finally {
      if (this.activeAbortController === controller) {
        this.activeAbortController = null;
      }
    }
  }

  public stop(): void {
    if (this.activeAbortController) {
      appLog.info("CloudAI", "Aborting active cloud AI request");
      this.activeAbortController.abort();
      this.activeAbortController = null;
    }
  }
}

export const cloudAiService = new CloudAIService();
