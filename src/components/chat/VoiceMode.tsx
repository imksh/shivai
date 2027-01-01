import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Modal,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import LottieView from "lottie-react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Speech from "expo-speech";
import { useColorScheme } from "nativewind";
import InfinityAnimation from "@/assets/animations/infinity.json";

import { Colors } from "../../constants/Colors";
import { translate } from "../../i18n";
import { useLanguageStore } from "../../store/useLanguageStore";
import { useStreamingStore } from "../../store/useStreamingStore";
import {
  DEFAULT_MAX_SPEECH_CHARS,
  extractSpeakableSentences,
  formatForSpeech,
} from "../../utils/speech";
import { toast } from "../../utils/toast";

let ExpoSpeechRecognitionModule: any = null;
let useSpeechRecognitionEvent = (_event: string, _callback: any) => {
  // Dummy fallback to prevent hook rule violations if native module is missing
  useEffect(() => {}, []);
};

try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const speechRec = require("expo-speech-recognition");
  if (speechRec.ExpoSpeechRecognitionModule) {
    ExpoSpeechRecognitionModule = speechRec.ExpoSpeechRecognitionModule;
  }
  if (speechRec.useSpeechRecognitionEvent) {
    useSpeechRecognitionEvent = speechRec.useSpeechRecognitionEvent;
  }
} catch (e) {
  console.warn(
    "expo-speech-recognition native module not available in this build",
    e,
  );
}

type VoicePhase = "idle" | "listening" | "thinking" | "speaking";

interface VoiceModeProps {
  visible: boolean;
  onClose: () => void;
  aiName: string;
  onSendMessage: (text: string) => Promise<string>;
  onCancelGeneration?: () => void;
}

/**
 * Full-screen voice assistant overlay featuring live transcript previews,
 * incremental sentence-by-sentence streaming TTS playback, instant interruption
 * in both thinking and speaking states, and ref-safe STT lifecycle handling.
 */
