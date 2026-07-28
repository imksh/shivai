import React, { useState, useRef, useEffect } from "react";
import {
  View,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Keyboard,
  Image,
  ActivityIndicator,
} from "react-native";
import InfinityAnimation from "@/assets/animations/infinity.json";
import LottieView from "lottie-react-native";
import { useRouter } from "expo-router";

import { useColorScheme } from "nativewind";
import { Colors } from "../../constants/Colors";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useChatStore } from "../../store/useChatStore";
import { useStreamingStore } from "../../store/useStreamingStore";
import { useDocumentStore } from "../../store/useDocumentStore";
import { usePersonalizationStore } from "../../store/usePersonalizationStore";
import { useProfileStore } from "../../store/useProfileStore";
import { useModelStore } from "../../store/useModelStore";
import { usePromptStore } from "../../store/usePromptStore";
import { aiService } from "../../services/ai.service";
import { documentService } from "../../services/document.service";
import { webSearchService } from "../../services/webSearch.service";
import { toast } from "../../utils/toast";

import VoiceMode from "../../components/chat/VoiceMode";

import MessageBubble from "../../components/chat/MessageBubble";
import { Txt } from "../../components/common/Typography";
import { Ionicons } from "@expo/vector-icons";
import Badge from "@/components/ui/data-display/Badge";
import BottomModal from "../../components/ui/BottomModal";
import ImageViewer from "../../components/ui/data-display/ImageViewer";

