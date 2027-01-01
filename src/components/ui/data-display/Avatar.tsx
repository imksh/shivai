import React, { useState } from "react";
import { View, ViewProps } from "react-native";
import { Image, ImageProps } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useColorScheme } from "nativewind";
import { Colors } from "../../../constants/Colors";
import { Txt } from "../../common/Typography";

export interface AvatarProps extends ViewProps {
  url?: string | null;
  fallbackSource?: ImageProps["source"];
  initials?: string;
  name?: string;
  size?: number;
}

function getInitials(initials?: string, name?: string): string {
  if (initials?.trim()) {
    return initials.trim().substring(0, 2).toUpperCase();
  }
  const parts = name?.trim().split(/\s+/).filter(Boolean) ?? [];
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export default function Avatar({
  url,
  fallbackSource,
  initials,
  name,
  size = 48,
  style,
  ...props
}: AvatarProps) {
  const { colorScheme } = useColorScheme();
  const theme = Colors[colorScheme ?? "light"];
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [fallbackFailed, setFallbackFailed] = useState(false);

  const showImage = Boolean(url) && failedUrl !== url;
  const showFallbackImage =
    !showImage && Boolean(fallbackSource) && !fallbackFailed;
  const displayInitials = getInitials(initials, name);

  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: theme.base300,
          overflow: "hidden",
          alignItems: "center",
          justifyContent: "center",
        },
        style,
      ]}
      {...props}
    >
      {showImage ? (
        <Image
          source={{ uri: url! }}
          style={{ width: "100%", height: "100%" }}
          contentFit="cover"
          onError={() => setFailedUrl(url ?? null)}
        />
      ) : showFallbackImage ? (
        <Image
          source={fallbackSource}
          style={{ width: "100%", height: "100%" }}
          contentFit="cover"
          onError={() => setFallbackFailed(true)}
        />
      ) : displayInitials ? (
        <Txt
          color={theme.baseContent}
          weight="semibold"
          style={{ fontSize: size * 0.4 }}
        >
          {displayInitials}
        </Txt>
      ) : (
        <Ionicons name="person" size={size * 0.5} color={theme.baseContent} />
      )}
    </View>
  );
}
