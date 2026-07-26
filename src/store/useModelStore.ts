import { create } from 'zustand';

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
  setModels: (models: Model[]) => void;
  setActiveModel: (id: string) => void;
  addModel: (model: Model) => void;
}

export const useModelStore = create<ModelState>((set) => ({
  models: [],
  activeModelId: null,
  setModels: (models) => set({ models }),
  addModel: (model) => set((state) => ({ models: [...state.models, model] })),
  setActiveModel: (id) => set((state) => {
    // In a real app we'd also update the DB here or via an effect
    return { activeModelId: id };
  }),
}));
