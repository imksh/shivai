import i18n, { init as i18nInit, t as i18nT } from "i18next";
import { en } from "./en";
import { hi } from "./hi";
import type { AppLanguage, TranslationParams, TxKeyPath } from "./types";

export const SUPPORTED_LANGUAGES: {
  code: AppLanguage;
  label: string;
  nativeLabel: string;
}[] = [
  { code: "en", label: "English", nativeLabel: "English" },
  { code: "hi", label: "Hindi", nativeLabel: "हिन्दी" },
];

if (!i18n.isInitialized) {
  void i18nInit({
    resources: {
      en: { translation: en },
      hi: { translation: hi },
    },
    lng: "en",
    fallbackLng: "en",
    interpolation: {
      escapeValue: false,
    },
  });
}

export function translate(
  key: TxKeyPath,
  defaultValueOrParams?: string | TranslationParams,
  params?: TranslationParams,
): string {
  if (typeof defaultValueOrParams === "string") {
    return String(
      i18nT(key, {
        defaultValue: defaultValueOrParams,
        ...(params ?? {}),
      }),
    );
  }

  return String(
    i18nT(key, {
      ...(defaultValueOrParams ?? {}),
    }),
  );
}

const BUILTIN_MODEL_IDS = new Set([
  "smollm2-135m-instruct",
  "smollm2-360m-instruct",
  "qwen2.5-0.5b-instruct",
  "tinyllama-1.1b-chat",
  "phi-3-mini",
  "qwen2.5-3b-instruct",
  "llama-3.2-3b-instruct",
  "llama-3-8b",
]);

const BUILTIN_PROMPT_IDS = new Set([
  "summarize",
  "code_review",
  "translate",
  "grammar",
]);

const BUILTIN_PROMPT_CATEGORIES = new Set([
  "Writing",
  "Coding",
  "Utility",
  "Custom",
  "General",
]);

const BUILTIN_PERSONALITY_IDS = new Set(["1", "2", "3", "4", "5"]);

export function getLocalizedModelDescription(
  modelId: string,
  fallback: string,
): string {
  if (BUILTIN_MODEL_IDS.has(modelId)) {
    return translate(`models.descriptions.${modelId}` as TxKeyPath, fallback);
  }
  return fallback;
}

export function getLocalizedPromptCategory(category: string): string {
  if (BUILTIN_PROMPT_CATEGORIES.has(category)) {
    return translate(`prompts.categories.${category}` as TxKeyPath, category);
  }
  return category;
}

export function getLocalizedPrompt<
  T extends { id: string; title: string; category: string; prompt: string },
>(item: T): { title: string; category: string; prompt: string } {
  if (BUILTIN_PROMPT_IDS.has(item.id)) {
    return {
      title: translate(
        `prompts.items.${item.id}.title` as TxKeyPath,
        item.title,
      ),
      category: translate(
        `prompts.items.${item.id}.category` as TxKeyPath,
        item.category,
      ),
      prompt: translate(
        `prompts.items.${item.id}.prompt` as TxKeyPath,
        item.prompt,
      ),
    };
  }
  return {
    title: item.title,
    category: getLocalizedPromptCategory(item.category),
    prompt: item.prompt,
  };
}

export function getLocalizedPersonality<
  T extends { id: string; title: string; prompt: string },
>(profile: T): { title: string; prompt: string } {
  if (BUILTIN_PERSONALITY_IDS.has(profile.id)) {
    return {
      title: translate(
        `personalization.presets.${profile.id}.title` as TxKeyPath,
        profile.title,
      ),
      prompt: translate(
        `personalization.presets.${profile.id}.prompt` as TxKeyPath,
        profile.prompt,
      ),
    };
  }
  return {
    title: profile.title,
    prompt: profile.prompt,
  };
}

export default i18n;
