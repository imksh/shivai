import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface AIMemory {
  id: string;
  text: string;
}

export interface PromptProfile {
  id: string;
  title: string;
  prompt: string;
  icon: string;
}

interface PersonalizationState {
  enabled: boolean;
  systemInstructions: string;
  memories: AIMemory[];
  profiles: PromptProfile[];
  activeProfileId: string | null;
  toggleEnabled: () => void;
  setSystemInstructions: (instructions: string) => void;
  addMemory: (text: string) => void;
  removeMemory: (id: string) => void;
  getFormattedSystemPrompt: (aiName: string) => string;
  isPromptLibraryVisible: boolean;
  setPromptLibraryVisible: (visible: boolean) => void;
  setActiveProfile: (id: string) => void;
  addProfile: (profile: Omit<PromptProfile, 'id'>) => void;
}

export const usePersonalizationStore = create<PersonalizationState>()(
  persist(
    (set, get) => ({
      enabled: true,
      systemInstructions: "Be helpful, concise, and direct. Keep your responses very short unless words like 'explain' or 'detail' are mentioned.",
      memories: [
        { id: "1", text: "Keep explanations clear and easy to read" },
      ],
      isPromptLibraryVisible: false,
      activeProfileId: "1",
      profiles: [
        {
          id: "1",
          title: "General Assistant",
          prompt: "Be helpful, concise, and direct. Keep your responses very short unless words like 'explain', 'detail', or 'elaborate' are mentioned.",
          icon: "chatbubbles-outline",
        },
        {
          id: "2",
          title: "Coding Expert",
          prompt: "You are an expert software engineer. Provide clear, concise, and optimized code examples.",
          icon: "code-slash-outline",
        },
        {
          id: "3",
          title: "Creative Writer",
          prompt: "You are a creative writer. Use expressive language, metaphors, and an engaging tone.",
          icon: "create-outline",
        },
        {
          id: "4",
          title: "Translator (Hindi)",
          prompt: "You are a professional translator. Translate all user inputs accurately into Hindi.",
          icon: "language-outline",
        },
      ],

      setPromptLibraryVisible: (visible) => set({ isPromptLibraryVisible: visible }),
      toggleEnabled: () => set((state) => ({ enabled: !state.enabled })),

      setSystemInstructions: (instructions) => set({ systemInstructions: instructions }),

      setActiveProfile: (id) => {
        const profile = get().profiles.find(p => p.id === id);
        if (profile) {
          set({ activeProfileId: id, systemInstructions: profile.prompt });
        }
      },

      addProfile: (profile) => set((state) => ({
        profiles: [...state.profiles, { ...profile, id: Date.now().toString() }]
      })),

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

      getFormattedSystemPrompt: (aiName: string) => {
        const { enabled, systemInstructions } = get();
        if (!enabled) return "";

        let prompt = `You are ${aiName}, an intelligent and privacy-first on-device AI assistant.
Rules for faster responses and high quality:
- Always be direct, concise, and accurate. Avoid conversational fluff or repetitive intro/outro filler.
- Structure replies clearly using markdown bullet points, bold terms, and short paragraphs.
- For code snippets, always enclose them within properly named markdown fences (e.g., \`\`\`python).
`;
        if (systemInstructions.trim()) {
          prompt += `\nAdditional Instructions: ${systemInstructions.trim()}\n`;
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
