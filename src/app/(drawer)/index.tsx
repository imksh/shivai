import React, { useState, useRef } from "react";
import {
  View,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TouchableOpacity,
  TextInput,
} from "react-native";

import { useColorScheme } from "nativewind";
import { Colors } from "../../constants/Colors";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useChatStore } from "../../store/useChatStore";
import { useDocumentStore } from "../../store/useDocumentStore";
import { usePersonalizationStore } from "../../store/usePersonalizationStore";
import { aiService } from "../../services/ai.service";
import { documentService } from "../../services/document.service";
import { toast } from "../../utils/toast";

import MessageBubble from "../../components/chat/MessageBubble";
import { Txt } from "../../components/common/Typography";
import { Ionicons } from "@expo/vector-icons";
import Badge from "@/components/ui/data-display/Badge";
import Avatar from "@/components/ui/data-display/Avatar";

export default function ChatScreen() {
  const { colorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];
  const insets = useSafeAreaInsets();

  const [inputText, setInputText] = useState("");
  const scrollViewRef = useRef<ScrollView>(null);

  const {
    messages,
    addMessage,
    updateLastMessage,
    setIsGenerating,
  } = useChatStore();
  const { documents } = useDocumentStore();

  const handleSend = async () => {
    const text = inputText.trim();
    if (!text) return;

    addMessage({
      id: Date.now().toString(),
      role: "user",
      content: text,
    });

    setInputText("");
    setIsGenerating(true);

    const systemContext = usePersonalizationStore
      .getState()
      .getFormattedSystemPrompt();
    let finalPrompt = text;

    if (documents.length > 0) {
      const context = documentService.searchDocuments(text, documents);
      if (context) {
        finalPrompt = `${context}\n\nUser Question: ${text}`;
        toast.success("Searched local documents");
      }
    }

    if (systemContext) {
      finalPrompt = `${systemContext}\n${finalPrompt}`;
    }

    addMessage({
      id: (Date.now() + 1).toString(),
      role: "assistant",
      content: "",
    });

    let streamedContent = "";

    try {
      await aiService.generateResponse(
        finalPrompt,
        (token) => {
          streamedContent += token;
          updateLastMessage(streamedContent);
        },
        () => {
          setIsGenerating(false);
        },
      );
    } catch {
      updateLastMessage(
        "Error: Please make sure you have an active model downloaded and selected in the Models tab.",
      );
      setIsGenerating(false);
    }
  };

  const headerHeightOffset = Platform.OS === "ios" ? 90 : 64 + insets.top;

  return (
    <View className="flex-1 bg-base-100">
      <KeyboardAvoidingView
        className="flex-1"
        behavior="padding"
        keyboardVerticalOffset={headerHeightOffset}
      >
        {/* Messages List */}
        <ScrollView
          ref={scrollViewRef}
          className="flex-1"
          contentContainerStyle={{
            padding: 16,
            paddingBottom: 24,
            flexGrow: 1,
          }}
          onContentSizeChange={() =>
            scrollViewRef.current?.scrollToEnd({ animated: true })
          }
        >
          {messages.length === 0 ? (
            <View className="flex-1 justify-center items-center px-5">
              <View className="w-16 h-16 rounded-full bg-base-200 items-center justify-center mb-4">
                {/* <Ionicons name="sparkles" size={32} color={colors.primary} /> */}
                <Avatar url="https://res.cloudinary.com/ddwijawuc/image/upload/v1784397422/Screenshot_2026-07-18_at_11.26.53_PM_mubmqa.png" />
              </View>
              <Badge
                label="Privacy Matters"
                variant="primary"
                soft
                size="sm"
                className="mx-auto mb-2"
              />
              <Txt
                variant="xl"
                weight="bold"
                className="text-center text-base-content mb-2"
              >
                ShivAi Local Assistant
              </Txt>
              <Txt variant="base" className="text-secondary text-center mb-8">
                100% Privacy-First & Offline AI
              </Txt>
            </View>
          ) : (
            messages.map((msg) => (
              <MessageBubble
                key={msg.id}
                role={msg.role}
                content={msg.content}
              />
            ))
          )}
        </ScrollView>

        {/* ChatGPT Style Floating Input Row */}
        <View
          className="flex-row items-end px-3 pt-2 bg-base-100"
          style={{ paddingBottom: Math.max(insets.bottom, 12) }}
        >
          {/* Main Input Capsule */}
          <View className="flex-1 flex-row items-end bg-base-200 rounded-3xl px-3.5 py-1.5 min-h-[52px] max-h-[120px] border border-base-300">
            {/* Plus Attachment Button */}
            <TouchableOpacity
              className="w-8 h-8 rounded-full items-center justify-center mr-1.5 mb-1"
              onPress={() =>
                toast.info("Coming Soon", "Attachments will be added soon")
              }
            >
              <Ionicons name="add" size={26} color={colors.baseContent} />
            </TouchableOpacity>

            {/* Main Text Input */}
            <TextInput
              placeholder="Reply to ShivAi"
              placeholderTextColor={colors.secondary}
              value={inputText}
              onChangeText={setInputText}
              multiline
              style={{
                flex: 1,
                fontSize: 16,
                color: colors.baseContent,
                paddingVertical: 10,
                maxHeight: 100,
              }}
            />

            {/* Mic inside Input Capsule */}
            <TouchableOpacity
              className="p-1.5 ml-1 mb-1"
              onPress={() =>
                toast.info(
                  "Use your keyboard's native dictation for Voice-to-Text!",
                )
              }
            >
              <Ionicons name="mic-outline" size={22} color={colors.secondary} />
            </TouchableOpacity>
          </View>

          {/* Send or Disabled Arrow Button on Far Right */}
          <TouchableOpacity
            className="bg-primary w-12 h-12 rounded-full items-center justify-center ml-2 shadow-md mb-2"
            onPress={handleSend}
            activeOpacity={0.2}
          >
            <Ionicons name="arrow-up" size={24} color={colors.primaryContent} />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}
