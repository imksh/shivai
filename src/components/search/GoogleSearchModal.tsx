import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  BackHandler,
  Keyboard,
  Linking,
  Modal,
  Platform,
  ScrollView,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import {
  WebView,
  type WebViewMessageEvent,
  type WebViewNavigation,
  type WebViewProps,
} from "react-native-webview";
import { Ionicons } from "@expo/vector-icons";
import { useColorScheme } from "nativewind";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as WebBrowser from "expo-web-browser";

import GoogleImage from "../../../assets/images/logo/google.png";
import GoogleLoading from "../../../assets/animations/loading.json";
import { Colors } from "../../constants/Colors";
import { translate } from "../../i18n";
import { useGoogleSearchStore } from "../../store/useGoogleSearchStore";
import { useLanguageStore } from "../../store/useLanguageStore";
import {
  buildGoogleSearchUrl,
  extractCseTargetUrl,
  getGoogleCseBaseUrl,
  getGoogleCseId,
  getHostnameLabel,
  isCseInternalHostUrl,
  normalizeDirectWebUrl,
} from "../../utils/googleSearch";
import { toast } from "../../utils/toast";
import Loading from "../common/Loading";
import { Txt } from "../common/Typography";
import Drawer from "../ui/Drawer";
import Image from "../ui/data-display/Image";
import { HStack } from "../ui/layout/Stack";
import { buildGoogleCseHtml } from "./cseHtmlBuilder";

const RNWebView = WebView as unknown as React.ComponentType<
  WebViewProps & { ref?: React.Ref<WebView> }
>;

export interface GoogleSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialQuery?: string;
  autoSearchInitialQuery?: boolean;
  suggestedQueries?: string[];
  allowExternalBrowser?: boolean;
  /** Optional bottom-drawer height ratio */
  sizePercent?: number;
}

const MOBILE_SAFARI_UA =
  Platform.OS === "ios"
    ? undefined
    : "Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36";

async function openUrlExternally(url: string) {
  try {
    await WebBrowser.openBrowserAsync(url);
    return;
  } catch {
    // Fallback to system browser below
  }

  try {
    await Linking.openURL(url);
  } catch {
    toast.error(translate("googleSearch.openExternalError"));
  }
}

/**
 * In-app Google Search modal supporting Google Programmable Search Engine (CSE)
 * when configured, automatic direct Google WebView fallback, recent search history,
 * and an embedded article reader with navigation controls.
 */
