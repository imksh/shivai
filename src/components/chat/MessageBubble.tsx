import React, { memo, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useColorScheme } from "nativewind";
import * as Speech from "expo-speech";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import LottieView from "lottie-react-native";
import TypingAnimation from "@/assets/animations/typing.json";

import { Colors } from "../../constants/Colors";
import { useClearableSelectable } from "../../utils/textSelection";
import { translate } from "../../i18n";
import { useLanguageStore } from "../../store/useLanguageStore";
import { useGoogleSearchStore } from "../../store/useGoogleSearchStore";
import { FontFamily, Txt } from "../common/Typography";
import ImageViewer from "../ui/data-display/ImageViewer";
import { AiMarkdownRenderer } from "./AiMarkdownRenderer";

interface MessageBubbleProps {
  role: "user" | "assistant" | "system";
  content: string;
  attachedMedia?: {
    type: string;
    path: string;
    name: string;
    extractedText?: string;
  };
}

function MessageBubble({ role, content, attachedMedia }: MessageBubbleProps) {
  const { colorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];
  const isUser = role === "user";

  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isSpeechLoading, setIsSpeechLoading] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [isImageViewerVisible, setImageViewerVisible] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const speechAttemptRef = useRef(0);
  const language = useLanguageStore((s) => s.language);
  const isSelectable = useClearableSelectable();

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      if (speechAttemptRef.current > 0) {
        void Speech.stop();
      }
    };
  }, []);

  if (role === "system") return null;

  const isImageAttachment = Boolean(
    attachedMedia &&
    (attachedMedia.type?.toLowerCase().startsWith("image") ||
      /\.(png|jpe?g|webp|gif|bmp|heic|heif)$/i.test(
        attachedMedia.name || attachedMedia.path,
      )),
  );

  const formatForSpeech = (raw: string): string => {
    return raw
      .replace(/```[\s\S]*?```/g, " code snippet ")
      .replace(/`([^`\n]+)`/g, "$1")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/^#{1,6}\s+/gm, "")
      .replace(/\*\*([^*\n]+)\*\*|__([^_\n]+)__|\*([^*\n]+)\*/g, "$1$2$3")
      .replace(/^\s*[-*+]\s+/gm, "")
      .replace(/\n{2,}/g, ". ")
      .replace(/\s+/g, " ")
      .trim();
  };

  const handleSpeak = async () => {
    if (isSpeaking || isSpeechLoading) {
      speechAttemptRef.current += 1;
      setIsSpeechLoading(false);
      setIsSpeaking(false);
      await Speech.stop();
      return;
    }

    const rawSpokenText = formatForSpeech(content);
    if (!rawSpokenText) return;
    const maxLen = Math.min(Speech.maxSpeechInputLength || 4000, 3900);
    const spokenText =
      rawSpokenText.length > maxLen
        ? rawSpokenText.slice(0, maxLen)
        : rawSpokenText;

    const attemptId = ++speechAttemptRef.current;
    setIsSpeechLoading(true);
    setIsSpeaking(false);

    try {
      if (await Speech.isSpeakingAsync()) {
        await Speech.stop();
      }
    } catch {
      // Ignore native stop/isSpeaking error
    }

    if (speechAttemptRef.current !== attemptId) return;

    Speech.speak(spokenText, {
      rate: 1.0,
      language: language === "hi" ? "hi-IN" : "en-US",
      onStart: () => {
        if (speechAttemptRef.current !== attemptId) return;
        setIsSpeechLoading(false);
        setIsSpeaking(true);
      },
      onDone: () => {
        if (speechAttemptRef.current !== attemptId) return;
        setIsSpeechLoading(false);
        setIsSpeaking(false);
      },
      onStopped: () => {
        if (speechAttemptRef.current !== attemptId) return;
        setIsSpeechLoading(false);
        setIsSpeaking(false);
      },
      onError: () => {
        if (speechAttemptRef.current !== attemptId) return;
        setIsSpeechLoading(false);
        setIsSpeaking(false);
      },
    });
  };

  const handleCopy = async () => {
    await Clipboard.setStringAsync(content);
    setIsCopied(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setIsCopied(false), 1800);
  };

  const handleGoogleSearch = () => {
    const cleaned = content
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/[#>*_`[\]()]/g, " ")
      .split(/\n+/)
      .map((line) => line.trim())
      .find(Boolean);
    const query = cleaned ? cleaned.slice(0, 75).trim() : "";
    useGoogleSearchStore.getState().openSearch({
      initialQuery: query,
      autoSearchInitialQuery: Boolean(query),
    });
  };

  const renderStandaloneAttachment = () => {
    if (!attachedMedia) return null;

    if (isImageAttachment) {
      return (
        <TouchableOpacity
          activeOpacity={0.88}
          onPress={() => setImageViewerVisible(true)}
          style={{
            borderRadius: 18,
            overflow: "hidden",
            borderWidth: 1,
            borderColor: colors.base300,
            backgroundColor: colors.base200,
            shadowColor: "#000",
            shadowOpacity: 0.08,
            shadowRadius: 8,
            shadowOffset: { width: 0, height: 2 },
            elevation: 2,
          }}
        >
          <Image
            source={{ uri: attachedMedia.path }}
            style={{
              width: 220,
              height: 175,
              backgroundColor: colors.base300,
            }}
            resizeMode="cover"
          />
          <View
            style={{
              position: "absolute",
              right: 8,
              bottom: 8,
              width: 28,
              height: 28,
              borderRadius: 14,
              backgroundColor: "rgba(0,0,0,0.52)",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Ionicons name="expand-outline" size={14} color="#FFFFFF" />
          </View>
        </TouchableOpacity>
      );
    }

    return (
      <TouchableOpacity
        activeOpacity={0.82}
        onPress={() =>
          router.push({
            pathname: "/doc-viewer",
            params: {
              url: attachedMedia.path,
              name: attachedMedia.name,
              mimeType: attachedMedia.type,
              ...(attachedMedia.extractedText
                ? { content: attachedMedia.extractedText.slice(0, 8000) }
                : {}),
            },
          })
        }
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: 12,
          paddingVertical: 10,
          borderRadius: 16,
          backgroundColor: colors.base200,
          borderWidth: 1,
          borderColor: colors.base300,
          maxWidth: 270,
        }}
      >
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: 10,
            alignItems: "center",
            justifyContent: "center",
            marginRight: 10,
            backgroundColor: `${colors.primary}18`,
          }}
        >
          <Ionicons
            name="document-text-outline"
            size={18}
            color={colors.primary}
          />
        </View>
        <View style={{ flexShrink: 1, minWidth: 100, marginRight: 8 }}>
          <Txt
            variant="xs"
            weight="semibold"
            numberOfLines={1}
            style={{ color: colors.baseContent, fontSize: 13 }}
          >
            {attachedMedia.name || translate("viewer.documentLabel")}
          </Txt>
          <Txt variant="xs" style={{ fontSize: 11, color: colors.secondary }}>
            {translate("viewer.tapToView")}
          </Txt>
        </View>
        <Ionicons name="open-outline" size={16} color={colors.secondary} />
      </TouchableOpacity>
    );
  };

  const hasText = content.trim().length > 0;
  const isTyping = !isUser && content === "";

  return (
    <View
      style={{
        marginBottom: 18,
        width: "100%",
        alignItems: isUser ? "flex-end" : "flex-start",
      }}
    >
      {isUser ? (
        <View
          style={{
            maxWidth: "86%",
            alignItems: "flex-end",
            gap: 6,
          }}
        >
          {renderStandaloneAttachment()}

          {hasText && (
            <TouchableOpacity
              activeOpacity={0.85}
              onLongPress={() => void handleCopy()}
              style={{
                backgroundColor: colors.primary,
                paddingHorizontal: 16,
                paddingVertical: 11,
                borderRadius: 20,
                borderBottomRightRadius: 6,
              }}
            >
              <Text
                style={{
                  color: colors.primaryContent,
                  fontFamily: FontFamily.regular,
                  fontSize: 15.5,
                  lineHeight: 22,
                  includeFontPadding: false,
                }}
              >
                {content}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      ) : isTyping ? (
        <View
          style={{
            alignSelf: "flex-start",
            backgroundColor: colors.base200,
            borderWidth: 1,
            borderColor: colors.base300,
            paddingHorizontal: 14,
            paddingVertical: 10,
            borderRadius: 20,
            borderBottomLeftRadius: 6,
          }}
        >
          <LottieView
            source={TypingAnimation}
            autoPlay
            loop
            style={{ width: 42, height: 22 }}
          />
        </View>
      ) : (
        <View style={{ width: "100%", gap: 6 }}>
          {renderStandaloneAttachment()}

          <View
            style={{
              width: "100%",
              backgroundColor: colors.base200,
              borderWidth: 1,
              borderColor: colors.base300,
              paddingHorizontal: 16,
              paddingVertical: 14,
              borderRadius: 20,
              borderBottomLeftRadius: 6,
            }}
          >
            <AiMarkdownRenderer content={content} selectable={isSelectable} />
          </View>

          {content.length > 0 && (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 4,
                paddingLeft: 4,
              }}
            >
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => void handleSpeak()}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  paddingHorizontal: 8,
                  paddingVertical: 4,
                  borderRadius: 8,
                }}
              >
                {isSpeechLoading ? (
                  <ActivityIndicator size={17} color={colors.primary} />
                ) : (
                  <Ionicons
                    name={
                      isSpeaking
                        ? "stop-circle-outline"
                        : "volume-medium-outline"
                    }
                    size={17}
                    color={isSpeaking ? colors.primary : colors.secondary}
                  />
                )}
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => void handleCopy()}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  paddingHorizontal: 8,
                  paddingVertical: 4,
                  borderRadius: 8,
                  gap: 4,
                }}
              >
                <Ionicons
                  name={isCopied ? "checkmark-outline" : "copy-outline"}
                  size={17}
                  color={isCopied ? colors.primary : colors.secondary}
                />
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={handleGoogleSearch}
                accessibilityLabel={translate("googleSearch.searchLabel")}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  paddingHorizontal: 8,
                  paddingVertical: 4,
                  borderRadius: 8,
                }}
              >
                <Ionicons
                  name="logo-google"
                  size={15}
                  color={colors.secondary}
                />
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}

      {attachedMedia && isImageAttachment ? (
        <ImageViewer
          images={[{ uri: attachedMedia.path }]}
          imageIndex={0}
          visible={isImageViewerVisible}
          onRequestClose={() => setImageViewerVisible(false)}
        />
      ) : null}
    </View>
  );
}

/**
 * Memoized wrapper so that already-completed messages do not re-render
 * while a new token is streaming into the last assistant message.
 *
 * Only re-renders if role, content, or attachment actually changed.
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