export default function ChatScreen() {
  const { colorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [inputText, setInputText] = useState("");
  const [attachedDocument, setAttachedDocument] = useState<any>(null);
  const [isImageViewerVisible, setImageViewerVisible] = useState(false);
  const [isVoiceMode, setIsVoiceMode] = useState(false);
  const [waitingForModel, setWaitingForModel] = useState(false);
  const scrollViewRef = useRef<ScrollView>(null);
  const isNearBottom = useRef(true);

  const {
    sessions,
    activeSessionId,
    createSession,
    addMessage,
    updateLastMessage,
    setIsGenerating,
    isGenerating,
  } = useChatStore();

  // Streaming store: fast in-memory buffer — no AsyncStorage writes during generation
  const streamingContent = useStreamingStore((s) => s.streamingContent);
  const isStreaming = useStreamingStore((s) => s.isStreaming);
  const streamingSessionId = useStreamingStore((s) => s.streamingSessionId);

  const { documents } = useDocumentStore();
  const { profile } = useProfileStore();
  const isModelLoaded = useModelStore((state) => state.isModelLoaded);
  const activeModelId = useModelStore((state) => state.activeModelId);

  const activeSession = sessions.find((s) => s.id === activeSessionId);
  const messages = React.useMemo(() => activeSession?.messages || [], [activeSession?.messages]);

  // During streaming, inject the live content into the last (assistant) message
  // without touching the persisted store at all.
  const displayMessages = React.useMemo(() => {
    if (!isStreaming || messages.length === 0 || streamingSessionId !== activeSessionId) return messages;
    const last = messages[messages.length - 1];
    if (last.role !== 'assistant') return messages;
    return [
      ...messages.slice(0, -1),
      { ...last, content: streamingContent },
    ];
  }, [messages, isStreaming, streamingContent, streamingSessionId, activeSessionId]);

  useEffect(() => {
    setTimeout(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }, 100);
  // Scroll when a new message is added (length change), not on every token
  }, [messages.length, isGenerating]);

  useEffect(() => {
    const keyboardDidShowListener = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow",
      () => {
        if (isNearBottom.current) {
          setTimeout(() => {
            scrollViewRef.current?.scrollToEnd({ animated: true });
          }, 100);
        }
      },
    );

    return () => {
      keyboardDidShowListener.remove();
    };
  }, []);

  useEffect(() => {
    if (isModelLoaded && waitingForModel) {
      toast.success(`${profile.aiName || "ShivAi"} is ready!`);
      setTimeout(() => setWaitingForModel(false), 0);
    }
  }, [isModelLoaded, waitingForModel, profile.aiName]);

  useEffect(() => {
    setTimeout(() => setWaitingForModel(false), 0);
  }, [activeModelId]);

  const handleUploadAttachment = async () => {
    try {
      const file = await documentService.pickDocument();
      if (file) {
        toast.info("Extracting text...");
        const text = await documentService.extractText(file.uri, file.mimeType);
        const newDoc = {
          id: Date.now().toString(),
          name: file.name,
          type: file.mimeType || "text/plain",
          path: file.uri,
          createdAt: new Date().toISOString(),
          content: text,
        };
        useDocumentStore.getState().addDocument(newDoc);
        setAttachedDocument(newDoc);
        toast.success("Document attached to this chat!");
      }
    } catch {
      toast.error("Failed to attach document");
    }
  };

  const handleStop = () => {
    aiService.stop();
    // Flush whatever streamed before stop into the persisted store
    const partial = useStreamingStore.getState().streamingContent;
    const sessionId = useStreamingStore.getState().streamingSessionId;
    useStreamingStore.getState().stopStreaming();
    updateLastMessage(partial || "[Cancelled]", sessionId);
    setIsGenerating(false);
  };

  // Voice mode: send message and return AI response as plain string
  const handleVoiceSend = async (text: string): Promise<string> => {
    let currentSessionId = activeSessionId;
    if (!currentSessionId) {
      currentSessionId = createSession();
    }

    addMessage({
      id: Date.now().toString(),
      role: "user",
      content: text,
    });

    const systemContext = usePersonalizationStore
      .getState()
      .getFormattedSystemPrompt(
        useProfileStore.getState().profile.aiName || "ShivAi",
      );

    const recentMessages = messages.slice(-4);
    
    const formattedMessages: { role: string; content: string }[] = [];
    
    // Tiny models often misparse or ignore the "system" role.
    // By injecting rules as a conversational "dummy turn", they follow instructions perfectly.
    if (systemContext) {
      formattedMessages.push({ role: "user", content: `System Instructions:\n${systemContext}` });
      formattedMessages.push({ role: "assistant", content: "Understood. I will strictly follow these instructions." });
    }
    recentMessages.forEach((m) => {
      formattedMessages.push({ role: m.role, content: m.content });
    });
    formattedMessages.push({ role: "user", content: text });

    addMessage({
      id: (Date.now() + 1).toString(),
      role: "assistant",
      content: "",
    });
    setIsGenerating(true);
    useStreamingStore.getState().startStreaming(currentSessionId);

    let finalVoiceResponse = "";
    try {
      await aiService.generateResponse(
        formattedMessages,
        (tokens) => {
          // Tokens go to the fast in-memory store — no AsyncStorage writes
          useStreamingStore.getState().appendTokens(tokens);
        },
        () => {
          // Generation done — flush final content to the persisted store once
          if (!useStreamingStore.getState().isStreaming) return;
          finalVoiceResponse = useStreamingStore.getState().streamingContent;
          useStreamingStore.getState().stopStreaming();
          updateLastMessage(finalVoiceResponse, currentSessionId);
          setIsGenerating(false);
        },
      );
    } catch (e: any) {
      if (!useStreamingStore.getState().isStreaming) return "";
      finalVoiceResponse = useStreamingStore.getState().streamingContent;
      useStreamingStore.getState().stopStreaming();
      updateLastMessage(`Error: ${(e as any)?.message || "Unknown error"}`, currentSessionId);
      setIsGenerating(false);
    }
    return finalVoiceResponse;
  };

  const handleSend = async () => {
    const text = inputText.trim();
    if (!text) return;

    if (!activeModelId) {
      toast.error("Please select a model first");
      return;
    }

    if (!isModelLoaded) {
      setWaitingForModel(true);
      toast.info("AI model is loading...", "It will be ready in a few seconds.");
      return;
    }

    let currentSessionId = activeSessionId;
    if (!currentSessionId) {
      currentSessionId = createSession(); // createSession handles initial active state
    }

    addMessage({
      id: Date.now().toString(),
      role: "user",
      content: text,
      attachedMedia: attachedDocument
        ? {
            type: attachedDocument.type,
            path: attachedDocument.path,
            name: attachedDocument.name,
          }
        : undefined,
    });

    setInputText("");
    setIsGenerating(true);

    const systemContext = usePersonalizationStore
      .getState()
      .getFormattedSystemPrompt(
        useProfileStore.getState().profile.aiName || "ShivAi",
      );
    let finalPrompt = text;

    if (attachedDocument) {
      finalPrompt = `[Attached Document/Image Context:\n${attachedDocument.content}]\n\nUser Question: ${text}`;
      setAttachedDocument(null);
    } else if (documents.length > 0) {
      const context = documentService.searchDocuments(text, documents);
      if (context) {
        finalPrompt = `${context}\n\nUser Question: ${text}`;
      }
    } else if (useProfileStore.getState().profile.useWebSearch) {
      const webContext = await webSearchService.search(text);
      if (webContext) {
        finalPrompt = `Here is some real-time context from the web:\n${webContext}\n\nUser Question: ${text}`;
      }
    }

    // Build chat history context (last 4 messages for fast mobile evaluation)
    const recentMessages = messages.slice(-4);
    
    const formattedMessages: { role: string; content: string }[] = [];
    
    // Inject system rules as a dummy conversational turn for reliable small-model parsing
    if (systemContext) {
      formattedMessages.push({ role: "user", content: `System Instructions:\n${systemContext}` });
      formattedMessages.push({ role: "assistant", content: "Understood. I will strictly follow these instructions." });
    }
    recentMessages.forEach((m) => {
      formattedMessages.push({ role: m.role, content: m.content });
    });
    formattedMessages.push({ role: "user", content: finalPrompt });

    addMessage({
      id: (Date.now() + 1).toString(),
      role: "assistant",
      content: "",
    });

    // Start streaming into the fast in-memory store
    useStreamingStore.getState().startStreaming(currentSessionId);

    try {
      await aiService.generateResponse(
        formattedMessages,
        (tokens) => {
          // Accumulate tokens in memory — zero AsyncStorage writes during generation
          useStreamingStore.getState().appendTokens(tokens);
        },
        () => {
          // Generation complete — write to persisted store exactly once
          if (!useStreamingStore.getState().isStreaming) return;
          const finalContent = useStreamingStore.getState().streamingContent;
          useStreamingStore.getState().stopStreaming();
          updateLastMessage(finalContent, currentSessionId);
          setIsGenerating(false);
        },
      );
    } catch (error: any) {
      if (!useStreamingStore.getState().isStreaming) return;
      console.error("Chat Error:", error);
      useStreamingStore.getState().stopStreaming();
      updateLastMessage(`Error: ${error?.message || "Unknown error occurred"}`, currentSessionId);
      setIsGenerating(false);
    }
  };

  const headerHeightOffset = Platform.OS === "ios" ? 90 : 64 + insets.top;

  return (
    <View className="flex-1 bg-base-100">
      {activeModelId && !isModelLoaded && (
        <View className="bg-primary/10 px-4 py-2 flex-row items-center justify-center border-b border-primary/20">
          <ActivityIndicator size="small" color={colors.primary} style={{ marginRight: 8 }} />
          <Txt variant="sm" weight="medium" className="text-primary">
            Loading AI Model into memory...
          </Txt>
        </View>
      )}
      <KeyboardAvoidingView
        className="flex-1"
        behavior="padding"
        keyboardVerticalOffset={headerHeightOffset}
      >
        {/* Messages List */}
        <ScrollView
          ref={scrollViewRef}
          className="flex-1"
          scrollEventThrottle={16}
          onScroll={(e) => {
            const { layoutMeasurement, contentOffset, contentSize } =
              e.nativeEvent;
            const paddingToBottom = 50;
            isNearBottom.current =
              layoutMeasurement.height + contentOffset.y >=
              contentSize.height - paddingToBottom;
          }}
          contentContainerStyle={{
            padding: 16,
            paddingBottom: 24,
            flexGrow: 1,
          }}
          onContentSizeChange={() => {
            if (isNearBottom.current) {
              scrollViewRef.current?.scrollToEnd({ animated: true });
            }
          }}
        >
          {messages.length === 0 ? (
            <View className="flex-1 justify-center items-center px-5">
              <LottieView
                source={InfinityAnimation}
                autoPlay
                loop
                style={{ width: 100, height: 100 }}
              />
              <Badge
                label="Privacy Matters"
                variant="primary"
                soft
                size="sm"
                className="mx-auto mt-4 mb-2"
              />
              <Txt
                variant="xl"
                weight="bold"
                className="text-center text-base-content mb-2"
              >
                {profile.aiName || "ShivAi"} Local Assistant
              </Txt>
              <Txt variant="base" className="text-secondary text-center mb-8">
                100% Privacy-First & Offline AI
              </Txt>

              {!activeModelId && (
                <TouchableOpacity
                  className="bg-primary px-6 py-3 rounded-full flex-row items-center mt-2 shadow-sm"
                  onPress={() => router.push("/models")}
                >
                  <Ionicons name="cube" size={20} color={colors.primaryContent} style={{ marginRight: 8 }} />
                  <Txt weight="bold" style={{ color: colors.primaryContent }}>
                    Select a Model
                  </Txt>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            displayMessages.map((msg) => (
              <MessageBubble
                key={msg.id}
                role={msg.role}
                content={msg.content}
                attachedMedia={msg.attachedMedia}
              />
            ))
          )}
        </ScrollView>

        {/* Attached Document Pill */}
        {attachedDocument && (
          <View className="flex-row items-center bg-base-200 p-2 rounded-xl mb-2 mx-3 self-start max-w-[85%] border border-base-300 shadow-sm">
            <TouchableOpacity
              onPress={() => {
                if (attachedDocument.type?.startsWith("image")) {
                  setImageViewerVisible(true);
                } else {
                  toast.info("Document attached", attachedDocument.name);
                }
              }}
              className="flex-row items-center flex-1"
            >
              {attachedDocument.type?.startsWith("image") ? (
                <Image
                  source={{ uri: attachedDocument.path }}
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 8,
                    marginRight: 10,
                    backgroundColor: colors.base300,
                  }}
                />
              ) : (
                <View
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 8,
                    backgroundColor: colors.primary + "20",
                    alignItems: "center",
                    justifyContent: "center",
                    marginRight: 10,
                  }}
                >
                  <Ionicons
                    name="document-text"
                    size={20}
                    color={colors.primary}
                  />
                </View>
              )}
              <Txt
                numberOfLines={1}
                className="font-semibold text-base-content flex-1 pr-2"
              >
                {attachedDocument.name}
              </Txt>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setAttachedDocument(null)}
              className="p-1"
            >
              <Ionicons
                name="close-circle"
                size={24}
                color={colors.secondary}
              />
            </TouchableOpacity>
          </View>
        )}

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
              onPress={handleUploadAttachment}
            >
              <Ionicons name="add" size={26} color={colors.baseContent} />
            </TouchableOpacity>

            {/* Main Text Input */}
            <TextInput
              placeholder={
                !activeModelId
                  ? "Select a model from menu first"
                  : "Reply to " + (profile.aiName || "ShivAi")
              }
              placeholderTextColor={colors.secondary}
              value={inputText}
              onChangeText={setInputText}
              multiline
              editable={!!activeModelId}
              style={{
                flex: 1,
                fontSize: 16,
                color: colors.baseContent,
                paddingVertical: 10,
                maxHeight: 100,
                opacity: !activeModelId ? 0.5 : 1,
              }}
            />

            {/* Mic inside Input Capsule — opens Voice Mode */}
            <TouchableOpacity
              className="p-1.5 ml-1 mb-1"
              onPress={() => {
                if (!isModelLoaded) {
                  setWaitingForModel(true);
                  toast.info("AI model is loading... It will be ready in a few seconds.");
                } else {
                  setIsVoiceMode(true);
                }
              }}
            >
              <Ionicons name="mic-outline" size={22} color={colors.primary} />
            </TouchableOpacity>
          </View>

          {/* Send or Stop Button on Far Right */}
          <TouchableOpacity
            className={`${isGenerating ? "bg-error" : "bg-primary"} w-12 h-12 rounded-full items-center justify-center ml-2 shadow-md mb-2`}
            onPress={isGenerating ? handleStop : handleSend}
            activeOpacity={0.7}
          >
            <Ionicons
              name={isGenerating ? "stop" : "arrow-up"}
              size={24}
              color={isGenerating ? colors.errorContent : colors.primaryContent}
            />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      {/* AI Behavior Selection Modal */}
      <BottomModal
        isOpen={usePersonalizationStore(
          (state) => state.isPromptLibraryVisible,
        )}
        onClose={() =>
          usePersonalizationStore.getState().setPromptLibraryVisible(false)
        }
        heightPercent={0.65}
      >
        <View className="flex-row justify-between items-center mb-4">
          <Txt variant="xl" weight="bold">
            AI Personalities
          </Txt>
          <TouchableOpacity
            onPress={() =>
              usePersonalizationStore.getState().setPromptLibraryVisible(false)
            }
          >
            <Ionicons name="close" size={24} color={colors.baseContent} />
          </TouchableOpacity>
        </View>
        <Txt className="text-secondary mb-4">
          Select an AI personality or behavior profile:
        </Txt>

        {usePersonalizationStore((state) => state.profiles).map((profile) => {
          const isActive =
            usePersonalizationStore.getState().activeProfileId === profile.id;

          return (
            <TouchableOpacity
              key={profile.id}
              className={`flex-row items-center p-3 mb-2 rounded-xl ${isActive ? "bg-primary/20 border border-primary/30" : "bg-base-200"}`}
              onPress={() => {
                usePersonalizationStore.getState().setActiveProfile(profile.id);
                usePersonalizationStore
                  .getState()
                  .setPromptLibraryVisible(false);
                toast.success(`Profile set to: ${profile.title}`);
              }}
            >
              <Ionicons
                name={profile.icon as any}
                size={24}
                color={isActive ? colors.primary : colors.baseContent}
                style={{ marginRight: 12 }}
              />
              <View className="flex-1">
                <View className="flex-row items-center">
                  <Txt weight="bold" className={isActive ? "text-primary" : ""}>
                    {profile.title}
                  </Txt>
                  {isActive && (
                    <Ionicons
                      name="checkmark-circle"
                      size={16}
                      color={colors.primary}
                      style={{ marginLeft: 6 }}
                    />
                  )}
                </View>
                <Txt className="text-secondary text-xs mt-1" numberOfLines={1}>
                  {profile.prompt}
                </Txt>
              </View>
            </TouchableOpacity>
          );
        })}
      </BottomModal>

      {/* Prompt Library Modal */}
      <BottomModal
        isOpen={usePromptStore((state) => state.isPromptModalVisible)}
        onClose={() => usePromptStore.getState().setPromptModalVisible(false)}
        heightPercent={0.65}
      >
        <View className="flex-row justify-between items-center mb-4">
          <Txt variant="xl" weight="bold">
            Prompt Library
          </Txt>
          <TouchableOpacity
            onPress={() => usePromptStore.getState().setPromptModalVisible(false)}
          >
            <Ionicons name="close" size={24} color={colors.baseContent} />
          </TouchableOpacity>
        </View>
        <Txt className="text-secondary mb-4">
          Select a quick prompt to start:
        </Txt>

        <ScrollView showsVerticalScrollIndicator={false}>
          {usePromptStore((state) => state.prompts).map((prompt) => (
            <TouchableOpacity
              key={prompt.id}
              className="flex-row items-center p-3 mb-2 rounded-xl bg-base-200"
              onPress={() => {
                setInputText(prompt.prompt);
                usePromptStore.getState().setPromptModalVisible(false);
              }}
            >
              <Ionicons
                name={(prompt.icon as any) || "document-text-outline"}
                size={24}
                color={colors.primary}
                style={{ marginRight: 12 }}
              />
              <View className="flex-1">
                <View className="flex-row items-center">
                  <Txt weight="bold">{prompt.title}</Txt>
                  {prompt.isCustom && (
                    <Badge label="CUSTOM" variant="warning" soft size="sm" className="ml-2" />
                  )}
                </View>
                <Txt className="text-secondary text-xs mt-1" numberOfLines={2}>
                  {prompt.prompt}
                </Txt>
              </View>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </BottomModal>

      {/* Voice Mode Overlay */}
      <VoiceMode
        visible={isVoiceMode}
        onClose={() => setIsVoiceMode(false)}
        aiName={profile.aiName || "ShivAi"}
        onSendMessage={handleVoiceSend}
      />

      {/* Image Viewer for Attached Image */}
      {attachedDocument && attachedDocument.type?.startsWith("image") && (
        <ImageViewer
          images={[{ uri: attachedDocument.path }]}
          imageIndex={0}
          visible={isImageViewerVisible}
          onRequestClose={() => setImageViewerVisible(false)}
        />
      )}
    </View>
  );
}
