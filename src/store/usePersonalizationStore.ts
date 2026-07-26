import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface AIMemory {
  id: string;
  text: string;
}

interface PersonalizationState {
  enabled: boolean;
  systemInstructions: string;
  memories: AIMemory[];
  toggleEnabled: () => void;
  setSystemInstructions: (instructions: string) => void;
  addMemory: (text: string) => void;
  removeMemory: (id: string) => void;
  getFormattedSystemPrompt: () => string;
}

export const usePersonalizationStore = create<PersonalizationState>()(
  persist(
    (set, get) => ({
      enabled: true,
      systemInstructions: "Be helpful, concise, and direct in your responses.",
      memories: [
        { id: "1", text: "Prefers code examples in TypeScript" },
        { id: "2", text: "Keep explanations clear and easy to read" },
      ],

      toggleEnabled: () => set((state) => ({ enabled: !state.enabled })),

      setSystemInstructions: (instructions) => set({ systemInstructions: instructions }),

      addMemory: (text) =>
        set((state) => ({
          memories: [
            ...state.memories,
            { id: Date.now().toString(), text: text.trim() },
          ],
        })),

      removeMemory: (id) =>
        set((state) => ({
          memories: state.memories.filter((m) => m.id !== id),
        })),

      getFormattedSystemPrompt: () => {
        const { enabled, systemInstructions, memories } = get();
        if (!enabled) return "";

        let prompt = "";
        if (systemInstructions.trim()) {
          prompt += `[System Instructions: ${systemInstructions.trim()}]\n`;
        }

        if (memories.length > 0) {
          prompt += `[User Facts & Preferences to Remember:\n${memories
            .map((m) => `- ${m.text}`)
            .join("\n")}]\n\n`;
        }

        return prompt;
      },
    }),
    {
      name: "personalization-storage",
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
