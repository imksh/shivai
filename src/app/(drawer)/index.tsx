import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import InfinityAnimation from "@/assets/animations/infinity.json";
import LottieView from "lottie-react-native";
import { useIsFocused, useRouter } from "expo-router";

import { useColorScheme } from "nativewind";
import { Colors } from "../../constants/Colors";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type Message, useChatStore } from "../../store/useChatStore";
import { useStreamingStore } from "../../store/useStreamingStore";
import { useDocumentStore } from "../../store/useDocumentStore";
import { usePersonalizationStore } from "../../store/usePersonalizationStore";
import { useProfileStore } from "../../store/useProfileStore";
import { useModelStore } from "../../store/useModelStore";
import { usePromptStore } from "../../store/usePromptStore";
import { aiService } from "../../services/ai.service";
import {
  CLOUD_PROVIDER_META,
  type CloudChatMessage,
  cloudAiService,
} from "../../services/cloudAi.service";
import { useCloudAiStore } from "../../store/useCloudAiStore";
import { useLanguageStore } from "../../store/useLanguageStore";
import {
  getLocalizedPersonality,
  getLocalizedPrompt,
  translate,
} from "../../i18n";
import { appLog } from "../../store/useLogStore";
import { documentService } from "../../services/document.service";
import {
  isLocationRelevantQuery,
  isShortFollowUpQuery,
  NEARBY_INTENT_PATTERN,
  shouldRunWebSearch,
  webSearchService,
} from "../../services/webSearch.service";
import { getEffectiveLocation } from "../../services/location.service";
import { clearChatTextSelection } from "../../utils/textSelection";
import { toast } from "../../utils/toast";
import { ensureActiveModelLoaded } from "../../utils/modelLoader";
import { notifyGenerationCompleted } from "../../services/notification.service";

import VoiceMode from "../../components/chat/VoiceMode";

import MessageBubble from "../../components/chat/MessageBubble";
import { Txt } from "../../components/common/Typography";
import { Ionicons } from "@expo/vector-icons";
import Badge from "@/components/ui/data-display/Badge";
import Drawer from "../../components/ui/Drawer";
import Button from "../../components/ui/buttons/Button";
import ImageViewer from "../../components/ui/data-display/ImageViewer";

const EMPTY_MESSAGES: Message[] = [];

function sanitizeAssistantOutput(raw: string): string {
  return raw
    .replace(
      /^(?:\d+\.\s*)?(?:Live Web & News Results|Web Search Snippets|Reference notes|OCR Text Extracted From Attached Image|System Instructions)[^\n]*:\s*\n?/gim,
      "",
    )
    .replace(/\s*[-—]?\s*\[[^\]]*\]\([^)]*$/g, "")
    .trim();
}

const LiveAssistantBubble = React.memo(function LiveAssistantBubble({
  sessionId,
  fallbackContent,
  attachedMedia,
}: {
  sessionId: string | null;
  fallbackContent: string;
  attachedMedia?: Message["attachedMedia"];
}) {
  const streamingContent = useStreamingStore((s) =>
    s.isStreaming && s.streamingSessionId === sessionId
      ? s.streamingContent
      : "",
  );
  const displayContent = streamingContent
    ? sanitizeAssistantOutput(streamingContent)
    : fallbackContent;

  return (
    <MessageBubble
      role="assistant"
      content={displayContent}
      attachedMedia={attachedMedia}
    />
  );
});

