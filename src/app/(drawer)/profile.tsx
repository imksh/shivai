import React, { useState } from "react";
import { View, TouchableOpacity, TextInput } from "react-native";
import { useColorScheme } from "nativewind";
import { Colors } from "../../constants/Colors";
import { Ionicons } from "@expo/vector-icons";
import { Txt } from "../../components/common/Typography";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Avatar from "@/components/ui/data-display/Avatar";

import Switch from "@/components/ui/inputs/Switch";
import Card from "@/components/ui/data-display/Card";
import Badge from "@/components/ui/data-display/Badge";
import * as ImagePicker from "expo-image-picker";
import { useProfileStore } from "../../store/useProfileStore";
import { useChatStore } from "../../store/useChatStore";
import { useModelStore } from "../../store/useModelStore";
import { useDocumentStore } from "../../store/useDocumentStore";
import { toast } from "../../utils/toast";
import ConfirmationToast from "../../components/common/ConfirmationToast";

import InfinityAnimation from "@/assets/animations/infinity.json";
import LottieView from "lottie-react-native";
import Divider from "@/components/ui/layout/Divider";
import ScrollContainer from "@/components/ui/layout/ScrollContainer";

const Profile = () => {
  const { colorScheme, setColorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];
  const { profile, updateProfile } = useProfileStore();
  const { clearAllSessions } = useChatStore();
  const { clearAllModels } = useModelStore();
  const { clearAllDocuments } = useDocumentStore();

  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState(profile.name);
  const [isEditingAiName, setIsEditingAiName] = useState(false);
  const [editAiName, setEditAiName] = useState(profile.aiName || "ShivAi");
  const [confirmAction, setConfirmAction] = useState<
    "clear_chats" | "reset_app" | "clear_docs" | null
  >(null);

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
        updateProfile({ imageUri: result.assets[0].uri });
        toast.success("Profile picture updated!");
      }
    } catch {
      toast.error("Failed to pick image");
    }
  };

  const handleSave = () => {
    if (!editName.trim()) return;
    updateProfile({ name: editName.trim() });
    setIsEditing(false);
    toast.success("Profile updated!");
  };

  const handleSaveAiName = () => {
    if (!editAiName.trim()) return;
    updateProfile({ aiName: editAiName.trim() });
    setIsEditingAiName(false);
    toast.success("AI Name updated!");
  };

  const defaultAvatar =
    "https://res.cloudinary.com/ddwijawuc/image/upload/v1784397422/Screenshot_2026-07-18_at_11.26.53_PM_mubmqa.png";

  return (
    <View className="flex-1 bg-base-100">
      <ScrollContainer
        className="flex-1 px-4 pt-4"
        showsVerticalScrollIndicator={false}
      >
        {/* Profile Card */}
        <Card className="p-6 rounded-3xl items-center border border-base-300 mb-6 bg-base-200 ">
          <View className="relative mb-4">
            <View className="w-28 h-28 rounded-full border-4 border-base-100  overflow-hidden items-center justify-center bg-primary/20">
              <Avatar url={profile.imageUri || defaultAvatar} size={100} />
            </View>
            <TouchableOpacity
              onPress={handlePickImage}
              className="absolute bottom-0 right-0 bg-primary p-2.5 rounded-full border-2 border-base-100 "
              activeOpacity={0.8}
            >
              <Ionicons name="camera" size={18} color={colors.primaryContent} />
            </TouchableOpacity>
          </View>

          {/* User Name & Inline Edit */}
          <View className="items-center w-full">
            {isEditing ? (
              <View className="w-full flex-row items-center justify-center space-x-2 my-2">
                <TextInput
                  value={editName}
                  onChangeText={setEditName}
                  className="bg-base-100 text-base-content text-lg font-bold px-4 py-2 rounded-xl border border-primary text-center flex-1 max-w-[220px]"
                  autoFocus
                />
                <TouchableOpacity
                  onPress={handleSave}
                  className="bg-primary p-2.5 rounded-xl ml-2"
                >
                  <Ionicons
                    name="checkmark"
                    size={20}
                    color={colors.primaryContent}
                  />
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                onPress={() => setIsEditing(true)}
                className="flex-row items-center justify-center my-1 space-x-2"
              >
                <Txt variant="2xl" weight="bold" className="text-base-content">
                  {profile.name}
                </Txt>
                <Ionicons
                  name="pencil"
                  size={18}
                  color={colors.secondary}
                  className="ml-2"
                />
              </TouchableOpacity>
            )}

            <View className="flex-row items-center mt-2">
              <Badge
                label="100% Offline & Local"
                variant="success"
                soft
                size="sm"
              />
            </View>
          </View>
        </Card>

        {/* Preferences Section */}
        <Txt
          variant="sm"
          weight="semibold"
          className="text-secondary uppercase mb-3 px-1"
        >
          Preferences
        </Txt>

        <Card className="rounded-2xl p-4 mb-6 border border-base-300 bg-base-200">
          <View className="flex-row items-center justify-between py-1">
            <View className="flex-row items-center">
              <View className="w-10 h-10 rounded-xl bg-base-100 items-center justify-center mr-3">
                <Ionicons
                  name={colorScheme === "dark" ? "moon" : "sunny"}
                  size={20}
                  color={colors.primary}
                />
              </View>
              <View>
                <Txt variant="md" weight="semibold">
                  Dark Mode
                </Txt>
                <Txt variant="sm" className="text-secondary">
                  Toggle app color theme
                </Txt>
              </View>
            </View>
            <Switch
              checked={colorScheme === "dark"}
              onChange={handleToggleTheme}
            />
          </View>
        </Card>

        {/* AI Settings Section */}
        <Txt
          variant="sm"
          weight="semibold"
          className="text-secondary uppercase mb-3 px-1"
        >
          AI Settings
        </Txt>

        <Card className="rounded-2xl p-4 mb-6 border border-base-300 bg-base-200">
          <View className="flex-row items-center justify-between py-1">
            <View className="flex-row items-center flex-1 pr-2">
              <View className="w-10 h-10 rounded-xl bg-base-100 items-center justify-center mr-3">
                <Ionicons
                  name={"globe-outline"}
                  size={20}
                  color={colors.primary}
                />
              </View>
              <View className="flex-1">
                <Txt variant="md" weight="semibold">
                  Web Search (RAG)
                </Txt>
                <Txt variant="sm" className="text-secondary" numberOfLines={2}>
                  Allow local AI to search the web for better answers
                </Txt>
              </View>
            </View>
            <Switch
              checked={profile.useWebSearch}
              onChange={() =>
                updateProfile({ useWebSearch: !profile.useWebSearch })
              }
            />
          </View>

          <Divider />

          <View className="py-1">
            <View className="flex-row items-center flex-1 pr-2 mb-2">
              <View className="w-10 h-10 rounded-xl bg-base-100 items-center justify-center mr-3">
                <Ionicons
                  name={"color-wand-outline"}
                  size={20}
                  color={colors.primary}
                />
              </View>
              <View className="flex-1">
                <Txt variant="md" weight="semibold">
                  AI Name
                </Txt>
                <Txt variant="sm" className="text-secondary" numberOfLines={2}>
                  Customize the name of your AI assistant
                </Txt>
              </View>
            </View>
            
            {isEditingAiName ? (
              <View className="flex-row items-center space-x-2 mt-2">
                <TextInput
                  value={editAiName}
                  onChangeText={setEditAiName}
                  className="bg-base-100 text-base-content text-md px-4 py-2 rounded-xl border border-primary flex-1"
                  autoFocus
                  placeholder="Enter AI name..."
                />
                <TouchableOpacity
                  onPress={handleSaveAiName}
                  className="bg-primary p-3 rounded-xl ml-2"
                >
                  <Ionicons name="checkmark" size={20} color={colors.primaryContent} />
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                onPress={() => setIsEditingAiName(true)}
                className="flex-row items-center justify-between bg-base-100 px-4 py-3 rounded-xl mt-2 border border-base-300"
              >
                <Txt variant="md" weight="semibold" className="text-base-content">
                  {profile.aiName || "ShivAi"}
                </Txt>
                <Ionicons name="pencil" size={18} color={colors.secondary} />
              </TouchableOpacity>
            )}
          </View>
        </Card>

        {/* Data & Storage Section */}
        <Txt
          variant="sm"
          weight="semibold"
          className="text-secondary uppercase mb-3 px-1"
        >
          Data & Storage
        </Txt>

        <Card className="rounded-2xl p-4 mb-6 border border-base-300 bg-base-200">
          <TouchableOpacity
            className="flex-row items-center py-3 border-b border-base-300"
            onPress={() => setConfirmAction("clear_chats")}
          >
            <Ionicons name="trash-outline" size={22} color={colors.error} />
            <Txt variant="md" className="ml-3 text-error font-semibold">
              Clear All Chats
            </Txt>
          </TouchableOpacity>

          <TouchableOpacity 
            className="flex-row items-center py-3 border-b border-base-300"
            onPress={() => setConfirmAction("clear_docs")}
          >
            <Ionicons name="document-text-outline" size={22} color={colors.error} />
            <Txt variant="md" className="ml-3 text-error font-semibold">
              Delete Imported Documents
            </Txt>
          </TouchableOpacity>

          <TouchableOpacity
            className="flex-row items-center py-3 mt-1"
            onPress={() => setConfirmAction("reset_app")}
          >
            <Ionicons name="warning-outline" size={22} color={colors.error} />
            <Txt variant="md" className="ml-3 text-error font-semibold">
              Factory Reset App
            </Txt>
          </TouchableOpacity>
        </Card>

        {/* Local AI Engine & System Stats Section */}
        <Txt
          variant="sm"
          weight="semibold"
          className="text-secondary uppercase mb-3 px-1"
        >
          System & Engine Info
        </Txt>

        <Card className="rounded-2xl p-4 mb-8 border border-base-300 bg-base-200">
          <View className="flex-row items-center justify-between py-2 border-b border-base-300">
            <View className="flex-row items-center">
              <Ionicons
                name="hardware-chip-outline"
                size={20}
                color={colors.secondary}
              />
              <Txt variant="md" className="ml-3 text-secondary">
                AI Engine
              </Txt>
            </View>
            <Txt variant="md" weight="semibold">
              llama.rn (GGUF)
            </Txt>
          </View>

          <View className="flex-row items-center justify-between py-2 border-b border-base-300">
            <View className="flex-row items-center">
              <Ionicons
                name="cloud-offline-outline"
                size={20}
                color={colors.secondary}
              />
              <Txt variant="md" className="ml-3 text-secondary">
                Network Status
              </Txt>
            </View>
            <Txt variant="md" weight="semibold" className="text-success">
              Offline Ready
            </Txt>
          </View>

          <View className="flex-row items-center justify-between py-2">
            <View className="flex-row items-center">
              <Ionicons
                name="information-circle-outline"
                size={20}
                color={colors.secondary}
              />
              <Txt variant="md" className="ml-3 text-secondary">
                App Version
              </Txt>
            </View>
            <Txt variant="md" weight="semibold">
              v1.0.0
            </Txt>
          </View>
        </Card>

        <View className="items-center justify-center my-12">
          <LottieView
            source={InfinityAnimation}
            autoPlay
            loop
            style={{ width: 100, height: 100 }}
          />
          <Txt variant="sm" className="text-secondary font-medium">
            Built with ❤️ by karan sharma
          </Txt>
        </View>
      </ScrollContainer>

          {confirmAction && (
            <ConfirmationToast
              name={
                confirmAction === "reset_app"
                  ? "Reset Everything"
                  : confirmAction === "clear_docs"
                  ? "Delete Documents"
                  : "Clear All Chats"
              }
              message={
                confirmAction === "reset_app"
                  ? "Are you sure you want to delete all chats and remove all downloaded models? This cannot be undone."
                  : confirmAction === "clear_docs"
                  ? "Are you sure you want to delete all imported documents? This cannot be undone."
                  : "Are you sure you want to delete all chat history? This cannot be undone."
              }
              fun={() => {
                if (confirmAction === "clear_chats") {
                  clearAllSessions();
                  toast.success("All chats cleared");
                } else if (confirmAction === "clear_docs") {
                  clearAllDocuments();
                  toast.success("Imported documents deleted");
                } else if (confirmAction === "reset_app") {
                  clearAllSessions();
                  clearAllDocuments();
                  if (clearAllModels) clearAllModels();
                  toast.success("App data reset successfully");
                }
              }}
              setShow={() => setConfirmAction(null)}
            />
          )}
    </View>
  );
};

export default Profile;
