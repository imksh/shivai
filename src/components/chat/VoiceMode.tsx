import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  Animated,
  Easing,
} from "react-native";
import LottieView from "lottie-react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Speech from "expo-speech";
import InfinityAnimation from "@/assets/animations/infinity.json";
import { Colors } from "../../constants/Colors";
import { useColorScheme } from "nativewind";
import { translate } from "../../i18n";
import { useLanguageStore } from "../../store/useLanguageStore";

let ExpoSpeechRecognitionModule: any = null;
let useSpeechRecognitionEvent = (event: string, callback: any) => {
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
}

export default function VoiceMode({
  visible,
  onClose,
  aiName,
  onSendMessage,
}: VoiceModeProps) {
  const { colorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];
  const isDark = colorScheme === "dark";
  const language = useLanguageStore((s) => s.language);
  const speechLocale = language === "hi" ? "hi-IN" : "en-US";

  const [phase, setPhase] = useState<VoicePhase>("idle");
  const [userText, setUserText] = useState("");
  const [aiText, setAiText] = useState("");
  const [partialText, setPartialText] = useState("");

  const [pulseAnim] = useState(() => new Animated.Value(1));
  const [fadeAnim] = useState(() => new Animated.Value(0));
  const lottieRef = useRef<LottieView>(null);
  const isMounted = useRef(true);
  const isSpeaking = useRef(false);

  const stopListening = useCallback(() => {
    try {
      ExpoSpeechRecognitionModule.stop();
    } catch {}
  }, []);

  const startListening = useCallback(async () => {
    if (!isMounted.current) return;
    try {
      const { status } =
        await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (status !== "granted") return;
      setPhase("listening");
      setUserText("");
      setPartialText("");
      await ExpoSpeechRecognitionModule.start({
        lang: speechLocale,
        interimResults: true,
        continuous: false,
      });
    } catch (e) {
      console.log("STT start error", e);
    }
  }, [speechLocale]);

  const speakResponse = useCallback(
    (text: string) => {
      isSpeaking.current = true;
      Speech.speak(text, {
        rate: 0.95,
        pitch: 1.0,
        language: speechLocale,
        onDone: () => {
          isSpeaking.current = false;
          if (isMounted.current) {
            setPhase("listening");
            setUserText("");
            setAiText("");
            setTimeout(() => startListening(), 400);
          }
        },
        onError: () => {
          isSpeaking.current = false;
          if (isMounted.current) startListening();
        },
      });
    },
    [startListening, speechLocale],
  );

  const handleUserSpeech = useCallback(
    async (text: string) => {
      if (!isMounted.current) return;
      setPhase("thinking");
      setAiText("");

      try {
        let response = await onSendMessage(text);
        if (!isMounted.current) return;
        response = response.replace(/-{3,}\s*$/, "").trim();
        setAiText(response);
        setPhase("speaking");
        speakResponse(response);
      } catch (e) {
        console.log("AI error:", e);
        if (isMounted.current) startListening();
      }
    },
    [onSendMessage, speakResponse, startListening],
  );

  const handleClose = useCallback(() => {
    isMounted.current = false;
    Speech.stop();
    try {
      ExpoSpeechRecognitionModule.stop();
    } catch {}
    setPhase("idle");
    setUserText("");
    setAiText("");
    setPartialText("");
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (phase === "listening") {
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.25,
            duration: 700,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 700,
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
      isMounted.current = true;
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 350,
        useNativeDriver: true,
      }).start();
      setTimeout(() => startListening(), 600);
    } else {
      fadeAnim.setValue(0);
    }
  }, [visible, fadeAnim, startListening]);

  useSpeechRecognitionEvent("result", (event: any) => {
    if (!isMounted.current) return;
    const transcript = event.results?.[0]?.transcript || "";
    if (event.isFinal && transcript.trim()) {
      setUserText(transcript.trim());
      setPartialText("");
      stopListening();
      handleUserSpeech(transcript.trim());
    } else {
      setPartialText(transcript);
    }
  });

  useSpeechRecognitionEvent("error", (event: any) => {
    console.log("STT error", event.error);
    if (isMounted.current && phase === "listening") {
      setTimeout(() => startListening(), 800);
    }
  });

  useSpeechRecognitionEvent("end", () => {
    if (
      isMounted.current &&
      phase === "listening" &&
      !partialText &&
      !userText
    ) {
      setTimeout(() => startListening(), 500);
    }
  });

  // Phase labels and colors
  const phaseConfig = {
    idle: { label: translate("voice.idle"), color: colors.secondary },
    listening: { label: translate("voice.listening"), color: "#22c55e" },
    thinking: {
      label: translate("voice.thinking", { aiName }),
      color: colors.primary,
    },
    speaking: {
      label: translate("voice.speaking", { aiName }),
      color: "#8b5cf6",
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
            ? "rgba(10, 10, 20, 0.97)"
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
                backgroundColor: isDark ? "#1e1e2e" : "#f0f0f5",
                borderRadius: 20,
                padding: 10,
              }}
            >
              <Ionicons name="close" size={22} color={colors.baseContent} />
            </TouchableOpacity>
          </View>

          {/* Phase label/badge at the top */}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              backgroundColor: isDark ? "#1e1e2e" : "#f0f0f5",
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

        {/* Center: Lottie + pulse ring (ONLY the circle is here to ensure perfect centering) */}
        <View
          style={{ alignItems: "center", justifyContent: "center", flex: 1 }}
        >
          {/* Outer pulse ring shown when listening */}
          {phase === "listening" && (
            <Animated.View
              style={{
                position: "absolute",
                width: 160,
                height: 160,
                borderRadius: 80,
                backgroundColor: "#22c55e22",
                transform: [{ scale: pulseAnim }],
              }}
            />
          )}

          {/* Inner colored ring */}
          <View
            style={{
              width: 130,
              height: 130,
              borderRadius: 65,
              backgroundColor: isDark ? "#13131f" : "#f5f5ff",
              borderWidth: 2,
              borderColor:
                phase === "listening"
                  ? "#22c55e55"
                  : phase === "thinking"
                    ? `${colors.primary}55`
                    : phase === "speaking"
                      ? "#8b5cf655"
                      : `${colors.base200}`,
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

        {/* Middle-Bottom: Transcripts & AI responses */}
        <View
          style={{
            width: "100%",
            alignItems: "center",
            marginVertical: 16,
            minHeight: 80,
            justifyContent: "center",
          }}
        >
          {/* User speech transcript */}
          {userText || partialText ? (
            <Text
              style={{
                color: colors.baseContent,
                fontSize: 16,
                textAlign: "center",
                lineHeight: 24,
                fontStyle: partialText && !userText ? "italic" : "normal",
                opacity: partialText && !userText ? 0.6 : 1,
                maxWidth: 300,
              }}
            >
              {`"${userText || partialText}"`}
            </Text>
          ) : null}

          {/* AI response text */}
          {aiText ? (
            <View
              style={{
                marginTop: 12,
                backgroundColor: isDark ? "#1e1e2e" : "#f0f0f5",
                borderRadius: 16,
                padding: 16,
                maxWidth: 320,
                borderLeftWidth: 3,
                borderLeftColor: "#8b5cf6",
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
                {aiText}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Bottom: Manual mic tap or interrupt */}
        <View style={{ alignItems: "center" }}>
          {phase === "speaking" ? (
            <TouchableOpacity
              onPress={() => {
                Speech.stop();
                isSpeaking.current = false;
                setPhase("listening");
                setTimeout(() => startListening(), 300);
              }}
              style={{
                backgroundColor: "#ef4444",
                width: 70,
                height: 70,
                borderRadius: 35,
                alignItems: "center",
                justifyContent: "center",
                elevation: 6,
              }}
            >
              <Ionicons name="mic" size={28} color="white" />
            </TouchableOpacity>
          ) : phase === "listening" ? (
            <TouchableOpacity
              onPress={() => {
                stopListening();
                setPhase("idle");
              }}
              style={{
                backgroundColor: "#22c55e",
                width: 70,
                height: 70,
                borderRadius: 35,
                alignItems: "center",
                justifyContent: "center",
                elevation: 6,
              }}
            >
              <Ionicons name="mic" size={28} color="white" />
            </TouchableOpacity>
          ) : phase === "thinking" ? (
            <View
              style={{
                backgroundColor: isDark ? "#1e1e2e" : "#f0f0f5",
                width: 70,
                height: 70,
                borderRadius: 35,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Ionicons
                name="hourglass-outline"
                size={28}
                color={colors.secondary}
              />
            </View>
          ) : (
            <TouchableOpacity
              onPress={startListening}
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
              <Ionicons name="mic" size={28} color="white" />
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
              : phase === "listening"
                ? translate("voice.tapToStop")
                : translate("voice.tapToSpeak")}
          </Text>
        </View>
      </Animated.View>
    </Modal>
  );
}
