import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Dimensions,
  Image,
  Linking,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useColorScheme } from "nativewind";
import { Ionicons } from "@expo/vector-icons";
import * as FileSystem from "expo-file-system/legacy";
import * as WebBrowser from "expo-web-browser";
import { WebView } from "react-native-webview";

import { Colors } from "../constants/Colors";
import { translate } from "../i18n";
import { useDocumentStore } from "../store/useDocumentStore";
import { useLanguageStore } from "../store/useLanguageStore";
import { toast } from "../utils/toast";
import ScreenHeader from "../components/common/ScreenHeader";
import { Txt } from "../components/common/Typography";
import Button from "../components/ui/buttons/Button";
import ImageViewer from "../components/ui/data-display/ImageViewer";

const TEXT_EXTENSIONS = new Set([
  "txt",
  "md",
  "markdown",
  "json",
  "csv",
  "log",
  "xml",
  "yaml",
  "yml",
  "ts",
  "tsx",
  "js",
  "jsx",
  "py",
  "java",
  "c",
  "cpp",
  "h",
  "css",
  "html",
  "htm",
  "sql",
  "sh",
]);

function getExtension(uri?: string, name?: string): string {
  const candidate = (name || uri || "").split("?")[0].trim();
  const lastDot = candidate.lastIndexOf(".");
  if (lastDot < 0) return "";
  return candidate.slice(lastDot + 1).toLowerCase();
}

function isImageDocument(
  url?: string,
  name?: string,
  mimeType?: string,
): boolean {
  if (mimeType?.toLowerCase().startsWith("image/")) return true;
  const ext = getExtension(url, name);
  return ["png", "jpg", "jpeg", "webp", "gif", "bmp", "heic", "heif"].includes(
    ext,
  );
}

function isTextDocument(
  url?: string,
  name?: string,
  mimeType?: string,
): boolean {
  const mime = mimeType?.toLowerCase() || "";
  if (
    mime.startsWith("text/") ||
    mime === "application/json" ||
    mime === "application/xml" ||
    mime === "application/javascript"
  ) {
    return true;
  }
  return TEXT_EXTENSIONS.has(getExtension(url, name));
}

interface RemoteLoadState {
  forUrl?: string;
  localUri: string | null;
  error: string | null;
}

interface TextLoadState {
  forUri?: string;
  text: string | null;
}

/**
 * Unified document and image viewer screen supporting images (zoomable via ImageViewer),
 * plain-text/code files, web/PDF documents (WebView on iOS and remote Google Docs viewer on Android),
 * device reader handoff, and extracted-text fallback preview.
 */
