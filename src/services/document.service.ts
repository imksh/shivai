import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import { extractText as extractPdfText } from 'unpdf';
import * as base64 from 'base64-js';
import TextRecognition from '@react-native-ml-kit/text-recognition';

class DocumentService {
  /**
   * Opens the device file picker to select a document or image
   */
  async pickDocument() {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'text/plain', 'text/markdown', 'image/*'],
        copyToCacheDirectory: true,
      });

      if (!result.canceled && result.assets.length > 0) {
        return result.assets[0];
      }
      return null;
    } catch (error) {
      console.error('Error picking document:', error);
      throw error;
    }
  }

  /**
   * Reads text from a local file, PDF, or image via OCR.
   */
  async extractText(fileUri: string, mimeType?: string): Promise<string> {
    try {
      if (mimeType?.startsWith('image/')) {
        const result = await TextRecognition.recognize(fileUri);
        if (!result.text || result.text.trim().length === 0) {
          return "[System Note: The user attached an image, but no readable text was found in it. As a text-only AI, you cannot see visual objects or scenes in images, only the text extracted via OCR.]";
        }
        return result.text;
      }

      if (mimeType === 'application/pdf') {
        const base64Data = await FileSystem.readAsStringAsync(fileUri, {
          encoding: FileSystem.EncodingType.Base64,
        });
        const uint8Array = base64.toByteArray(base64Data);
        
        const { text } = await extractPdfText(uint8Array);
        return Array.isArray(text) ? text.join('\n') : text;
      }

      // Read plain text / markdown
      const text = await FileSystem.readAsStringAsync(fileUri);
      return text;
    } catch (error) {
      console.error('Error extracting text:', error);
      throw error;
    }
  }

  /**
   * Naive keyword-based search for RAG implementation
   */
  searchDocuments(query: string, documents: any[], topK: number = 2): string {
    if (!documents || documents.length === 0) return "";
    
    const keywords = query.toLowerCase().split(' ').filter(w => w.length > 3);
    if (keywords.length === 0) return "";

    let allChunks: { doc: string, score: number, text: string }[] = [];

    // Naive chunking and scoring
    documents.forEach(doc => {
      if (!doc.content) return;
      const paragraphs = doc.content.split('\n\n');
      
      paragraphs.forEach(para => {
        if (para.length < 20) return;
        const lowerPara = para.toLowerCase();
        let score = 0;
        keywords.forEach(kw => {
          if (lowerPara.includes(kw)) score++;
        });

        if (score > 0) {
          allChunks.push({ doc: doc.name, score, text: para.trim() });
        }
      });
    });

    allChunks.sort((a, b) => b.score - a.score);
    const topChunks = allChunks.slice(0, topK);

    if (topChunks.length === 0) return "";

    let contextString = "Context from local documents:\n";
    topChunks.forEach(chunk => {
      contextString += `--- From ${chunk.doc} ---\n${chunk.text}\n\n`;
    });

    return contextString;
  }
}

export const documentService = new DocumentService();
