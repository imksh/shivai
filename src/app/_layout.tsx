import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useEffect } from "react";
import { Stack, useRouter, useSegments } from "expo-router";
import Toast from "react-native-toast-message";
import { useColorScheme } from "nativewind";
import { Colors } from "../constants/Colors";
import "./global.css";

import { PaperProvider } from "react-native-paper";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";

import { SafeAreaProvider } from "react-native-safe-area-context";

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
  const colors = Colors[colorScheme ?? "light"];
  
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

  // Removed user auth flow redirect
  useEffect(() => {
    // If user starts up on the root layout, we ensure they are inside the drawer flow
    if (segments.length === 0 || segments[0] === "(auth)") {
      router.replace("/(drawer)");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [segments, fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <PaperProvider>
          <StatusBar style={colorScheme === "dark" ? "light" : "dark"} />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.base100 },
            }}
          >
            <Stack.Screen name="(drawer)" options={{ headerShown: false }} />
          </Stack>
          <Toast />
        </PaperProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