export function GoogleSearchModal({
  isOpen,
  onClose,
  initialQuery = "",
  autoSearchInitialQuery = false,
  suggestedQueries = [],
  allowExternalBrowser = true,
  sizePercent,
}: GoogleSearchModalProps) {
  const isDrawerMode = typeof sizePercent === "number" && sizePercent > 0;
  const insets = useSafeAreaInsets();
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === "dark";
  const theme = Colors[colorScheme ?? "light"];
  useLanguageStore((s) => s.language);

  const recentQueries = useGoogleSearchStore((s) => s.history);
  const addHistoryQuery = useGoogleSearchStore((s) => s.addHistoryQuery);
  const clearHistory = useGoogleSearchStore((s) => s.clearHistory);

  const cseId = useMemo(() => getGoogleCseId(), []);
  const cseBaseUrl = useMemo(() => getGoogleCseBaseUrl(), []);

  const cseWebViewRef = useRef<WebView | null>(null);
  const readerWebViewRef = useRef<WebView | null>(null);
  const wasOpenRef = useRef(false);

  const [inputQuery, setInputQuery] = useState("");
  const [activeQuery, setActiveQuery] = useState("");

  // Embedded CSE states
  const [cseSession, setCseSession] = useState({ key: 0, initialQuery: "" });
  const [cseReady, setCseReady] = useState(false);
  const [cseLoading, setCseLoading] = useState(false);
  const [cseError, setCseError] = useState(false);

  // Direct Web Search fallback state (when CSE is unconfigured or blocked)
  const [directSearchLoading, setDirectSearchLoading] = useState(false);

  // In-app clicked article reader state
  const [readerUrl, setReaderUrl] = useState<string | null>(null);
  const [currentReaderUrl, setCurrentReaderUrl] = useState<string | null>(null);
  const [readerLoading, setReaderLoading] = useState(false);
  const [readerError, setReaderError] = useState(false);
  const [readerCanGoBack, setReaderCanGoBack] = useState(false);
  const [readerCanGoForward, setReaderCanGoForward] = useState(false);
  const [openedDirectUrl, setOpenedDirectUrl] = useState(false);

  const useEmbeddedCse = Boolean(cseId) && !cseError;

  const openPageInReader = useCallback((rawUrl: string) => {
    const resolved = extractCseTargetUrl(rawUrl) || rawUrl;
    if (!/^https?:\/\//i.test(resolved)) return;
    Keyboard.dismiss();
    setReaderError(false);
    setReaderLoading(true);
    setReaderCanGoBack(false);
    setReaderCanGoForward(false);
    setReaderUrl(resolved);
    setCurrentReaderUrl(resolved);
  }, []);

  const runSearch = useCallback(
    (rawInput: string) => {
      const trimmed = rawInput.trim();
      if (!trimmed) return;

      Keyboard.dismiss();
      setInputQuery(trimmed);
      addHistoryQuery(trimmed);

      const directUrl = normalizeDirectWebUrl(trimmed);
      if (directUrl) {
        setOpenedDirectUrl(true);
        setActiveQuery(trimmed);
        openPageInReader(directUrl);
        return;
      }

      setOpenedDirectUrl(false);
      setReaderUrl(null);
      setCurrentReaderUrl(null);
      setReaderError(false);
      setActiveQuery(trimmed);

      if (useEmbeddedCse) {
        if (cseReady && cseWebViewRef.current) {
          setCseLoading(true);
          cseWebViewRef.current.injectJavaScript(
            `window.__shivaiRunCseQuery && window.__shivaiRunCseQuery(${JSON.stringify(trimmed)}); true;`,
          );
        } else {
          setCseReady(false);
          setCseLoading(true);
          setCseSession((prev) => ({
            key: prev.key + 1,
            initialQuery: trimmed,
          }));
        }
      } else {
        setDirectSearchLoading(true);
      }
    },
    [addHistoryQuery, cseReady, openPageInReader, useEmbeddedCse],
  );

  // Sync open/close lifecycle and optional initialQuery
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    if (isOpen && !wasOpenRef.current) {
      wasOpenRef.current = true;
      const cleanedInitial = (initialQuery || "").trim();
      if (cleanedInitial) {
        timer = setTimeout(() => {
          setInputQuery(cleanedInitial);
          if (autoSearchInitialQuery) {
            runSearch(cleanedInitial);
          }
        }, 0);
      }
    } else if (!isOpen && wasOpenRef.current) {
      wasOpenRef.current = false;
      Keyboard.dismiss();
    }

    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [autoSearchInitialQuery, initialQuery, isOpen, runSearch]);

  // CSE script timeout safety net
  useEffect(() => {
    if (!isOpen || !activeQuery || !useEmbeddedCse || cseReady) return;
    const timer = setTimeout(() => {
      setCseError(true);
      setCseLoading(false);
      setDirectSearchLoading(true);
    }, 8500);
    return () => clearTimeout(timer);
  }, [activeQuery, cseReady, isOpen, useEmbeddedCse]);

  const handleBackToResults = useCallback(() => {
    setReaderUrl(null);
    setCurrentReaderUrl(null);
    setReaderError(false);
    setReaderCanGoBack(false);
    setReaderCanGoForward(false);
    if (openedDirectUrl || !activeQuery) {
      setOpenedDirectUrl(false);
      setActiveQuery("");
      setInputQuery("");
    }
  }, [activeQuery, openedDirectUrl]);

  const handleModalBack = useCallback(() => {
    if (readerUrl) {
      if (readerCanGoBack && readerWebViewRef.current) {
        readerWebViewRef.current.goBack();
      } else {
        handleBackToResults();
      }
      return;
    }
    onClose();
  }, [handleBackToResults, onClose, readerCanGoBack, readerUrl]);

  // Handle Android hardware back button inside Modal
  useEffect(() => {
    if (!isOpen || isDrawerMode || Platform.OS !== "android") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      handleModalBack();
      return true;
    });
    return () => sub.remove();
  }, [handleModalBack, isDrawerMode, isOpen]);

  const handleClearSearch = () => {
    setInputQuery("");
    setActiveQuery("");
    setOpenedDirectUrl(false);
    setReaderUrl(null);
    setCurrentReaderUrl(null);
    setReaderError(false);
    setCseReady(false);
    setCseLoading(false);
    setDirectSearchLoading(false);
  };

  const cseHtml = useMemo(() => {
    if (!cseId || !useEmbeddedCse || cseSession.key === 0) return "";
    return buildGoogleCseHtml({
      cseId,
      initialQuery: cseSession.initialQuery,
      isDark,
      bgColor: theme.base100,
      cardBgColor: theme.base200,
      textColor: theme.baseContent,
      secondaryColor: theme.secondary,
      borderColor: theme.base300,
      accentColor: theme.primary,
    });
  }, [
    cseSession,
    cseId,
    isDark,
    theme.base100,
    theme.base200,
    theme.base300,
    theme.baseContent,
    theme.primary,
    theme.secondary,
    useEmbeddedCse,
  ]);

  const cleanSuggested = useMemo(() => {
    const seen = new Set<string>();
    return suggestedQueries
      .map((s) => (s || "").trim())
      .filter((s) => {
        if (!s) return false;
        const low = s.toLowerCase();
        if (seen.has(low)) return false;
        seen.add(low);
        return true;
      })
      .slice(0, 6);
  }, [suggestedQueries]);

  const activeExternalUrl = useMemo(() => {
    if (currentReaderUrl) return currentReaderUrl;
    const direct = normalizeDirectWebUrl(inputQuery || activeQuery);
    if (direct) return direct;
    return buildGoogleSearchUrl(inputQuery || activeQuery);
  }, [activeQuery, currentReaderUrl, inputQuery]);

  const handleCseMessage = (rawData: string) => {
    try {
      const msg = JSON.parse(rawData) as {
        type?: string;
        url?: string;
      };
      if (msg.type === "cseReady") {
        setCseReady(true);
        setCseLoading(false);
      } else if (msg.type === "queryExecuted") {
        setCseLoading(false);
      } else if (msg.type === "cseError") {
        setCseError(true);
        setCseLoading(false);
        setDirectSearchLoading(true);
      } else if (msg.type === "openUrl" && msg.url) {
        openPageInReader(msg.url);
      }
    } catch {
      // Ignore malformed messages
    }
  };

  const handleReaderShouldStartLoad = (request: { url: string }) => {
    const nextUrl = request.url || "";
    if (!nextUrl || nextUrl === "about:blank") return true;
    if (!/^https?:\/\//i.test(nextUrl)) {
      if (allowExternalBrowser) {
        void Linking.openURL(nextUrl).catch(() => {});
      }
      return false;
    }
    const unwrapped = extractCseTargetUrl(nextUrl);
    if (unwrapped && unwrapped !== nextUrl) {
      openPageInReader(unwrapped);
      return false;
    }
    return true;
  };

  const handleDirectGoogleShouldStartLoad = (request: { url: string }) => {
    const nextUrl = request.url || "";
    if (!nextUrl || nextUrl === "about:blank") return true;

    const unwrapped = extractCseTargetUrl(nextUrl);
    const candidate = unwrapped || nextUrl;

    try {
      const parsed = new URL(candidate);
      const host = parsed.hostname.toLowerCase();
      const isGoogleSearchPage =
        (host === "www.google.com" ||
          host === "google.com" ||
          host.endsWith(".google.com")) &&
        (parsed.pathname.startsWith("/search") ||
          parsed.pathname === "/" ||
          parsed.pathname.startsWith("/sorry") ||
          parsed.pathname.startsWith("/consent"));

      if (isGoogleSearchPage || isCseInternalHostUrl(candidate)) {
        return true;
      }

      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        openPageInReader(candidate);
        return false;
      }
    } catch {
      // Allow navigation
    }
    return true;
  };

  const searchContent = (
    <View
      className="flex-1"
      style={{
        backgroundColor: theme.base100,
        paddingTop: isDrawerMode
          ? 0
          : Platform.OS === "android"
            ? insets.top
            : 10,
        paddingBottom: insets.bottom,
      }}
    >
      {/* Unified Top Header + Search Bar */}
      <View
        style={{
          backgroundColor: theme.base100,
          borderBottomColor: theme.base300,
          borderBottomWidth: 1,
        }}
        className="px-3.5 pt-1.5 pb-2.5 gap-2"
      >
        <View className="flex-row items-center justify-between gap-2">
          <HStack spacing={8} align="center" className="flex-1 min-w-0">
            <Image src={GoogleImage} width={20} height={20} className="ml-1" />
            <Txt
              variant="sm"
              weight="bold"
              numberOfLines={1}
              className="flex-1"
            >
              {readerUrl
                ? getHostnameLabel(currentReaderUrl || readerUrl)
                : translate("googleSearch.title")}
            </Txt>
          </HStack>

          <HStack spacing={6} align="center" className="shrink-0">
            {allowExternalBrowser ? (
              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => void openUrlExternally(activeExternalUrl)}
                style={{
                  backgroundColor: theme.base200,
                  borderColor: theme.base300,
                  borderWidth: 1,
                }}
                className="w-8 h-8 rounded-full items-center justify-center"
                accessibilityLabel={translate("googleSearch.openInBrowser")}
              >
                <Ionicons
                  name="open-outline"
                  size={16}
                  color={theme.baseContent}
                />
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={onClose}
              className="w-8 h-8 rounded-full bg-base-200 items-center justify-center"
              accessibilityLabel={translate("common.close")}
            >
              <Ionicons name="close" size={17} color={theme.baseContent} />
            </TouchableOpacity>
          </HStack>
        </View>

        <View className="flex-row items-center gap-2">
          <View
            style={{
              backgroundColor: theme.base200,
              borderColor: theme.base300,
              borderWidth: 1,
              height: 40,
            }}
            className="flex-1 flex-row items-center rounded-full px-3.5 gap-2"
          >
            <Ionicons name="search" size={15} color={theme.secondary} />
            <TextInput
              value={inputQuery}
              onChangeText={setInputQuery}
              onSubmitEditing={() => runSearch(inputQuery)}
              placeholder={translate("googleSearch.placeholder")}
              placeholderTextColor={theme.secondary}
              returnKeyType="search"
              autoCapitalize="none"
              autoCorrect={false}
              style={{
                flex: 1,
                color: theme.baseContent,
                fontSize: 13.5,
                paddingVertical: 0,
              }}
            />
            {inputQuery.length > 0 ? (
              <TouchableOpacity
                onPress={handleClearSearch}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons
                  name="close-circle"
                  size={16}
                  color={theme.secondary}
                />
              </TouchableOpacity>
            ) : null}
          </View>

          <TouchableOpacity
            activeOpacity={0.8}
            disabled={!inputQuery.trim()}
            onPress={() => runSearch(inputQuery)}
            style={{
              backgroundColor: inputQuery.trim()
                ? theme.primary
                : theme.base300,
              width: 40,
              height: 40,
            }}
            className="rounded-full items-center justify-center"
            accessibilityLabel={translate("googleSearch.searchLabel")}
          >
            <Ionicons
              name="arrow-forward"
              size={17}
              color={inputQuery.trim() ? "#ffffff" : theme.secondary}
            />
          </TouchableOpacity>
        </View>
      </View>

      {/* BODY */}
      <View className="flex-1">
        {readerUrl ? (
          /* 1. IN-APP READER VIEW */
          <View className="flex-1">
            <View
              style={{
                backgroundColor: theme.base200,
                borderBottomColor: theme.base300,
                borderBottomWidth: 1,
              }}
              className="px-3 py-1.5 flex-row items-center justify-between gap-2"
            >
              <HStack spacing={6} align="center">
                <TouchableOpacity
                  activeOpacity={0.75}
                  onPress={handleBackToResults}
                  style={{
                    backgroundColor: theme.base100,
                    borderColor: theme.base300,
                  }}
                  className="px-2.5 py-1 rounded-full border flex-row items-center gap-1"
                >
                  <Ionicons
                    name="arrow-back"
                    size={13}
                    color={theme.baseContent}
                  />
                  <Txt variant="xxs" weight="bold">
                    {translate("googleSearch.backToResults")}
                  </Txt>
                </TouchableOpacity>

                <TouchableOpacity
                  disabled={!readerCanGoBack}
                  onPress={() => readerWebViewRef.current?.goBack()}
                  className="w-7 h-7 rounded-full items-center justify-center"
                  style={{ opacity: readerCanGoBack ? 1 : 0.35 }}
                >
                  <Ionicons
                    name="chevron-back"
                    size={16}
                    color={theme.baseContent}
                  />
                </TouchableOpacity>

                <TouchableOpacity
                  disabled={!readerCanGoForward}
                  onPress={() => readerWebViewRef.current?.goForward()}
                  className="w-7 h-7 rounded-full items-center justify-center"
                  style={{ opacity: readerCanGoForward ? 1 : 0.35 }}
                >
                  <Ionicons
                    name="chevron-forward"
                    size={16}
                    color={theme.baseContent}
                  />
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    setReaderError(false);
                    setReaderLoading(true);
                    readerWebViewRef.current?.reload();
                  }}
                  className="w-7 h-7 rounded-full items-center justify-center"
                >
                  <Ionicons
                    name="refresh"
                    size={15}
                    color={theme.baseContent}
                  />
                </TouchableOpacity>
              </HStack>

              {allowExternalBrowser ? (
                <TouchableOpacity
                  activeOpacity={0.75}
                  onPress={() =>
                    void openUrlExternally(currentReaderUrl || readerUrl)
                  }
                  className="px-2 py-1 rounded-full flex-row items-center gap-1"
                  style={{ backgroundColor: `${theme.primary}15` }}
                >
                  <Ionicons
                    name="open-outline"
                    size={12}
                    color={theme.primary}
                  />
                  <Txt variant="xxs" weight="semibold" color={theme.primary}>
                    {translate("googleSearch.openInBrowser")}
                  </Txt>
                </TouchableOpacity>
              ) : null}
            </View>

            <View className="flex-1 relative">
              {readerLoading && !readerError ? (
                <Loading
                  className="w-40 h-40"
                  bgClass="bg-base-100/95"
                  animationData={GoogleLoading}
                />
              ) : null}

              {readerError ? (
                <View className="flex-1 items-center justify-center p-6 gap-3">
                  <Ionicons
                    name="cloud-offline-outline"
                    size={36}
                    color={theme.secondary}
                  />
                  <Txt variant="sm" weight="bold" className="text-center">
                    {translate("googleSearch.webReaderLoadFailed")}
                  </Txt>
                  <HStack spacing={8} className="mt-1">
                    <TouchableOpacity
                      activeOpacity={0.8}
                      onPress={() => {
                        setReaderError(false);
                        setReaderLoading(true);
                        readerWebViewRef.current?.reload();
                      }}
                      style={{
                        backgroundColor: theme.base200,
                        borderColor: theme.base300,
                      }}
                      className="px-4 py-2 rounded-full border"
                    >
                      <Txt variant="xs" weight="semibold">
                        {translate("common.retry")}
                      </Txt>
                    </TouchableOpacity>
                    {allowExternalBrowser ? (
                      <TouchableOpacity
                        activeOpacity={0.8}
                        onPress={() =>
                          void openUrlExternally(currentReaderUrl || readerUrl)
                        }
                        style={{ backgroundColor: theme.primary }}
                        className="px-4 py-2 rounded-full"
                      >
                        <Txt variant="xs" weight="bold" color="#ffffff">
                          {translate("googleSearch.openInBrowser")}
                        </Txt>
                      </TouchableOpacity>
                    ) : null}
                  </HStack>
                </View>
              ) : (
                <RNWebView
                  ref={readerWebViewRef}
                  source={{ uri: readerUrl }}
                  userAgent={MOBILE_SAFARI_UA}
                  javaScriptEnabled
                  domStorageEnabled
                  allowsInlineMediaPlayback
                  setSupportMultipleWindows={false}
                  onLoadStart={() => setReaderLoading(true)}
                  onLoadEnd={() => setReaderLoading(false)}
                  onError={() => {
                    setReaderLoading(false);
                    setReaderError(true);
                  }}
                  onNavigationStateChange={(nav: WebViewNavigation) => {
                    setReaderCanGoBack(Boolean(nav.canGoBack));
                    setReaderCanGoForward(Boolean(nav.canGoForward));
                    if (nav.url && /^https?:\/\//i.test(nav.url)) {
                      setCurrentReaderUrl(nav.url);
                    }
                  }}
                  onShouldStartLoadWithRequest={handleReaderShouldStartLoad}
                  style={{ flex: 1, backgroundColor: theme.base100 }}
                />
              )}
            </View>
          </View>
        ) : null}

        {!activeQuery && !readerUrl ? (
          /* 2. EMPTY & RECENT SEARCHES STATE */
          <ScrollView
            className="flex-1"
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              padding: 18,
              paddingBottom: 32,
              gap: 18,
            }}
          >
            <View
              style={{
                backgroundColor: theme.base200,
                borderColor: theme.base300,
                borderWidth: 1,
              }}
              className="rounded-2xl p-5 items-center"
            >
              <View
                style={{ backgroundColor: `${theme.primary}15` }}
                className="w-12 h-12 rounded-2xl items-center justify-center mb-3"
              >
                <Image src={GoogleImage} width={24} height={24} />
              </View>
              <Txt variant="sm" weight="bold" className="text-center mb-1">
                {translate("googleSearch.embedTitle")}
              </Txt>
              <Txt
                variant="xs"
                color={theme.secondary}
                className="text-center leading-relaxed"
              >
                {translate("googleSearch.embedHint")}
              </Txt>
            </View>

            {cleanSuggested.length > 0 ? (
              <View className="gap-2">
                <Txt
                  variant="xxs"
                  weight="bold"
                  color={theme.secondary}
                  className="uppercase tracking-wider"
                >
                  {translate("googleSearch.suggestedTopics")}
                </Txt>
                <View className="flex-row flex-wrap gap-2">
                  {cleanSuggested.map((topic) => (
                    <TouchableOpacity
                      key={topic}
                      activeOpacity={0.75}
                      onPress={() => runSearch(topic)}
                      style={{
                        backgroundColor: `${theme.primary}12`,
                        borderColor: `${theme.primary}35`,
                        borderWidth: 1,
                      }}
                      className="px-3 py-1.5 rounded-full flex-row items-center gap-1.5"
                    >
                      <Ionicons
                        name="sparkles-outline"
                        size={12}
                        color={theme.primary}
                      />
                      <Txt
                        variant="xs"
                        weight="semibold"
                        color={theme.primary}
                        numberOfLines={1}
                      >
                        {topic}
                      </Txt>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            ) : null}

            {recentQueries.length > 0 ? (
              <View className="gap-2.5">
                <HStack align="center" justify="space-between">
                  <Txt
                    variant="xxs"
                    weight="bold"
                    color={theme.secondary}
                    className="uppercase tracking-wider"
                  >
                    {translate("googleSearch.recentSearches")}
                  </Txt>
                  <TouchableOpacity onPress={clearHistory}>
                    <Txt variant="xxs" weight="semibold" color={theme.error}>
                      {translate("googleSearch.clearHistory")}
                    </Txt>
                  </TouchableOpacity>
                </HStack>

                <View className="flex-row flex-wrap gap-2">
                  {recentQueries.map((item) => (
                    <TouchableOpacity
                      key={`${item.query}-${item.timestamp}`}
                      activeOpacity={0.75}
                      onPress={() => runSearch(item.query)}
                      style={{
                        backgroundColor: theme.base200,
                        borderColor: theme.base300,
                        borderWidth: 1,
                      }}
                      className="px-3 py-1.5 rounded-full flex-row items-center gap-1.5 max-w-full"
                    >
                      <Ionicons
                        name="time-outline"
                        size={12}
                        color={theme.secondary}
                      />
                      <Txt variant="xs" numberOfLines={1}>
                        {item.query}
                      </Txt>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            ) : null}
          </ScrollView>
        ) : activeQuery && !openedDirectUrl && useEmbeddedCse ? (
          /* 3A. EMBEDDED GOOGLE CSE RESULTS */
          <View
            className="flex-1 relative"
            style={{ display: readerUrl ? "none" : "flex" }}
          >
            {cseLoading ? (
              <Loading
                className="w-40 h-40"
                bgClass="bg-base-100/95"
                animationData={GoogleLoading}
              />
            ) : null}
            <RNWebView
              ref={cseWebViewRef}
              key={`cse-${cseSession.key}-${isDark ? "dark" : "light"}`}
              originWhitelist={["*"]}
              source={{ html: cseHtml, baseUrl: cseBaseUrl }}
              javaScriptEnabled
              domStorageEnabled
              mixedContentMode="compatibility"
              setSupportMultipleWindows={false}
              onMessage={(ev: WebViewMessageEvent) =>
                handleCseMessage(ev.nativeEvent.data)
              }
              onError={() => {
                setCseError(true);
                setCseLoading(false);
                setDirectSearchLoading(true);
              }}
              onShouldStartLoadWithRequest={(req: { url: string }) => {
                const url = req.url || "";
                if (url.startsWith(cseBaseUrl) || isCseInternalHostUrl(url)) {
                  return true;
                }
                if (/^https?:\/\//i.test(url)) {
                  openPageInReader(url);
                }
                return false;
              }}
              style={{ flex: 1, backgroundColor: theme.base100 }}
            />
          </View>
        ) : activeQuery && !openedDirectUrl ? (
          /* 3B. DIRECT GOOGLE SEARCH FALLBACK WEBVIEW */
          <View
            className="flex-1 relative"
            style={{ display: readerUrl ? "none" : "flex" }}
          >
            {directSearchLoading ? (
              <Loading
                className="w-40 h-40"
                bgClass="bg-base-100/95"
                animationData={GoogleLoading}
              />
            ) : null}
            <RNWebView
              source={{ uri: buildGoogleSearchUrl(activeQuery) }}
              userAgent={MOBILE_SAFARI_UA}
              javaScriptEnabled
              domStorageEnabled
              setSupportMultipleWindows={false}
              onLoadStart={() => setDirectSearchLoading(true)}
              onLoadEnd={() => setDirectSearchLoading(false)}
              onShouldStartLoadWithRequest={handleDirectGoogleShouldStartLoad}
              style={{ flex: 1, backgroundColor: theme.base100 }}
            />
          </View>
        ) : null}
      </View>
    </View>
  );

  if (isDrawerMode) {
    return (
      <Drawer
        isOpen={isOpen}
        onClose={onClose}
        onBackPress={handleModalBack}
        sizePercent={sizePercent}
        scrollContainer={false}
        paddingHorizontal=""
        borderRadius={0}
        backgroundFade={false}
      >
        {searchContent}
      </Drawer>
    );
  }

  return (
    <Modal
      visible={isOpen}
      animationType="slide"
      presentationStyle={Platform.OS === "ios" ? "pageSheet" : "fullScreen"}
      onRequestClose={handleModalBack}
    >
      {searchContent}
    </Modal>
  );
}

export default GoogleSearchModal;
