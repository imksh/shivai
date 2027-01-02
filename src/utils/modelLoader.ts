import { documentDirectory, getInfoAsync } from "expo-file-system/legacy";
import { AVAILABLE_MODELS, getModelFileName } from "../config/models";
import { aiService } from "../services/ai.service";
import { useCloudAiStore } from "../store/useCloudAiStore";
import { appLog } from "../store/useLogStore";
import { type ModelLoadErrorType, useModelStore } from "../store/useModelStore";

let inFlightLoad: Promise<boolean> | null = null;

export function classifyModelLoadError(error: unknown): {
  type: ModelLoadErrorType;
  message: string;
} {
  const err = error as { code?: string; message?: string };
  const message = err?.message || String(error || "Unknown model load error");
  const isMemoryError =
    err?.code === "OUT_OF_MEMORY" ||
    /out[_\s-]*of[_\s-]*memory|memory|ram|oom|refusing to load model|exceeds available/i.test(
      message,
    );
  return {
    type: isMemoryError ? "memory" : "other",
    message,
  };
}

/**
 * Loads the currently active local AI model into memory and records structured
 * loading/error state so UI banners and AppState auto-retry can react cleanly.
 */
export async function ensureActiveModelLoaded(): Promise<boolean> {
  if (inFlightLoad) {
    return inFlightLoad;
  }

  const run = async (): Promise<boolean> => {
    const cloudState = useCloudAiStore.getState();
    const hasCloudKey = Boolean(cloudState.apiKeys[cloudState.activeProvider]);
    if (cloudState.mode === "cloud" && hasCloudKey) {
      if (aiService.isLoaded) {
        await aiService.release();
      }
      const modelStore = useModelStore.getState();
      modelStore.setIsModelLoaded(false);
      modelStore.setIsModelLoading(false);
      modelStore.clearModelLoadError();
      return false;
    }

    const store = useModelStore.getState();
    const { activeModelId, performanceMode, models, customAvailableModels } =
      store;
    if (!activeModelId) {
      store.setIsModelLoaded(false);
      store.setIsModelLoading(false);
      store.clearModelLoadError();
      return false;
    }

    const downloaded = models.find((m) => m.id === activeModelId);
    const catalogDef =
      AVAILABLE_MODELS.find((m) => m.id === activeModelId) ??
      customAvailableModels.find((m) => m.id === activeModelId);
    const filename =
      downloaded?.filename ||
      getModelFileName(catalogDef ?? { id: activeModelId });
    const engine = downloaded?.engine ?? catalogDef?.engine;
    const fileUri = `${documentDirectory}${filename}`;

    store.setIsModelLoading(true);
    store.setIsModelLoaded(false);
    store.clearModelLoadError();

    try {
      const info = await getInfoAsync(fileUri);
      if (!info.exists) {
        throw new Error("Model file not found on device. Please re-download.");
      }

      await aiService.loadModel(fileUri, performanceMode, engine);
      const after = useModelStore.getState();
      after.setIsModelLoaded(true);
      after.clearModelLoadError();
      return true;
    } catch (error) {
      const classified = classifyModelLoadError(error);
      appLog.error("LocalAI", `Auto load failed: ${classified.message}`, error);
      const after = useModelStore.getState();
      after.setIsModelLoaded(false);
      after.setModelLoadError(classified.message, classified.type);
      return false;
    } finally {
      useModelStore.getState().setIsModelLoading(false);
    }
  };

  inFlightLoad = run().finally(() => {
    inFlightLoad = null;
  });
  return inFlightLoad;
}
