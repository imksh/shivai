import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";

export type CloudAiProvider = "groq" | "openai" | "gemini";
export type AiEngineMode = "local" | "cloud";

export function maskApiKey(apiKey?: string | null): string {
  const trimmed = apiKey?.trim();
  if (!trimmed) return "";
  if (trimmed.length <= 8) return "••••";
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

export interface StoredProviderModel {
  id: string;
  label: string;
}

interface CloudAiState {
  mode: AiEngineMode;
  activeProvider: CloudAiProvider;
  apiKeys: Partial<Record<CloudAiProvider, string>>;
  selectedModels: Partial<Record<CloudAiProvider, string>>;
  availableModels: Partial<Record<CloudAiProvider, StoredProviderModel[]>>;
  setMode: (mode: AiEngineMode) => void;
  setActiveProvider: (provider: CloudAiProvider) => void;
  setApiKey: (provider: CloudAiProvider, apiKey: string) => void;
  removeApiKey: (provider: CloudAiProvider) => void;
  setSelectedModel: (provider: CloudAiProvider, model: string) => void;
  setAvailableModels: (
    provider: CloudAiProvider,
    models: StoredProviderModel[],
  ) => void;
  clearAllCloudConfig: () => void;
}

export const useCloudAiStore = create<CloudAiState>()(
  persist(
    (set) => ({
      mode: "local",
      activeProvider: "groq",
      apiKeys: {},
      selectedModels: {
        groq: "openai/gpt-oss-120b",
        openai: "gpt-4o-mini",
        gemini: "gemini-2.0-flash",
      },
      availableModels: {},
      setMode: (mode) => set({ mode }),
      setActiveProvider: (activeProvider) => set({ activeProvider }),
      setApiKey: (provider, apiKey) =>
        set((state) => ({
          apiKeys: {
            ...state.apiKeys,
            [provider]: apiKey.trim(),
          },
        })),
      removeApiKey: (provider) =>
        set((state) => {
          const nextKeys = { ...state.apiKeys };
          delete nextKeys[provider];
          const shouldFallbackToLocal =
            state.activeProvider === provider && !nextKeys[provider];
          return {
            apiKeys: nextKeys,
            mode: shouldFallbackToLocal ? "local" : state.mode,
          };
        }),
      setSelectedModel: (provider, model) =>
        set((state) => ({
          selectedModels: {
            ...state.selectedModels,
            [provider]: model.trim(),
          },
        })),
      setAvailableModels: (provider, models) =>
        set((state) => ({
          availableModels: {
            ...state.availableModels,
            [provider]: models,
          },
        })),
      clearAllCloudConfig: () =>
        set({
          mode: "local",
          activeProvider: "groq",
          apiKeys: {},
          availableModels: {},
        }),
    }),
    {
      name: "cloud-ai-storage",
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
