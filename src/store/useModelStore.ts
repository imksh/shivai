import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { type ModelEngine } from "../config/models";

export interface Model {
  id: string;
  name: string;
  filename: string;
  size: number;
  downloadedAt: string;
  isActive: boolean;
  engine?: ModelEngine;
}

export type LocalAiPerformanceMode = "fast" | "balanced" | "quality";

export type ModelLoadErrorType = "memory" | "other";

export interface CustomAvailableModel {
  id: string;
  name: string;
  size: string;
  description: string;
  url: string;
  engine?: ModelEngine;
}

interface ModelState {
  models: Model[];
  customAvailableModels: CustomAvailableModel[];
  activeModelId: string | null;
  isModelLoaded: boolean;
  isModelLoading: boolean;
  modelLoadError: string | null;
  modelLoadErrorType: ModelLoadErrorType | null;
  performanceMode: LocalAiPerformanceMode;
  setIsModelLoaded: (loaded: boolean) => void;
  setIsModelLoading: (loading: boolean) => void;
  setModelLoadError: (
    error: string | null,
    type?: ModelLoadErrorType | null,
  ) => void;
  clearModelLoadError: () => void;
  setModels: (models: Model[]) => void;
  setActiveModel: (id: string) => void;
  setPerformanceMode: (mode: LocalAiPerformanceMode) => void;
  addModel: (model: Model) => void;
  removeModel: (id: string) => void;
  addCustomAvailableModel: (model: CustomAvailableModel) => void;
  removeCustomAvailableModel: (id: string) => void;
  clearAllModels: () => void;
}

export const useModelStore = create<ModelState>()(
  persist(
    (set) => ({
      models: [],
      customAvailableModels: [],
      activeModelId: null,
      isModelLoaded: false,
      isModelLoading: false,
      modelLoadError: null,
      modelLoadErrorType: null,
      performanceMode: "balanced",
      setIsModelLoaded: (loaded) => set({ isModelLoaded: loaded }),
      setIsModelLoading: (loading) => set({ isModelLoading: loading }),
      setModelLoadError: (error, type = "other") =>
        set({
          modelLoadError: error,
          modelLoadErrorType: error ? (type ?? "other") : null,
        }),
      clearModelLoadError: () =>
        set({ modelLoadError: null, modelLoadErrorType: null }),
      setPerformanceMode: (performanceMode) => set({ performanceMode }),
      setModels: (models) => set({ models }),
      addModel: (model) =>
        set((state) => ({ models: [...state.models, model] })),
      removeModel: (id) =>
        set((state) => ({ models: state.models.filter((m) => m.id !== id) })),
      addCustomAvailableModel: (model) =>
        set((state) => ({
          customAvailableModels: [...state.customAvailableModels, model],
        })),
      removeCustomAvailableModel: (id) =>
        set((state) => ({
          customAvailableModels: state.customAvailableModels.filter(
            (m) => m.id !== id,
          ),
        })),
      clearAllModels: () => set({ models: [], activeModelId: null }),
      setActiveModel: (id) =>
        set((state) => {
          // In a real app we'd also update the DB here or via an effect
          return { activeModelId: id };
        }),
    }),
    {
      name: "model-storage",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        models: state.models,
        customAvailableModels: state.customAvailableModels,
        activeModelId: state.activeModelId,
        performanceMode: state.performanceMode,
      }),
    },
  ),
);
