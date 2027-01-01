import React, { useMemo, useState } from "react";
import { ScrollView, TouchableOpacity, View } from "react-native";
import { useColorScheme } from "nativewind";
import { Ionicons } from "@expo/vector-icons";
import { Colors } from "../../constants/Colors";
import { useModelStore } from "../../store/useModelStore";
import { useCloudAiStore } from "../../store/useCloudAiStore";
import { useLanguageStore } from "../../store/useLanguageStore";
import { getLocalizedModelDescription, translate } from "../../i18n";
import { CLOUD_PROVIDER_META } from "../../services/cloudAi.service";
import {
  documentDirectory,
  createDownloadResumable,
  getInfoAsync,
  deleteAsync,
} from "expo-file-system/legacy";
import { toast } from "../../utils/toast";
import { aiService, getDeviceTotalMemoryGb } from "../../services/ai.service";

import { Txt } from "../../components/common/Typography";
import Card from "../../components/ui/data-display/Card";
import Badge from "../../components/ui/data-display/Badge";
import Button from "../../components/ui/buttons/Button";
import FloatingActionButton from "../../components/ui/buttons/FloatingActionButton";
import { HStack, VStack } from "../../components/ui/layout/Stack";
import ScrollContainer from "../../components/ui/layout/ScrollContainer";
import ProgressBar from "../../components/ui/feedback/ProgressBar";
import Drawer from "../../components/ui/Drawer";
import Input from "../../components/ui/inputs/Input";
import SearchBar from "../../components/ui/inputs/SearchBar";

const AVAILABLE_MODELS = [
  {
    id: "smollm2-135m-instruct",
    name: "SmolLM2 (135M Instruct)",
    size: "140 MB",
    description:
      "Extremely lightweight and fast model for basic tasks. Suitable for entry-level and older phones (2GB+ RAM).",
    url: "https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF/resolve/main/SmolLM2-135M-Instruct-Q4_K_M.gguf",
  },
  {
    id: "smollm2-360m-instruct",
    name: "SmolLM2 (360M Instruct)",
    size: "270 MB",
    description:
      "Lightweight and capable model for efficient on-device inference. Suitable for budget phones (3GB+ RAM).",
    url: "https://huggingface.co/bartowski/SmolLM2-360M-Instruct-GGUF/resolve/main/SmolLM2-360M-Instruct-Q4_K_M.gguf",
  },
  {
    id: "qwen2.5-0.5b-instruct",
    name: "Qwen 2.5 (0.5B Instruct)",
    size: "400 MB",
    description:
      "Fast and lightweight model by Alibaba, excellent for general chat. Suitable for budget to mid-range phones (3GB+ RAM).",
    url: "https://huggingface.co/bartowski/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/Qwen2.5-0.5B-Instruct-Q4_K_M.gguf",
  },
  {
    id: "tinyllama-1.1b-chat",
    name: "TinyLlama 1.1B (Chat)",
    size: "637 MB",
    description:
      "Ultra-fast and lightweight model, optimized for lightning-speed mobile CPU inference. Suitable for mid-range phones (4GB+ RAM).",
    url: "https://huggingface.co/TheBloke/TinyLlama-1.1B-Chat-v1.0-GGUF/resolve/main/tinyllama-1.1b-chat-v1.0.Q4_K_M.gguf",
  },
  {
    id: "phi-3-mini",
    name: "Phi-3 Mini (4K)",
    size: "2.3 GB",
    description:
      "Fast and lightweight model suitable for general chat and reasoning. Suitable for high-end phones (6GB+ RAM).",
    url: "https://huggingface.co/microsoft/Phi-3-mini-4k-instruct-gguf/resolve/main/Phi-3-mini-4k-instruct-q4.gguf",
  },
  {
    id: "qwen2.5-3b-instruct",
    name: "Qwen 2.5 (3B Instruct)",
    size: "2.0 GB",
    description:
      "Strong 3B model with great reasoning and coding capabilities. Suitable for high-end phones (6GB+ RAM).",
    url: "https://huggingface.co/bartowski/Qwen2.5-3B-Instruct-GGUF/resolve/main/Qwen2.5-3B-Instruct-Q4_K_M.gguf",
  },
  {
    id: "llama-3.2-3b-instruct",
    name: "Llama 3.2 (3B Instruct)",
    size: "2.1 GB",
    description:
      "Multilingual model by Meta, optimized for dialogue and summarization. Suitable for high-end phones (6GB+ RAM).",
    url: "https://huggingface.co/bartowski/Llama-3.2-3B-Instruct-GGUF/resolve/main/Llama-3.2-3B-Instruct-Q4_K_M.gguf",
  },
  {
    id: "llama-3-8b",
    name: "Llama 3 (8B Instruct)",
    size: "4.7 GB",
    description:
      "Highly capable model by Meta, quantized for mobile. Suitable for flagship phones (8GB+ RAM).",
    url: "https://huggingface.co/QuantFactory/Meta-Llama-3-8B-Instruct-GGUF/resolve/main/Meta-Llama-3-8B-Instruct.Q4_K_M.gguf",
  },
];