export default function DocViewerScreen() {
  const router = useRouter();
  useLanguageStore((s) => s.language);

  const { url, name, mimeType, content } = useLocalSearchParams<{
    url: string;
    name?: string;
    mimeType?: string;
    content?: string;
  }>();

  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === "dark";
  const colors = Colors[isDark ? "dark" : "light"];

  const documents = useDocumentStore((s) => s.documents);
  const storedText = useMemo(() => {
    if (content?.trim()) return content.trim();
    if (!url) return "";
    const matched = documents.find((doc) => doc.path === url);
    return matched?.content?.trim() || "";
  }, [content, documents, url]);

  const isRemoteHttp = Boolean(url && /^https?:\/\//i.test(url));
  const isImage = isImageDocument(url, name, mimeType);
  const isText = !isImage && isTextDocument(url, name, mimeType);

  const [remoteState, setRemoteState] = useState<RemoteLoadState>({
    forUrl: undefined,
    localUri: null,
    error: null,
  });
  const [textState, setTextState] = useState<TextLoadState>({
    forUri: undefined,
    text: null,
  });
  const [loadedRenderUrl, setLoadedRenderUrl] = useState<string | null>(null);
  const [isImageModalOpen, setIsImageModalOpen] = useState(false);

  const localUri = !url
    ? null
    : !isRemoteHttp
      ? url
      : remoteState.forUrl === url
        ? remoteState.localUri
        : null;
  const downloadError =
    isRemoteHttp && remoteState.forUrl === url ? remoteState.error : null;

  useEffect(() => {
    if (!url || !isRemoteHttp) return;

    let isMounted = true;
    const downloadFile = async () => {
      try {
        const ext = getExtension(url, name) || "pdf";
        const filename = `doc_${Date.now()}.${ext}`;
        const baseDir =
          FileSystem.cacheDirectory || FileSystem.documentDirectory || "";
        const fileUri = `${baseDir}${filename}`;
        const downloadResumable = FileSystem.createDownloadResumable(
          url,
          fileUri,
          {},
        );

        const result = await downloadResumable.downloadAsync();
        if (isMounted) {
          setRemoteState({
            forUrl: url,
            localUri: result?.uri || url,
            error: null,
          });
        }
      } catch (error) {
        if (isMounted) {
          setRemoteState({
            forUrl: url,
            localUri: url,
            error:
              error instanceof Error
                ? error.message
                : translate("viewer.downloadFailed"),
          });
        }
      }
    };

    void downloadFile();
    return () => {
      isMounted = false;
    };
  }, [url, name, isRemoteHttp]);

  const textReadUri =
    localUri && !/^https?:\/\//i.test(localUri) ? localUri : null;
  useEffect(() => {
    if (!isText || !textReadUri) return;

    let isMounted = true;
    FileSystem.readAsStringAsync(textReadUri)
      .then((fileText) => {
        if (isMounted) {
          setTextState({ forUri: textReadUri, text: fileText });
        }
      })
      .catch(() => {
        if (isMounted) {
          setTextState({ forUri: textReadUri, text: storedText || "" });
        }
      });

    return () => {
      isMounted = false;
    };
  }, [isText, textReadUri, storedText]);

  const canRenderInlineWebView = Boolean(
    url &&
    !isImage &&
    !isText &&
    (Platform.OS === "ios" || (Platform.OS === "android" && isRemoteHttp)),
  );
  const isDocRendering = Boolean(
    canRenderInlineWebView && loadedRenderUrl !== url,
  );

  const handleOpenExternal = async () => {
    try {
      const targetUri = localUri || url;
      if (!targetUri) {
        toast.info(translate("viewer.cannotShareEmpty"));
        return;
      }

      if (Platform.OS === "android" && !/^https?:\/\//i.test(targetUri)) {
        const contentUri = await FileSystem.getContentUriAsync(targetUri);
        await Linking.openURL(contentUri);
        return;
      }

      if (Platform.OS === "ios") {
        await Share.share({
          url: targetUri,
          title: name || translate("viewer.title"),
        });
        return;
      }

      if (url && isRemoteHttp) {
        await WebBrowser.openBrowserAsync(url);
        return;
      }

      await Share.share({
        title: name || translate("viewer.title"),
        message: storedText || targetUri,
      });
    } catch {
      if (url && isRemoteHttp) {
        await WebBrowser.openBrowserAsync(url).catch(() => {});
      } else {
        toast.error(translate("viewer.downloadFailed"));
      }
    }
  };

  if (!url) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.base100 }}>
        <ScreenHeader
          title={translate("viewer.title")}
          onBack={() => router.back()}
        />
        <View className="flex-1 items-center justify-center p-4">
          <Ionicons
            name="alert-circle-outline"
            size={48}
            color={colors.baseContent}
            style={{ opacity: 0.5 }}
          />
          <Txt variant="base" className="mt-4 text-center opacity-70">
            {translate("viewer.noUrl")}
          </Txt>
        </View>
      </View>
    );
  }

  const resolvedTextContent =
    textReadUri && textState.forUri === textReadUri
      ? (textState.text ?? storedText)
      : storedText;
  const isTextLoading =
    isText &&
    Boolean(textReadUri) &&
    textState.forUri !== textReadUri &&
    !storedText;

  return (
    <View style={{ flex: 1, backgroundColor: colors.base100 }}>
      <ScreenHeader
        title={name || translate("viewer.title")}
        onBack={() => router.back()}
        actions={
          <TouchableOpacity
            onPress={() => void handleOpenExternal()}
            activeOpacity={0.7}
            className="w-10 h-10 rounded-full bg-base-200/80 items-center justify-center border border-base-300/10 shadow-sm"
          >
            <Ionicons
              name="share-outline"
              color={colors.baseContent}
              size={20}
            />
          </TouchableOpacity>
        }
      />

      <View style={styles.pdfContainer}>
        {!localUri && !downloadError ? (
          <View className="flex-1 items-center justify-center w-full px-6">
            <ActivityIndicator
              size="large"
              color={colors.primary}
              style={{ marginBottom: 14 }}
            />
            <Txt variant="xs" color={colors.secondary}>
              {translate("viewer.loadingDoc")}
            </Txt>
          </View>
        ) : downloadError ? (
          <View className="flex-1 items-center justify-center p-4">
            <Ionicons
              name="close-circle-outline"
              size={48}
              color={colors.error}
              style={{ opacity: 0.8 }}
            />
            <Txt
              variant="base"
              className="mt-4 text-center text-error font-semibold"
            >
              {downloadError}
            </Txt>
            <Button
              label={translate("viewer.goBack")}
              variant="outline"
              style={{ marginTop: 20 }}
              onPress={() => router.back()}
            />
          </View>
        ) : isImage ? (
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={() => setIsImageModalOpen(true)}
            style={{
              flex: 1,
              width: "100%",
              alignItems: "center",
              justifyContent: "center",
              padding: 16,
            }}
          >
            <Image
              source={{ uri: localUri || url }}
              style={{
                width: "100%",
                height: "100%",
                borderRadius: 16,
              }}
              resizeMode="contain"
            />
          </TouchableOpacity>
        ) : isText ? (
          isTextLoading ? (
            <View className="flex-1 items-center justify-center w-full px-6">
              <ActivityIndicator size="large" color={colors.primary} />
              <Txt variant="xs" color={colors.secondary} className="mt-3">
                {translate("viewer.loadingDoc")}
              </Txt>
            </View>
          ) : (
            <ScrollView
              style={{ flex: 1, width: "100%" }}
              contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
            >
              <View
                className="p-4 rounded-2xl border border-base-300"
                style={{ backgroundColor: colors.base200 }}
              >
                <Text
                  selectable
                  style={{
                    color: colors.baseContent,
                    fontSize: 14,
                    lineHeight: 22,
                  }}
                >
                  {resolvedTextContent ||
                    translate("documents.noExtractableText")}
                </Text>
              </View>
            </ScrollView>
          )
        ) : Platform.OS === "ios" ? (
          <View style={{ flex: 1, width: "100%" }}>
            <WebView
              source={{ uri: localUri || url }}
              allowingReadAccessToURL={localUri || url}
              style={[styles.pdf, { backgroundColor: colors.base200 }]}
              originWhitelist={["*"]}
              scalesPageToFit={true}
              startInLoadingState={true}
              renderLoading={() => (
                <View
                  style={[
                    StyleSheet.absoluteFill,
                    {
                      backgroundColor: colors.base100,
                      alignItems: "center",
                      justifyContent: "center",
                    },
                  ]}
                >
                  <ActivityIndicator size="large" color={colors.primary} />
                  <Txt variant="xs" color={colors.secondary} className="mt-3">
                    {translate("viewer.loadingDoc")}
                  </Txt>
                </View>
              )}
              onLoadEnd={() => setLoadedRenderUrl(url)}
              onError={() => setLoadedRenderUrl(url)}
            />
            {isDocRendering && (
              <View
                style={[
                  StyleSheet.absoluteFill,
                  {
                    backgroundColor: colors.base100,
                    alignItems: "center",
                    justifyContent: "center",
                    zIndex: 50,
                    elevation: 50,
                  },
                ]}
              >
                <ActivityIndicator size="large" color={colors.primary} />
                <Txt variant="xs" color={colors.secondary} className="mt-3">
                  {translate("viewer.loadingDoc")}
                </Txt>
              </View>
            )}
          </View>
        ) : Platform.OS === "android" && isRemoteHttp ? (
          <View style={{ flex: 1, width: "100%" }}>
            <WebView
              source={{
                uri: `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(url)}`,
              }}
              style={[styles.pdf, { backgroundColor: colors.base200 }]}
              originWhitelist={["*"]}
              scalesPageToFit={true}
              startInLoadingState={true}
              renderLoading={() => (
                <View
                  style={[
                    StyleSheet.absoluteFill,
                    {
                      backgroundColor: colors.base100,
                      alignItems: "center",
                      justifyContent: "center",
                    },
                  ]}
                >
                  <ActivityIndicator size="large" color={colors.primary} />
                  <Txt variant="xs" color={colors.secondary} className="mt-3">
                    {translate("viewer.loadingDoc")}
                  </Txt>
                </View>
              )}
              onLoadEnd={() => setLoadedRenderUrl(url)}
              onError={() => setLoadedRenderUrl(url)}
            />
            {isDocRendering && (
              <View
                style={[
                  StyleSheet.absoluteFill,
                  {
                    backgroundColor: colors.base100,
                    alignItems: "center",
                    justifyContent: "center",
                    zIndex: 50,
                    elevation: 50,
                  },
                ]}
              >
                <ActivityIndicator size="large" color={colors.primary} />
                <Txt variant="xs" color={colors.secondary} className="mt-3">
                  {translate("viewer.loadingDoc")}
                </Txt>
              </View>
            )}
          </View>
        ) : (
          <ScrollView
            style={{ flex: 1, width: "100%" }}
            contentContainerStyle={{
              padding: 20,
              paddingBottom: 40,
              alignItems: "center",
              flexGrow: 1,
              justifyContent: storedText ? "flex-start" : "center",
            }}
          >
            <View
              className="p-6 rounded-3xl w-full max-w-sm items-center border border-base-300"
              style={{ backgroundColor: colors.base200 }}
            >
              <View
                className="w-16 h-16 rounded-full items-center justify-center mb-4"
                style={{ backgroundColor: `${colors.primary}20` }}
              >
                <Ionicons
                  name="document-text-outline"
                  size={36}
                  color={colors.primary}
                />
              </View>
              <Txt variant="lg" className="font-bold text-center mb-1">
                {name || translate("viewer.documentReady")}
              </Txt>
              <Txt variant="caption" className="text-center opacity-70 mb-6">
                {translate("viewer.androidLocalHint")}
              </Txt>
              <Button
                label={translate("viewer.openInReader")}
                variant="primary"
                isFullWidth
                onPress={() => void handleOpenExternal()}
                className="mb-3"
              />
              {isRemoteHttp ? (
                <Button
                  label={translate("viewer.openInBrowser")}
                  variant="outline"
                  isFullWidth
                  onPress={() => void WebBrowser.openBrowserAsync(url)}
                />
              ) : null}
            </View>

            {storedText ? (
              <View
                className="mt-5 p-4 rounded-2xl w-full border border-base-300"
                style={{ backgroundColor: colors.base200 }}
              >
                <Txt variant="sm" weight="bold" className="mb-2">
                  {translate("viewer.extractedTextTitle")}
                </Txt>
                <Text
                  selectable
                  style={{
                    color: colors.baseContent,
                    fontSize: 13,
                    lineHeight: 20,
                    opacity: 0.85,
                  }}
                >
                  {storedText}
                </Text>
              </View>
            ) : null}
          </ScrollView>
        )}
      </View>

      {isImage ? (
        <ImageViewer
          images={[{ uri: localUri || url }]}
          imageIndex={0}
          visible={isImageModalOpen}
          onRequestClose={() => setIsImageModalOpen(false)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pdfContainer: {
    flex: 1,
    justifyContent: "flex-start",
    alignItems: "center",
  },
  pdf: {
    flex: 1,
    width: Dimensions.get("window").width,
    height: Dimensions.get("window").height,
  },
});
