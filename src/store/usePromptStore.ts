import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";

export interface PromptTemplate {
  id: string;
  title: string;
  category: string;
  prompt: string;
  icon?: string;
  isCustom?: boolean;
}

const DEFAULT_PROMPTS: PromptTemplate[] = [
  {
    id: "summarize",
    title: "Summarization",
    category: "Writing",
    prompt: "Please summarize the following text into 3 bullet points:\n\n",
    icon: "document-text-outline",
  },
  {
    id: "code_review",
    title: "Code Review",
    category: "Coding",
    prompt:
      "Review the following code for best practices, security issues, and performance optimizations. Provide specific suggestions:\n\n```\n\n```",
    icon: "code-slash-outline",
  },
  {
    id: "translate",
    title: "Translation",
    category: "Utility",
    prompt:
      "Translate the following text to Spanish while maintaining the original tone:\n\n",
    icon: "language-outline",
  },
  {
    id: "grammar",
    title: "Grammar Check",
    category: "Writing",
    prompt:
      "Proofread and correct the grammar of the following text. Explain the corrections made:\n\n",
    icon: "pencil-outline",
  },
];

interface PromptState {
  prompts: PromptTemplate[];
  isPromptModalVisible: boolean;
  setPromptModalVisible: (visible: boolean) => void;
  addCustomPrompt: (prompt: Omit<PromptTemplate, "id" | "isCustom">) => void;
  removePrompt: (id: string) => void;
}

export const usePromptStore = create<PromptState>()(
  persist(
    (set) => ({
      prompts: DEFAULT_PROMPTS,
      isPromptModalVisible: false,
      setPromptModalVisible: (visible) =>
        set({ isPromptModalVisible: visible }),
      addCustomPrompt: (promptData) =>
        set((state) => ({
          prompts: [
            ...state.prompts,
            {
              ...promptData,
              id: `custom_${Date.now()}`,
              isCustom: true,
              icon: "star-outline",
            },
          ],
        })),
      removePrompt: (id) =>
        set((state) => ({
          prompts: state.prompts.filter((p) => p.id !== id),
        })),
    }),
    {
      name: "prompt-storage",
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
