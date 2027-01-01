import React from "react";
import { View, Pressable, ActivityIndicator } from "react-native";
import { useColorScheme } from "nativewind";
import { Ionicons } from "@expo/vector-icons";
import { Colors } from "../../constants/Colors";
import { Txt } from "./Typography";

export interface SettingRowProps {
  icon: any;
  customIcon?: React.ReactNode;
  iconColor: string;
  iconBg: string;
  label: string;
  subtitle?: string;
  onPress?: () => void;
  rightElement?: React.ReactNode;
  showChevron?: boolean;
  isDestructive?: boolean;
  disabled?: boolean;
  isLoading?: boolean;
  className?: string;
}

export function SettingRow({
  icon,
  customIcon,
  iconColor,
  iconBg,
  label,
  subtitle,
  onPress,
  rightElement,
  showChevron = true,
  isDestructive = false,
  disabled = false,
  isLoading = false,
  className = "px-4",
}: SettingRowProps) {
  const { colorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];

  return (
    <Pressable
      onPress={onPress}
      className={`${className} flex-row items-center  py-3 active:opacity-70`}
      disabled={disabled || isLoading}
      style={{ opacity: disabled || isLoading ? 0.6 : 1 }}
    >
      <View
        className="w-10 h-10 rounded-xl items-center justify-center mr-3"
        style={{ backgroundColor: iconBg }}
      >
        {customIcon ?? <Ionicons name={icon} size={20} color={iconColor} />}
      </View>
      <View className="flex-1">
        <Txt
          className="font-semibold text-sm"
          style={{ color: isDestructive ? colors.error : colors.baseContent }}
        >
          {label}
        </Txt>
        {subtitle && (
          <Txt variant="xs" className="opacity-40 mt-0.5">
            {subtitle}
          </Txt>
        )}
      </View>
      {rightElement ??
        (isLoading ? (
          <ActivityIndicator
            size="small"
            color={isDestructive ? colors.error : colors.primary}
          />
        ) : showChevron ? (
          <Ionicons
            name="chevron-forward"
            size={16}
            color={colors.baseContent}
            style={{ opacity: 0.3 }}
          />
        ) : null)}
    </Pressable>
  );
}

export function SectionHeader({ title }: { title: string }) {
  return (
    <Txt
      variant="xs"
      className="font-bold opacity-40 uppercase tracking-widest px-1 pt-5 pb-2"
    >
      {title}
    </Txt>
  );
}

export function SettingDivider({ className = "mx-4" }: { className?: string }) {
  return <View className={`${className} h-px bg-base-300`} />;
}

export default SettingRow;
