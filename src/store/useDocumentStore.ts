import { create } from "zustand";

export interface Document {
  id: string;
  name: string;
  type: string;
  path: string;
  createdAt: string;
  content: string; // The extracted text
}

interface DocumentState {
  documents: Document[];
  addDocument: (doc: Document) => void;
  removeDocument: (id: string) => void;
  clearAllDocuments: () => void;
}

export const useDocumentStore = create<DocumentState>((set) => ({
  documents: [],
  addDocument: (doc) =>
    set((state) => ({ documents: [...state.documents, doc] })),
  removeDocument: (id) =>
    set((state) => ({ documents: state.documents.filter((d) => d.id !== id) })),
  clearAllDocuments: () => set({ documents: [] }),
}));
