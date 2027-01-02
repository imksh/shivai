import React, { useMemo, useRef, useState } from "react";
import { ScrollView, TouchableOpacity, View } from "react-native";
import { useColorScheme } from "nativewind";
import { Ionicons } from "@expo/vector-icons";
import { Colors } from "../../constants/Colors";
import {
  AVAILABLE_MODELS,
  type AvailableModel,
  detectModelEngine,
  getModelFileName,
} from "../../config/models";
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
  type DownloadResumable,
} from "expo-file-system/legacy";
import { toast } from "../../utils/toast";
import { aiService, getDeviceTotalMemoryGb } from "../../services/ai.service";
import { classifyModelLoadError } from "../../utils/modelLoader";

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
import ConfirmationToast from "../../components/common/ConfirmationToast";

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
  const [isCancellingDownload, setIsCancellingDownload] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [activatingId, setActivatingId] = useState<string | null>(null);
  const downloadResumableRef = useRef<DownloadResumable | null>(null);
  const activeDownloadUriRef = useRef<string | null>(null);
  const isDownloadCancelledRef = useRef(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterTab, setFilterTab] = useState<
    | "all"
    | "recommended"
    | "google"
    | "chat"
    | "coding"
    | "compact"
    | "downloaded"
  >("all");

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isResolvingUrl, setIsResolvingUrl] = useState(false);
  const [newModelTitle, setNewModelTitle] = useState("");
  const [newModelDesc, setNewModelDesc] = useState("");
  const [newModelUrl, setNewModelUrl] = useState("");

  const allModels: AvailableModel[] = useMemo(
    () => [
      ...AVAILABLE_MODELS,
      ...customAvailableModels.map((m) => {
        const engine = detectModelEngine(m.url, m.engine);
        return {
          ...m,
          engine,
          filename: getModelFileName({ id: m.id, url: m.url, engine }),
          category: "chat" as const,
          capabilities: [],
          speedDots: 2 as const,
          sizeGb: 1.5,
        };
      }),
    ],
    [customAvailableModels],
  );

  const activeModelDef = useMemo(
    () => allModels.find((m) => m.id === activeModelId),
    [allModels, activeModelId],
  );

  const runtimeInfo = isModelLoaded ? aiService.getRuntimeInfo() : null;

  const filteredModels = allModels.filter((model) => {
    const isDownloaded = models.some((m) => m.id === model.id);
    if (filterTab === "downloaded" && !isDownloaded) return false;
    if (filterTab === "recommended" && model.category !== "recommended")
      return false;
    if (filterTab === "google" && model.category !== "google") return false;
    if (filterTab === "chat" && model.category !== "chat") return false;
    if (filterTab === "coding" && model.category !== "coding") return false;
    if (filterTab === "compact" && model.category !== "compact") return false;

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
    setIsCancellingDownload(false);
    isDownloadCancelledRef.current = false;

    try {
      const filename = getModelFileName(modelDef);
      const fileUri = `${documentDirectory}${filename}`;
      activeDownloadUriRef.current = fileUri;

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
      downloadResumableRef.current = downloadResumable;

      const result = await downloadResumable.downloadAsync();

      if (isDownloadCancelledRef.current) {
        return;
      }

      if (result && result.uri) {
        addModel({
          id: modelDef.id,
          name: modelDef.name,
          filename,
          engine: modelDef.engine,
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
      if (!isDownloadCancelledRef.current) {
        toast.error(`Failed: ${e?.message || "Network Error"}`);
      }
    } finally {
      downloadResumableRef.current = null;
      activeDownloadUriRef.current = null;
      setDownloadingId(null);
      setDownloadProgress(0);
      setIsCancellingDownload(false);
      setShowCancelConfirm(false);
    }
  };

  const handleCancelDownload = async () => {
    if (!downloadResumableRef.current || isCancellingDownload) return;
    setIsCancellingDownload(true);
    isDownloadCancelledRef.current = true;
    const targetUri = activeDownloadUriRef.current;
    try {
      await downloadResumableRef.current.cancelAsync();
    } catch {
      // Ignore cancel error if already closed
    }
    if (targetUri) {
      try {
        await deleteAsync(targetUri, { idempotent: true });
      } catch {
        // Ignore cleanup failure
      }
    }
    downloadResumableRef.current = null;
    activeDownloadUriRef.current = null;
    setDownloadingId(null);
    setDownloadProgress(0);
    setIsCancellingDownload(false);
    toast.info(translate("models.downloadCancelled"));
  };

  const handleSetActive = async (modelId: string) => {
    if (activatingId || downloadingId) {
      toast.info(translate("models.waitOperation"));
      return;
    }
    setActivatingId(modelId);
    try {
      const downloaded = models.find((m) => m.id === modelId);
      const modelDef = allModels.find((m) => m.id === modelId);
      const filename =
        downloaded?.filename || getModelFileName(modelDef ?? { id: modelId });
      const engine = downloaded?.engine ?? modelDef?.engine;
      const fileUri = `${documentDirectory}${filename}`;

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
      useModelStore.getState().setIsModelLoading(true);
      useModelStore.getState().clearModelLoadError();

      if (activeModelId && activeModelId !== modelId) {
        await aiService.release();
      }

      await aiService.loadModel(fileUri, performanceMode, engine);
      setActiveModel(modelId);
      useModelStore.getState().setIsModelLoaded(true);
      useModelStore.getState().clearModelLoadError();
      toast.success(translate("models.modelReadyToast"));
    } catch (e: any) {
      console.error("[Models] Load error:", e);
      const classified = classifyModelLoadError(e);
      useModelStore.getState().setIsModelLoaded(false);
      useModelStore
        .getState()
        .setModelLoadError(classified.message, classified.type);
      toast.error(`Load failed: ${e?.message || "Unknown error"}`);
    } finally {
      useModelStore.getState().setIsModelLoading(false);
      setActivatingId(null);
    }
  };

  const handleUnload = async () => {
    if (activatingId || downloadingId) return;
    await aiService.release();
    useModelStore.getState().setIsModelLoaded(false);
    useModelStore.getState().clearModelLoadError();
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
      const downloaded = models.find((m) => m.id === modelId);
      const modelDef = allModels.find((m) => m.id === modelId);
      const filename =
        downloaded?.filename || getModelFileName(modelDef ?? { id: modelId });
      const fileUri = `${documentDirectory}${filename}`;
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
        } else if (
          !resolvedUrl.endsWith(".gguf") &&
          !resolvedUrl.endsWith(".litertlm") &&
          !resolvedUrl.endsWith(".task")
        ) {
          const match = resolvedUrl.match(/huggingface\.co\/([^/]+\/[^/]+)/);
          if (match) {
            const repoId = match[1];
            toast.info(translate("models.resolvingHf"));
            const response = await fetch(
              `https://huggingface.co/api/models/${repoId}/tree/main`,
            );
            if (response.ok) {
              const files = await response.json();
              const litertFiles = files.filter(
                (f: any) =>
                  f.path.endsWith(".litertlm") || f.path.endsWith(".task"),
              );
              const ggufFiles = files.filter((f: any) =>
                f.path.endsWith(".gguf"),
              );
              if (litertFiles.length > 0 && ggufFiles.length === 0) {
                const preferred =
                  litertFiles.find((f: any) =>
                    f.path.toLowerCase().includes("gpu"),
                  ) || litertFiles[0];
                resolvedUrl = `https://huggingface.co/${repoId}/resolve/main/${preferred.path}`;
              } else if (ggufFiles.length > 0) {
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
        engine: detectModelEngine(resolvedUrl),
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
                <View className="flex-1 pr-2">
                  {runtimeInfo ? (
                    <Txt
                      variant="xs"
                      weight="semibold"
                      className="text-primary"
                    >
                      {runtimeInfo.backendLabel}
                      {runtimeInfo.lastTps
                        ? ` • ${runtimeInfo.lastTps} tok/s`
                        : ""}
                    </Txt>
                  ) : null}
                  {deviceRamGb !== null ? (
                    <Txt variant="xs" className="text-secondary mt-0.5">
                      {translate("models.deviceRamNote", { ram: deviceRamGb })}
                    </Txt>
                  ) : null}
                </View>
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
                  id: "recommended",
                  label: translate("models.filterRecommended"),
                },
                {
                  id: "google",
                  label: translate("models.filterGoogle"),
                },
                {
                  id: "chat",
                  label: translate("models.filterChat"),
                },
                {
                  id: "coding",
                  label: translate("models.filterCoding"),
                },
                {
                  id: "compact",
                  label: translate("models.filterCompact"),
                },
                {
                  id: "downloaded",
                  label: translate("models.filterDownloaded", {
                    count: models.length,
                  }),
                },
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
                              <View className="flex-row items-center gap-1 px-2 py-0.5 rounded-full bg-base-100 border border-base-300">
                                {[1, 2, 3].map((dot) => (
                                  <View
                                    key={dot}
                                    style={{
                                      width: 6,
                                      height: 6,
                                      borderRadius: 3,
                                      backgroundColor:
                                        dot <= model.speedDots
                                          ? colors.baseContent
                                          : colors.base300,
                                    }}
                                  />
                                ))}
                                <Txt
                                  variant="xxs"
                                  weight="semibold"
                                  className="text-secondary ml-0.5"
                                >
                                  {model.size}
                                </Txt>
                              </View>
                              <Badge
                                label={
                                  model.engine === "litert"
                                    ? translate("models.engineLiteRt")
                                    : translate("models.engineGguf")
                                }
                                variant={
                                  model.engine === "litert" ? "info" : "neutral"
                                }
                                soft
                                size="sm"
                              />
                              {model.capabilities?.includes("vision") ? (
                                <Badge
                                  label={translate("models.badgeVision")}
                                  variant="accent"
                                  soft
                                  size="sm"
                                />
                              ) : null}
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
                                model.sizeGb >= 3 && (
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
                          <HStack
                            justify="space-between"
                            align="center"
                            className="mb-2"
                          >
                            <Txt
                              variant="xs"
                              weight="semibold"
                              t="models.downloading"
                            >
                              Downloading model...
                            </Txt>
                            <HStack align="center" spacing={10}>
                              <Txt
                                variant="xs"
                                weight="bold"
                                className="text-primary"
                              >
                                {Math.round(downloadProgress * 100)}%
                              </Txt>
                            </HStack>
                          </HStack>
                          <ProgressBar
                            progress={downloadProgress * 100}
                            height={6}
                          />
                          <TouchableOpacity
                            onPress={() => setShowCancelConfirm(true)}
                            disabled={isCancellingDownload}
                            className="flex-row items-center gap-1 px-2.5 py-1 rounded-full bg-error/10 border border-error/30 w-fit ml-auto mt-2"
                            activeOpacity={0.7}
                          >
                            <Ionicons
                              name="close-circle-outline"
                              size={14}
                              color={colors.error}
                            />
                            <Txt
                              variant="xxs"
                              weight="semibold"
                              style={{ color: colors.error }}
                              t="models.cancelDownload"
                            >
                              Cancel
                            </Txt>
                          </TouchableOpacity>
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

      {showCancelConfirm && downloadingId && (
        <ConfirmationToast
          name={translate("models.confirmCancelTitle")}
          message={translate("models.confirmCancelMsg", {
            name:
              allModels.find((m) => m.id === downloadingId)?.name ?? "Model",
          })}
          fun={() => void handleCancelDownload()}
          setShow={setShowCancelConfirm}
        />
      )}
    </View>
  );
}
