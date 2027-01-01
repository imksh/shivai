import { create } from "zustand";

/**
 * Lightweight, NON-PERSISTED store for live token streaming.
 *
 * During generation, every token goes here (pure in-memory, zero I/O).
 * When generation completes, the caller flushes the final content
 * to the persisted useChatStore exactly once.
 *
 * This eliminates ~99% of AsyncStorage writes that previously happened
 * on every single token, which was the primary bottleneck on Android.
 */
interface StreamingState {
  /** The accumulated content of the currently streaming message. */
  streamingContent: string;
  /** Whether generation is actively running. */
  isStreaming: boolean;
  /** The session ID that is currently streaming. */
  streamingSessionId: string | null;

  /** Append a new batch of tokens to the streaming buffer. */
  appendTokens: (tokens: string) => void;
  /** Reset streaming state (call before starting a new generation). */
  startStreaming: (sessionId: string) => void;
  /** Mark streaming as done without clearing content. */
  stopStreaming: () => void;
  /** Clear all streaming state. */
  reset: () => void;
}

export const useStreamingStore = create<StreamingState>()((set, get) => ({
  streamingContent: "",
  isStreaming: false,
  streamingSessionId: null,

  appendTokens: (tokens) =>
    set((state) => ({ streamingContent: state.streamingContent + tokens })),

  startStreaming: (sessionId) =>
    set({
      streamingContent: "",
      isStreaming: true,
      streamingSessionId: sessionId,
    }),

  stopStreaming: () => set({ isStreaming: false, streamingSessionId: null }),

  reset: () =>
    set({ streamingContent: "", isStreaming: false, streamingSessionId: null }),
}));
