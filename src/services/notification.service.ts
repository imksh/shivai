import { AppState, Platform } from "react-native";
import * as Notifications from "expo-notifications";
import { useProfileStore } from "../store/useProfileStore";
import { translate } from "../i18n";
import { appLog } from "../store/useLogStore";

export const CHAT_NOTIFICATION_CHANNEL_ID = "chat-completions";

let handlerConfigured = false;
let channelInitialized = false;

export function configureNotificationHandler() {
  if (handlerConfigured) return;
  handlerConfigured = true;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: false,
        shouldShowList: false,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });
  } catch {
    // Ignore when native module is unavailable
  }
}

export async function ensureNotificationChannel(): Promise<void> {
  if (Platform.OS !== "android" || channelInitialized) return;
  try {
    await Notifications.setNotificationChannelAsync(
      CHAT_NOTIFICATION_CHANNEL_ID,
      {
        name: translate("notifications.channelName", "AI Responses"),
        importance: Notifications.AndroidImportance.DEFAULT,
        vibrationPattern: [0, 180],
        enableVibrate: true,
      },
    );
    channelInitialized = true;
  } catch (error: any) {
    appLog.warn(
      "Notifications",
      `Failed to set notification channel: ${error?.message || "Unknown"}`,
    );
  }
}

export async function getNotificationPermissionGranted(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  try {
    const perms = await Notifications.getPermissionsAsync();
    return perms.status === "granted";
  } catch {
    return false;
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  try {
    configureNotificationHandler();
    await ensureNotificationChannel();
    const existing = await Notifications.getPermissionsAsync();
    if (existing.status === "granted") return true;
    const requested = await Notifications.requestPermissionsAsync();
    return requested.status === "granted";
  } catch (error: any) {
    appLog.warn(
      "Notifications",
      `Permission check failed: ${error?.message || "Unknown"}`,
    );
    return false;
  }
}

export async function initializeNotifications(): Promise<boolean> {
  return requestNotificationPermission();
}

export async function notifyGenerationCompleted(params: {
  aiName: string;
  sessionId: string;
  preview: string;
  isError?: boolean;
}): Promise<void> {
  if (Platform.OS === "web") return;
  if (AppState.currentState === "active") return;

  const { notificationsEnabled } = useProfileStore.getState().profile;
  if (notificationsEnabled === false) return;

  const granted = await getNotificationPermissionGranted();
  if (!granted) return;

  try {
    await ensureNotificationChannel();

    const cleanedPreview = params.preview.replace(/\s+/g, " ").trim();
    const body = cleanedPreview
      ? cleanedPreview.length > 140
        ? `${cleanedPreview.slice(0, 137)}...`
        : cleanedPreview
      : translate(
          "notifications.replyReadyBody",
          "Tap to view the completed response.",
        );

    const title = params.isError
      ? translate("notifications.replyFailedTitle", { aiName: params.aiName })
      : translate("notifications.replyReadyTitle", { aiName: params.aiName });

    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: true,
        data: { sessionId: params.sessionId },
      },
      trigger:
        Platform.OS === "android"
          ? { channelId: CHAT_NOTIFICATION_CHANNEL_ID }
          : null,
    });
  } catch (error: any) {
    appLog.warn(
      "Notifications",
      `Failed to schedule completion alert: ${error?.message || "Unknown"}`,
    );
  }
}
