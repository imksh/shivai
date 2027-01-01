import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system";
import { extractText as extractPdfText } from "unpdf";
import * as base64 from "base64-js";
import TextRecognition, {
  TextRecognitionScript,
} from "@react-native-ml-kit/text-recognition";
import { appLog } from "../store/useLogStore";

const DEVANAGARI_CHAR_REGEX = /[\u0900-\u097F]/;

const RAG_STOPWORDS = new Set([
  "the",
  "and",
  "for",
  "are",
  "but",
  "not",
  "you",
  "all",
  "any",
  "can",
  "had",
  "her",
  "was",
  "one",
  "our",
  "out",
  "day",
  "get",
  "has",
  "him",
  "his",
  "how",
  "its",
  "may",
  "new",
  "now",
  "old",
  "see",
  "two",
  "way",
  "who",
  "boy",
  "did",
  "she",
  "use",
  "what",
  "when",
  "where",
  "which",
  "why",
  "will",
  "with",
  "from",
  "have",
  "this",
  "that",
  "they",
  "them",
  "then",
  "than",
  "there",
  "their",
  "these",
  "those",
  "been",
  "being",
  "were",
  "would",
  "could",
  "should",
  "about",
  "into",
  "your",
  "just",
  "like",
  "more",
  "very",
  "much",
  "some",
  "also",
  "please",
  "tell",
  "explain",
  "give",
  "make",
  "help",
  "hello",
  "hey",
  "hii",
  "greeting",
  "thanks",
  "thank",
  "okay",
  "good",
  "morning",
  "evening",
  "night",
  "hai",
  "hain",
  "kya",
  "kaise",
  "tum",
  "aap",
  "hum",
  "aur",
  "nahi",
  "haan",
]);

class DocumentService {
  /**
   * Opens the device file picker to select a document or image
   */
  async pickDocument() {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["application/pdf", "text/plain", "text/markdown", "image/*"],
        copyToCacheDirectory: true,
      });

      if (!result.canceled && result.assets.length > 0) {
        return result.assets[0];
      }
      return null;
    } catch (error) {
      console.error("Error picking document:", error);
      throw error;
    }
  }

  /**
   * Reads text from a local file, PDF, or image via multi-script OCR (Devanagari + Latin).
   */
  async extractText(fileUri: string, mimeType?: string): Promise<string> {
    try {
      if (mimeType?.startsWith("image/")) {
        const [latinRes, devanagariRes] = await Promise.allSettled([
          TextRecognition.recognize(fileUri, TextRecognitionScript.LATIN),
          TextRecognition.recognize(fileUri, TextRecognitionScript.DEVANAGARI),
        ]);

        const latinText =
          latinRes.status === "fulfilled"
            ? latinRes.value?.text?.trim() || ""
            : "";
        const devanagariText =
          devanagariRes.status === "fulfilled"
            ? devanagariRes.value?.text?.trim() || ""
            : "";

        let bestText = latinText;
        let usedScript = "Latin";

        // ML Kit's Devanagari model handles both Devanagari (Hindi) and Latin text
        if (
          devanagariText &&
          (DEVANAGARI_CHAR_REGEX.test(devanagariText) ||
            devanagariText.length > latinText.length)
        ) {
          bestText = devanagariText;
          usedScript = "Devanagari";
        }

        appLog.info("OCR", `Extracted image text (${usedScript})`, {
          chars: bestText.length,
          latinChars: latinText.length,
          devanagariChars: devanagariText.length,
          preview: bestText.slice(0, 120),
        });

        if (!bestText) {
          return "[System Note: The user attached an image, but no readable text was found in it. As a text-only AI, you cannot see visual objects or scenes in images, only the text extracted via OCR.]";
        }
        return bestText;
      }

      if (mimeType === "application/pdf") {
        const base64Data = await FileSystem.readAsStringAsync(fileUri, {
          encoding: FileSystem.EncodingType.Base64,
        });
        const uint8Array = base64.toByteArray(base64Data);

        const { text } = await extractPdfText(uint8Array);
        return Array.isArray(text) ? text.join("\n") : text;
      }

      // Read plain text / markdown
      const text = await FileSystem.readAsStringAsync(fileUri);
      return text;
    } catch (error) {
      appLog.error("OCR", "Failed to extract text from attachment", error);
      console.error("Error extracting text:", error);
      throw error;
    }
  }

  /**
   * Keyword-based search for local RAG documents with stopword filtering
   * and minimum relevance gating so casual chat is not polluted by noise.
   */
  searchDocuments(
    query: string,
    documents: any[],
    topK: number = 2,
    maxChars: number = 1200,
  ): string {
    if (!documents || documents.length === 0) return "";

    const keywords = [
      ...new Set(
        query
          .toLowerCase()
          .replace(/[^\p{L}\p{N}\s]/gu, " ")
          .split(/\s+/)
          .filter((w) => w.length >= 3 && !RAG_STOPWORDS.has(w)),
      ),
    ];
    if (keywords.length === 0) return "";

    const minMatchesRequired =
      keywords.length >= 2 ? 2 : keywords[0].length >= 4 ? 1 : 2;

    const allChunks: { doc: string; score: number; text: string }[] = [];

    documents.forEach((doc) => {
      if (!doc.content) return;
      const paragraphs = doc.content.split(/\n{2,}/);

      paragraphs.forEach((para: string) => {
        const trimmedPara = para.trim();
        if (trimmedPara.length < 20) return;
        const lowerPara = trimmedPara.toLowerCase();
        let matchedCount = 0;
        keywords.forEach((kw) => {
          if (lowerPara.includes(kw)) matchedCount++;
        });

        if (matchedCount >= minMatchesRequired) {
          allChunks.push({
            doc: doc.name,
            score: matchedCount / keywords.length,
            text: trimmedPara,
          });
        }
      });
    });

    allChunks.sort((a, b) => b.score - a.score);
    const topChunks = allChunks.slice(0, topK);

    if (topChunks.length === 0) return "";

    let contextString = "Context from local documents:\n";
    for (const chunk of topChunks) {
      const nextBlock = `--- From ${chunk.doc} ---\n${chunk.text}\n\n`;
      if (contextString.length + nextBlock.length > maxChars) {
        const remaining = maxChars - contextString.length;
        if (remaining > 80) {
          contextString += `${nextBlock.slice(0, remaining)}...`;
        }
        break;
      }
      contextString += nextBlock;
    }

    return contextString.trim();
  }
}

export const documentService = new DocumentService();
