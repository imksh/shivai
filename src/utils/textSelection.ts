import { useEffect, useState } from "react";
import { formatLatexToReadable } from "./mathFormat";

/**
 * Linear O(n) parser for `[label](url)` starting at `bracketIdx`, supporting
 * balanced parentheses inside URLs without regex backtracking.
 */
export function parseMarkdownLinkAt(
  text: string,
  bracketIdx: number,
): { label: string; url: string; endIndex: number } | null {
  if (text[bracketIdx] !== "[") return null;
  const closeBracket = text.indexOf("]", bracketIdx + 1);
  if (closeBracket <= bracketIdx + 1) return null;
  const label = text.slice(bracketIdx + 1, closeBracket);
  if (label.includes("\n") || label.includes("[")) return null;
  if (text[closeBracket + 1] !== "(") return null;

  let depth = 1;
  let i = closeBracket + 2;
  while (i < text.length) {
    const ch = text[i];
    if (ch === "\n" || ch === " " || ch === "\t") return null;
    if (ch === "(") {
      depth++;
    } else if (ch === ")") {
      depth--;
      if (depth === 0) {
        const url = text.slice(closeBracket + 2, i);
        if (!url) return null;
        return { label, url, endIndex: i + 1 };
      }
    }
    i++;
  }
  return null;
}

function stripMarkdownLinks(text: string): string {
  let out = "";
  let i = 0;
  while (i < text.length) {
    if (text[i] === "[") {
      const link = parseMarkdownLinkAt(text, i);
      if (link) {
        out += link.label;
        i = link.endIndex;
        continue;
      }
    }
    out += text[i];
    i++;
  }
  return out;
}

/**
 * Converts Markdown chat content into clean visible plain text matching what is
 * rendered on screen (no `**`, `#`, code fence markers, or raw `[label](url)` URLs).
 */
export function extractVisibleText(markdown: string): string {
  if (!markdown) return "";

  const withoutLinks = stripMarkdownLinks(markdown.replace(/\r\n/g, "\n"));

  return withoutLinks
    .replace(/```[^\n]*\n([\s\S]*?)```/g, "$1")
    .replace(/```[^\n]*\n?([\s\S]*)$/g, "$1")
    .replace(/`([^`\n]+)`/g, "$1")
    .replace(/\s*[-—]?\s*\[[^\]]*\]\([^)]*$/g, "")
    .replace(
      /\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$\$([\s\S]+?)\$\$|\$([^$\n]+)\$/g,
      (_, a, b, c, d) => formatLatexToReadable(a || b || c || d),
    )
    .replace(/^\s*#{1,6}\s+/gm, "")
    .replace(/^\s*>\s?/gm, "")
    .replace(/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/gm, "")
    .replace(/\*\*([^*\n]+)\*\*|__([^_\n]+)__|\*([^*\n]+)\*/g, "$1$2$3")
    .replace(/^(\s*)[-*+]\s+/gm, "$1• ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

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
