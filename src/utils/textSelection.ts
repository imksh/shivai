import { useEffect, useState } from "react";

type SelectionClearListener = () => void;

const listeners = new Set<SelectionClearListener>();

/**
 * Dismisses any active native text selection across mounted chat bubbles by
 * cycling `selectable` off for a single animation frame and restoring it.
 */
export function clearChatTextSelection() {
  listeners.forEach((listener) => listener());
}

/**
 * Subscribes a chat message component to `clearChatTextSelection()` broadcasts.
 */
export function useClearableSelectable(): boolean {
  const [selectable, setSelectable] = useState(true);

  useEffect(() => {
    let rafId: number | null = null;

    const handleClear = () => {
      setSelectable(false);
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = null;
        setSelectable(true);
      });
    };

    listeners.add(handleClear);
    return () => {
      listeners.delete(handleClear);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, []);

  return selectable;
}
