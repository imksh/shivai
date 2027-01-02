import React, { useEffect, useRef, useState } from "react";
import {
  View,
  TouchableOpacity,
  TextInput,
  Linking,
  AppState,
} from "react-native";
import { useIsFocused } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useColorScheme } from "nativewind";
import { Colors } from "../../constants/Colors";
import { Ionicons } from "@expo/vector-icons";
import { Txt } from "../../components/common/Typography";
import {
  SettingRow,
  SectionHeader,
  SettingDivider,
} from "../../components/common/SettingRow";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Avatar from "@/components/ui/data-display/Avatar";
import DefaultProfileImage from "@/assets/images/logo/profile.jpg";

import Switch from "@/components/ui/inputs/Switch";
import Card from "@/components/ui/data-display/Card";
import Badge from "@/components/ui/data-display/Badge";
import * as ImagePicker from "expo-image-picker";
import * as FileSystem from "expo-file-system/legacy";
import { useProfileStore } from "../../store/useProfileStore";
import { useChatStore } from "../../store/useChatStore";
import {
  type LocalAiPerformanceMode,
  useModelStore,
} from "../../store/useModelStore";
import { useDocumentStore } from "../../store/useDocumentStore";
import {
  type CloudAiProvider,
  maskApiKey,
  useCloudAiStore,
} from "../../store/useCloudAiStore";
import { CLOUD_PROVIDER_META } from "../../services/cloudAi.service";
import { aiService } from "../../services/ai.service";
import CloudAiKeyModal from "../../components/settings/CloudAiKeyModal";
import AiKeyGuideModal from "../../components/settings/AiKeyGuideModal";
import AppLogsModal from "../../components/settings/AppLogsModal";
import Drawer from "../../components/ui/Drawer";
import Button from "../../components/ui/buttons/Button";
import Input from "../../components/ui/inputs/Input";
import { useLogStore } from "../../store/useLogStore";
import { useLanguageStore } from "../../store/useLanguageStore";
import {
  LOCK_DURATION_VALUES,
  useSecurityStore,
} from "../../store/useSecurityStore";
import {
  authenticateAsync,
  isBiometricSupported,
} from "../../services/biometric.service";
import {
  getNotificationPermissionGranted,
  requestNotificationPermission,
} from "../../services/notification.service";
import {
  getEffectiveLocation,
  getLocationPermissionGranted,
  requestLocationPermission,
} from "../../services/location.service";
import { SUPPORTED_LANGUAGES, translate } from "../../i18n";
import { toast } from "../../utils/toast";
import ConfirmationToast from "../../components/common/ConfirmationToast";

import InfinityAnimation from "@/assets/animations/infinity.json";
import LottieView from "lottie-react-native";
import ScrollContainer from "@/components/ui/layout/ScrollContainer";

