import React, { useState } from "react";
import { View } from "react-native";
import { useColorScheme } from "nativewind";
import { Colors } from "../../constants/Colors";
import { useModelStore } from "../../store/useModelStore";
import { documentDirectory, createDownloadResumable } from "expo-file-system/legacy";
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
    id: "phi-3-mini",
    name: "Phi-3 Mini (4K)",
    size: "2.3 GB",
    description: "Fast and lightweight model suitable for general chat and reasoning.",
    url: "https://huggingface.co/microsoft/Phi-3-mini-4k-instruct-gguf/resolve/main/Phi-3-mini-4k-instruct-q4.gguf",
  },
  {
    id: "llama-3-8b",
    name: "Llama 3 (8B Instruct)",
    size: "4.7 GB",
    description: "Highly capable model by Meta, quantized for mobile.",
    url: "https://huggingface.co/QuantFactory/Meta-Llama-3-8B-Instruct-GGUF/resolve/main/Meta-Llama-3-8B-Instruct.Q4_K_M.gguf",
  },
];

export default function ModelsScreen() {
  const { colorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];
  
  const { models, activeModelId, setActiveModel, addModel } = useModelStore();
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] = useState(0);

  const handleDownload = async (modelId: string) => {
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
    try {
      const fileUri = `${documentDirectory}${modelId}.gguf`;
      setActiveModel(modelId);
      toast.success("Loading model into memory...");
      await aiService.loadModel(fileUri);
      toast.success("Model ready for chat!");
    } catch {
      toast.error("Failed to load model. Please try again.");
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
                    {isDownloaded && !isActive ? (
                      <Button 
                        label="Set Active" 
                        variant="primary" 
                        soft 
                        onPress={() => handleSetActive(model.id)}
                      />
                    ) : !isDownloaded && !isDownloading ? (
                      <Button 
                        label="Download" 
                        variant="secondary" 
                        icon="cloud-download-outline"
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
