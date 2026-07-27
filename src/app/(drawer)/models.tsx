import React, { useState } from "react";
import { View } from "react-native";
import { useColorScheme } from "nativewind";
import { Colors } from "../../constants/Colors";
import { useModelStore } from "../../store/useModelStore";
import { documentDirectory, createDownloadResumable, getInfoAsync } from "expo-file-system/legacy";
import { toast } from "../../utils/toast";
import { aiService } from "../../services/ai.service";

import { Txt } from "../../components/common/Typography";
import Card from "../../components/ui/data-display/Card";
import Badge from "../../components/ui/data-display/Badge";
import Button from "../../components/ui/buttons/Button";
import { HStack, VStack } from "../../components/ui/layout/Stack";
import ScrollContainer from "../../components/ui/layout/ScrollContainer";
import ProgressBar from "../../components/ui/feedback/ProgressBar";

const AVAILABLE_MODELS = [
  {
    id: "smollm2-135m-instruct",
    name: "SmolLM2 (135M Instruct)",
    size: "140 MB",
    description: "Extremely lightweight and fast model for basic tasks. Suitable for entry-level and older phones (2GB+ RAM).",
    url: "https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF/resolve/main/SmolLM2-135M-Instruct-Q4_K_M.gguf",
  },
  {
    id: "smollm2-360m-instruct",
    name: "SmolLM2 (360M Instruct)",
    size: "270 MB",
    description: "Lightweight and capable model for efficient on-device inference. Suitable for budget phones (3GB+ RAM).",
    url: "https://huggingface.co/bartowski/SmolLM2-360M-Instruct-GGUF/resolve/main/SmolLM2-360M-Instruct-Q4_K_M.gguf",
  },
  {
    id: "qwen2.5-0.5b-instruct",
    name: "Qwen 2.5 (0.5B Instruct)",
    size: "400 MB",
    description: "Fast and lightweight model by Alibaba, excellent for general chat. Suitable for budget to mid-range phones (3GB+ RAM).",
    url: "https://huggingface.co/bartowski/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/Qwen2.5-0.5B-Instruct-Q4_K_M.gguf",
  },
  {
    id: "tinyllama-1.1b-chat",
    name: "TinyLlama 1.1B (Chat)",
    size: "637 MB",
    description: "Ultra-fast and lightweight model, optimized for lightning-speed mobile CPU inference. Suitable for mid-range phones (4GB+ RAM).",
    url: "https://huggingface.co/TheBloke/TinyLlama-1.1B-Chat-v1.0-GGUF/resolve/main/tinyllama-1.1b-chat-v1.0.Q4_K_M.gguf",
  },
  {
    id: "phi-3-mini",
    name: "Phi-3 Mini (4K)",
    size: "2.3 GB",
    description: "Fast and lightweight model suitable for general chat and reasoning. Suitable for high-end phones (6GB+ RAM).",
    url: "https://huggingface.co/microsoft/Phi-3-mini-4k-instruct-gguf/resolve/main/Phi-3-mini-4k-instruct-q4.gguf",
  },
  {
    id: "qwen2.5-3b-instruct",
    name: "Qwen 2.5 (3B Instruct)",
    size: "2.0 GB",
    description: "Strong 3B model with great reasoning and coding capabilities. Suitable for high-end phones (6GB+ RAM).",
    url: "https://huggingface.co/bartowski/Qwen2.5-3B-Instruct-GGUF/resolve/main/Qwen2.5-3B-Instruct-Q4_K_M.gguf",
  },
  {
    id: "llama-3.2-3b-instruct",
    name: "Llama 3.2 (3B Instruct)",
    size: "2.1 GB",
    description: "Multilingual model by Meta, optimized for dialogue and summarization. Suitable for high-end phones (6GB+ RAM).",
    url: "https://huggingface.co/bartowski/Llama-3.2-3B-Instruct-GGUF/resolve/main/Llama-3.2-3B-Instruct-Q4_K_M.gguf",
  },
  {
    id: "llama-3-8b",
    name: "Llama 3 (8B Instruct)",
    size: "4.7 GB",
    description: "Highly capable model by Meta, quantized for mobile. Suitable for flagship phones (8GB+ RAM).",
    url: "https://huggingface.co/QuantFactory/Meta-Llama-3-8B-Instruct-GGUF/resolve/main/Meta-Llama-3-8B-Instruct.Q4_K_M.gguf",
  },
];

