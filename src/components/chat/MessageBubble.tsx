import React from "react";
import { View, Text, TouchableOpacity, Pressable } from "react-native";
import { useColorScheme } from "nativewind";
import { Colors } from "../../constants/Colors";
import { HStack } from "../ui/layout/Stack";
import * as Speech from "expo-speech";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { toast } from "../../utils/toast";

interface MessageBubbleProps {
  role: "user" | "assistant" | "system";
  content: string;
}

export default function MessageBubble({ role, content }: MessageBubbleProps) {
  const { colorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];
  const isUser = role === "user";

  if (role === "system") return null; // We usually don't display system prompts

  const handleSpeak = () => {
    Speech.speak(content, { rate: 1.0 });
  };

  const handleCopy = async () => {
    await Clipboard.setStringAsync(content);
    toast.success("Copied to clipboard");
  };

  return (
    <View
      style={{
        marginBottom: 16,
        width: "100%",
        alignItems: isUser ? "flex-end" : "flex-start",
      }}
    >
      <HStack
        align="flex-end"
        spacing={8}
        style={{
          flexDirection: isUser ? "row-reverse" : "row",
          maxWidth: "90%",
        }}
      >
        <Pressable
        onLongPress={handleCopy}
          style={{
            flexDirection: "column",
            alignItems: isUser ? "flex-end" : "flex-start",
          }}
        >
          <View
            style={{
              backgroundColor: isUser ? colors.primary : colors.base200,
              paddingHorizontal: 16,
              paddingVertical: 12,
              borderRadius: 20,
              borderBottomRightRadius: isUser ? 4 : 20,
              borderBottomLeftRadius: isUser ? 20 : 4,
            }}
          >
            <Text
              style={{
                color: isUser ? "white" : colors.baseContent,
                fontSize: 16,
                lineHeight: 24,
              }}
            >
              {content}
            </Text>
          </View>
          {!isUser && content.length > 0 && (
            <View style={{ flexDirection: "row", marginTop: 6, marginLeft: 4 }}>
              <TouchableOpacity onPress={handleSpeak} style={{ padding: 4 }}>
                <Ionicons
                  name="volume-medium-outline"
                  size={18}
                  color={colors.secondary}
                />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleCopy}
                style={{ padding: 4, marginLeft: 8 }}
              >
                <Ionicons
                  name="copy-outline"
                  size={18}
                  color={colors.secondary}
                />
              </TouchableOpacity>
            </View>
          )}
        </Pressable>
      </HStack>
    </View>
  );
}
