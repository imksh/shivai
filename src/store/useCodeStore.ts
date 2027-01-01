import { create } from "zustand";
import * as FileSystem from "expo-file-system/legacy";
import { toast } from "../utils/toast";

export interface CodeFile {
  id: string;
  name: string;
  content: string;
}

interface CodeState {
  files: CodeFile[];
  activeFileId: string | null;
  terminalLogs: string[];
  isInitialized: boolean;

  initializeWorkspace: () => Promise<void>;
  setActiveFile: (id: string | null) => void;
  createFile: (name: string, content?: string) => Promise<void>;
  updateFileContent: (id: string, content: string) => Promise<void>;
  renameFile: (id: string, newName: string) => Promise<void>;
  deleteFile: (id: string) => Promise<void>;

  addTerminalLog: (log: string) => void;
  clearTerminalLogs: () => void;

  formatTrigger: number;
  triggerFormat: () => void;

  isClearConfirmationOpen: boolean;
  setClearConfirmationOpen: (open: boolean) => void;

  refreshPreviewTrigger: number;
  triggerPreviewRefresh: () => void;

  terminalRunTrigger: number;
  triggerTerminalRun: () => void;
}

const getWorkspaceDir = () => {
  return `${FileSystem.documentDirectory || "file:///"}workspace/`;
};

export const useCodeStore = create<CodeState>()((set, get) => ({
  files: [],
  activeFileId: null,
  terminalLogs: [],
  isInitialized: false,
  formatTrigger: 0,
  isClearConfirmationOpen: false,
  refreshPreviewTrigger: 0,
  terminalRunTrigger: 0,

  setClearConfirmationOpen: (open) => set({ isClearConfirmationOpen: open }),
  triggerFormat: () => set((state) => ({ formatTrigger: state.formatTrigger + 1 })),
  triggerPreviewRefresh: () => set((state) => ({ refreshPreviewTrigger: state.refreshPreviewTrigger + 1 })),
  triggerTerminalRun: () => set((state) => ({ terminalRunTrigger: state.terminalRunTrigger + 1 })),

  initializeWorkspace: async () => {
    try {
      const workspaceDir = getWorkspaceDir();
      const dirInfo = await FileSystem.getInfoAsync(workspaceDir);
      if (!dirInfo.exists) {
        await FileSystem.makeDirectoryAsync(workspaceDir, {
          intermediates: true,
        });

        // Create a default file
        const defaultFile: CodeFile = {
          id: Date.now().toString(),
          name: "App.js",
          content:
            "export default function App() {\n  return <h1>Hello from ShivAi</h1>;\n}",
        };
        await FileSystem.writeAsStringAsync(
          `${workspaceDir}${defaultFile.name}`,
          defaultFile.content,
        );

        set({
          files: [defaultFile],
          activeFileId: defaultFile.id,
          isInitialized: true,
        });
      } else {
        const fileNames = await FileSystem.readDirectoryAsync(workspaceDir);
        const files: CodeFile[] = [];

        for (const name of fileNames) {
          const path = `${workspaceDir}${name}`;
          const info = await FileSystem.getInfoAsync(path);
          if (info.isDirectory) continue; // Skip .git and other directories

          const content = await FileSystem.readAsStringAsync(path);
          files.push({ id: name, name, content }); // using name as id for simplicity since we can't store id metadata without sqlite
        }

        set({
          files,
          activeFileId: files.length > 0 ? files[0].id : null,
          isInitialized: true,
        });
      }
    } catch (e: any) {
      console.error("Failed to initialize workspace:", e);
      toast.error("Workspace initialization failed");
    }
  },

  setActiveFile: (id) => set({ activeFileId: id }),

  createFile: async (name, content = "") => {
    try {
      const workspaceDir = getWorkspaceDir();
      const path = `${workspaceDir}${name}`;
      const info = await FileSystem.getInfoAsync(path);
      if (info.exists) {
        toast.error("File already exists");
        return;
      }
      await FileSystem.writeAsStringAsync(path, content);

      const newFile: CodeFile = { id: name, name, content };
      set((state) => ({
        files: [...state.files, newFile],
        activeFileId: name,
      }));
    } catch {
      toast.error("Failed to create file");
    }
  },

  updateFileContent: async (id, content) => {
    const file = get().files.find((f) => f.id === id);
    if (!file) return;

    // Optimistic update
    set((state) => ({
      files: state.files.map((f) => (f.id === id ? { ...f, content } : f)),
    }));

    try {
      const workspaceDir = getWorkspaceDir();
      await FileSystem.writeAsStringAsync(
        `${workspaceDir}${file.name}`,
        content,
      );
    } catch {
      toast.error("Failed to save file");
    }
  },

  renameFile: async (id, newName) => {
    const file = get().files.find((f) => f.id === id);
    if (!file || file.name === newName) return;

    try {
      const workspaceDir = getWorkspaceDir();
      const oldPath = `${workspaceDir}${file.name}`;
      const newPath = `${workspaceDir}${newName}`;

      const newPathInfo = await FileSystem.getInfoAsync(newPath);
      if (newPathInfo.exists) {
        toast.error("File with this name already exists");
        return;
      }

      await FileSystem.moveAsync({ from: oldPath, to: newPath });

      set((state) => {
        const newFiles = state.files.map((f) =>
          f.id === id ? { ...f, id: newName, name: newName } : f,
        );
        return {
          files: newFiles,
          activeFileId:
            state.activeFileId === id ? newName : state.activeFileId,
        };
      });
    } catch {
      toast.error("Failed to rename file");
    }
  },

  deleteFile: async (id) => {
    const file = get().files.find((f) => f.id === id);
    if (!file) return;

    try {
      const workspaceDir = getWorkspaceDir();
      await FileSystem.deleteAsync(`${workspaceDir}${file.name}`, {
        idempotent: true,
      });

      set((state) => {
        const newFiles = state.files.filter((f) => f.id !== id);
        return {
          files: newFiles,
          activeFileId:
            state.activeFileId === id
              ? newFiles.length > 0
                ? newFiles[0].id
                : null
              : state.activeFileId,
        };
      });
    } catch {
      toast.error("Failed to delete file");
    }
  },

  addTerminalLog: (log) =>
    set((state) => ({ terminalLogs: [...state.terminalLogs, log] })),
  clearTerminalLogs: () => set({ terminalLogs: [] }),
}));
