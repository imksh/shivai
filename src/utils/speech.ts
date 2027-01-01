export const DEFAULT_MAX_SPEECH_CHARS = 3900;

/**
 * Strips Markdown formatting, code fences, and inline syntax so TTS speaks
 * clean, natural text instead of reading punctuation or raw URLs aloud.
 */
export function formatForSpeech(
  raw: string,
  maxLength: number = DEFAULT_MAX_SPEECH_CHARS,
): string {
  const cleaned = raw
    .replace(/```[\s\S]*?```/g, " code snippet ")
    .replace(/```[\s\S]*$/g, " ")
    .replace(/`([^`\n]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\*\*([^*\n]+)\*\*|__([^_\n]+)__|\*([^*\n]+)\*/g, "$1$2$3")
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/-{3,}\s*$/g, "")
    .replace(/\n{2,}/g, ". ")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) return "";
  return cleaned.length > maxLength
    ? cleaned.slice(0, maxLength).trim()
    : cleaned;
}

export interface IncrementalSpeechResult {
  chunks: string[];
  nextCursor: number;
}

/**
 * Extracts speakable sentences incrementally from a growing Markdown stream.
 * Advances `nextCursor` only across complete sentence boundaries (or paragraph breaks)
 * outside unclosed code fences until `flushAll` is true.
 */
export function extractSpeakableSentences(
  rawText: string,
  cursor: number,
  flushAll: boolean,
  maxLength: number = DEFAULT_MAX_SPEECH_CHARS,
): IncrementalSpeechResult {
  if (cursor >= rawText.length) {
    return { chunks: [], nextCursor: cursor };
  }

  const remaining = rawText.slice(cursor);

  if (flushAll) {
    const formatted = formatForSpeech(remaining, maxLength);
    return {
      chunks: formatted ? [formatted] : [],
      nextCursor: rawText.length,
    };
  }

  // Defer splitting if the remaining stream currently sits inside an unclosed ``` code fence
  const fenceMatches = remaining.match(/```/g);
  if (fenceMatches && fenceMatches.length % 2 === 1) {
    return { chunks: [], nextCursor: cursor };
  }

  const chunks: string[] = [];
  let localStart = 0;
  const boundaryRegex = /(?:[.!?।](?=\s)|\n{2,})/g;
  let match: RegExpExecArray | null;

  while ((match = boundaryRegex.exec(remaining)) !== null) {
    const splitEnd = match.index + match[0].length;
    const rawSegment = remaining.slice(localStart, splitEnd);
    const formatted = formatForSpeech(rawSegment, maxLength);

    if (
      formatted.length >= 20 ||
      (match[0].includes("\n") && formatted.length >= 8)
    ) {
      chunks.push(formatted);
      localStart = splitEnd;
    }
  }

  return {
    chunks,
    nextCursor: cursor + localStart,
  };
}
