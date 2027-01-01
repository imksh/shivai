import React, { useCallback, useEffect, useRef, useState } from "react";
import { AppState, type AppStateStatus, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useColorScheme } from "nativewind";
import { Colors } from "../../constants/Colors";
import { authenticateAsync } from "../../services/biometric.service";
import { useSecurityStore } from "../../store/useSecurityStore";
import { useLanguageStore } from "../../store/useLanguageStore";
import { translate } from "../../i18n";
import { Txt } from "./Typography";
import Button from "../ui/buttons/Button";

interface BiometricLockProps {
  children: React.ReactNode;
}

const IMMEDIATE_GRACE_MS = 10000;

export default function BiometricLock({ children }: BiometricLockProps) {
  const { colorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];
  useLanguageStore((s) => s.language);

  const { isBiometricEnabled, isAppLocked, hasHydrated, setIsAppLocked } =
    useSecurityStore();

  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const isAuthenticatingRef = useRef(false);
  const backgroundTimeRef = useRef<number | null>(null);
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);
  const initialPromptedRef = useRef(false);

  const handleAuthentication = useCallback(async () => {
    if (isAuthenticatingRef.current) return;
    isAuthenticatingRef.current = true;
    setIsAuthenticating(true);
    try {
      const success = await authenticateAsync({
        promptMessage: translate("security.unlockPrompt"),
        fallbackLabel: translate("security.fallbackLabel"),
        cancelLabel: translate("common.cancel"),
      });
      if (success) {
        setIsAppLocked(false);
        backgroundTimeRef.current = null;
      }
    } finally {
      isAuthenticatingRef.current = false;
      setIsAuthenticating(false);
    }
  }, [setIsAppLocked]);

  // Cold launch lock prompt once persisted security config hydrates
  useEffect(() => {
    if (
      hasHydrated &&
      isBiometricEnabled &&
      isAppLocked &&
      !initialPromptedRef.current
    ) {
      initialPromptedRef.current = true;
      void handleAuthentication();
    }
  }, [hasHydrated, isBiometricEnabled, isAppLocked, handleAuthentication]);

  // Background -> Foreground inactivity lock
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextAppState) => {
      const prevAppState = appStateRef.current;
      appStateRef.current = nextAppState;

      if (
        prevAppState === "active" &&
        (nextAppState === "inactive" || nextAppState === "background")
      ) {
        if (!backgroundTimeRef.current) {
          backgroundTimeRef.current = Date.now();
        }
        return;
      }

      if (
        (prevAppState === "inactive" || prevAppState === "background") &&
        nextAppState === "active"
      ) {
        const state = useSecurityStore.getState();
        if (!state.isBiometricEnabled) {
          backgroundTimeRef.current = null;
          return;
        }

        if (!state.isAppLocked && backgroundTimeRef.current) {
          const timeInBackground = Date.now() - backgroundTimeRef.current;
          const threshold =
            state.lockDuration === 0
              ? IMMEDIATE_GRACE_MS
              : state.lockDuration * 60000;
          backgroundTimeRef.current = null;

          if (timeInBackground > threshold) {
            setIsAppLocked(true);
            void handleAuthentication();
          }
        } else if (state.isAppLocked) {
          backgroundTimeRef.current = null;
          void handleAuthentication();
        }
      }
    });

    return () => {
      subscription.remove();
    };
  }, [handleAuthentication, setIsAppLocked]);

  // Prevent flashing protected content before AsyncStorage rehydrates
  if (!hasHydrated) {
    return <View style={{ flex: 1, backgroundColor: colors.base100 }} />;
  }

  return (
    <View style={{ flex: 1 }}>
      {children}

      {isAppLocked && isBiometricEnabled && (
        <View
          style={[
            StyleSheet.absoluteFill,
            {
              zIndex: 99999,
              backgroundColor: colors.base100,
              justifyContent: "center",
              alignItems: "center",
              paddingHorizontal: 32,
            },
          ]}
        >
          <View
            className="w-20 h-20 rounded-3xl items-center justify-center mb-6 border border-primary/20"
            style={{ backgroundColor: `${colors.primary}18` }}
          >
            <Ionicons
              name="lock-closed-outline"
              size={38}
              color={colors.primary}
            />
          </View>

          <Txt
            variant="2xl"
            weight="bold"
            align="center"
            className="mb-2"
            t="security.appLockedTitle"
          >
            App Locked
          </Txt>

          <Txt
            variant="base"
            align="center"
            className="text-secondary mb-8 leading-6"
            t="security.appLockedSubtitle"
          >
            Authenticate to unlock ShivAi and access your chats
          </Txt>

          <View style={{ width: "100%", maxWidth: 260 }}>
            <Button
              label={
                isAuthenticating
                  ? translate("security.verifying")
                  : translate("security.unlockApp")
              }
              variant="primary"
              size="lg"
              leftIcon="finger-print-outline"
              isFullWidth
              isLoading={isAuthenticating}
              onPress={() => void handleAuthentication()}
            />
          </View>
        </View>
      )}
    </View>
  );
}
