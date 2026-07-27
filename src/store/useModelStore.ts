import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface Model {
  id: string;
  name: string;
  filename: string;
  size: number;
  downloadedAt: string;
  isActive: boolean;
}

interface ModelState {
  models: Model[];
  activeModelId: string | null;
  isModelLoaded: boolean;
  setIsModelLoaded: (loaded: boolean) => void;
  setModels: (models: Model[]) => void;
  setActiveModel: (id: string) => void;
  addModel: (model: Model) => void;
  clearAllModels: () => void;
}

export const useModelStore = create<ModelState>()(
  persist(
    (set) => ({
      models: [],
      activeModelId: null,
      isModelLoaded: false,
      setIsModelLoaded: (loaded) => set({ isModelLoaded: loaded }),
      setModels: (models) => set({ models }),
      addModel: (model) => set((state) => ({ models: [...state.models, model] })),
      clearAllModels: () => set({ models: [], activeModelId: null }),
      setActiveModel: (id) => set((state) => {
        // In a real app we'd also update the DB here or via an effect
        return { activeModelId: id };
      }),
    }),
    {
      name: 'model-storage',
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