export default function ChatScreen() {
  const { colorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const isFocused = useIsFocused();
  useLanguageStore((s) => s.language);

  const [inputText, setInputText] = useState("");
  const [attachedDocument, setAttachedDocument] = useState<any>(null);
  const [isImageViewerVisible, setImageViewerVisible] = useState(false);
  const [isVoiceMode, setIsVoiceMode] = useState(false);
  const [waitingForModel, setWaitingForModel] = useState(false);
  const flatListRef = useRef<FlatList<Message>>(null);
  const emptyLottieRef = useRef<LottieView>(null);
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isNearBottom = useRef(true);
  const tapStartRef = useRef<{ x: number; y: number; time: number } | null>(
    null,
  );

  const activeSessionId = useChatStore((s) => s.activeSessionId);
  const isGenerating = useChatStore((s) => s.isGenerating);
  const createSession = useChatStore((s) => s.createSession);
  const addMessage = useChatStore((s) => s.addMessage);
  const updateLastMessage = useChatStore((s) => s.updateLastMessage);
  const setIsGenerating = useChatStore((s) => s.setIsGenerating);
  const messages = useChatStore(
    (s) =>
      s.sessions.find((sess) => sess.id === s.activeSessionId)?.messages ??
      EMPTY_MESSAGES,
  );

  const { documents } = useDocumentStore();
  const { profile, updateProfile } = useProfileStore();
  const isModelLoaded = useModelStore((state) => state.isModelLoaded);
  const isModelLoading = useModelStore((state) => state.isModelLoading);
  const modelLoadError = useModelStore((state) => state.modelLoadError);
  const modelLoadErrorType = useModelStore((state) => state.modelLoadErrorType);
  const activeModelId = useModelStore((state) => state.activeModelId);
  const {
    mode: aiMode,
    activeProvider,
    apiKeys,
    selectedModels,
  } = useCloudAiStore();

  const activeCloudKey = apiKeys[activeProvider];
  const isCloudModeActive = aiMode === "cloud" && Boolean(activeCloudKey);
  const activeCloudMeta = CLOUD_PROVIDER_META[activeProvider];
  const canChat = isCloudModeActive || Boolean(activeModelId);
  const isReadyToChat = isCloudModeActive || isModelLoaded;

  const scheduleScrollToEnd = useCallback((animated: boolean) => {
    if (!isNearBottom.current || scrollTimerRef.current) return;
    scrollTimerRef.current = setTimeout(() => {
      scrollTimerRef.current = null;
      flatListRef.current?.scrollToEnd({ animated });
    }, 120);
  }, []);

  useEffect(() => {
    return () => {
      if (scrollTimerRef.current) {
        clearTimeout(scrollTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (messages.length === 0) {
      if (isFocused) {
        emptyLottieRef.current?.play();
      } else {
        emptyLottieRef.current?.pause();
      }
    }
  }, [isFocused, messages.length]);

  useEffect(() => {
    const timer = setTimeout(() => {
      flatListRef.current?.scrollToEnd({ animated: true });
    }, 100);
    return () => clearTimeout(timer);
    // Scroll when a new message is added (length change), not on every token
  }, [messages.length, isGenerating]);

  useEffect(() => {
    let kbTimer: ReturnType<typeof setTimeout> | null = null;
    const keyboardDidShowListener = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow",
      () => {
        if (isNearBottom.current) {
          if (kbTimer) clearTimeout(kbTimer);
          kbTimer = setTimeout(() => {
            flatListRef.current?.scrollToEnd({ animated: true });
          }, 100);
        }
      },
    );

    return () => {
      if (kbTimer) clearTimeout(kbTimer);
      keyboardDidShowListener.remove();
    };
  }, []);

  useEffect(() => {
    if (isModelLoaded && waitingForModel) {
      toast.success(
        translate("chat.aiReady", { aiName: profile.aiName || "ShivAi" }),
      );
      setTimeout(() => setWaitingForModel(false), 0);
    }
  }, [isModelLoaded, waitingForModel, profile.aiName]);

  useEffect(() => {
    if (modelLoadError && waitingForModel) {
      setTimeout(() => setWaitingForModel(false), 0);
    }
  }, [modelLoadError, waitingForModel]);

  useEffect(() => {
    setTimeout(() => setWaitingForModel(false), 0);
  }, [activeModelId]);

  const handleUploadAttachment = async () => {
    try {
      const file = await documentService.pickDocument();
      if (file) {
        toast.info(translate("chat.extractingText"));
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
        toast.success(translate("chat.docAttached"));
      }
    } catch {
      toast.error(translate("chat.docAttachFailed"));
    }
  };

  const handleStop = () => {
    if (isCloudModeActive) {
      cloudAiService.stop();
    } else {
      aiService.stop();
    }
    // Flush whatever streamed before stop into the persisted store
    const partial = useStreamingStore.getState().streamingContent;
    const sessionId = useStreamingStore.getState().streamingSessionId;
    useStreamingStore.getState().stopStreaming();
    updateLastMessage(partial || translate("chat.cancelled"), sessionId);
    setIsGenerating(false);
  };

  const formatHistoryContent = (
    m: Message,
    maxAttachmentChars: number,
  ): string => {
    const extracted = m.attachedMedia?.extractedText?.trim();
    if (!extracted) return m.content;
    const label = m.attachedMedia?.type?.startsWith("image")
      ? `OCR Text From Attached Image "${m.attachedMedia?.name || "image"}"`
      : `Attached Document "${m.attachedMedia?.name || "file"}"`;
    const clipped =
      extracted.length > maxAttachmentChars
        ? `${extracted.slice(0, maxAttachmentChars)}...`
        : extracted;
    return `[${label}:\n${clipped}]\n\n${m.content}`;
  };

  const buildFormattedMessages = (
    historyMessages: Message[],
    userPrompt: string,
    systemContext: string,
  ): CloudChatMessage[] => {
    const formatted: CloudChatMessage[] = [];
    const appendHistory = (slice: Message[], recentChars: number) => {
      let lastAttachedIndex = -1;
      for (let i = slice.length - 1; i >= 0; i--) {
        if (slice[i].attachedMedia?.extractedText?.trim()) {
          lastAttachedIndex = i;
          break;
        }
      }
      slice.forEach((m, idx) => {
        const trimmed = m.content.trim();
        if (
          (m.role === "user" || m.role === "assistant") &&
          trimmed.length > 0 &&
          !trimmed.startsWith("Error:") &&
          trimmed !== translate("chat.cancelled")
        ) {
          const budget = idx === lastAttachedIndex ? recentChars : 450;
          formatted.push({
            role: m.role,
            content: formatHistoryContent(m, budget),
          });
        }
      });
    };

    if (systemContext) {
      formatted.push({ role: "system", content: systemContext });
    }
    const maxHistory = isCloudModeActive ? 12 : aiService.getHistoryTurnLimit();
    const attachmentBudget = isCloudModeActive ? 3500 : 2200;
    appendHistory(historyMessages.slice(-maxHistory), attachmentBudget);
    formatted.push({ role: "user", content: userPrompt });
    return formatted;
  };

  const dispatchCompletion = async (
    formattedMessages: CloudChatMessage[],
    onComplete: () => void,
    options?: {
      temperature?: number;
      imagePath?: string;
      sessionId?: string | null;
    },
  ) => {
    const onToken = (tokens: string) => {
      useStreamingStore.getState().appendTokens(tokens);
    };

    if (isCloudModeActive && activeCloudKey) {
      const targetModel =
        selectedModels[activeProvider] || activeCloudMeta.defaultModel;
      appLog.info("Chat", `Dispatching via Cloud AI (${activeProvider})`, {
        model: targetModel,
        messageCount: formattedMessages.length,
        temperature: options?.temperature,
      });
      await cloudAiService.generateResponse({
        provider: activeProvider,
        apiKey: activeCloudKey,
        model: targetModel,
        messages: formattedMessages,
        temperature: options?.temperature,
        onToken,
        onComplete,
        onModelResolved: (resolvedModel, liveModels) => {
          const store = useCloudAiStore.getState();
          if (liveModels.length > 0) {
            store.setAvailableModels(activeProvider, liveModels);
          }
          store.setSelectedModel(activeProvider, resolvedModel);
        },
      });
      return;
    }

    appLog.info("Chat", "Dispatching via Local AI (llama.rn)", {
      messageCount: formattedMessages.length,
      temperature: options?.temperature,
    });
    await aiService.generateResponse(
      formattedMessages,
      onToken,
      onComplete,
      options,
    );
  };

  const preparePromptAndTemperature = async (
    text: string,
    historyMessages: Message[],
    currentAttachment: any,
    isVoice: boolean,
  ): Promise<{
    finalPrompt: string;
    systemAddendum: string;
    temperature: number;
    imagePath?: string;
  } | null> => {
    let finalPrompt = text;
    let systemAddendum = "";
    let imagePath: string | undefined;
    let contextSource: "attachment" | "localRag" | "webSearch" | "directChat" =
      "directChat";
    const hasPriorLocationQuery = historyMessages
      .slice(-6)
      .some((m) => m.role === "user" && isLocationRelevantQuery(m.content));
    const isShortFollowUp = isShortFollowUpQuery(text);
    const locationNeeded =
      isLocationRelevantQuery(text) ||
      (isShortFollowUp && hasPriorLocationQuery);
    const isLocationEnabled =
      useProfileStore.getState().profile.locationEnabled;
    const resolvedLocation =
      locationNeeded && isLocationEnabled
        ? await getEffectiveLocation({ requestPermission: true })
        : null;

    if (currentAttachment) {
      contextSource = "attachment";
      const isImageAttachment = currentAttachment.type?.startsWith("image");
      if (isImageAttachment) {
        if (
          !isCloudModeActive &&
          aiService.canAcceptVision &&
          currentAttachment.path
        ) {
          imagePath = currentAttachment.path;
          systemAddendum =
            "Answer accurately based on what you observe in the attached image.";
          finalPrompt = currentAttachment.content?.trim()
            ? `${text}\n\n[Detected text hint: ${currentAttachment.content.slice(0, 600)}]`
            : text;
        } else {
          systemAddendum =
            "Answer strictly from the attached image OCR text. Never invent visual objects not mentioned in the text.";
          finalPrompt = `Extracted image text (${currentAttachment.name}):\n${currentAttachment.content}\n\nQuestion: ${text}`;
        }
      } else {
        systemAddendum =
          "Answer accurately using the attached document excerpt provided.";
        finalPrompt = `Document excerpt (${currentAttachment.name}):\n${currentAttachment.content}\n\nQuestion: ${text}`;
      }
    } else {
      const docContext =
        documents.length > 0
          ? documentService.searchDocuments(text, documents)
          : "";

      if (docContext) {
        contextSource = "localRag";
        systemAddendum =
          "Answer accurately using the reference notes from the user's documents when relevant.";
        finalPrompt = `Reference notes:\n${docContext}\n\nQuestion: ${text}`;
      } else if (
        useProfileStore.getState().profile.useWebSearch &&
        shouldRunWebSearch(text)
      ) {
        const previousUserQueries = historyMessages
          .filter((m) => m.role === "user" && m.content.trim().length > 0)
          .slice(-2)
          .map((m) => m.content);
        const rawWebContext = await webSearchService.search(
          text,
          previousUserQueries,
          resolvedLocation,
        );
        if (!useStreamingStore.getState().isStreaming) return null;
        if (rawWebContext) {
          const isNearbyContext =
            NEARBY_INTENT_PATTERN.test(text) ||
            (isShortFollowUp && hasPriorLocationQuery);
          const localLimit = isNearbyContext ? 2200 : 1200;
          const webContext =
            !isCloudModeActive && rawWebContext.length > localLimit
              ? rawWebContext.slice(0, localLimit)
              : rawWebContext;
          contextSource = "webSearch";
          systemAddendum = isNearbyContext
            ? "List the exact place names, distances, and copy each place's clickable [Map](url) link from Reference facts verbatim as bullet points. Never invent URLs or suggest directories like Zomato, Justdial, Swiggy, OpenTable, Tripadvisor, or Restaurant Guru."
            : "Synthesize the reference news/web facts and nearby places directly in your own words. Never repeat prompt labels or tell the user to visit external websites.";
          finalPrompt = `Reference facts:\n${webContext}\n\nQuestion: ${text}`;
        } else if (
          (NEARBY_INTENT_PATTERN.test(text) ||
            (isShortFollowUp && hasPriorLocationQuery)) &&
          !resolvedLocation &&
          !isLocationEnabled
        ) {
          systemAddendum =
            "User location sharing is currently disabled. Politely tell the user to turn on Location Context in Profile settings (or specify a city/area name, e.g. 'restaurants in Connaught Place') so you can find nearby places. Do not suggest visiting Google Maps, Zomato, Justdial, or other external search sites.";
        }
      }
    }

    // Inject volatile local location & time only into the user turn when requested, preserving KV prefix cache
    if (resolvedLocation?.label) {
      finalPrompt = `[Approximate user location: ${resolvedLocation.label}]\n\n${finalPrompt}`;
    }

    if (/\b(?:time|samay|clock)\b/i.test(text)) {
      const timeStr = new Date().toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
      });
      finalPrompt = `[Current local time: ${timeStr}]\n\n${finalPrompt}`;
    }

    const isCodeOrMath =
      /```|\b(?:code|function|bug|error|python|javascript|typescript|sql|algorithm|equation|solve|calculate)\b/i.test(
        text,
      );
    const temperature =
      contextSource !== "directChat" || isCodeOrMath ? 0.25 : 0.55;

    appLog.info(
      "Chat",
      `Prompt mode resolved: ${contextSource}${isVoice ? " (voice)" : ""}`,
      {
        queryLength: text.length,
        temperature,
        hasVisionImage: Boolean(imagePath),
      },
    );

    return { finalPrompt, systemAddendum, temperature, imagePath };
  };

  // Voice mode: send message with full RAG/web context and return AI response as plain string
  const handleVoiceSend = async (text: string): Promise<string> => {
    let currentSessionId = activeSessionId;
    if (!currentSessionId) {
      currentSessionId = createSession();
    }
    const historyBeforeVoice =
      useChatStore.getState().sessions.find((s) => s.id === currentSessionId)
        ?.messages ?? [];

    addMessage({
      id: Date.now().toString(),
      role: "user",
      content: text,
    });

    const baseSystemContext = usePersonalizationStore
      .getState()
      .getFormattedSystemPrompt(
        useProfileStore.getState().profile.aiName || "ShivAi",
        !isCloudModeActive,
      );

    addMessage({
      id: (Date.now() + 1).toString(),
      role: "assistant",
      content: "",
    });
    setIsGenerating(true);
    useStreamingStore.getState().startStreaming(currentSessionId);

    let finalVoiceResponse = "";
    try {
      const prepared = await preparePromptAndTemperature(
        text,
        historyBeforeVoice,
        null,
        true,
      );
      if (!prepared) {
        setIsGenerating(false);
        return "";
      }

      const userTurnPrompt = [
        prepared.systemAddendum
          ? `[Instruction: ${prepared.systemAddendum}]`
          : "",
        "Voice Mode: Reply in clear, natural spoken sentences (2-4 sentences unless detailed steps are requested). Avoid Markdown tables, decorative symbols, or raw code formatting.",
        prepared.finalPrompt,
      ]
        .filter(Boolean)
        .join("\n\n");

      const formattedMessages = buildFormattedMessages(
        historyBeforeVoice,
        userTurnPrompt,
        baseSystemContext,
      );

      await dispatchCompletion(
        formattedMessages,
        () => {
          if (!useStreamingStore.getState().isStreaming) return;
          finalVoiceResponse = sanitizeAssistantOutput(
            useStreamingStore.getState().streamingContent,
          );
          useStreamingStore.getState().stopStreaming();
          updateLastMessage(finalVoiceResponse, currentSessionId);
          setIsGenerating(false);
        },
        {
          temperature: prepared.temperature,
          sessionId: currentSessionId,
        },
      );
    } catch (e: any) {
      const errorMessage = (e as any)?.message || "Unknown error";
      appLog.error("Chat", `Voice generation failed: ${errorMessage}`, e);
      if (!useStreamingStore.getState().isStreaming) {
        setIsGenerating(false);
        return "";
      }
      useStreamingStore.getState().stopStreaming();
      updateLastMessage(`Error: ${errorMessage}`, currentSessionId);
      toast.error(errorMessage);
      setIsGenerating(false);
      return "";
    }
    return finalVoiceResponse;
  };

  const handleSend = async () => {
    const text = inputText.trim();
    if (!text) return;

    if (aiMode === "cloud" && !activeCloudKey) {
      toast.error(translate("chat.addCloudKeyError"));
      return;
    }

    if (!isCloudModeActive) {
      if (!activeModelId) {
        toast.error(translate("chat.selectModelOrCloudError"));
        return;
      }

      if (!isModelLoaded) {
        setWaitingForModel(true);
        if (modelLoadError && !isModelLoading) {
          void ensureActiveModelLoaded();
        }
        toast.info(translate("chat.modelLoadingWait"));
        return;
      }
    }

    let currentSessionId = activeSessionId;
    if (!currentSessionId) {
      currentSessionId = createSession(); // createSession handles initial active state
    }
    const historyBeforeSend =
      useChatStore.getState().sessions.find((s) => s.id === currentSessionId)
        ?.messages ?? [];

    const currentAttachment = attachedDocument;
    const now = Date.now();
    addMessage({
      id: now.toString(),
      role: "user",
      content: text,
      attachedMedia: currentAttachment
        ? {
            type: currentAttachment.type,
            path: currentAttachment.path,
            name: currentAttachment.name,
            extractedText: currentAttachment.content,
          }
        : undefined,
    });

    // Insert empty assistant bubble & start streaming immediately so typing indicator shows with 0 delay
    addMessage({
      id: (now + 1).toString(),
      role: "assistant",
      content: "",
    });
    setInputText("");
    if (currentAttachment) {
      setAttachedDocument(null);
    }
    setIsGenerating(true);
    useStreamingStore.getState().startStreaming(currentSessionId);
    requestAnimationFrame(() => {
      flatListRef.current?.scrollToEnd({ animated: true });
    });

    const baseSystemContext = usePersonalizationStore
      .getState()
      .getFormattedSystemPrompt(
        useProfileStore.getState().profile.aiName || "ShivAi",
        !isCloudModeActive,
      );

    try {
      const prepared = await preparePromptAndTemperature(
        text,
        historyBeforeSend,
        currentAttachment,
        false,
      );
      if (!prepared) {
        setIsGenerating(false);
        return;
      }

      const userTurnPrompt = [
        prepared.systemAddendum
          ? `[Instruction: ${prepared.systemAddendum}]`
          : "",
        prepared.finalPrompt,
      ]
        .filter(Boolean)
        .join("\n\n");

      const formattedMessages = buildFormattedMessages(
        historyBeforeSend,
        userTurnPrompt,
        baseSystemContext,
      );

      await dispatchCompletion(
        formattedMessages,
        () => {
          // Generation complete — write to persisted store exactly once
          if (!useStreamingStore.getState().isStreaming) return;
          const finalContent = sanitizeAssistantOutput(
            useStreamingStore.getState().streamingContent,
          );
          useStreamingStore.getState().stopStreaming();
          updateLastMessage(finalContent, currentSessionId);
          setIsGenerating(false);
          void notifyGenerationCompleted({
            aiName: profile.aiName || "ShivAi",
            sessionId: currentSessionId,
            preview: finalContent,
          });
        },
        {
          temperature: prepared.temperature,
          imagePath: prepared.imagePath,
          sessionId: currentSessionId,
        },
      );
    } catch (error: any) {
      const errorMessage = error?.message || "Unknown error occurred";
      appLog.error("Chat", `Chat generation failed: ${errorMessage}`, error);
      if (!useStreamingStore.getState().isStreaming) {
        setIsGenerating(false);
        return;
      }
      useStreamingStore.getState().stopStreaming();
      updateLastMessage(`Error: ${errorMessage}`, currentSessionId);
      toast.error(errorMessage);
      setIsGenerating(false);
      void notifyGenerationCompleted({
        aiName: profile.aiName || "ShivAi",
        sessionId: currentSessionId,
        preview: errorMessage,
        isError: true,
      });
    }
  };

  const headerHeightOffset = Platform.OS === "ios" ? 90 : 64 + insets.top;

  return (
    <View
      className="flex-1 bg-base-100"
      onTouchStart={(e) => {
        tapStartRef.current = {
          x: e.nativeEvent.pageX,
          y: e.nativeEvent.pageY,
          time: Date.now(),
        };
      }}
      onTouchEnd={(e) => {
        const start = tapStartRef.current;
        tapStartRef.current = null;
        if (!start) return;
        const dx = Math.abs(e.nativeEvent.pageX - start.x);
        const dy = Math.abs(e.nativeEvent.pageY - start.y);
        const dt = Date.now() - start.time;
        if (dx < 8 && dy < 8 && dt < 250) {
          clearChatTextSelection();
        }
      }}
    >
      {!isCloudModeActive && activeModelId && !isModelLoaded && (
        <>
          {modelLoadError ? (
            <View
              className="px-4 py-2.5 flex-row items-center justify-between border-b"
              style={{
                backgroundColor:
                  modelLoadErrorType === "memory"
                    ? `${colors.warning}1A`
                    : `${colors.error}1A`,
                borderBottomColor:
                  modelLoadErrorType === "memory"
                    ? `${colors.warning}40`
                    : `${colors.error}40`,
              }}
            >
              <View className="flex-row items-center flex-1 pr-3">
                <Ionicons
                  name={
                    modelLoadErrorType === "memory"
                      ? "warning-outline"
                      : "alert-circle-outline"
                  }
                  size={18}
                  color={
                    modelLoadErrorType === "memory"
                      ? colors.warning
                      : colors.error
                  }
                  style={{ marginRight: 8 }}
                />
                <Txt
                  variant="xs"
                  weight="semibold"
                  className="flex-1 leading-4"
                  style={{
                    color:
                      modelLoadErrorType === "memory"
                        ? colors.warning
                        : colors.error,
                  }}
                >
                  {modelLoadErrorType === "memory"
                    ? translate("chat.memoryErrorBanner")
                    : translate("chat.loadErrorBanner")}
                </Txt>
              </View>
              <TouchableOpacity
                onPress={() => void ensureActiveModelLoaded()}
                disabled={isModelLoading}
                className="px-3 py-1.5 rounded-full"
                style={{
                  backgroundColor:
                    modelLoadErrorType === "memory"
                      ? colors.warning
                      : colors.error,
                }}
                activeOpacity={0.8}
              >
                <Txt
                  variant="xxs"
                  weight="bold"
                  style={{
                    color:
                      modelLoadErrorType === "memory"
                        ? colors.warningContent
                        : colors.errorContent,
                  }}
                  t="chat.tryAgain"
                >
                  Try Again
                </Txt>
              </TouchableOpacity>
            </View>
          ) : (
            <View className="bg-primary/10 px-4 py-2 flex-row items-center justify-center border-b border-primary/20">
              <ActivityIndicator
                size="small"
                color={colors.primary}
                style={{ marginRight: 8 }}
              />
              <Txt
                variant="sm"
                weight="medium"
                className="text-primary"
                t="chat.loadingModelBanner"
              >
                Loading AI Model into memory...
              </Txt>
            </View>
          )}
        </>
      )}
      <KeyboardAvoidingView
        className="flex-1"
        behavior="padding"
        keyboardVerticalOffset={headerHeightOffset}
      >
        {/* Virtualized Messages List */}
        {messages.length === 0 ? (
          <View className="flex-1 justify-center items-center px-5">
            <LottieView
              ref={emptyLottieRef}
              source={InfinityAnimation}
              autoPlay={isFocused}
              loop
              style={{ width: 100, height: 100 }}
            />
            <Badge
              label={
                isCloudModeActive
                  ? translate("chat.cloudBadge", {
                      provider: activeCloudMeta.shortLabel,
                    })
                  : translate("chat.privacyBadge")
              }
              variant={isCloudModeActive ? "info" : "primary"}
              soft
              size="sm"
              className="mx-auto mt-4 mb-2"
            />
            <Txt
              variant="xl"
              weight="bold"
              className="text-center text-base-content mb-2"
              t={
                isCloudModeActive
                  ? "chat.cloudAssistantTitle"
                  : "chat.localAssistantTitle"
              }
              params={{ aiName: profile.aiName || "ShivAi" }}
            >
              {profile.aiName || "ShivAi"}{" "}
              {isCloudModeActive ? "Cloud Assistant" : "Local Assistant"}
            </Txt>
            <Txt variant="base" className="text-secondary text-center mb-8">
              {isCloudModeActive
                ? translate("chat.cloudSubtitle", {
                    provider: activeCloudMeta.name,
                    model:
                      selectedModels[activeProvider] ||
                      activeCloudMeta.defaultModel,
                  })
                : translate("chat.offlineSubtitle")}
            </Txt>

            {!canChat && (
              <TouchableOpacity
                className="bg-primary px-6 py-3 rounded-full flex-row items-center mt-2 shadow-sm"
                onPress={() => router.push("/models")}
              >
                <Ionicons
                  name="cube"
                  size={20}
                  color={colors.primaryContent}
                  style={{ marginRight: 8 }}
                />
                <Txt
                  weight="bold"
                  style={{ color: colors.primaryContent }}
                  t="chat.selectModelCta"
                >
                  Select a Model
                </Txt>
              </TouchableOpacity>
            )}

            {canChat && !profile.useWebSearch && (
              <TouchableOpacity
                className="bg-base-200 border border-base-300 px-5 py-3 rounded-full flex-row items-center mt-2 shadow-sm"
                onPress={() => {
                  updateProfile({ useWebSearch: true });
                  toast.success(translate("chat.webSearchEnabledToast"));
                }}
              >
                <Ionicons
                  name="globe-outline"
                  size={18}
                  color={colors.primary}
                  style={{ marginRight: 8 }}
                />
                <Txt
                  weight="semibold"
                  style={{ color: colors.baseContent }}
                  t="chat.enableRagCta"
                >
                  Enable RAG Web Search
                </Txt>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          <FlatList
            ref={flatListRef}
            data={messages}
            keyExtractor={(item) => item.id}
            showsVerticalScrollIndicator={false}
            className="flex-1"
            keyboardShouldPersistTaps="handled"
            initialNumToRender={12}
            maxToRenderPerBatch={6}
            windowSize={9}
            removeClippedSubviews={Platform.OS === "android"}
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
                scheduleScrollToEnd(!isGenerating);
              }
            }}
            renderItem={({ item, index }) => {
              const isActiveStreamingLast =
                isGenerating &&
                index === messages.length - 1 &&
                item.role === "assistant";
              if (isActiveStreamingLast) {
                return (
                  <LiveAssistantBubble
                    sessionId={activeSessionId}
                    fallbackContent={item.content}
                    attachedMedia={item.attachedMedia}
                  />
                );
              }
              return (
                <MessageBubble
                  role={item.role}
                  content={item.content}
                  attachedMedia={item.attachedMedia}
                />
              );
            }}
          />
        )}

        {/* Attached Document Pill */}
        {attachedDocument && (
          <View className="flex-row items-center bg-base-200 p-2 rounded-xl mb-2 mx-3 self-start max-w-[85%] border border-base-300 shadow-sm">
            <TouchableOpacity
              onPress={() => {
                if (attachedDocument.type?.startsWith("image")) {
                  setImageViewerVisible(true);
                } else {
                  router.push({
                    pathname: "/doc-viewer",
                    params: {
                      url: attachedDocument.path,
                      name: attachedDocument.name,
                      mimeType: attachedDocument.type,
                    },
                  });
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

        {/* Simple Floating Input Capsule (File + Input + Mic + Send) */}
        <View className="px-3 pt-2 bg-base-100" style={{ paddingBottom: 12 }}>
          <View className="flex-row items-end bg-base-200 rounded-[28px] px-2.5 py-1.5 min-h-[52px] max-h-[120px] border border-base-300">
            {/* File Upload Icon */}
            <TouchableOpacity
              className="w-9 h-9 rounded-full items-center justify-center mb-0.5"
              onPress={handleUploadAttachment}
              activeOpacity={0.7}
            >
              <Ionicons name="add" size={24} color={colors.baseContent} />
            </TouchableOpacity>

            {/* Text Input */}
            <TextInput
              placeholder={
                !canChat
                  ? translate("chat.inputPlaceholderDisabled")
                  : translate("chat.inputPlaceholder", {
                      aiName: profile.aiName || "ShivAi",
                    })
              }
              placeholderTextColor={colors.secondary}
              value={inputText}
              onChangeText={setInputText}
              onFocus={clearChatTextSelection}
              multiline
              editable={canChat}
              style={{
                flex: 1,
                fontSize: 15.5,
                color: colors.baseContent,
                paddingHorizontal: 6,
                paddingVertical: 8,
                maxHeight: 100,
                opacity: !canChat ? 0.5 : 1,
              }}
            />

            {/* Mic */}
            <TouchableOpacity
              className="w-9 h-9 rounded-full items-center justify-center mb-0.5"
              onPress={() => {
                if (!isReadyToChat) {
                  setWaitingForModel(true);
                  toast.info(translate("chat.modelLoadingWait"));
                } else {
                  setIsVoiceMode(true);
                }
              }}
              activeOpacity={0.7}
            >
              <Ionicons name="mic-outline" size={21} color={colors.primary} />
            </TouchableOpacity>

            {/* Send / Stop Inside */}
            {(() => {
              const hasContent = Boolean(inputText.trim() || attachedDocument);
              const isSendActive = isGenerating || (canChat && hasContent);
              return (
                <TouchableOpacity
                  onPress={isGenerating ? handleStop : handleSend}
                  activeOpacity={0.75}
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 18,
                    marginLeft: 4,
                    marginBottom: 2,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: isGenerating
                      ? colors.primary
                      : isSendActive
                        ? colors.primary
                        : colors.base300,
                  }}
                >
                  <Ionicons
                    name={isGenerating ? "stop" : "arrow-up"}
                    size={isGenerating ? 16 : 20}
                    color={
                      isGenerating
                        ? colors.errorContent
                        : isSendActive
                          ? colors.primaryContent
                          : colors.secondary
                    }
                  />
                </TouchableOpacity>
              );
            })()}
          </View>
        </View>
      </KeyboardAvoidingView>

      {/* AI Behavior Selection Modal */}
      <Drawer
        isOpen={usePersonalizationStore(
          (state) => state.isPromptLibraryVisible,
        )}
        onClose={() =>
          usePersonalizationStore.getState().setPromptLibraryVisible(false)
        }
        heightPercent={0.65}
        title={translate("chat.personalitiesTitle")}
        subtitle={translate("chat.personalitiesSubtitle")}
        titlePosition="left"
        paddingHorizontal="px-5"
        scrollContainer
        footer={
          <Button
            label={translate("common.close")}
            variant="ghost"
            isFullWidth
            onPress={() =>
              usePersonalizationStore.getState().setPromptLibraryVisible(false)
            }
          />
        }
      >
        {usePersonalizationStore((state) => state.profiles).map((profile) => {
          const isActive =
            usePersonalizationStore.getState().activeProfileId === profile.id;
          const localized = getLocalizedPersonality(profile);

          return (
            <TouchableOpacity
              key={profile.id}
              className={`flex-row items-center p-3 mb-2 rounded-xl ${isActive ? "bg-primary/20 border border-primary/30" : "bg-base-200"}`}
              onPress={() => {
                usePersonalizationStore.getState().setActiveProfile(profile.id);
                usePersonalizationStore
                  .getState()
                  .setPromptLibraryVisible(false);
                toast.success(
                  translate("chat.profileSetToast", { title: localized.title }),
                );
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
                    {localized.title}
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
                  {localized.prompt}
                </Txt>
              </View>
            </TouchableOpacity>
          );
        })}
      </Drawer>

      {/* Prompt Library Modal */}
      <Drawer
        isOpen={usePromptStore((state) => state.isPromptModalVisible)}
        onClose={() => usePromptStore.getState().setPromptModalVisible(false)}
        heightPercent={0.65}
        title={translate("chat.promptLibraryTitle")}
        subtitle={translate("chat.promptLibrarySubtitle")}
        titlePosition="left"
        paddingHorizontal="px-5"
        scrollContainer
        footer={
          <Button
            label={translate("common.close")}
            variant="ghost"
            isFullWidth
            onPress={() =>
              usePromptStore.getState().setPromptModalVisible(false)
            }
          />
        }
      >
        {usePromptStore((state) => state.prompts).map((prompt) => {
          const localized = getLocalizedPrompt(prompt);
          return (
            <TouchableOpacity
              key={prompt.id}
              className="flex-row items-center p-3 mb-2 rounded-xl bg-base-200"
              onPress={() => {
                setInputText(localized.prompt);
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
                  <Txt weight="bold">{localized.title}</Txt>
                  {prompt.isCustom && (
                    <Badge
                      label={translate("chat.customBadge")}
                      variant="warning"
                      soft
                      size="sm"
                      className="ml-2"
                    />
                  )}
                </View>
                <Txt className="text-secondary text-xs mt-1" numberOfLines={2}>
                  {localized.prompt}
                </Txt>
              </View>
            </TouchableOpacity>
          );
        })}
      </Drawer>

      {/* Voice Mode Overlay (mounted only when active to avoid idle Lottie & stream work) */}
      {isVoiceMode ? (
        <VoiceMode
          visible={isVoiceMode}
          onClose={() => setIsVoiceMode(false)}
          aiName={profile.aiName || "ShivAi"}
          onSendMessage={handleVoiceSend}
          onCancelGeneration={handleStop}
        />
      ) : null}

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
