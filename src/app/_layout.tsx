import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useEffect, useMemo } from "react";
import { Stack, useRouter, useSegments } from "expo-router";
import i18n from "../i18n";
import { useLanguageStore } from "../store/useLanguageStore";
import { useColorScheme, vars } from "nativewind";
import { Colors, getThemeCssVarMap } from "../constants/Colors";
import "./global.css";

import { PaperProvider } from "react-native-paper";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import * as Notifications from "expo-notifications";

import { SafeAreaView } from "react-native-safe-area-context";
import BiometricLock from "../components/common/BiometricLock";
import ThemedToast from "../components/common/AppToast";
import {
  configureNotificationHandler,
  initializeNotifications,
} from "../services/notification.service";
import { useChatStore } from "../store/useChatStore";

configureNotificationHandler();
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    InterRegular: require("../../assets/fonts/Inter_Regular.ttf"),
    InterMedium: require("../../assets/fonts/Inter_Medium.ttf"),
    InterSemiBold: require("../../assets/fonts/Inter_SemiBold.ttf"),
    InterBold: require("../../assets/fonts/Inter_Bold.ttf"),
    InterExtraBold: require("../../assets/fonts/Inter_ExtraBold.ttf"),
  });

  const { colorScheme, setColorScheme } = useColorScheme();
  const activeScheme = colorScheme === "dark" ? "dark" : "light";
  const colors = Colors[activeScheme];
  const themeVars = useMemo(
    () => vars(getThemeCssVarMap(activeScheme)),
    [activeScheme],
  );
  const language = useLanguageStore((s) => s.language);

  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  useEffect(() => {
    // Load saved theme
    AsyncStorage.getItem("theme").then((savedTheme) => {
      if (savedTheme === "light" || savedTheme === "dark") {
        setColorScheme(savedTheme);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void i18n.changeLanguage(language);
  }, [language]);

  useEffect(() => {
    void initializeNotifications();

    const sub = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        const sessionId = response.notification.request.content.data
          ?.sessionId as string | undefined;
        if (sessionId) {
          useChatStore.getState().switchSession(sessionId);
          router.replace("/(drawer)");
        }
      },
    );

    return () => {
      sub.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Route to (drawer) on app load
  useEffect(() => {
    if ((segments as string[]).length === 0) {
      router.replace("/(drawer)");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [segments, fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <GestureHandlerRootView
      style={[{ flex: 1, backgroundColor: colors.base100 }, themeVars]}
    >
      <SafeAreaView
        edges={["bottom", "left", "right"]}
        style={{ flex: 1, backgroundColor: colors.base100 }}
      >
        <PaperProvider>
          <StatusBar style={colorScheme === "dark" ? "light" : "dark"} />
          <BiometricLock>
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: colors.base100 },
              }}
            >
              <Stack.Screen name="(drawer)" options={{ headerShown: false }} />
              <Stack.Screen
                name="doc-viewer"
                options={{ headerShown: false }}
              />
            </Stack>
          </BiometricLock>
          <ThemedToast />
        </PaperProvider>
      </SafeAreaView>
    </GestureHandlerRootView>
  );
}
