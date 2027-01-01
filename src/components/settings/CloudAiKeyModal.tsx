import React, { useState } from "react";
import { TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useColorScheme } from "nativewind";
import { Colors } from "../../constants/Colors";
import Drawer from "../ui/Drawer";
import Button from "../ui/buttons/Button";
import Badge from "../ui/data-display/Badge";
import Input from "../ui/inputs/Input";
import { Txt } from "../common/Typography";
import {
  CLOUD_PROVIDER_LIST,
  CLOUD_PROVIDER_META,
  cloudAiService,
} from "../../services/cloudAi.service";
import {
  type CloudAiProvider,
  maskApiKey,
  useCloudAiStore,
} from "../../store/useCloudAiStore";
import { useLanguageStore } from "../../store/useLanguageStore";
import { translate } from "../../i18n";
import { toast } from "../../utils/toast";

interface CloudAiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenGuide: (provider: CloudAiProvider) => void;
}

export default function CloudAiKeyModal({
  isOpen,
  onClose,
  onOpenGuide,
}: CloudAiKeyModalProps) {
  const { colorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];
  useLanguageStore((s) => s.language);

  const {
    activeProvider,
    apiKeys,
    selectedModels,
    availableModels,
    setActiveProvider,
    setApiKey,
    removeApiKey,
    setSelectedModel,
    setAvailableModels,
    setMode,
  } = useCloudAiStore();

  const [selectedProvider, setSelectedProvider] =
    useState<CloudAiProvider>(activeProvider);
  const [draftKey, setDraftKey] = useState<string>(
    apiKeys[activeProvider] ?? "",
  );
  const [draftModel, setDraftModel] = useState<string>(
    selectedModels[activeProvider] ??
      CLOUD_PROVIDER_META[activeProvider].defaultModel,
  );
  const [showKey, setShowKey] = useState(false);
  const [isValidating, setIsValidating] = useState(false);
  const [isRefreshingModels, setIsRefreshingModels] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const meta = CLOUD_PROVIDER_META[selectedProvider];
  const savedKeyForProvider = apiKeys[selectedProvider];
  const modelOptions = availableModels[selectedProvider]?.length
    ? availableModels[selectedProvider]!
    : meta.models;

  const handleSelectProvider = (provider: CloudAiProvider) => {
    setSelectedProvider(provider);
    setDraftKey(apiKeys[provider] ?? "");
    const fallback =
      availableModels[provider]?.[0]?.id ??
      CLOUD_PROVIDER_META[provider].defaultModel;
    setDraftModel(selectedModels[provider] ?? fallback);
    setShowKey(false);
    setErrorMsg("");
  };

  const handleRefreshModels = async () => {
    const trimmed = draftKey.trim();
    if (!trimmed) {
      setErrorMsg(translate("cloudAi.enterKeyFirst", { provider: meta.name }));
      return;
    }
    setErrorMsg("");
    setIsRefreshingModels(true);
    try {
      const liveModels = await cloudAiService.validateKey(
        selectedProvider,
        trimmed,
      );
      if (liveModels.length > 0) {
        setAvailableModels(selectedProvider, liveModels);
        if (!liveModels.some((m) => m.id === draftModel)) {
          setDraftModel(liveModels[0].id);
        }
        toast.success(
          translate("cloudAi.loadedModelsToast", { count: liveModels.length }),
        );
      }
    } catch (error: any) {
      setErrorMsg(error?.message || "Failed to fetch models.");
    } finally {
      setIsRefreshingModels(false);
    }
  };

  const handleVerifyAndSave = async () => {
    const trimmed = draftKey.trim();
    if (!trimmed) {
      setErrorMsg(translate("cloudAi.enterKeyError", { provider: meta.name }));
      return;
    }

    setErrorMsg("");
    setIsValidating(true);
    try {
      const liveModels = await cloudAiService.validateKey(
        selectedProvider,
        trimmed,
      );
      if (liveModels.length > 0) {
        setAvailableModels(selectedProvider, liveModels);
      }
      const chosenModel =
        liveModels.length > 0 && !liveModels.some((m) => m.id === draftModel)
          ? liveModels[0].id
          : draftModel;
      setApiKey(selectedProvider, trimmed);
      setActiveProvider(selectedProvider);
      setSelectedModel(selectedProvider, chosenModel);
      setDraftModel(chosenModel);
      setMode("cloud");
      toast.success(
        translate("cloudAi.verifiedSavedToast", { provider: meta.name }),
      );
      onClose();
    } catch (error: any) {
      const msg = error?.message || "Failed to validate API key.";
      setErrorMsg(msg);
    } finally {
      setIsValidating(false);
    }
  };

  const handleRemoveKey = () => {
    removeApiKey(selectedProvider);
    setDraftKey("");
    setErrorMsg("");
    toast.info(translate("cloudAi.keyRemovedToast", { provider: meta.name }));
    onClose();
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      heightPercent={0.82}
      title={translate("cloudAi.modalTitle")}
      subtitle={translate("cloudAi.modalSubtitle")}
      titlePosition="left"
      paddingHorizontal="px-5"
      scrollContainer
      footer={
        meta.isImplemented ? (
          <View className="gap-2">
            <Button
              label={
                isValidating
                  ? translate("cloudAi.verifyingKey")
                  : translate("cloudAi.verifyAndSave")
              }
              variant="primary"
              leftIcon="checkmark-circle-outline"
              isFullWidth
              isLoading={isValidating}
              onPress={handleVerifyAndSave}
            />
            {savedKeyForProvider && (
              <Button
                label={translate("cloudAi.removeKey", {
                  provider: meta.shortLabel,
                })}
                variant="error"
                outline
                leftIcon="trash-outline"
                isFullWidth
                disabled={isValidating}
                onPress={handleRemoveKey}
              />
            )}
          </View>
        ) : undefined
      }
    >
      {/* Provider Selector */}
      <Txt
        variant="xs"
        weight="semibold"
        className="text-secondary uppercase mb-2"
        t="cloudAi.selectProvider"
      >
        Select Provider
      </Txt>
      <View className="flex-row gap-2 mb-4">
        {CLOUD_PROVIDER_LIST.map((item) => {
          const isSelected = item.id === selectedProvider;
          const hasSavedKey = Boolean(apiKeys[item.id]);
          return (
            <TouchableOpacity
              key={item.id}
              onPress={() => handleSelectProvider(item.id)}
              className={`flex-1 p-3 rounded-2xl border ${
                isSelected
                  ? "bg-primary/15 border-primary"
                  : "bg-base-200 border-base-300"
              }`}
            >
              <View className="flex-row items-center justify-between mb-1">
                <Txt
                  variant="sm"
                  weight="bold"
                  style={{
                    color: isSelected ? colors.primary : colors.baseContent,
                  }}
                >
                  {item.shortLabel}
                </Txt>
                {hasSavedKey && (
                  <Ionicons
                    name="checkmark-circle"
                    size={15}
                    color={colors.success}
                  />
                )}
              </View>
              <Badge
                label={
                  item.isImplemented
                    ? translate("common.ready")
                    : translate("common.soon")
                }
                variant={item.isImplemented ? "success" : "neutral"}
                soft
                size="sm"
              />
            </TouchableOpacity>
          );
        })}
      </View>

      {!meta.isImplemented ? (
        <View className="bg-base-200 border border-base-300 rounded-2xl p-4 mb-4">
          <View className="flex-row items-center mb-2">
            <Ionicons
              name="time-outline"
              size={20}
              color={colors.secondary}
              style={{ marginRight: 8 }}
            />
            <Txt
              variant="md"
              weight="bold"
              t="cloudAi.comingSoonTitle"
              params={{ provider: meta.name }}
            >
              {meta.name} Coming Soon
            </Txt>
          </View>
          <Txt
            variant="sm"
            className="text-secondary leading-5 mb-3"
            t="cloudAi.comingSoonDesc"
            params={{ provider: meta.name }}
          >
            Multi-provider routing is built in, and {meta.name} support will be
            enabled in an upcoming update. Select Groq above to use Cloud AI
            right now.
          </Txt>
          <TouchableOpacity
            onPress={() => onOpenGuide(selectedProvider)}
            className="flex-row items-center"
          >
            <Ionicons
              name="help-circle-outline"
              size={18}
              color={colors.primary}
              style={{ marginRight: 6 }}
            />
            <Txt
              variant="sm"
              weight="semibold"
              className="text-primary"
              t="cloudAi.howToGetProviderKey"
              params={{ provider: meta.shortLabel }}
            >
              How to get a {meta.shortLabel} API key
            </Txt>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          {savedKeyForProvider && (
            <View className="bg-success/10 border border-success/20 rounded-xl px-3.5 py-2.5 flex-row items-center justify-between mb-3">
              <View className="flex-row items-center">
                <Ionicons
                  name="checkmark-circle"
                  size={16}
                  color={colors.success}
                  style={{ marginRight: 8 }}
                />
                <Txt
                  variant="xs"
                  weight="semibold"
                  t="cloudAi.savedKeyLabel"
                  params={{ masked: maskApiKey(savedKeyForProvider) }}
                >
                  Saved key: {maskApiKey(savedKeyForProvider)}
                </Txt>
              </View>
              <Badge
                label={translate("cloudAi.savedLocally")}
                variant="success"
                soft
                size="sm"
              />
            </View>
          )}

          <Input
            label={translate("cloudAi.apiKeyLabel", { provider: meta.name })}
            value={draftKey}
            onChangeText={(text) => {
              setDraftKey(text);
              if (errorMsg) setErrorMsg("");
            }}
            placeholder={meta.keyPlaceholder}
            secureTextEntry={!showKey}
            autoCapitalize="none"
            autoCorrect={false}
            leftIcon="key-outline"
            rightIcon={showKey ? "eye-off-outline" : "eye-outline"}
            onRightIconPress={() => setShowKey((prev) => !prev)}
            helperText={meta.keyPrefixHint}
            error={errorMsg || undefined}
          />

          <TouchableOpacity
            onPress={() => onOpenGuide(selectedProvider)}
            className="flex-row items-center self-start mb-5 -mt-1 py-1"
          >
            <Ionicons
              name="help-circle-outline"
              size={18}
              color={colors.primary}
              style={{ marginRight: 6 }}
            />
            <Txt
              variant="sm"
              weight="semibold"
              className="text-primary"
              t="cloudAi.howToGetProviderKey"
              params={{ provider: meta.shortLabel }}
            >
              How to get a {meta.shortLabel} API key?
            </Txt>
          </TouchableOpacity>

          {/* Model Picker */}
          <View className="flex-row items-center justify-between mb-2">
            <Txt
              variant="xs"
              weight="semibold"
              className="text-secondary uppercase"
              t="cloudAi.modelLabel"
              params={{ provider: meta.shortLabel }}
            >
              {meta.shortLabel} Model
            </Txt>
            <TouchableOpacity
              onPress={handleRefreshModels}
              disabled={isRefreshingModels || isValidating}
              className="flex-row items-center py-0.5"
            >
              <Ionicons
                name="refresh-outline"
                size={14}
                color={colors.primary}
                style={{ marginRight: 4 }}
              />
              <Txt
                variant="xs"
                weight="semibold"
                className="text-primary"
                t={
                  isRefreshingModels
                    ? "cloudAi.loadingModels"
                    : "cloudAi.refreshModels"
                }
              >
                {isRefreshingModels ? "Loading..." : "Refresh Models"}
              </Txt>
            </TouchableOpacity>
          </View>
          <View className="flex-row flex-wrap gap-2 mb-6">
            {modelOptions.map((m) => {
              const isSelected = draftModel === m.id;
              return (
                <TouchableOpacity
                  key={m.id}
                  onPress={() => setDraftModel(m.id)}
                  className={`px-3.5 py-2 rounded-xl border ${
                    isSelected
                      ? "bg-primary/15 border-primary"
                      : "bg-base-200 border-base-300"
                  }`}
                >
                  <Txt
                    variant="sm"
                    weight="semibold"
                    style={{
                      color: isSelected ? colors.primary : colors.baseContent,
                    }}
                  >
                    {m.label}
                  </Txt>
                  <Txt variant="xs" className="text-secondary">
                    {m.id}
                  </Txt>
                </TouchableOpacity>
              );
            })}
          </View>
        </>
      )}
    </Drawer>
  );
}