export default function ModelsScreen() {
  const { colorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];
  
  const { models, activeModelId, setActiveModel, addModel } = useModelStore();
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [activatingId, setActivatingId] = useState<string | null>(null);

  const handleDownload = async (modelId: string) => {
    if (activatingId || downloadingId) {
      toast.info("Please wait for the current operation to finish.");
      return;
    }
    const modelDef = AVAILABLE_MODELS.find((m) => m.id === modelId);
    if (!modelDef) return;

    setDownloadingId(modelId);
    setDownloadProgress(0);
    
    try {
      const fileUri = `${documentDirectory}${modelDef.id}.gguf`;

      const downloadResumable = createDownloadResumable(
        modelDef.url,
        fileUri,
        {},
        (progressEvent) => {
          if (progressEvent.totalBytesExpectedToWrite > 0) {
            const progress = progressEvent.totalBytesWritten / progressEvent.totalBytesExpectedToWrite;
            setDownloadProgress(progress);
          }
        }
      );

      const result = await downloadResumable.downloadAsync();
      
      if (result && result.uri) {
        addModel({
          id: modelDef.id,
          name: modelDef.name,
          filename: `${modelDef.id}.gguf`,
          size: result.headers?.["content-length"] ? parseInt(result.headers["content-length"]) : 0,
          downloadedAt: new Date().toISOString(),
          isActive: false,
        });
        toast.success(`${modelDef.name} downloaded successfully!`);
      }
    } catch (e: any) {
      toast.error(`Failed: ${e?.message || "Network Error"}`);
    } finally {
      setDownloadingId(null);
    }
  };

  const handleSetActive = async (modelId: string) => {
    if (activatingId || downloadingId) {
      toast.info("Please wait for the current operation to finish.");
      return;
    }
    setActivatingId(modelId);
    try {
      const fileUri = `${documentDirectory}${modelId}.gguf`;
      
      // Verify the file exists and has a reasonable size
      const fileInfo = await getInfoAsync(fileUri);
      if (!fileInfo.exists) {
        toast.error("Model file not found. Please re-download.");
        return;
      }
      if (fileInfo.size && fileInfo.size < 1000000) {
        // Less than 1MB means it's probably a redirect HTML page, not a model
        toast.error("Downloaded file is too small. Please re-download.");
        return;
      }

      toast.success("Loading model into memory...");
      console.log("[Models] Loading model from:", fileUri, "Size:", fileInfo.size);
      
      useModelStore.getState().setIsModelLoaded(false);
      await aiService.loadModel(fileUri);
      setActiveModel(modelId);
      useModelStore.getState().setIsModelLoaded(true);
      toast.success("Model ready for chat!");
    } catch (e: any) {
      console.error("[Models] Load error:", e);
      useModelStore.getState().setIsModelLoaded(false);
      toast.error(`Load failed: ${e?.message || "Unknown error"}`);
    } finally {
      setActivatingId(null);
    }
  };

  return (
    <ScrollContainer style={{ flex: 1, backgroundColor: colors.base100 }}>
      <View className="px-4 pt-6 pb-2">
        <Txt variant="2xl" className="font-extrabold mb-2">AI Models</Txt>
        <Txt variant="base" className="text-base-content/70">
          Download and manage local AI models. These run completely offline on your device.
        </Txt>
      </View>

      <View className="px-4 mt-6">
        <VStack spacing={16}>
          {AVAILABLE_MODELS.map((model) => {
            const isDownloaded = models.some((m) => m.id === model.id);
            const isActive = activeModelId === model.id;
            const isDownloading = downloadingId === model.id;
            const isActivating = activatingId === model.id;

            return (
              <Card key={model.id} elevation={1} className="p-5 rounded-2xl">
                <VStack spacing={12}>
                  <HStack justify="space-between" align="center">
                    <Txt variant="lg" className="font-bold">{model.name}</Txt>
                    {isActive ? (
                      <Badge label="ACTIVE" variant="primary" />
                    ) : isDownloaded ? (
                      <Badge label="DOWNLOADED" variant="success" soft />
                    ) : (
                      <Badge label={model.size} variant="secondary" soft />
                    )}
                  </HStack>
                  
                  <Txt variant="caption" className="text-base-content/70">
                    {model.description}
                  </Txt>

                  {isDownloading && (
                    <View className="mt-2">
                      <HStack justify="space-between" className="mb-1">
                        <Txt variant="xs">Downloading...</Txt>
                        <Txt variant="xs">{Math.round(downloadProgress * 100)}%</Txt>
                      </HStack>
                      <ProgressBar progress={downloadProgress * 100} height={6} />
                    </View>
                  )}

                  <HStack justify="flex-end" className="mt-2">
                    {isActivating ? (
                      <Button 
                        label="Loading Model..." 
                        variant="primary" 
                        isLoading 
                        disabled 
                      />
                    ) : isDownloaded && !isActive ? (
                      <Button 
                        label="Set Active" 
                        variant="primary" 
                        soft 
                        disabled={!!activatingId || !!downloadingId}
                        onPress={() => handleSetActive(model.id)}
                      />
                    ) : !isDownloaded && !isDownloading ? (
                      <Button 
                        label="Download" 
                        variant="secondary" 
                        leftIcon="cloud-download-outline"
                        disabled={!!activatingId || !!downloadingId}
                        onPress={() => handleDownload(model.id)}
                      />
                    ) : null}
                  </HStack>
                </VStack>
              </Card>
            );
          })}
        </VStack>
      </View>
    </ScrollContainer>
  );
}