export default function VoiceMode({
  visible,
  onClose,
  aiName,
  onSendMessage,
  onCancelGeneration,
}: VoiceModeProps) {
  const { colorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];
  const isDark = colorScheme === "dark";
  const language = useLanguageStore((s) => s.language);
  const speechLocale = language === "hi" ? "hi-IN" : "en-US";

  const streamingContent = useStreamingStore((s) => s.streamingContent);
  const isStreaming = useStreamingStore((s) => s.isStreaming);

  const [phase, setPhase] = useState<VoicePhase>("idle");
  const [userText, setUserText] = useState("");
  const [aiText, setAiText] = useState("");
  const [partialText, setPartialText] = useState("");

  const [pulseAnim] = useState(() => new Animated.Value(1));
  const [fadeAnim] = useState(() => new Animated.Value(0));
  const lottieRef = useRef<LottieView>(null);

  const visibleRef = useRef(visible);
  const phaseRef = useRef<VoicePhase>("idle");
  const partialTextRef = useRef("");
  const userTextRef = useRef("");
  const submittedRef = useRef(false);
  const turnIdRef = useRef(0);
  const spokenCursorRef = useRef(0);
  const pendingUtterancesRef = useRef(0);
  const generationDoneRef = useRef(false);
  const activeStreamingRef = useRef(false);
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    visibleRef.current = visible;
  }, [visible]);

  const setPhaseSafe = useCallback((nextPhase: VoicePhase) => {
    phaseRef.current = nextPhase;
    setPhase(nextPhase);
  }, []);

  const clearRestartTimer = useCallback(() => {
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  }, []);

  const stopListening = useCallback(() => {
    try {
      ExpoSpeechRecognitionModule?.stop?.();
    } catch {
      // Ignore native STT stop failure
    }
  }, []);

  const stopSpeechQueue = useCallback(() => {
    turnIdRef.current += 1;
    pendingUtterancesRef.current = 0;
    spokenCursorRef.current = 0;
    activeStreamingRef.current = false;
    void Speech.stop().catch(() => {});
  }, []);

  const startListening = useCallback(async () => {
    clearRestartTimer();
    if (!visibleRef.current) return;

    if (!ExpoSpeechRecognitionModule) {
      toast.error(translate("voice.unavailable"));
      setPhaseSafe("idle");
      return;
    }

    try {
      const { status } =
        await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!visibleRef.current) return;
      if (status !== "granted") {
        toast.error(translate("voice.permissionDenied"));
        setPhaseSafe("idle");
        return;
      }

      submittedRef.current = false;
      partialTextRef.current = "";
      userTextRef.current = "";
      setUserText("");
      setPartialText("");
      setPhaseSafe("listening");

      await ExpoSpeechRecognitionModule.start({
        lang: speechLocale,
        interimResults: true,
        continuous: false,
      });
    } catch {
      if (visibleRef.current) {
        setPhaseSafe("idle");
      }
    }
  }, [clearRestartTimer, setPhaseSafe, speechLocale]);

  const scheduleListeningRestart = useCallback(
    (delayMs: number = 180) => {
      clearRestartTimer();
      restartTimerRef.current = setTimeout(() => {
        if (visibleRef.current && phaseRef.current !== "thinking") {
          void startListening();
        }
      }, delayMs);
    },
    [clearRestartTimer, startListening],
  );

  const enqueueSpeechChunk = useCallback(
    (chunk: string, turnId: number) => {
      const clean = chunk.trim();
      if (!clean || turnIdRef.current !== turnId || !visibleRef.current) {
        return;
      }

      pendingUtterancesRef.current += 1;

      Speech.speak(clean, {
        rate: 1.0,
        pitch: 1.0,
        language: speechLocale,
        onStart: () => {
          if (turnIdRef.current !== turnId || !visibleRef.current) return;
          if (phaseRef.current !== "speaking") {
            setPhaseSafe("speaking");
          }
        },
        onDone: () => {
          if (turnIdRef.current !== turnId) return;
          pendingUtterancesRef.current = Math.max(
            0,
            pendingUtterancesRef.current - 1,
          );
          if (
            generationDoneRef.current &&
            pendingUtterancesRef.current === 0 &&
            visibleRef.current
          ) {
            setUserText("");
            setAiText("");
            scheduleListeningRestart(200);
          }
        },
        onStopped: () => {
          if (turnIdRef.current !== turnId) return;
          pendingUtterancesRef.current = 0;
        },
        onError: () => {
          if (turnIdRef.current !== turnId) return;
          pendingUtterancesRef.current = Math.max(
            0,
            pendingUtterancesRef.current - 1,
          );
          if (
            generationDoneRef.current &&
            pendingUtterancesRef.current === 0 &&
            visibleRef.current
          ) {
            scheduleListeningRestart(250);
          }
        },
      });
    },
    [scheduleListeningRestart, setPhaseSafe, speechLocale],
  );

  const processStreamForSpeech = useCallback(
    (text: string, flushAll: boolean, turnId: number) => {
      if (turnIdRef.current !== turnId || !visibleRef.current) return;
      const maxLen = Math.min(
        Speech.maxSpeechInputLength || DEFAULT_MAX_SPEECH_CHARS,
        DEFAULT_MAX_SPEECH_CHARS,
      );
      const { chunks, nextCursor } = extractSpeakableSentences(
        text,
        spokenCursorRef.current,
        flushAll,
        maxLen,
      );
      spokenCursorRef.current = nextCursor;
      chunks.forEach((chunk) => enqueueSpeechChunk(chunk, turnId));
    },
    [enqueueSpeechChunk],
  );

  // Stream completed sentences incrementally into TTS as tokens arrive
  useEffect(() => {
    if (!visible || !activeStreamingRef.current) return;
    if (!streamingContent && !isStreaming) return;
    processStreamForSpeech(streamingContent, false, turnIdRef.current);
  }, [isStreaming, processStreamForSpeech, streamingContent, visible]);

  const handleUserSpeech = useCallback(
    async (text: string) => {
      if (!visibleRef.current) return;
      clearRestartTimer();
      stopSpeechQueue();

      const turnId = turnIdRef.current;
      generationDoneRef.current = false;
      activeStreamingRef.current = true;
      setPhaseSafe("thinking");
      setAiText("");

      try {
        const rawResponse = await onSendMessage(text);
        if (turnIdRef.current !== turnId || !visibleRef.current) return;

        activeStreamingRef.current = false;
        generationDoneRef.current = true;

        const cleanDisplay = rawResponse.replace(/-{3,}\s*$/, "").trim();
        setAiText(cleanDisplay);

        // Flush any trailing partial sentence or non-streamed full response
        processStreamForSpeech(cleanDisplay, true, turnId);

        if (pendingUtterancesRef.current === 0) {
          const fallbackChunk = formatForSpeech(cleanDisplay);
          if (fallbackChunk) {
            enqueueSpeechChunk(fallbackChunk, turnId);
          } else {
            scheduleListeningRestart(200);
          }
        }
      } catch {
        if (turnIdRef.current !== turnId || !visibleRef.current) return;
        activeStreamingRef.current = false;
        generationDoneRef.current = true;
        scheduleListeningRestart(300);
      }
    },
    [
      clearRestartTimer,
      enqueueSpeechChunk,
      onSendMessage,
      processStreamForSpeech,
      scheduleListeningRestart,
      setPhaseSafe,
      stopSpeechQueue,
    ],
  );

  const handleInterruptOrCancel = useCallback(() => {
    clearRestartTimer();
    stopSpeechQueue();
    generationDoneRef.current = true;
    if (phaseRef.current === "thinking") {
      onCancelGeneration?.();
    }
    setAiText("");
    setUserText("");
    setPartialText("");
    void startListening();
  }, [clearRestartTimer, onCancelGeneration, startListening, stopSpeechQueue]);

  const handleClose = useCallback(() => {
    clearRestartTimer();
    stopListening();
    if (phaseRef.current === "thinking") {
      onCancelGeneration?.();
    }
    stopSpeechQueue();
    setPhaseSafe("idle");
    setUserText("");
    setAiText("");
    setPartialText("");
    partialTextRef.current = "";
    userTextRef.current = "";
    submittedRef.current = false;
    onClose();
  }, [
    clearRestartTimer,
    onCancelGeneration,
    onClose,
    setPhaseSafe,
    stopListening,
    stopSpeechQueue,
  ]);

  useEffect(() => {
    if (phase === "listening") {
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.25,
            duration: 650,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 650,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
      ).start();
    } else {
      pulseAnim.stopAnimation();
      pulseAnim.setValue(1);
    }
  }, [phase, pulseAnim]);

  useEffect(() => {
    if (visible) {
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 240,
        useNativeDriver: true,
      }).start();
      const openTimer = setTimeout(() => {
        if (visibleRef.current) {
          void startListening();
        }
      }, 180);
      return () => clearTimeout(openTimer);
    } else {
      clearRestartTimer();
      fadeAnim.setValue(0);
    }
  }, [clearRestartTimer, fadeAnim, startListening, visible]);

  useSpeechRecognitionEvent("result", (event: any) => {
    if (!visibleRef.current || phaseRef.current !== "listening") return;
    const transcript = (event?.results?.[0]?.transcript || "") as string;
    if (event?.isFinal && transcript.trim()) {
      if (submittedRef.current) return;
      submittedRef.current = true;
      const finalTranscript = transcript.trim();
      partialTextRef.current = "";
      userTextRef.current = finalTranscript;
      setUserText(finalTranscript);
      setPartialText("");
      stopListening();
      void handleUserSpeech(finalTranscript);
    } else {
      partialTextRef.current = transcript;
      setPartialText(transcript);
    }
  });

  useSpeechRecognitionEvent("error", () => {
    if (
      visibleRef.current &&
      phaseRef.current === "listening" &&
      !submittedRef.current
    ) {
      scheduleListeningRestart(450);
    }
  });

  useSpeechRecognitionEvent("end", () => {
    if (
      visibleRef.current &&
      phaseRef.current === "listening" &&
      !submittedRef.current &&
      !partialTextRef.current.trim() &&
      !userTextRef.current.trim()
    ) {
      scheduleListeningRestart(250);
    }
  });

  // Live preview falls back to stored final aiText once complete
  const displayedAiText =
    phase === "thinking" || phase === "speaking"
      ? streamingContent || aiText
      : aiText;

  const phaseConfig = {
    idle: { label: translate("voice.idle"), color: colors.secondary },
    listening: { label: translate("voice.listening"), color: colors.success },
    thinking: {
      label: translate("voice.thinking", { aiName }),
      color: colors.primary,
    },
    speaking: {
      label: translate("voice.speaking", { aiName }),
      color: colors.accent,
    },
  };

  const config = phaseConfig[phase];
  const lottieSpeed =
    phase === "thinking" ? 1.8 : phase === "speaking" ? 1.3 : 0.9;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={handleClose}
    >
      <Animated.View
        style={{
          flex: 1,
          opacity: fadeAnim,
          backgroundColor: isDark
            ? "rgba(0, 0, 0, 0.96)"
            : "rgba(255, 255, 255, 0.97)",
          justifyContent: "space-between",
          alignItems: "center",
          paddingVertical: 72,
          paddingHorizontal: 24,
        }}
      >
        {/* Top: Close button & Phase Badge */}
        <View style={{ width: "100%", alignItems: "center" }}>
          <View
            style={{
              width: "100%",
              flexDirection: "row",
              justifyContent: "flex-end",
              position: "absolute",
              top: 0,
              right: 0,
              zIndex: 10,
            }}
          >
            <TouchableOpacity
              onPress={handleClose}
              style={{
                backgroundColor: colors.base200,
                borderWidth: 1,
                borderColor: colors.base300,
                borderRadius: 20,
                padding: 10,
              }}
            >
              <Ionicons name="close" size={22} color={colors.baseContent} />
            </TouchableOpacity>
          </View>

          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              backgroundColor: colors.base200,
              borderWidth: 1,
              borderColor: colors.base300,
              paddingHorizontal: 16,
              paddingVertical: 8,
              borderRadius: 20,
              marginTop: 8,
            }}
          >
            <View
              style={{
                width: 8,
                height: 8,
                borderRadius: 4,
                backgroundColor: config.color,
                marginRight: 8,
                opacity: phase !== "idle" ? 1 : 0.4,
              }}
            />
            <Text
              style={{
                color: config.color,
                fontSize: 14,
                fontWeight: "600",
              }}
            >
              {config.label}
            </Text>
          </View>
        </View>

        {/* Center: Lottie + pulse ring */}
        <View
          style={{ alignItems: "center", justifyContent: "center", flex: 1 }}
        >
          {phase === "listening" && (
            <Animated.View
              style={{
                position: "absolute",
                width: 160,
                height: 160,
                borderRadius: 80,
                backgroundColor: `${colors.success}22`,
                transform: [{ scale: pulseAnim }],
              }}
            />
          )}

          <View
            style={{
              width: 130,
              height: 130,
              borderRadius: 65,
              backgroundColor: colors.base200,
              borderWidth: 2,
              borderColor: `${config.color}55`,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <LottieView
              ref={lottieRef}
              source={InfinityAnimation}
              autoPlay
              loop
              speed={lottieSpeed}
              style={{ width: 90, height: 90 }}
            />
          </View>
        </View>

        {/* Middle-Bottom: Transcripts & Live Streamed AI Response */}
        <View
          style={{
            width: "100%",
            alignItems: "center",
            marginVertical: 16,
            minHeight: 80,
            justifyContent: "center",
          }}
        >
          {userText || partialText ? (
            <Text
              style={{
                color: colors.baseContent,
                fontSize: 16,
                textAlign: "center",
                lineHeight: 24,
                fontStyle: partialText && !userText ? "italic" : "normal",
                opacity: partialText && !userText ? 0.65 : 1,
                maxWidth: 300,
              }}
            >
              {`"${userText || partialText}"`}
            </Text>
          ) : null}

          {displayedAiText ? (
            <View
              style={{
                marginTop: 12,
                backgroundColor: colors.base200,
                borderWidth: 1,
                borderColor: colors.base300,
                borderRadius: 16,
                padding: 16,
                maxWidth: 330,
                borderLeftWidth: 3,
                borderLeftColor: config.color,
              }}
            >
              <Text
                style={{
                  color: colors.baseContent,
                  fontSize: 14,
                  lineHeight: 22,
                  textAlign: "center",
                }}
                numberOfLines={4}
                ellipsizeMode="tail"
              >
                {displayedAiText}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Bottom: Action Mic / Stop / Interrupt */}
        <View style={{ alignItems: "center" }}>
          {phase === "speaking" || phase === "thinking" ? (
            <TouchableOpacity
              onPress={handleInterruptOrCancel}
              activeOpacity={0.8}
              style={{
                backgroundColor: colors.error,
                width: 70,
                height: 70,
                borderRadius: 35,
                alignItems: "center",
                justifyContent: "center",
                elevation: 6,
              }}
            >
              <Ionicons name="stop" size={26} color={colors.errorContent} />
            </TouchableOpacity>
          ) : phase === "listening" ? (
            <TouchableOpacity
              onPress={() => {
                stopListening();
                setPhaseSafe("idle");
              }}
              activeOpacity={0.8}
              style={{
                backgroundColor: colors.success,
                width: 70,
                height: 70,
                borderRadius: 35,
                alignItems: "center",
                justifyContent: "center",
                elevation: 6,
              }}
            >
              <Ionicons name="mic" size={28} color={colors.successContent} />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              onPress={() => void startListening()}
              activeOpacity={0.8}
              style={{
                backgroundColor: colors.primary,
                width: 70,
                height: 70,
                borderRadius: 35,
                alignItems: "center",
                justifyContent: "center",
                elevation: 6,
              }}
            >
              <Ionicons name="mic" size={28} color={colors.primaryContent} />
            </TouchableOpacity>
          )}

          <Text
            style={{
              color: colors.secondary,
              fontSize: 12,
              marginTop: 12,
              textAlign: "center",
            }}
          >
            {phase === "speaking"
              ? translate("voice.tapToInterrupt")
              : phase === "thinking"
                ? translate("voice.tapToCancel")
                : phase === "listening"
                  ? translate("voice.tapToStop")
                  : translate("voice.tapToSpeak")}
          </Text>
        </View>
      </Animated.View>
    </Modal>
  );
}