const Profile = () => {
  const { colorScheme, setColorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];
  const isFocused = useIsFocused();
  const lottieRef = useRef<LottieView>(null);

  useEffect(() => {
    if (isFocused) {
      lottieRef.current?.play();
    } else {
      lottieRef.current?.pause();
    }
  }, [isFocused]);
  const { profile, updateProfile } = useProfileStore();
  const { clearAllSessions } = useChatStore();
  const { clearAllModels, performanceMode, setPerformanceMode } =
    useModelStore();
  const { clearAllDocuments } = useDocumentStore();
  const {
    mode: aiMode,
    activeProvider,
    apiKeys,
    selectedModels,
    setMode: setAiMode,
    clearAllCloudConfig,
  } = useCloudAiStore();

  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState(profile.name);
  const [isEditingAiName, setIsEditingAiName] = useState(false);
  const [editAiName, setEditAiName] = useState(profile.aiName || "ShivAi");
  const [confirmAction, setConfirmAction] = useState<
    "clear_chats" | "reset_app" | "clear_docs" | null
  >(null);
  const [isCloudKeyModalOpen, setIsCloudKeyModalOpen] = useState(false);
  const [isKeyGuideModalOpen, setIsKeyGuideModalOpen] = useState(false);
  const [isLogsModalOpen, setIsLogsModalOpen] = useState(false);
  const [isLanguageDrawerOpen, setIsLanguageDrawerOpen] = useState(false);
  const [isLockDurationDrawerOpen, setIsLockDurationDrawerOpen] =
    useState(false);
  const [isSpeedDrawerOpen, setIsSpeedDrawerOpen] = useState(false);
  const [isTogglingLock, setIsTogglingLock] = useState(false);
  const [osNotificationsGranted, setOsNotificationsGranted] = useState(true);
  const [isTogglingNotifications, setIsTogglingNotifications] = useState(false);
  const [osLocationGranted, setOsLocationGranted] = useState(false);
  const [isTogglingLocation, setIsTogglingLocation] = useState(false);
  const [isLocationDrawerOpen, setIsLocationDrawerOpen] = useState(false);
  const [isRefreshingLocation, setIsRefreshingLocation] = useState(false);
  const [manualLocationDraft, setManualLocationDraft] = useState(
    profile.manualLocation || "",
  );
  const [guideProvider, setGuideProvider] =
    useState<CloudAiProvider>(activeProvider);
  const logCount = useLogStore((s) =>
    __DEV__ && isFocused ? s.logs.length : 0,
  );
  const errorLogCount = useLogStore((s) =>
    __DEV__ && isFocused ? s.logs.filter((l) => l.level === "error").length : 0,
  );
  const language = useLanguageStore((s) => s.language);
  const setLanguage = useLanguageStore((s) => s.setLanguage);
  const {
    isBiometricEnabled,
    lockDuration,
    setBiometricEnabled,
    setLockDuration,
    clearSecurityConfig,
  } = useSecurityStore();

  const formatDurationLabel = (minutes: number): string => {
    if (minutes === 0) return translate("security.durationImmediate");
    if (minutes === 1) return translate("security.durationOneMinute");
    return translate("security.durationMultipleMinutes", { count: minutes });
  };

  const getSpeedModeLabel = (mode: LocalAiPerformanceMode): string => {
    if (mode === "fast") return translate("profile.speedFast");
    if (mode === "quality") return translate("profile.speedQuality");
    return translate("profile.speedBalanced");
  };

  useEffect(() => {
    let cancelled = false;
    const syncPermission = () => {
      void getNotificationPermissionGranted().then((granted) => {
        if (!cancelled) {
          setOsNotificationsGranted(granted);
        }
      });
      void getLocationPermissionGranted().then((granted) => {
        if (!cancelled) {
          setOsLocationGranted(granted);
        }
      });
    };
    if (isFocused) {
      syncPermission();
    }
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        syncPermission();
      }
    });
    return () => {
      cancelled = true;
      sub.remove();
    };
  }, [isFocused]);

  const handleToggleNotifications = async (nextEnabled: boolean) => {
    if (isTogglingNotifications) return;
    if (!nextEnabled) {
      updateProfile({ notificationsEnabled: false });
      toast.info(translate("notifications.disabledToast"));
      return;
    }
    setIsTogglingNotifications(true);
    try {
      const granted = await requestNotificationPermission();
      setOsNotificationsGranted(granted);
      if (granted) {
        updateProfile({ notificationsEnabled: true });
        toast.success(translate("notifications.enabledToast"));
      } else {
        updateProfile({ notificationsEnabled: false });
        toast.error(translate("notifications.permissionDenied"));
        void Linking.openSettings().catch(() => {});
      }
    } finally {
      setIsTogglingNotifications(false);
    }
  };

  const handleToggleLocation = async (nextEnabled: boolean) => {
    if (isTogglingLocation) return;
    if (!nextEnabled) {
      updateProfile({ locationEnabled: false });
      toast.info(translate("location.disabledToast"));
      return;
    }

    if (profile.locationMode === "manual") {
      updateProfile({ locationEnabled: true });
      if (!profile.manualLocation.trim()) {
        setManualLocationDraft("");
        setIsLocationDrawerOpen(true);
      } else {
        toast.success(translate("location.enabledToast"));
      }
      return;
    }

    setIsTogglingLocation(true);
    try {
      const granted = await requestLocationPermission();
      setOsLocationGranted(granted);
      if (granted) {
        updateProfile({ locationEnabled: true });
        await getEffectiveLocation({ forceRefresh: true });
        toast.success(translate("location.enabledToast"));
      } else {
        updateProfile({ locationEnabled: true, locationMode: "manual" });
        setManualLocationDraft(profile.manualLocation || "");
        setIsLocationDrawerOpen(true);
        toast.info(translate("location.permissionDeniedFallback"));
      }
    } finally {
      setIsTogglingLocation(false);
    }
  };

  const handleRefreshAutoLocation = async () => {
    if (isRefreshingLocation) return;
    setIsRefreshingLocation(true);
    try {
      const granted = await requestLocationPermission();
      setOsLocationGranted(granted);
      if (!granted) {
        toast.error(translate("location.permissionDeniedFallback"));
        void Linking.openSettings().catch(() => {});
        return;
      }
      const loc = await getEffectiveLocation({
        forceRefresh: true,
        requestPermission: true,
      });
      if (loc?.label) {
        toast.success(translate("location.updatedToast", { label: loc.label }));
      }
    } finally {
      setIsRefreshingLocation(false);
    }
  };

  const handleSaveManualLocation = async () => {
    const trimmed = manualLocationDraft.trim();
    if (!trimmed) {
      toast.error(translate("location.manualEmptyError"));
      return;
    }
    setIsRefreshingLocation(true);
    try {
      updateProfile({
        locationEnabled: true,
        locationMode: "manual",
        manualLocation: trimmed,
      });
      const resolved = await getEffectiveLocation({ forceRefresh: true });
      setIsLocationDrawerOpen(false);
      toast.success(
        translate("location.updatedToast", {
          label: resolved?.label || trimmed,
        }),
      );
    } finally {
      setIsRefreshingLocation(false);
    }
  };

  const handleToggleAppLock = async (nextEnabled: boolean) => {
    if (isTogglingLock) return;
    if (!nextEnabled) {
      setBiometricEnabled(false);
      toast.info(translate("security.appLockDisabledToast"));
      return;
    }

    setIsTogglingLock(true);
    try {
      const supported = await isBiometricSupported();
      if (!supported) {
        toast.error(translate("security.unsupportedError"));
        return;
      }

      const verified = await authenticateAsync({
        promptMessage: translate("security.enablePrompt"),
        fallbackLabel: translate("security.fallbackLabel"),
        cancelLabel: translate("common.cancel"),
      });

      if (!verified) {
        toast.error(translate("security.authFailedError"));
        return;
      }

      setBiometricEnabled(true);
      toast.success(translate("security.appLockEnabledToast"));
    } finally {
      setIsTogglingLock(false);
    }
  };

  const activeCloudKey = apiKeys[activeProvider];
  const activeCloudMeta = CLOUD_PROVIDER_META[activeProvider];
  const isCloudModeActive = aiMode === "cloud" && Boolean(activeCloudKey);

  const handleToggleTheme = () => {
    const newTheme = colorScheme === "dark" ? "light" : "dark";
    setColorScheme(newTheme);
    AsyncStorage.setItem("theme", newTheme);
  };

  const handlePickImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const pickedUri = result.assets[0].uri;
        let savedUri = pickedUri;
        if (FileSystem.documentDirectory) {
          try {
            const ext = pickedUri.split(".").pop()?.split("?")[0] || "jpg";
            const destUri = `${FileSystem.documentDirectory}profile-avatar-${Date.now()}.${ext}`;
            await FileSystem.copyAsync({ from: pickedUri, to: destUri });
            savedUri = destUri;
          } catch {
            savedUri = pickedUri;
          }
        }
        updateProfile({ imageUri: savedUri });
        toast.success(translate("profile.pictureUpdated"));
      }
    } catch {
      toast.error(translate("profile.pictureFailed"));
    }
  };

  const handleSave = () => {
    if (!editName.trim()) return;
    updateProfile({ name: editName.trim() });
    setIsEditing(false);
    toast.success(translate("profile.profileUpdated"));
  };

  const handleSaveAiName = () => {
    if (!editAiName.trim()) return;
    updateProfile({ aiName: editAiName.trim() });
    setIsEditingAiName(false);
    toast.success(translate("profile.aiNameUpdated"));
  };

  return (
    <View className="flex-1 bg-base-100">
      <ScrollContainer
        className="flex-1 px-4 pt-3"
        showsVerticalScrollIndicator={false}
      >
        {/* Profile Hero Card */}
        <Card className="p-5 rounded-3xl items-center border border-base-300 mb-2 bg-base-200">
          <View className="relative mb-3">
            <View className="w-24 h-24 rounded-full border-4 border-base-100 overflow-hidden items-center justify-center bg-primary/20">
              <Avatar
                url={profile.imageUri}
                fallbackSource={DefaultProfileImage}
                name={profile.name}
                size={92}
              />
            </View>
            <TouchableOpacity
              onPress={handlePickImage}
              className="absolute bottom-0 right-0 bg-primary p-2 rounded-full border-2 border-base-100"
              activeOpacity={0.8}
            >
              <Ionicons name="camera" size={16} color={colors.primaryContent} />
            </TouchableOpacity>
          </View>

          {/* User Name & Inline Edit */}
          <View className="items-center w-full">
            {isEditing ? (
              <View className="w-full flex-row items-center justify-center my-1">
                <TextInput
                  value={editName}
                  onChangeText={setEditName}
                  className="bg-base-100 text-base-content text-base font-bold px-4 py-2 rounded-xl border border-primary text-center flex-1 max-w-[220px]"
                  autoFocus
                  onSubmitEditing={handleSave}
                />
                <TouchableOpacity
                  onPress={handleSave}
                  className="bg-primary p-2 rounded-xl ml-2"
                >
                  <Ionicons
                    name="checkmark"
                    size={18}
                    color={colors.primaryContent}
                  />
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                onPress={() => {
                  setEditName(profile.name);
                  setIsEditing(true);
                }}
                className="flex-row items-center justify-center my-1"
              >
                <Txt variant="xl" weight="bold" className="text-base-content">
                  {profile.name}
                </Txt>
                <Ionicons
                  name="create-outline"
                  size={16}
                  color={colors.secondary}
                  style={{ marginLeft: 6 }}
                />
              </TouchableOpacity>
            )}

            <View className="flex-row items-center mt-1.5">
              <Badge
                label={
                  isCloudModeActive
                    ? translate("profile.cloudBadge", {
                        provider: activeCloudMeta.shortLabel,
                      })
                    : translate("profile.offlineBadge")
                }
                variant={isCloudModeActive ? "info" : "success"}
                soft
                size="sm"
              />
            </View>
          </View>
        </Card>

        {/* Preferences Section */}
        <SectionHeader title={translate("profile.preferencesSection")} />
        <View className="bg-base-200 rounded-2xl overflow-hidden border border-base-300">
          <SettingRow
            icon={colorScheme === "dark" ? "moon" : "sunny"}
            iconColor={colors.primary}
            iconBg={`${colors.primary}18`}
            label={translate("profile.darkMode")}
            subtitle={translate("profile.darkModeDesc")}
            onPress={handleToggleTheme}
            rightElement={
              <Switch
                checked={colorScheme === "dark"}
                onChange={handleToggleTheme}
              />
            }
          />
          <SettingDivider />
          <SettingRow
            icon="language-outline"
            iconColor={colors.primary}
            iconBg={`${colors.primary}18`}
            label={translate("profile.language")}
            subtitle={translate("profile.languageDesc")}
            onPress={() => setIsLanguageDrawerOpen(true)}
            rightElement={
              <View className="flex-row items-center gap-1.5">
                <Badge
                  size="sm"
                  variant="primary"
                  soft
                  label={
                    language === "hi"
                      ? translate("profile.languageNameHi")
                      : translate("profile.languageNameEn")
                  }
                />
                <Ionicons
                  name="chevron-forward"
                  size={16}
                  color={colors.baseContent}
                  style={{ opacity: 0.3 }}
                />
              </View>
            }
          />
          <SettingDivider />
          <SettingRow
            icon="notifications-outline"
            iconColor={colors.primary}
            iconBg={`${colors.primary}18`}
            label={translate("notifications.settingTitle")}
            subtitle={translate("notifications.settingDesc")}
            disabled={isTogglingNotifications}
            onPress={() =>
              void handleToggleNotifications(
                !(
                  (profile.notificationsEnabled ?? true) &&
                  osNotificationsGranted
                ),
              )
            }
            rightElement={
              <Switch
                checked={
                  (profile.notificationsEnabled ?? true) &&
                  osNotificationsGranted
                }
                onChange={(next) => void handleToggleNotifications(next)}
              />
            }
          />
          <SettingDivider />
          <SettingRow
            icon="location-outline"
            iconColor={colors.primary}
            iconBg={`${colors.primary}18`}
            label={translate("location.settingTitle")}
            subtitle={translate("location.settingDesc")}
            disabled={isTogglingLocation}
            onPress={() =>
              void handleToggleLocation(
                !(
                  profile.locationEnabled &&
                  (profile.locationMode === "manual" || osLocationGranted)
                ),
              )
            }
            rightElement={
              <Switch
                checked={
                  profile.locationEnabled &&
                  (profile.locationMode === "manual" || osLocationGranted)
                }
                onChange={(next) => void handleToggleLocation(next)}
              />
            }
          />
          {profile.locationEnabled && (
            <>
              <SettingDivider />
              <SettingRow
                icon="navigate-outline"
                iconColor={colors.primary}
                iconBg={`${colors.primary}18`}
                label={translate("location.sourceTitle")}
                subtitle={
                  profile.locationMode === "manual"
                    ? profile.manualLocation ||
                      translate("location.manualNotSet")
                    : profile.cachedLocation?.label ||
                      translate("location.autoModeLabel")
                }
                onPress={() => {
                  setManualLocationDraft(profile.manualLocation || "");
                  setIsLocationDrawerOpen(true);
                }}
                rightElement={
                  <View className="flex-row items-center gap-1.5">
                    <Badge
                      size="sm"
                      variant="primary"
                      soft
                      label={
                        profile.locationMode === "manual"
                          ? translate("location.modeManualShort")
                          : translate("location.modeAutoShort")
                      }
                    />
                    <Ionicons
                      name="chevron-forward"
                      size={16}
                      color={colors.baseContent}
                      style={{ opacity: 0.3 }}
                    />
                  </View>
                }
              />
            </>
          )}
          <SettingDivider />
          <SettingRow
            icon="lock-closed-outline"
            iconColor={colors.primary}
            iconBg={`${colors.primary}18`}
            label={translate("security.appLock")}
            subtitle={translate("security.appLockDesc")}
            disabled={isTogglingLock}
            onPress={() => void handleToggleAppLock(!isBiometricEnabled)}
            rightElement={
              <Switch
                checked={isBiometricEnabled}
                onChange={(next) => void handleToggleAppLock(next)}
              />
            }
          />
          {isBiometricEnabled && (
            <>
              <SettingDivider />
              <SettingRow
                icon="timer-outline"
                iconColor={colors.primary}
                iconBg={`${colors.primary}18`}
                label={translate("security.autoLock")}
                subtitle={translate("security.autoLockDesc")}
                onPress={() => setIsLockDurationDrawerOpen(true)}
                rightElement={
                  <View className="flex-row items-center gap-1.5">
                    <Badge
                      size="sm"
                      variant="primary"
                      soft
                      label={
                        lockDuration === 0
                          ? translate("security.durationImmediate")
                          : translate("security.durationMinutes", {
                              count: lockDuration,
                            })
                      }
                    />
                    <Ionicons
                      name="chevron-forward"
                      size={16}
                      color={colors.baseContent}
                      style={{ opacity: 0.3 }}
                    />
                  </View>
                }
              />
            </>
          )}
        </View>

        {/* AI Settings Section */}
        <SectionHeader title={translate("profile.aiSettingsSection")} />
        <View className="bg-base-200 rounded-2xl overflow-hidden border border-base-300">
          <SettingRow
            icon="cloud-outline"
            iconColor={colors.primary}
            iconBg={`${colors.primary}18`}
            label={translate("profile.useCloudAi")}
            subtitle={
              isCloudModeActive
                ? translate("profile.useCloudAiActive", {
                    provider: activeCloudMeta.shortLabel,
                    model:
                      selectedModels[activeProvider] ||
                      activeCloudMeta.defaultModel,
                  })
                : translate("profile.useCloudAiInactive")
            }
            rightElement={
              <Switch
                checked={isCloudModeActive}
                onChange={(next) => {
                  if (next && !activeCloudKey) {
                    setIsCloudKeyModalOpen(true);
                    return;
                  }
                  setAiMode(next ? "cloud" : "local");
                  toast.success(
                    next
                      ? translate("profile.switchedToCloud", {
                          provider: activeCloudMeta.shortLabel,
                        })
                      : translate("profile.switchedToLocal"),
                  );
                }}
              />
            }
          />
          <SettingDivider />
          <SettingRow
            icon="key-outline"
            iconColor={colors.primary}
            iconBg={`${colors.primary}18`}
            label={translate("profile.cloudKeyTitle")}
            subtitle={
              activeCloudKey
                ? `${activeCloudMeta.name} (${maskApiKey(activeCloudKey)})`
                : translate("profile.cloudKeyEmpty")
            }
            onPress={() => setIsCloudKeyModalOpen(true)}
            rightElement={
              <View className="flex-row items-center gap-1.5">
                <Badge
                  size="sm"
                  variant={activeCloudKey ? "success" : "neutral"}
                  soft
                  label={
                    activeCloudKey
                      ? activeCloudMeta.shortLabel
                      : translate("common.notSet")
                  }
                />
                <Ionicons
                  name="chevron-forward"
                  size={16}
                  color={colors.baseContent}
                  style={{ opacity: 0.3 }}
                />
              </View>
            }
          />
          <SettingDivider />
          <SettingRow
            icon="help-circle-outline"
            iconColor={colors.info}
            iconBg={`${colors.info}18`}
            label={translate("profile.howToGetKey")}
            onPress={() => {
              setGuideProvider(activeProvider);
              setIsKeyGuideModalOpen(true);
            }}
          />
          <SettingDivider />
          <SettingRow
            icon="speedometer-outline"
            iconColor={colors.primary}
            iconBg={`${colors.primary}18`}
            label={translate("profile.speedMode")}
            subtitle={translate("profile.speedModeDesc")}
            onPress={() => setIsSpeedDrawerOpen(true)}
            rightElement={
              <View className="flex-row items-center gap-1.5">
                <Badge
                  size="sm"
                  variant="primary"
                  soft
                  label={getSpeedModeLabel(performanceMode)}
                />
                <Ionicons
                  name="chevron-forward"
                  size={16}
                  color={colors.baseContent}
                  style={{ opacity: 0.3 }}
                />
              </View>
            }
          />
          <SettingDivider />
          <SettingRow
            icon="globe-outline"
            iconColor={colors.primary}
            iconBg={`${colors.primary}18`}
            label={translate("profile.webSearch")}
            subtitle={translate("profile.webSearchDesc")}
            onPress={() =>
              updateProfile({ useWebSearch: !profile.useWebSearch })
            }
            rightElement={
              <Switch
                checked={profile.useWebSearch}
                onChange={() =>
                  updateProfile({ useWebSearch: !profile.useWebSearch })
                }
              />
            }
          />
          <SettingDivider />
          <SettingRow
            icon="color-wand-outline"
            iconColor={colors.primary}
            iconBg={`${colors.primary}18`}
            label={translate("profile.aiName")}
            subtitle={profile.aiName || "ShivAi"}
            onPress={() => {
              setEditAiName(profile.aiName || "ShivAi");
              setIsEditingAiName((prev) => !prev);
            }}
          />
          {isEditingAiName && (
            <View className="px-4 pb-3 pt-1 flex-row items-center">
              <TextInput
                value={editAiName}
                onChangeText={setEditAiName}
                className="bg-base-100 text-base-content text-sm px-3.5 py-2.5 rounded-xl border border-primary flex-1"
                autoFocus
                placeholder={translate("profile.aiNamePlaceholder")}
                placeholderTextColor={colors.secondary}
                onSubmitEditing={handleSaveAiName}
              />
              <TouchableOpacity
                onPress={handleSaveAiName}
                className="bg-primary p-2.5 rounded-xl ml-2"
              >
                <Ionicons
                  name="checkmark"
                  size={18}
                  color={colors.primaryContent}
                />
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Data & Storage Section */}
        <SectionHeader title={translate("profile.dataSection")} />
        <View className="bg-base-200 rounded-2xl overflow-hidden border border-base-300">
          <SettingRow
            icon="trash-outline"
            iconColor={colors.error}
            iconBg={`${colors.error}18`}
            label={translate("profile.clearChats")}
            isDestructive
            onPress={() => setConfirmAction("clear_chats")}
          />
          <SettingDivider />
          <SettingRow
            icon="document-text-outline"
            iconColor={colors.error}
            iconBg={`${colors.error}18`}
            label={translate("profile.deleteDocs")}
            isDestructive
            onPress={() => setConfirmAction("clear_docs")}
          />
          <SettingDivider />
          <SettingRow
            icon="warning-outline"
            iconColor={colors.error}
            iconBg={`${colors.error}18`}
            label={translate("profile.factoryReset")}
            isDestructive
            onPress={() => setConfirmAction("reset_app")}
          />
        </View>

        {/* System & Engine Info Section */}
        <SectionHeader title={translate("profile.systemSection")} />
        <View className="bg-base-200 rounded-2xl overflow-hidden border border-base-300">
          <SettingRow
            icon="hardware-chip-outline"
            iconColor={colors.secondary}
            iconBg={`${colors.secondary}18`}
            label={translate("profile.aiEngine")}
            showChevron={false}
            rightElement={
              <Txt variant="xs" weight="semibold" className="text-base-content">
                {isCloudModeActive
                  ? translate("profile.aiEngineCloud", {
                      provider: activeCloudMeta.name,
                    })
                  : (() => {
                      const info = aiService.getRuntimeInfo();
                      if (!info.engine)
                        return translate("profile.aiEngineLocal");
                      return info.lastTps
                        ? `${info.backendLabel} • ${info.lastTps} tok/s`
                        : info.backendLabel;
                    })()}
              </Txt>
            }
          />
          <SettingDivider />
          <SettingRow
            icon={
              isCloudModeActive ? "cloud-done-outline" : "cloud-offline-outline"
            }
            iconColor={isCloudModeActive ? colors.info : colors.success}
            iconBg={`${isCloudModeActive ? colors.info : colors.success}18`}
            label={translate("profile.networkStatus")}
            showChevron={false}
            rightElement={
              <Badge
                size="sm"
                variant={isCloudModeActive ? "info" : "success"}
                soft
                label={
                  isCloudModeActive
                    ? translate("profile.networkCloud")
                    : translate("profile.networkOffline")
                }
              />
            }
          />
          <SettingDivider />
          <SettingRow
            icon="information-circle-outline"
            iconColor={colors.secondary}
            iconBg={`${colors.secondary}18`}
            label={translate("profile.appVersion")}
            showChevron={false}
            rightElement={
              <Txt variant="xs" weight="semibold" className="text-secondary">
                v1.0.0
              </Txt>
            }
          />
          {__DEV__ && (
            <>
              <SettingDivider />
              <SettingRow
                icon="terminal-outline"
                iconColor={colors.primary}
                iconBg={`${colors.primary}18`}
                label={translate("profile.viewLogs")}
                onPress={() => setIsLogsModalOpen(true)}
                rightElement={
                  <View className="flex-row items-center gap-1.5">
                    <Badge
                      size="sm"
                      variant={errorLogCount > 0 ? "error" : "neutral"}
                      soft
                      label={
                        errorLogCount > 0
                          ? translate("profile.logsErrCount", {
                              count: errorLogCount,
                            })
                          : `${logCount}`
                      }
                    />
                    <Ionicons
                      name="chevron-forward"
                      size={16}
                      color={colors.baseContent}
                      style={{ opacity: 0.3 }}
                    />
                  </View>
                }
              />
            </>
          )}
          <SettingDivider />
          <SettingRow
            icon="notifications-outline"
            iconColor={colors.primary}
            iconBg={`${colors.primary}18`}
            label={translate("notifications.settingTitle")}
            subtitle={translate("notifications.settingDesc")}
            disabled={isTogglingNotifications}
            onPress={() =>
              void handleToggleNotifications(
                !(
                  (profile.notificationsEnabled ?? true) &&
                  osNotificationsGranted
                ),
              )
            }
            rightElement={
              <Switch
                checked={
                  (profile.notificationsEnabled ?? true) &&
                  osNotificationsGranted
                }
                onChange={(next) => void handleToggleNotifications(next)}
              />
            }
          />
          <SettingDivider />
          <SettingRow
            icon="location-outline"
            iconColor={colors.primary}
            iconBg={`${colors.primary}18`}
            label={translate("location.settingTitle")}
            subtitle={translate("location.settingDesc")}
            disabled={isTogglingLocation}
            onPress={() =>
              void handleToggleLocation(
                !(
                  profile.locationEnabled &&
                  (profile.locationMode === "manual" || osLocationGranted)
                ),
              )
            }
            rightElement={
              <Switch
                checked={
                  profile.locationEnabled &&
                  (profile.locationMode === "manual" || osLocationGranted)
                }
                onChange={(next) => void handleToggleLocation(next)}
              />
            }
          />
          {profile.locationEnabled && (
            <>
              <SettingDivider />
              <SettingRow
                icon="navigate-outline"
                iconColor={colors.primary}
                iconBg={`${colors.primary}18`}
                label={translate("location.sourceTitle")}
                subtitle={
                  profile.locationMode === "manual"
                    ? profile.manualLocation ||
                      translate("location.manualNotSet")
                    : profile.cachedLocation?.label ||
                      translate("location.autoModeLabel")
                }
                onPress={() => {
                  setManualLocationDraft(profile.manualLocation || "");
                  setIsLocationDrawerOpen(true);
                }}
                rightElement={
                  <View className="flex-row items-center gap-1.5">
                    <Badge
                      size="sm"
                      variant="primary"
                      soft
                      label={
                        profile.locationMode === "manual"
                          ? translate("location.modeManualShort")
                          : translate("location.modeAutoShort")
                      }
                    />
                    <Ionicons
                      name="chevron-forward"
                      size={16}
                      color={colors.baseContent}
                      style={{ opacity: 0.3 }}
                    />
                  </View>
                }
              />
            </>
          )}
          <SettingDivider />
          <SettingRow
            icon="lock-closed-outline"
            iconColor={colors.primary}
            iconBg={`${colors.primary}18`}
            label={translate("security.appLock")}
            subtitle={translate("security.appLockDesc")}
            disabled={isTogglingLock}
            onPress={() => void handleToggleAppLock(!isBiometricEnabled)}
            rightElement={
              <Switch
                checked={isBiometricEnabled}
                onChange={(next) => void handleToggleAppLock(next)}
              />
            }
          />
          {isBiometricEnabled && (
            <>
              <SettingDivider />
              <SettingRow
                icon="timer-outline"
                iconColor={colors.primary}
                iconBg={`${colors.primary}18`}
                label={translate("security.autoLock")}
                subtitle={translate("security.autoLockDesc")}
                onPress={() => setIsLockDurationDrawerOpen(true)}
                rightElement={
                  <View className="flex-row items-center gap-1.5">
                    <Badge
                      size="sm"
                      variant="primary"
                      soft
                      label={
                        lockDuration === 0
                          ? translate("security.durationImmediate")
                          : translate("security.durationMinutes", {
                              count: lockDuration,
                            })
                      }
                    />
                    <Ionicons
                      name="chevron-forward"
                      size={16}
                      color={colors.baseContent}
                      style={{ opacity: 0.3 }}
                    />
                  </View>
                }
              />
            </>
          )}
        </View>

        <SectionHeader title={translate("profile.developerSection")} />
        <View className="bg-base-200 rounded-2xl overflow-hidden border border-base-300 mb-4">
          <SettingRow
            icon="logo-github"
            iconColor={colors.baseContent}
            iconBg={`${colors.baseContent}14`}
            label={translate("profile.developerLabel")}
            subtitle="github.com/imksh"
            onPress={() => {
              const url = "https://github.com/imksh";
              void WebBrowser.openBrowserAsync(url).catch(() =>
                Linking.openURL(url).catch(() => {}),
              );
            }}
            rightElement={
              <Ionicons
                name="open-outline"
                size={16}
                color={colors.baseContent}
                style={{ opacity: 0.45 }}
              />
            }
          />
        </View>

        <View className="items-center justify-center my-10">
          <LottieView
            ref={lottieRef}
            source={InfinityAnimation}
            autoPlay={isFocused}
            loop
            style={{ width: 92, height: 92 }}
          />
          <Txt
            variant="sm"
            className="text-secondary font-medium"
            t="profile.builtWithLove"
          >
            Crafted with ❤️ | imksh
          </Txt>
        </View>
      </ScrollContainer>

      {confirmAction && (
        <ConfirmationToast
          name={
            confirmAction === "reset_app"
              ? translate("profile.confirmResetTitle")
              : confirmAction === "clear_docs"
                ? translate("profile.confirmDocsTitle")
                : translate("profile.confirmChatsTitle")
          }
          message={
            confirmAction === "reset_app"
              ? translate("profile.confirmResetMsg")
              : confirmAction === "clear_docs"
                ? translate("profile.confirmDocsMsg")
                : translate("profile.confirmChatsMsg")
          }
          fun={() => {
            if (confirmAction === "clear_chats") {
              clearAllSessions();
              toast.success(translate("profile.chatsCleared"));
            } else if (confirmAction === "clear_docs") {
              clearAllDocuments();
              toast.success(translate("profile.docsDeleted"));
            } else if (confirmAction === "reset_app") {
              clearAllSessions();
              clearAllDocuments();
              if (clearAllModels) clearAllModels();
              clearAllCloudConfig();
              clearSecurityConfig();
              toast.success(translate("profile.appReset"));
            }
          }}
          setShow={() => setConfirmAction(null)}
        />
      )}

      <Drawer
        isOpen={isLanguageDrawerOpen}
        onClose={() => setIsLanguageDrawerOpen(false)}
        heightPercent={0.4}
        title={translate("profile.languageDrawerTitle")}
        subtitle={translate("profile.languageDrawerSubtitle")}
        titlePosition="left"
        paddingHorizontal="px-5"
        scrollContainer={false}
        footer={
          <Button
            label={translate("common.close")}
            variant="ghost"
            isFullWidth
            onPress={() => setIsLanguageDrawerOpen(false)}
          />
        }
      >
        <View className="gap-2.5 pt-1">
          {SUPPORTED_LANGUAGES.map((lang) => {
            const isSelected = language === lang.code;
            return (
              <TouchableOpacity
                key={lang.code}
                onPress={() => {
                  setLanguage(lang.code);
                  setIsLanguageDrawerOpen(false);
                  toast.success(
                    translate("profile.languageUpdated", {
                      language: lang.nativeLabel,
                    }),
                  );
                }}
                className={`flex-row items-center justify-between p-4 rounded-2xl border ${
                  isSelected
                    ? "bg-primary/15 border-primary"
                    : "bg-base-200 border-base-300"
                }`}
              >
                <View>
                  <Txt
                    variant="md"
                    weight="bold"
                    style={{
                      color: isSelected ? colors.primary : colors.baseContent,
                    }}
                  >
                    {lang.nativeLabel}
                  </Txt>
                  <Txt variant="xs" className="text-secondary mt-0.5">
                    {lang.label}
                  </Txt>
                </View>
                {isSelected && (
                  <Ionicons
                    name="checkmark-circle"
                    size={22}
                    color={colors.primary}
                  />
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      </Drawer>

      <Drawer
        isOpen={isLockDurationDrawerOpen}
        onClose={() => setIsLockDurationDrawerOpen(false)}
        heightPercent={0.58}
        title={translate("security.durationDrawerTitle")}
        subtitle={translate("security.durationDrawerSubtitle")}
        titlePosition="left"
        paddingHorizontal="px-5"
        scrollContainer
        footer={
          <Button
            label={translate("common.close")}
            variant="ghost"
            isFullWidth
            onPress={() => setIsLockDurationDrawerOpen(false)}
          />
        }
      >
        <View className="gap-2.5 pt-1 pb-2">
          {LOCK_DURATION_VALUES.map((durationVal) => {
            const isSelected = lockDuration === durationVal;
            const durationLabel = formatDurationLabel(durationVal);
            return (
              <TouchableOpacity
                key={durationVal}
                onPress={() => {
                  setLockDuration(durationVal);
                  setIsLockDurationDrawerOpen(false);
                  toast.success(
                    translate("security.durationUpdatedToast", {
                      label: durationLabel,
                    }),
                  );
                }}
                className={`flex-row items-center justify-between p-4 rounded-2xl border ${
                  isSelected
                    ? "bg-primary/15 border-primary"
                    : "bg-base-200 border-base-300"
                }`}
              >
                <Txt
                  variant="md"
                  weight="semibold"
                  style={{
                    color: isSelected ? colors.primary : colors.baseContent,
                  }}
                >
                  {durationLabel}
                </Txt>
                {isSelected && (
                  <Ionicons
                    name="checkmark-circle"
                    size={22}
                    color={colors.primary}
                  />
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      </Drawer>

      <Drawer
        isOpen={isSpeedDrawerOpen}
        onClose={() => setIsSpeedDrawerOpen(false)}
        heightPercent={0.55}
        title={translate("profile.speedDrawerTitle")}
        subtitle={translate("profile.speedDrawerSubtitle")}
        titlePosition="left"
        paddingHorizontal="px-5"
        scrollContainer
        footer={
          <Button
            label={translate("common.close")}
            variant="ghost"
            isFullWidth
            onPress={() => setIsSpeedDrawerOpen(false)}
          />
        }
      >
        <View className="gap-2.5 pt-1 pb-2">
          {(
            [
              {
                id: "fast",
                title: translate("profile.speedFast"),
                desc: translate("profile.speedFastDesc"),
              },
              {
                id: "balanced",
                title: translate("profile.speedBalanced"),
                desc: translate("profile.speedBalancedDesc"),
              },
              {
                id: "quality",
                title: translate("profile.speedQuality"),
                desc: translate("profile.speedQualityDesc"),
              },
            ] as const
          ).map((opt) => {
            const isSelected = performanceMode === opt.id;
            return (
              <TouchableOpacity
                key={opt.id}
                onPress={() => {
                  setPerformanceMode(opt.id);
                  setIsSpeedDrawerOpen(false);
                  toast.success(
                    translate("profile.speedUpdatedToast", {
                      mode: opt.title,
                    }),
                  );
                }}
                className={`flex-row items-center justify-between p-4 rounded-2xl border ${
                  isSelected
                    ? "bg-primary/15 border-primary"
                    : "bg-base-200 border-base-300"
                }`}
              >
                <View className="flex-1 pr-3">
                  <Txt
                    variant="md"
                    weight="bold"
                    style={{
                      color: isSelected ? colors.primary : colors.baseContent,
                    }}
                  >
                    {opt.title}
                  </Txt>
                  <Txt variant="xs" className="text-secondary mt-0.5 leading-4">
                    {opt.desc}
                  </Txt>
                </View>
                {isSelected && (
                  <Ionicons
                    name="checkmark-circle"
                    size={22}
                    color={colors.primary}
                  />
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      </Drawer>

      <Drawer
        isOpen={isLocationDrawerOpen}
        onClose={() => setIsLocationDrawerOpen(false)}
        heightPercent={0.62}
        title={translate("location.drawerTitle")}
        subtitle={translate("location.drawerSubtitle")}
        titlePosition="left"
        paddingHorizontal="px-5"
        scrollContainer
        footer={
          <Button
            label={translate("common.close")}
            variant="ghost"
            isFullWidth
            onPress={() => setIsLocationDrawerOpen(false)}
          />
        }
      >
        <View className="gap-3 pt-1 pb-4">
          <TouchableOpacity
            onPress={() => {
              updateProfile({ locationEnabled: true, locationMode: "auto" });
              void handleRefreshAutoLocation();
            }}
            className={`flex-row items-center justify-between p-4 rounded-2xl border ${
              profile.locationMode === "auto"
                ? "bg-primary/15 border-primary"
                : "bg-base-200 border-base-300"
            }`}
          >
            <View className="flex-1 pr-3">
              <Txt
                variant="md"
                weight="bold"
                style={{
                  color:
                    profile.locationMode === "auto"
                      ? colors.primary
                      : colors.baseContent,
                }}
              >
                {translate("location.autoOptionTitle")}
              </Txt>
              <Txt variant="xs" className="text-secondary mt-0.5 leading-4">
                {translate("location.autoOptionDesc")}
              </Txt>
            </View>
            {profile.locationMode === "auto" && (
              <Ionicons
                name="checkmark-circle"
                size={22}
                color={colors.primary}
              />
            )}
          </TouchableOpacity>

          {profile.locationMode === "auto" && (
            <View className="bg-base-200 border border-base-300 rounded-2xl p-3.5 gap-2.5">
              <Txt variant="xs" className="text-secondary">
                {profile.cachedLocation?.source === "auto" &&
                profile.cachedLocation?.label
                  ? translate("location.currentDetected", {
                      label: profile.cachedLocation.label,
                    })
                  : translate("location.notDetectedYet")}
              </Txt>
              <Button
                label={
                  isRefreshingLocation
                    ? translate("location.refreshing")
                    : translate("location.refreshBtn")
                }
                variant="outline"
                size="sm"
                leftIcon="refresh-outline"
                isLoading={isRefreshingLocation}
                disabled={isRefreshingLocation}
                onPress={() => void handleRefreshAutoLocation()}
              />
            </View>
          )}

          <TouchableOpacity
            onPress={() =>
              updateProfile({ locationEnabled: true, locationMode: "manual" })
            }
            className={`flex-row items-center justify-between p-4 rounded-2xl border ${
              profile.locationMode === "manual"
                ? "bg-primary/15 border-primary"
                : "bg-base-200 border-base-300"
            }`}
          >
            <View className="flex-1 pr-3">
              <Txt
                variant="md"
                weight="bold"
                style={{
                  color:
                    profile.locationMode === "manual"
                      ? colors.primary
                      : colors.baseContent,
                }}
              >
                {translate("location.manualOptionTitle")}
              </Txt>
              <Txt variant="xs" className="text-secondary mt-0.5 leading-4">
                {translate("location.manualOptionDesc")}
              </Txt>
            </View>
            {profile.locationMode === "manual" && (
              <Ionicons
                name="checkmark-circle"
                size={22}
                color={colors.primary}
              />
            )}
          </TouchableOpacity>

          {profile.locationMode === "manual" && (
            <View className="gap-2.5 pt-1">
              <Input
                label={translate("location.manualInputLabel")}
                placeholder={translate("location.manualInputPlaceholder")}
                value={manualLocationDraft}
                onChangeText={setManualLocationDraft}
              />
              <Button
                label={translate("location.saveManualBtn")}
                variant="primary"
                isFullWidth
                isLoading={isRefreshingLocation}
                disabled={isRefreshingLocation}
                onPress={() => void handleSaveManualLocation()}
              />
            </View>
          )}
        </View>
      </Drawer>

      <CloudAiKeyModal
        isOpen={isCloudKeyModalOpen}
        onClose={() => setIsCloudKeyModalOpen(false)}
        onOpenGuide={(prov) => {
          setGuideProvider(prov);
          setIsCloudKeyModalOpen(false);
          setIsKeyGuideModalOpen(true);
        }}
      />

      <AiKeyGuideModal
        isOpen={isKeyGuideModalOpen}
        onClose={() => setIsKeyGuideModalOpen(false)}
        provider={guideProvider}
        onChangeProvider={setGuideProvider}
      />

      {__DEV__ && isLogsModalOpen ? (
        <AppLogsModal
          isOpen={isLogsModalOpen}
          onClose={() => setIsLogsModalOpen(false)}
        />
      ) : null}
    </View>
  );
};

export default Profile;
