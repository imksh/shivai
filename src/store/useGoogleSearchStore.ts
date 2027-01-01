import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export interface GoogleSearchHistoryItem {
  query: string;
  timestamp: number;
}

export interface OpenGoogleSearchOptions {
  initialQuery?: string;
  autoSearchInitialQuery?: boolean;
  suggestedQueries?: string[];
}

const MAX_GOOGLE_SEARCH_HISTORY = 50;
const GOOGLE_SEARCH_HISTORY_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

function pruneAndDeduplicate(
  items: GoogleSearchHistoryItem[],
): GoogleSearchHistoryItem[] {
  const cutoff = Date.now() - GOOGLE_SEARCH_HISTORY_RETENTION_MS;
  const seen = new Set<string>();
  const cleaned: GoogleSearchHistoryItem[] = [];

  for (const item of items) {
    const query = (item.query || "").trim();
    if (!query || item.timestamp < cutoff) continue;
    const key = query.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push({ query, timestamp: item.timestamp });
    if (cleaned.length >= MAX_GOOGLE_SEARCH_HISTORY) break;
  }

  return cleaned;
}

interface GoogleSearchState {
  history: GoogleSearchHistoryItem[];
  isOpen: boolean;
  initialQuery: string;
  autoSearchInitialQuery: boolean;
  suggestedQueries: string[];
  openSearch: (opts?: OpenGoogleSearchOptions) => void;
  closeSearch: () => void;
  addHistoryQuery: (query: string) => void;
  clearHistory: () => void;
}

export const useGoogleSearchStore = create<GoogleSearchState>()(
  persist(
    (set, get) => ({
      history: [],
      isOpen: false,
      initialQuery: "",
      autoSearchInitialQuery: false,
      suggestedQueries: [],

      openSearch: (opts) =>
        set({
          isOpen: true,
          initialQuery: opts?.initialQuery ?? "",
          autoSearchInitialQuery: Boolean(opts?.autoSearchInitialQuery),
          suggestedQueries: opts?.suggestedQueries ?? [],
        }),

      closeSearch: () =>
        set({
          isOpen: false,
        }),

      addHistoryQuery: (rawQuery) => {
        const trimmed = rawQuery.trim();
        if (!trimmed) return;
        const next = pruneAndDeduplicate([
          { query: trimmed, timestamp: Date.now() },
          ...get().history,
        ]);
        set({ history: next });
      },

      clearHistory: () => set({ history: [] }),
    }),
    {
      name: "google-search-storage",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        history: pruneAndDeduplicate(state.history),
      }),
    },
  ),
);
