import React, { memo, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  Pressable,
  Platform,
  Image,
} from "react-native";
import { useColorScheme } from "nativewind";
import { Colors } from "../../constants/Colors";
import { HStack } from "../ui/layout/Stack";
import * as Speech from "expo-speech";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { toast } from "../../utils/toast";
import Markdown from "react-native-markdown-display";
import LottieView from "lottie-react-native";
import TypingAnimation from "@/assets/animations/typing.json";
import CodeBlock from "./CodeBlock";

interface MessageBubbleProps {
  role: "user" | "assistant" | "system";
  content: string;
  attachedMedia?: {
    type: string;
    path: string;
    name: string;
  };
}

function MessageBubble({ role, content, attachedMedia }: MessageBubbleProps) {
  const { colorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];
  const isUser = role === "user";

  const [isSpeaking, setIsSpeaking] = useState(false);

  if (role === "system") return null; // We usually don't display system prompts

  const handleSpeak = () => {
    if (isSpeaking) {
      Speech.stop();
      setIsSpeaking(false);
    } else {
      Speech.speak(content, {
        rate: 1.0,
        onStart: () => setIsSpeaking(true),
        onDone: () => setIsSpeaking(false),
        onStopped: () => setIsSpeaking(false),
        onError: () => setIsSpeaking(false),
      });
    }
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
              overflow: "hidden",
            }}
          >
            {attachedMedia && attachedMedia.type?.startsWith("image") && (
              <Image
                source={{ uri: attachedMedia.path }}
                style={{
                  width: 150,
                  height: 150,
                  borderRadius: 12,
                  marginBottom: content ? 8 : 0,
                  backgroundColor: colors.base300,
                }}
                resizeMode="cover"
              />
            )}
            {isUser ? (
              <Text
                style={{
                  color: "white",
                  fontSize: 16,
                  lineHeight: 24,
                }}
              >
                {content}
              </Text>
            ) : content === "" ? (
              <LottieView
                source={TypingAnimation}
                autoPlay
                loop
                style={{ width: 40, height: 24 }}
              />
            ) : (
              <Markdown
                style={{
                  body: {
                    color: colors.baseContent,
                    fontSize: 15.5,
                    lineHeight: 25,
                  },
                  paragraph: { marginBottom: 6, marginTop: 0 },
                  heading1: {
                    color: colors.baseContent,
                    fontSize: 20,
                    fontWeight: "700",
                    marginTop: 12,
                    marginBottom: 6,
                    lineHeight: 28,
                  },
                  heading2: {
                    color: colors.baseContent,
                    fontSize: 17,
                    fontWeight: "700",
                    marginTop: 10,
                    marginBottom: 5,
                    lineHeight: 24,
                  },
                  heading3: {
                    color: colors.baseContent,
                    fontSize: 15.5,
                    fontWeight: "600",
                    marginTop: 8,
                    marginBottom: 4,
                  },
                  strong: { fontWeight: "700", color: colors.baseContent },
                  em: { fontStyle: "italic", color: colors.secondary },
                  bullet_list: { marginBottom: 6, marginTop: 4 },
                  ordered_list: { marginBottom: 6, marginTop: 4 },
                  list_item: { marginBottom: 4 },
                  bullet_list_icon: {
                    color: colors.primary,
                    marginRight: 6,
                    fontSize: 15,
                  },
                  ordered_list_icon: {
                    color: colors.primary,
                    marginRight: 6,
                    fontSize: 15,
                  },
                  code_inline: {
                    backgroundColor: colors.base300,
                    paddingHorizontal: 6,
                    paddingVertical: 2,
                    borderRadius: 5,
                    color: colors.primary,
                    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
                    fontSize: 13.5,
                  },
                  fence: {
                    backgroundColor: colors.base300,
                    padding: 10,
                    borderRadius: 10,
                    color: colors.baseContent,
                    marginTop: 8,
                    marginBottom: 8,
                  },
                  blockquote: {
                    backgroundColor: colors.base300,
                    borderLeftColor: colors.primary,
                    borderLeftWidth: 3,
                    paddingHorizontal: 12,
                    paddingVertical: 6,
                    borderRadius: 4,
                    marginVertical: 6,
                  },
                  hr: {
                    backgroundColor: colors.base300,
                    height: 1,
                    marginVertical: 10,
                  },
                  table: {
                    borderWidth: 1,
                    borderColor: colors.base300,
                    borderRadius: 6,
                    marginVertical: 8,
                  },
                  th: {
                    backgroundColor: colors.base200,
                    padding: 8,
                    fontWeight: "700",
                  },
                  td: {
                    padding: 8,
                    borderTopWidth: 1,
                    borderColor: colors.base300,
                  },
                  link: {
                    color: colors.primary,
                    textDecorationLine: "underline",
                  },
                }}
                rules={{
                  fence: (node, children, parent, styles) => {
                    const code = node.content?.trimEnd() || "";
                    const lang = (node.info || "text").toLowerCase().trim();
                    return (
                      <CodeBlock
                        key={node.key}
                        code={code}
                        language={lang}
                        isDark={colorScheme === "dark"}
                      />
                    );
                  },
                }}
              >
                {content}
              </Markdown>
            )}
          </View>
          {!isUser && content.length > 0 && (
            <View style={{ flexDirection: "row", marginTop: 6, marginLeft: 4 }}>
              <TouchableOpacity onPress={handleSpeak} style={{ padding: 4 }}>
                <Ionicons
                  name={
                    isSpeaking ? "stop-circle-outline" : "volume-medium-outline"
                  }
                  size={18}
                  color={isSpeaking ? colors.primary : colors.secondary}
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

/**
 * Memoized wrapper so that already-completed messages do not re-render
 * while a new token is streaming into the last assistant message.
 *
 * Only re-renders if role or content actually changed.
 */
function propsAreEqual(
  prev: MessageBubbleProps,
  next: MessageBubbleProps,
): boolean {
  return (
    prev.role === next.role &&
    prev.content === next.content &&
    prev.attachedMedia === next.attachedMedia
  );
}

export default memo(MessageBubble, propsAreEqual);