export default function ModelsScreen() {
  const { colorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];
  useLanguageStore((s) => s.language);

  const {
    models,
    customAvailableModels,
    activeModelId,
    isModelLoaded,
    performanceMode,
    setActiveModel,
    addModel,
    removeModel,
    addCustomAvailableModel,
  } = useModelStore();
  const deviceRamGb = getDeviceTotalMemoryGb();
  const aiMode = useCloudAiStore((s) => s.mode);
  const activeCloudProvider = useCloudAiStore((s) => s.activeProvider);
  const hasCloudKey = useCloudAiStore((s) =>
    Boolean(s.apiKeys[s.activeProvider]),
  );
  const isCloudModeActive = aiMode === "cloud" && hasCloudKey;

  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [activatingId, setActivatingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterTab, setFilterTab] = useState<
    "all" | "downloaded" | "lightweight" | "capable"
  >("all");

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isResolvingUrl, setIsResolvingUrl] = useState(false);
  const [newModelTitle, setNewModelTitle] = useState("");
  const [newModelDesc, setNewModelDesc] = useState("");
  const [newModelUrl, setNewModelUrl] = useState("");

  const allModels = useMemo(
    () => [...AVAILABLE_MODELS, ...customAvailableModels],
    [customAvailableModels],
  );

  const activeModelDef = useMemo(
    () => allModels.find((m) => m.id === activeModelId),
    [allModels, activeModelId],
  );

  const filteredModels = allModels.filter((model) => {
    const isDownloaded = models.some((m) => m.id === model.id);
    if (filterTab === "downloaded" && !isDownloaded) return false;
    if (filterTab === "lightweight" && !model.size.toUpperCase().includes("MB"))
      return false;
    if (filterTab === "capable" && !model.size.toUpperCase().includes("GB"))
      return false;

    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    const localizedDesc = getLocalizedModelDescription(
      model.id,
      model.description,
    );
    return (
      model.name.toLowerCase().includes(q) ||
      localizedDesc.toLowerCase().includes(q) ||
      model.description.toLowerCase().includes(q) ||
      model.size.toLowerCase().includes(q)
    );
  });

  const handleDownload = async (modelId: string) => {
    if (activatingId || downloadingId) {
      toast.info(translate("models.waitOperation"));
      return;
    }
    const modelDef = allModels.find((m) => m.id === modelId);
    if (!modelDef) return;

    if (activeModelId && useModelStore.getState().isModelLoaded) {
      toast.info(translate("models.unloadingForDownload"));
      await aiService.release();
      useModelStore.getState().setIsModelLoaded(false);
    }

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
            const progress =
              progressEvent.totalBytesWritten /
              progressEvent.totalBytesExpectedToWrite;
            setDownloadProgress(progress);
          }
        },
      );

      const result = await downloadResumable.downloadAsync();

      if (result && result.uri) {
        addModel({
          id: modelDef.id,
          name: modelDef.name,
          filename: `${modelDef.id}.gguf`,
          size: result.headers?.["content-length"]
            ? parseInt(result.headers["content-length"])
            : 0,
          downloadedAt: new Date().toISOString(),
          isActive: false,
        });
        toast.success(
          translate("models.downloadedToast", { name: modelDef.name }),
        );
      }
    } catch (e: any) {
      toast.error(`Failed: ${e?.message || "Network Error"}`);
    } finally {
      setDownloadingId(null);
    }
  };

  const handleSetActive = async (modelId: string) => {
    if (activatingId || downloadingId) {
      toast.info(translate("models.waitOperation"));
      return;
    }
    setActivatingId(modelId);
    try {
      const fileUri = `${documentDirectory}${modelId}.gguf`;

      // Verify the file exists and has a reasonable size
      const fileInfo = await getInfoAsync(fileUri);
      if (!fileInfo.exists) {
        toast.error(translate("models.fileNotFound"));
        return;
      }
      if (fileInfo.size && fileInfo.size < 1000000) {
        // Less than 1MB means it's probably a redirect HTML page, not a model
        toast.error(translate("models.fileTooSmall"));
        return;
      }

      toast.success(translate("models.loadingIntoMemory"));
      console.log(
        "[Models] Loading model from:",
        fileUri,
        "Size:",
        fileInfo.size,
      );

      useModelStore.getState().setIsModelLoaded(false);

      if (activeModelId && activeModelId !== modelId) {
        await aiService.release();
      }

      await aiService.loadModel(fileUri, performanceMode);
      setActiveModel(modelId);
      useModelStore.getState().setIsModelLoaded(true);
      toast.success(translate("models.modelReadyToast"));
    } catch (e: any) {
      console.error("[Models] Load error:", e);
      useModelStore.getState().setIsModelLoaded(false);
      toast.error(`Load failed: ${e?.message || "Unknown error"}`);
    } finally {
      setActivatingId(null);
    }
  };

  const handleUnload = async () => {
    if (activatingId || downloadingId) return;
    await aiService.release();
    useModelStore.getState().setIsModelLoaded(false);
    toast.info(translate("models.unloadedToast"));
  };

  const handleDelete = async (modelId: string) => {
    if (activatingId || downloadingId) {
      toast.info(translate("models.waitBeforeDelete"));
      return;
    }
    if (activeModelId === modelId) {
      toast.error(translate("models.cannotDeleteActive"));
      return;
    }
    try {
      const fileUri = `${documentDirectory}${modelId}.gguf`;
      const fileInfo = await getInfoAsync(fileUri);
      if (fileInfo.exists) {
        await deleteAsync(fileUri, { idempotent: true });
      }
      removeModel(modelId);
      toast.success(translate("models.deletedToast"));
    } catch (e: any) {
      toast.error(`Delete failed: ${e?.message || "Unknown error"}`);
    }
  };

  const handleAddModel = async () => {
    if (!newModelTitle || !newModelUrl) {
      toast.error(translate("models.titleUrlRequired"));
      return;
    }

    setIsResolvingUrl(true);
    let resolvedUrl = newModelUrl.trim();

    try {
      if (resolvedUrl.includes("huggingface.co")) {
        if (resolvedUrl.includes("/blob/")) {
          resolvedUrl = resolvedUrl.replace("/blob/", "/resolve/");
        } else if (!resolvedUrl.endsWith(".gguf")) {
          const match = resolvedUrl.match(/huggingface\.co\/([^/]+\/[^/]+)/);
          if (match) {
            const repoId = match[1];
            toast.info(translate("models.resolvingHf"));
            const response = await fetch(
              `https://huggingface.co/api/models/${repoId}/tree/main`,
            );
            if (response.ok) {
              const files = await response.json();
              const ggufFiles = files.filter((f: any) =>
                f.path.endsWith(".gguf"),
              );
              if (ggufFiles.length > 0) {
                const preferred =
                  ggufFiles.find((f: any) =>
                    f.path.toLowerCase().includes("q4_k_m"),
                  ) ||
                  ggufFiles.find((f: any) =>
                    f.path.toLowerCase().includes("q4_0"),
                  ) ||
                  ggufFiles[0];
                resolvedUrl = `https://huggingface.co/${repoId}/resolve/main/${preferred.path}`;
              } else {
                toast.error(translate("models.noGgufFound"));
                setIsResolvingUrl(false);
                return;
              }
            }
          }
        }
      }

      if (!resolvedUrl.startsWith("http")) {
        toast.error(translate("models.invalidUrl"));
        setIsResolvingUrl(false);
        return;
      }

      const newId =
        newModelTitle.toLowerCase().replace(/[^a-z0-9]/g, "-") +
        "-" +
        Date.now();
      addCustomAvailableModel({
        id: newId,
        name: newModelTitle,
        description: newModelDesc || "Custom imported model",
        url: resolvedUrl,
        size: "Custom",
      });

      setNewModelTitle("");
      setNewModelDesc("");
      setNewModelUrl("");
      setIsAddModalOpen(false);
      toast.success(translate("models.modelAdded"));
    } catch {
      toast.error(translate("models.urlResolveFailed"));
    } finally {
      setIsResolvingUrl(false);
    }
  };

  return (
    <View className="flex-1 bg-base-100">
      <ScrollContainer className="flex-1" showsVerticalScrollIndicator={false}>
        <View className="px-4 pt-2 pb-2">
          {/* Active Model Summary */}
          <Card className="p-4 rounded-2xl border border-base-300 bg-base-200 mb-3">
            <HStack justify="space-between" align="center">
              <HStack align="center" spacing={12} className="flex-1 pr-2">
                <View
                  className="w-10 h-10 rounded-xl items-center justify-center"
                  style={{
                    backgroundColor: `${isCloudModeActive ? colors.info : colors.primary}1A`,
                  }}
                >
                  <Ionicons
                    name={
                      isCloudModeActive
                        ? "cloud-outline"
                        : "hardware-chip-outline"
                    }
                    size={20}
                    color={isCloudModeActive ? colors.info : colors.primary}
                  />
                </View>
                <View className="flex-1">
                  <Txt
                    variant="xs"
                    weight="semibold"
                    className="text-secondary uppercase"
                    t={
                      isCloudModeActive
                        ? "models.cloudModeLabel"
                        : "models.activeLocalLabel"
                    }
                  >
                    {isCloudModeActive
                      ? "Cloud AI Mode Active"
                      : "Active Local Model"}
                  </Txt>
                  <Txt variant="md" weight="bold" numberOfLines={1}>
                    {isCloudModeActive
                      ? translate("models.cloudLabelValue", {
                          provider:
                            CLOUD_PROVIDER_META[activeCloudProvider].name,
                        })
                      : activeModelDef?.name ||
                        translate("models.noModelSelected")}
                  </Txt>
                </View>
              </HStack>
              <Badge
                label={
                  isCloudModeActive
                    ? translate("models.statusCloud")
                    : activeModelId
                      ? isModelLoaded
                        ? translate("models.statusLoaded")
                        : translate("models.statusSaved")
                      : translate("models.statusNone")
                }
                variant={
                  isCloudModeActive
                    ? "info"
                    : activeModelId
                      ? isModelLoaded
                        ? "success"
                        : "warning"
                      : "neutral"
                }
                soft
                size="sm"
              />
            </HStack>
            {(deviceRamGb !== null ||
              (!isCloudModeActive && isModelLoaded)) && (
              <HStack
                justify="space-between"
                align="center"
                className="mt-3 pt-2.5 border-t border-base-300"
              >
                <Txt variant="xs" className="text-secondary flex-1 pr-2">
                  {deviceRamGb !== null
                    ? translate("models.deviceRamNote", { ram: deviceRamGb })
                    : ""}
                </Txt>
                {!isCloudModeActive && isModelLoaded && (
                  <Button
                    label={translate("models.unload")}
                    variant="outline"
                    size="xs"
                    leftIcon="power-outline"
                    onPress={() => void handleUnload()}
                  />
                )}
              </HStack>
            )}
          </Card>

          <SearchBar
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder={translate("models.searchPlaceholder")}
            size="base"
            containerStyle={{ backgroundColor: colors.base200 }}
          />

          {/* Filter Chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8, paddingVertical: 4 }}
          >
            {(
              [
                {
                  id: "all",
                  label: translate("models.filterAll", {
                    count: allModels.length,
                  }),
                },
                {
                  id: "downloaded",
                  label: translate("models.filterDownloaded", {
                    count: models.length,
                  }),
                },
                {
                  id: "lightweight",
                  label: translate("models.filterLightweight"),
                },
                { id: "capable", label: translate("models.filterCapable") },
              ] as const
            ).map((tab) => {
              const active = filterTab === tab.id;
              return (
                <TouchableOpacity
                  key={tab.id}
                  onPress={() => setFilterTab(tab.id)}
                  className={`px-3.5 py-2 rounded-xl border ${
                    active
                      ? "bg-primary/15 border-primary"
                      : "bg-base-200 border-base-300"
                  }`}
                >
                  <Txt
                    variant="sm"
                    weight="semibold"
                    style={{
                      color: active ? colors.primary : colors.baseContent,
                    }}
                  >
                    {tab.label}
                  </Txt>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        <View className="px-4 mt-2 pb-24">
          {filteredModels.length === 0 ? (
            <Card className="p-6 rounded-2xl border border-base-300 bg-base-200 items-center mt-4">
              <Ionicons
                name="cube-outline"
                size={28}
                color={colors.secondary}
              />
              <Txt
                variant="md"
                weight="bold"
                className="mt-2"
                t="models.emptyTitle"
              >
                No models found
              </Txt>
              <Txt
                variant="sm"
                className="text-secondary text-center mt-1 mb-4"
                t="models.emptyDesc"
              >
                Try another filter or add a custom GGUF URL from HuggingFace.
              </Txt>
              <Button
                label={translate("models.showAll")}
                variant="outline"
                size="sm"
                onPress={() => {
                  setFilterTab("all");
                  setSearchQuery("");
                }}
              />
            </Card>
          ) : (
            <VStack spacing={14}>
              {filteredModels.map((model) => {
                const isDownloaded = models.some((m) => m.id === model.id);
                const isActive = activeModelId === model.id;
                const isDownloading = downloadingId === model.id;
                const isActivating = activatingId === model.id;

                return (
                  <Card
                    key={model.id}
                    elevation={1}
                    className={`p-4 rounded-2xl border ${
                      isActive
                        ? "border-primary bg-primary/5"
                        : "border-base-300 bg-base-200"
                    }`}
                  >
                    <VStack spacing={10}>
                      <HStack justify="space-between" align="flex-start">
                        <HStack
                          align="center"
                          spacing={12}
                          className="flex-1 pr-2"
                        >
                          <View
                            className="w-10 h-10 rounded-xl items-center justify-center"
                            style={{
                              backgroundColor: `${isActive ? colors.primary : colors.secondary}1A`,
                            }}
                          >
                            <Ionicons
                              name="cube-outline"
                              size={20}
                              color={
                                isActive ? colors.primary : colors.baseContent
                              }
                            />
                          </View>
                          <View className="flex-1">
                            <Txt variant="md" weight="bold" numberOfLines={1}>
                              {model.name}
                            </Txt>
                            <HStack
                              spacing={6}
                              align="center"
                              className="mt-1 flex-wrap"
                            >
                              <Badge
                                label={model.size}
                                variant="secondary"
                                soft
                                size="sm"
                              />
                              {isActive ? (
                                <Badge
                                  label={translate("models.badgeActive")}
                                  variant="primary"
                                  size="sm"
                                />
                              ) : isDownloaded ? (
                                <Badge
                                  label={translate("models.badgeDownloaded")}
                                  variant="success"
                                  soft
                                  size="sm"
                                />
                              ) : null}
                              {deviceRamGb !== null &&
                                deviceRamGb <= 8.5 &&
                                /gb/i.test(model.size) &&
                                parseFloat(model.size) >= 3 && (
                                  <Badge
                                    label={translate("models.heavyWarning")}
                                    variant="warning"
                                    soft
                                    size="sm"
                                  />
                                )}
                            </HStack>
                          </View>
                        </HStack>
                      </HStack>

                      <Txt variant="sm" className="text-secondary leading-5">
                        {getLocalizedModelDescription(
                          model.id,
                          model.description,
                        )}
                      </Txt>

                      {isDownloading && (
                        <View className="bg-base-100 p-3 rounded-xl border border-base-300">
                          <HStack justify="space-between" className="mb-1.5">
                            <Txt
                              variant="xs"
                              weight="semibold"
                              t="models.downloading"
                            >
                              Downloading GGUF...
                            </Txt>
                            <Txt
                              variant="xs"
                              weight="bold"
                              className="text-primary"
                            >
                              {Math.round(downloadProgress * 100)}%
                            </Txt>
                          </HStack>
                          <ProgressBar
                            progress={downloadProgress * 100}
                            height={6}
                          />
                        </View>
                      )}

                      <HStack justify="flex-end" spacing={8} className="pt-1">
                        {isDownloaded && !isActive && (
                          <Button
                            label={translate("common.delete")}
                            variant="error"
                            outline
                            size="sm"
                            leftIcon="trash-outline"
                            disabled={!!activatingId || !!downloadingId}
                            onPress={() => handleDelete(model.id)}
                          />
                        )}

                        {isActivating ? (
                          <Button
                            label={translate("models.loadingModel")}
                            variant="primary"
                            size="sm"
                            isLoading
                            disabled
                          />
                        ) : isDownloaded && !isActive ? (
                          <Button
                            label={translate("models.setActive")}
                            variant="primary"
                            size="sm"
                            soft
                            leftIcon="checkmark-circle-outline"
                            disabled={!!activatingId || !!downloadingId}
                            onPress={() => handleSetActive(model.id)}
                          />
                        ) : !isDownloaded && !isDownloading ? (
                          <Button
                            label={translate("models.download")}
                            variant="primary"
                            size="sm"
                            soft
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
          )}
        </View>
      </ScrollContainer>

      <Drawer
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        heightPercent={0.7}
        title={translate("models.addCustomTitle")}
        paddingHorizontal="px-5"
        scrollContainer
        footer={
          <Button
            label={
              isResolvingUrl
                ? translate("models.resolvingUrl")
                : translate("models.addButton")
            }
            variant="primary"
            isFullWidth
            onPress={handleAddModel}
            isLoading={isResolvingUrl}
            disabled={isResolvingUrl}
          />
        }
      >
        <VStack spacing={16} className="pb-4">
          <Input
            label={translate("models.titleLabel")}
            placeholder={translate("models.titlePlaceholder")}
            value={newModelTitle}
            onChangeText={setNewModelTitle}
          />
          <Input
            label={translate("models.descLabel")}
            placeholder={translate("models.descPlaceholder")}
            value={newModelDesc}
            onChangeText={setNewModelDesc}
          />
          <Input
            label={translate("models.urlLabel")}
            placeholder={translate("models.urlPlaceholder")}
            value={newModelUrl}
            onChangeText={setNewModelUrl}
            autoCapitalize="none"
            autoCorrect={false}
          />
        </VStack>
      </Drawer>

      <FloatingActionButton
        icon="add-outline"
        onPress={() => setIsAddModalOpen(true)}
      />
    </View>
  );
}
