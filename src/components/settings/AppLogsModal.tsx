import React, { useState } from "react";
import { ScrollView, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { useColorScheme } from "nativewind";
import { Colors } from "../../constants/Colors";
import Drawer from "../ui/Drawer";
import Button from "../ui/buttons/Button";
import Badge from "../ui/data-display/Badge";
import { Txt } from "../common/Typography";
import {
  type AppLogEntry,
  type LogLevel,
  useLogStore,
} from "../../store/useLogStore";
import { toast } from "../../utils/toast";
import { translate } from "../../i18n";
import { useLanguageStore } from "../../store/useLanguageStore";

interface AppLogsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type LogFilter = "all" | "error" | "info";

function formatTime(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

function getLevelVariant(
  level: LogLevel,
): "error" | "warning" | "info" | "neutral" {
  switch (level) {
    case "error":
      return "error";
    case "warn":
      return "warning";
    case "info":
      return "info";
    default:
      return "neutral";
  }
}

export default function AppLogsModal({ isOpen, onClose }: AppLogsModalProps) {
  const { colorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];
  useLanguageStore((s) => s.language);
  const { logs, clearLogs } = useLogStore();
  const [filter, setFilter] = useState<LogFilter>("all");

  const filteredLogs = logs.filter((entry) => {
    if (filter === "all") return true;
    if (filter === "error")
      return entry.level === "error" || entry.level === "warn";
    return entry.level === "info" || entry.level === "debug";
  });

  const handleCopyLogs = async () => {
    if (filteredLogs.length === 0) {
      toast.info(translate("logs.noLogsToCopy"));
      return;
    }
    const text = filteredLogs
      .map(
        (item: AppLogEntry) =>
          `[${formatTime(item.timestamp)}] [${item.level.toUpperCase()}] [${item.tag}] ${item.message}${
            item.details ? `\n${item.details}` : ""
          }`,
      )
      .join("\n\n");
    await Clipboard.setStringAsync(text);
    toast.success(translate("logs.copiedToast"));
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      heightPercent={0.85}
      title={translate("logs.title")}
      subtitle={
        logs.length === 1
          ? translate("logs.subtitleOne")
          : translate("logs.subtitle", { count: logs.length })
      }
      titlePosition="left"
      paddingHorizontal="px-5"
      scrollContainer={false}
      footer={
        <View className="flex-row gap-2">
          <View className="flex-1">
            <Button
              label={translate("logs.copyLogs")}
              variant="primary"
              leftIcon="copy-outline"
              isFullWidth
              onPress={handleCopyLogs}
            />
          </View>
          <View className="flex-1">
            <Button
              label={translate("common.clear")}
              variant="error"
              outline
              leftIcon="trash-outline"
              isFullWidth
              onPress={() => {
                clearLogs();
                toast.info(translate("logs.clearedToast"));
              }}
            />
          </View>
        </View>
      }
    >
      {/* Filter Chips */}
      <View className="flex-row gap-2 mb-3">
        {(
          [
            { id: "all", label: translate("logs.filterAll") },
            { id: "error", label: translate("logs.filterErrors") },
            { id: "info", label: translate("logs.filterInfo") },
          ] as { id: LogFilter; label: string }[]
        ).map((tab) => {
          const active = filter === tab.id;
          return (
            <TouchableOpacity
              key={tab.id}
              onPress={() => setFilter(tab.id)}
              className={`px-3 py-1.5 rounded-xl border ${
                active
                  ? "bg-primary/15 border-primary"
                  : "bg-base-200 border-base-300"
              }`}
            >
              <Txt
                variant="xs"
                weight="semibold"
                style={{ color: active ? colors.primary : colors.baseContent }}
              >
                {tab.label}
              </Txt>
            </TouchableOpacity>
          );
        })}
      </View>

      <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
        {filteredLogs.length === 0 ? (
          <View className="bg-base-200 border border-base-300 rounded-2xl p-6 items-center justify-center mt-4">
            <Ionicons
              name="document-text-outline"
              size={28}
              color={colors.secondary}
            />
            <Txt
              variant="sm"
              weight="semibold"
              className="mt-2 text-base-content"
              t="logs.emptyTitle"
            >
              No logs yet
            </Txt>
            <Txt
              variant="xs"
              className="text-secondary text-center mt-1"
              t="logs.emptyDesc"
            >
              Cloud AI requests, key checks, and errors will appear here.
            </Txt>
          </View>
        ) : (
          filteredLogs.map((entry) => (
            <View
              key={entry.id}
              className="bg-base-200 border border-base-300 rounded-xl p-3 mb-2.5"
            >
              <View className="flex-row items-center justify-between mb-1.5">
                <View className="flex-row items-center gap-1.5">
                  <Badge
                    label={entry.level.toUpperCase()}
                    variant={getLevelVariant(entry.level)}
                    soft
                    size="sm"
                  />
                  <Txt variant="xs" weight="bold" className="text-primary">
                    [{entry.tag}]
                  </Txt>
                </View>
                <Txt variant="xs" className="text-secondary">
                  {formatTime(entry.timestamp)}
                </Txt>
              </View>
              <Txt variant="sm" weight="medium" className="text-base-content">
                {entry.message}
              </Txt>
              {entry.details && (
                <View className="bg-base-100 border border-base-300 rounded-lg p-2 mt-2">
                  <Txt
                    variant="xs"
                    className="text-secondary"
                    style={{ fontFamily: "monospace" }}
                  >
                    {entry.details}
                  </Txt>
                </View>
              )}
            </View>
          ))
        )}
      </ScrollView>
    </Drawer>
  );
}
