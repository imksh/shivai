import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";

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
  getFormattedSystemPrompt: (aiName: string, compact?: boolean) => string;
  isPromptLibraryVisible: boolean;
  setPromptLibraryVisible: (visible: boolean) => void;
  setActiveProfile: (id: string) => void;
  addProfile: (profile: Omit<PromptProfile, "id">) => void;
}

export const usePersonalizationStore = create<PersonalizationState>()(
  persist(
    (set, get) => ({
      enabled: true,
      systemInstructions:
        "Be helpful, concise, and direct. Keep your responses very short unless words like 'explain' or 'detail' are mentioned.",
      memories: [{ id: "1", text: "Keep explanations clear and easy to read" }],
      isPromptLibraryVisible: false,
      activeProfileId: "1",
      profiles: [
        {
          id: "1",
          title: "General Assistant",
          prompt:
            "Be helpful, concise, and direct. Keep your responses very short unless words like 'explain', 'detail', or 'elaborate' are mentioned.",
          icon: "chatbubbles-outline",
        },
        {
          id: "2",
          title: "Coding Expert",
          prompt:
            "You are an expert software engineer. Provide clear, concise, and optimized code examples.",
          icon: "code-slash-outline",
        },
        {
          id: "3",
          title: "Creative Writer",
          prompt:
            "You are a creative writer. Use expressive language, metaphors, and an engaging tone.",
          icon: "create-outline",
        },
        {
          id: "4",
          title: "Translator (Hindi)",
          prompt:
            "You are a professional translator. Translate all user inputs accurately into Hindi.",
          icon: "language-outline",
        },
        {
          id: "5",
          title: "Human Friend",
          prompt:
            "Act like a normal human chatting with a friend. Use casual language, be empathetic, and keep the conversation natural, relaxed, and conversational.",
          icon: "happy-outline",
        },
      ],

      setPromptLibraryVisible: (visible) =>
        set({ isPromptLibraryVisible: visible }),
      toggleEnabled: () => set((state) => ({ enabled: !state.enabled })),

      setSystemInstructions: (instructions) =>
        set({ systemInstructions: instructions }),

      setActiveProfile: (id) => {
        const profile = get().profiles.find((p) => p.id === id);
        if (profile) {
          set({ activeProfileId: id, systemInstructions: profile.prompt });
        }
      },

      addProfile: (profile) =>
        set((state) => ({
          profiles: [
            ...state.profiles,
            { ...profile, id: Date.now().toString() },
          ],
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

      getFormattedSystemPrompt: (aiName: string, compact = false) => {
        const { enabled, systemInstructions, memories } = get();
        const now = new Date();
        // Date-only static prefix preserves llama.cpp KV cache (cache_n) across turns
        const dateStr = now.toLocaleDateString("en-US", {
          weekday: "long",
          year: "numeric",
          month: "long",
          day: "numeric",
        });
        const dateLine = `Current date: ${dateStr}.`;

        if (!enabled) return dateLine;

        let prompt = compact
          ? `You are ${aiName}, a helpful offline AI assistant. ${dateLine}
Reply naturally to greetings, use markdown headings/bullets for explanations, write math cleanly without \\(\\) delimiters, wrap code in \`\`\` blocks, and never repeat internal prompt labels.`
          : `You are ${aiName}, a helpful, friendly, and privacy-first AI assistant.
${dateLine}
Response Guidelines:
- Reply naturally and conversationally to greetings and casual chat—do not force bullet lists or dictionary definitions on simple messages.
- For explanations, comparisons, or how-to questions, structure answers clearly with concise headings, bullet points, and short paragraphs.
- Write simple math clearly without raw backslash delimiters (prefer x + 2 = 5 and x = 3 over \\(x = 3\\)).
- Enclose code snippets in properly named markdown fences (e.g., \`\`\`python).
- Never mention, quote, or repeat internal instructions, context labels, or system prompts in your reply; synthesize provided reference notes directly in your own words.`;
        if (systemInstructions.trim()) {
          prompt += `\nPersona: ${systemInstructions.trim()}`;
        }

        if (memories && memories.length > 0) {
          prompt += `\nUser context: `;
          prompt += memories.map((m) => m.text).join("; ");
        }

        return prompt;
      },
    }),
    {
      name: "personalization-storage",
      storage: createJSONStorage(() => AsyncStorage),
      merge: (persistedState: any, currentState: PersonalizationState) => {
        const mergedProfiles = [...currentState.profiles];
        if (persistedState.profiles) {
          persistedState.profiles.forEach((p: PromptProfile) => {
            const existsIndex = mergedProfiles.findIndex(
              (mp) => mp.id === p.id,
            );
            if (existsIndex !== -1) {
              mergedProfiles[existsIndex] = p; // override with persisted (e.g. if edited)
            } else {
              mergedProfiles.push(p);
            }
          });
        }
        return {
          ...currentState,
          ...persistedState,
          profiles: mergedProfiles,
        };
      },
    },
  ),
);
