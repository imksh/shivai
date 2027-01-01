import React, { useMemo } from "react";
import { View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useColorScheme } from "nativewind";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Toast, {
  BaseToast,
  type BaseToastProps,
  type ToastConfig,
} from "react-native-toast-message";
import { Colors, type ThemeColorScheme } from "../../constants/Colors";
import { FontFamily } from "./Typography";

type ToastVariant = "success" | "error" | "info";

function renderThemedToast(
  variant: ToastVariant,
  scheme: ThemeColorScheme,
  props: BaseToastProps,
) {
  const colors = Colors[scheme];
  const isDark = scheme === "dark";

  const accentByVariant: Record<
    ToastVariant,
    { color: string; icon: keyof typeof Ionicons.glyphMap }
  > = {
    success: { color: colors.success, icon: "checkmark-circle" },
    error: { color: colors.error, icon: "alert-circle" },
    info: { color: colors.primary, icon: "information-circle" },
  };

  const { color: accentColor, icon } = accentByVariant[variant];

  return (
    <BaseToast
      {...props}
      style={{
        borderLeftWidth: 4,
        borderLeftColor: accentColor,
        backgroundColor: isDark ? colors.base200 : colors.base100,
        borderWidth: 1,
        borderColor: colors.base300,
        borderRadius: 16,
        minHeight: 58,
        height: "auto",
        width: "92%",
        paddingVertical: 10,
        paddingLeft: 12,
        paddingRight: 8,
        alignItems: "center",
        shadowColor: "#000",
        shadowOpacity: isDark ? 0.45 : 0.12,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 4 },
        elevation: 6,
      }}
      contentContainerStyle={{
        paddingHorizontal: 10,
        paddingVertical: 0,
      }}
      renderLeadingIcon={() => (
        <View
          style={{
            width: 32,
            height: 32,
            borderRadius: 10,
            backgroundColor: `${accentColor}1E`,
            alignItems: "center",
            justifyContent: "center",
            alignSelf: "center",
          }}
        >
          <Ionicons name={icon} size={18} color={accentColor} />
        </View>
      )}
      text1NumberOfLines={2}
      text2NumberOfLines={3}
      text1Style={{
        fontFamily: FontFamily.semibold,
        fontSize: 13.5,
        fontWeight: "600",
        color: colors.baseContent,
      }}
      text2Style={{
        fontFamily: FontFamily.regular,
        fontSize: 12,
        color: colors.secondary,
        marginTop: 2,
      }}
    />
  );
}

/**
 * Root toast host automatically synchronized with Light and Dark app themes.
 */
export default function ThemedToast() {
  const { colorScheme } = useColorScheme();
  const activeScheme: ThemeColorScheme =
    colorScheme === "dark" ? "dark" : "light";
  const insets = useSafeAreaInsets();

  const config = useMemo<ToastConfig>(
    () => ({
      success: (props) => renderThemedToast("success", activeScheme, props),
      error: (props) => renderThemedToast("error", activeScheme, props),
      info: (props) => renderThemedToast("info", activeScheme, props),
    }),
    [activeScheme],
  );

  return <Toast config={config} topOffset={Math.max(insets.top, 24) + 8} />;
}
