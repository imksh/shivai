import React from "react";
import { TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as WebBrowser from "expo-web-browser";
import { useColorScheme } from "nativewind";
import { Colors } from "../../constants/Colors";
import Drawer from "../ui/Drawer";
import Button from "../ui/buttons/Button";
import Badge from "../ui/data-display/Badge";
import { Txt } from "../common/Typography";
import {
  CLOUD_PROVIDER_LIST,
  CLOUD_PROVIDER_META,
} from "../../services/cloudAi.service";
import type { CloudAiProvider } from "../../store/useCloudAiStore";
import { useLanguageStore } from "../../store/useLanguageStore";
import { translate } from "../../i18n";
import { toast } from "../../utils/toast";

interface AiKeyGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  provider: CloudAiProvider;
  onChangeProvider: (provider: CloudAiProvider) => void;
}

export default function AiKeyGuideModal({
  isOpen,
  onClose,
  provider,
  onChangeProvider,
}: AiKeyGuideModalProps) {
  const { colorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];
  useLanguageStore((s) => s.language);
  const meta = CLOUD_PROVIDER_META[provider];

  const handleOpenConsole = async () => {
    try {
      await WebBrowser.openBrowserAsync(meta.consoleUrl);
    } catch {
      toast.error(
        translate("cloudAi.openBrowserError", { url: meta.consoleUrl }),
      );
    }
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      heightPercent={0.78}
      title={translate("cloudAi.guideTitle")}
      subtitle={translate("cloudAi.guideSubtitle")}
      titlePosition="left"
      paddingHorizontal="px-5"
      scrollContainer
      footer={
        <View className="gap-2">
          <Button
            label={meta.consoleButtonLabel}
            variant="primary"
            leftIcon="open-outline"
            isFullWidth
            onPress={handleOpenConsole}
          />
          <Button
            label={translate("common.close")}
            variant="ghost"
            isFullWidth
            onPress={onClose}
          />
        </View>
      }
    >
      {/* Provider Switcher */}
      <View className="flex-row gap-2 mb-4">
        {CLOUD_PROVIDER_LIST.map((item) => {
          const active = item.id === provider;
          return (
            <TouchableOpacity
              key={item.id}
              onPress={() => onChangeProvider(item.id)}
              className={`px-3 py-2 rounded-xl border flex-row items-center ${
                active
                  ? "bg-primary/15 border-primary"
                  : "bg-base-200 border-base-300"
              }`}
            >
              <Txt
                variant="sm"
                weight="semibold"
                style={{ color: active ? colors.primary : colors.baseContent }}
              >
                {item.shortLabel}
              </Txt>
              {!item.isImplemented && (
                <Badge
                  label={translate("common.soon")}
                  variant="neutral"
                  soft
                  size="sm"
                  className="ml-1.5"
                />
              )}
            </TouchableOpacity>
          );
        })}
      </View>

      <View className="bg-base-200 rounded-2xl p-4 border border-base-300 mb-4">
        <View className="flex-row items-center justify-between mb-3">
          <Txt
            variant="md"
            weight="bold"
            t="cloudAi.setupStepsTitle"
            params={{ provider: meta.name }}
          >
            {meta.name} Setup Steps
          </Txt>
          <Badge
            label={
              meta.isImplemented
                ? translate("common.supported")
                : translate("common.comingSoon")
            }
            variant={meta.isImplemented ? "success" : "neutral"}
            soft
            size="sm"
          />
        </View>

        {meta.guideSteps.map((step, index) => (
          <View
            key={`${meta.id}-step-${index}`}
            className={`flex-row items-start ${
              index < meta.guideSteps.length - 1 ? "mb-3.5" : ""
            }`}
          >
            <View
              className="w-6 h-6 rounded-full items-center justify-center mr-3 mt-0.5"
              style={{ backgroundColor: colors.primary }}
            >
              <Txt
                variant="xs"
                weight="bold"
                style={{ color: colors.primaryContent }}
              >
                {index + 1}
              </Txt>
            </View>
            <Txt variant="sm" className="flex-1 leading-5 text-base-content">
              {step}
            </Txt>
          </View>
        ))}
      </View>

      <View className="bg-primary/10 border border-primary/20 rounded-2xl p-3.5 flex-row items-start mb-4">
        <Ionicons
          name="shield-checkmark-outline"
          size={18}
          color={colors.primary}
          style={{ marginRight: 10, marginTop: 2 }}
        />
        <Txt variant="xs" className="flex-1 leading-4 text-base-content">
          {meta.guideNote}
        </Txt>
      </View>
    </Drawer>
  );
}
