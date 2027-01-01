import { Drawer, DrawerItem, DrawerToggleButton } from "expo-router/drawer";
import { useColorScheme } from "nativewind";
import { Colors } from "../../constants/Colors";
import {
  View,
  TouchableOpacity,
  Modal,
  TextInput,
  ScrollView,
} from "react-native";
import { useProfileStore } from "../../store/useProfileStore";
import { useChatStore } from "../../store/useChatStore";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "expo-router";
import { useState, useEffect } from "react";
import { Txt } from "../../components/common/Typography";
import { toast } from "@/utils/toast";
import { aiService } from "../../services/ai.service";
import { documentDirectory } from "expo-file-system/legacy";
import CustomDrawer from "../../components/ui/Drawer";
import Button from "../../components/ui/buttons/Button";
import { useModelStore } from "../../store/useModelStore";
import { usePersonalizationStore } from "../../store/usePersonalizationStore";
import { usePromptStore } from "../../store/usePromptStore";
import { useCloudAiStore } from "../../store/useCloudAiStore";
import { useLanguageStore } from "../../store/useLanguageStore";
import { useGoogleSearchStore } from "../../store/useGoogleSearchStore";
import { translate } from "../../i18n";
import Avatar from "@/components/ui/data-display/Avatar";
import DefaultProfileImage from "@/assets/images/logo/profile.jpg";
import { GoogleSearchModal } from "../../components/search/GoogleSearchModal";
import Searchbar from "@/components/ui/inputs/SearchBar";

function CustomDrawerContent(props: any) {
  const { colorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];
  useLanguageStore((s) => s.language);
  const profile = useProfileStore((state) => state?.profile);

  const sessions = useChatStore((state) => state.sessions);
  const activeSessionId = useChatStore((state) => state.activeSessionId);
  const switchSession = useChatStore((state) => state.switchSession);
  const deleteSession = useChatStore((state) => state.deleteSession);
  const pinSession = useChatStore((state) => state.pinSession);
  const renameSession = useChatStore((state) => state.renameSession);
  const createSession = useChatStore((state) => state.createSession);
  const activeModelId = useModelStore((state) => state?.activeModelId);
  const performanceMode = useModelStore((state) => state.performanceMode);
  const aiMode = useCloudAiStore((state) => state.mode);
  const activeCloudProvider = useCloudAiStore((state) => state.activeProvider);
  const hasCloudKey = useCloudAiStore((state) =>
    Boolean(state.apiKeys[state.activeProvider]),
  );

  useEffect(() => {
    const autoLoadModel = async () => {
      if (aiMode === "cloud" && hasCloudKey) {
        if (aiService.isLoaded) {
          await aiService.release();
          useModelStore.getState().setIsModelLoaded(false);
        }
        return;
      }
      if (activeModelId) {
        try {
          console.log("[AutoLoad] Initializing model on startup...");
          const fileUri = `${documentDirectory}${activeModelId}.gguf`;
          useModelStore.getState().setIsModelLoaded(false);
          await aiService.loadModel(fileUri, performanceMode);
          useModelStore.getState().setIsModelLoaded(true);
        } catch (e) {
          console.error("Auto load failed", e);
          useModelStore.getState().setIsModelLoaded(false);
        }
      }
    };
    autoLoadModel();
  }, [
    activeModelId,
    performanceMode,
    aiMode,
    activeCloudProvider,
    hasCloudKey,
  ]);

  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState("");
  const [optionsSession, setOptionsSession] = useState<any>(null);

  const [isSearchModalVisible, setIsSearchModalVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const searchedSessions =
    searchQuery.trim() === ""
      ? []
      : sessions.filter(
          (s) =>
            s.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
            s.messages.some((m) =>
              m.content.toLowerCase().includes(searchQuery.toLowerCase()),
            ),
        );

  const pinnedSessions = sessions.filter((s) => s.pinned);
  const recentSessions = sessions.filter((s) => !s.pinned);

  const handleLongPress = (session: any) => {
    setOptionsSession(session);
  };
  return (
    <View className="flex-1 bg-base-100">
      <View className="flex-1">
        {/* Top Bar with ShivAi Title & Action Icons */}
        <View className="flex-row items-center justify-between px-5 pt-14 pb-4">
          <Txt variant="3xl" weight="black" className="tracking-wide">
            ShivAi
          </Txt>
          <View className="flex-row items-center space-x-2 gap-2">
            <TouchableOpacity
              className="w-10 h-10 rounded-full bg-base-200 items-center justify-center"
              onPress={() => setIsSearchModalVisible(true)}
            >
              <Ionicons name="search" size={20} color={colors.baseContent} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Primary Navigation Options */}
        <View className="mt-2">
          {props.state.routes.map((route: any, i: number) => {
            const { options } = props.descriptors[route.key];
            if (options.drawerItemStyle?.display === "none") return null;

            const focused = i === props.state.index;

            const getIconName = (routeName: string) => {
              switch (routeName) {
                case "index":
                  return "chatbubbles-outline";
                case "models":
                  return "cube-outline";
                case "documents":
                  return "document-text-outline";
                case "prompts":
                  return "library-outline";
                case "personalization":
                  return "options-outline";
                case "profile":
                  return "person-outline";
                default:
                  return "chatbubble-outline";
              }
            };

            const getRouteTitleKey = (routeName: string) => {
              switch (routeName) {
                case "index":
                  return "nav.chat" as const;
                case "models":
                  return "nav.models" as const;
                case "documents":
                  return "nav.documents" as const;
                case "prompts":
                  return "nav.prompts" as const;
                case "personalization":
                  return "nav.personalization" as const;
                case "profile":
                  return "nav.profile" as const;
                default:
                  return null;
              }
            };

            const titleKey = getRouteTitleKey(route.name);

            return (
              <DrawerItem
                key={route.key}
                label={() => (
                  <Txt
                    variant="md"
                    weight={focused ? "bold" : "semibold"}
                    t={titleKey ?? undefined}
                    style={{
                      color: focused ? colors.primary : colors.baseContent,
                      marginLeft: 4,
                    }}
                  >
                    {options.title || route.name}
                  </Txt>
                )}
                icon={() => (
                  <Ionicons
                    name={getIconName(route.name)}
                    size={22}
                    color={focused ? colors.primary : colors.baseContent}
                  />
                )}
                focused={focused}
                activeBackgroundColor={colors.base200}
                inactiveBackgroundColor="transparent"
                onPress={() => props.navigation.navigate(route.name)}
                style={{
                  marginHorizontal: 12,
                  marginVertical: 2,
                  borderRadius: 12,
                  paddingHorizontal: 6,
                }}
              />
            );
          })}

          <DrawerItem
            label={() => (
              <Txt
                variant="md"
                weight="semibold"
                t="googleSearch.title"
                style={{
                  color: colors.baseContent,
                  marginLeft: 4,
                }}
              >
                Google Search
              </Txt>
            )}
            icon={() => (
              <Ionicons
                name="logo-google"
                size={22}
                color={colors.baseContent}
              />
            )}
            focused={false}
            activeBackgroundColor={colors.base200}
            inactiveBackgroundColor="transparent"
            onPress={() => {
              props.navigation.closeDrawer?.();
              useGoogleSearchStore.getState().openSearch();
            }}
            style={{
              marginHorizontal: 12,
              marginVertical: 2,
              borderRadius: 12,
              paddingHorizontal: 6,
            }}
          />
        </View>

        <ScrollView
          className="flex-1"
          contentContainerStyle={{ paddingBottom: 80 }}
          showsVerticalScrollIndicator={false}
        >
          {/* Pinned Section */}
          {pinnedSessions.length > 0 && (
            <>
              <View className="px-5 mt-6 mb-2">
                <Txt
                  variant="sm"
                  weight="semibold"
                  className="text-secondary"
                  t="nav.pinned"
                >
                  Pinned
                </Txt>
              </View>
              {pinnedSessions.map((session) => {
                const isSelected = activeSessionId === session.id;
                return (
                  <TouchableOpacity
                    key={session.id}
                    className={`flex-row items-center px-5 py-3 mx-2 rounded-xl ${isSelected ? "bg-base-200" : ""}`}
                    onPress={() => {
                      switchSession(session.id);
                      props.navigation.navigate("index");
                    }}
                    onLongPress={() => handleLongPress(session)}
                  >
                    <Ionicons
                      name="chatbubble-outline"
                      size={20}
                      color={colors.baseContent}
                    />
                    <Txt
                      variant="md"
                      weight={isSelected ? "semibold" : "medium"}
                      className="ml-3 flex-1"
                      numberOfLines={1}
                    >
                      {session.title}
                    </Txt>
                  </TouchableOpacity>
                );
              })}
            </>
          )}

          {/* Recents Section */}
          {recentSessions.length > 0 && (
            <>
              <View className="px-5 mt-5 mb-2">
                <Txt
                  variant="sm"
                  weight="semibold"
                  className="text-secondary"
                  t="nav.recents"
                >
                  Recents
                </Txt>
              </View>
              {recentSessions.map((session) => {
                const isSelected = activeSessionId === session.id;
                return (
                  <TouchableOpacity
                    key={session.id}
                    className={`flex-row items-center px-5 py-3 mx-2 rounded-xl ${isSelected ? "bg-base-200" : ""}`}
                    onPress={() => {
                      switchSession(session.id);
                      props.navigation.navigate("index");
                    }}
                    onLongPress={() => handleLongPress(session)}
                  >
                    <Txt
                      variant="md"
                      weight={isSelected ? "semibold" : "normal"}
                      className="flex-1"
                      numberOfLines={1}
                    >
                      {session.title}
                    </Txt>
                  </TouchableOpacity>
                );
              })}
            </>
          )}
        </ScrollView>
      </View>

      {/* Options Modal */}
      <CustomDrawer
        isOpen={!!optionsSession}
        onClose={() => setOptionsSession(null)}
        heightPercent={0.42}
        title={optionsSession?.title}
        titlePosition="left"
        paddingHorizontal="px-5"
        scrollContainer={false}
        footer={
          <Button
            label="Cancel"
            variant="ghost"
            isFullWidth
            onPress={() => setOptionsSession(null)}
          />
        }
      >
        <TouchableOpacity
          className="flex-row items-center p-4 mb-3 bg-base-200 rounded-xl"
          onPress={() => {
            if (optionsSession) {
              pinSession(optionsSession.id, !optionsSession.pinned);
              setOptionsSession(null);
            }
          }}
        >
          <Ionicons
            name={optionsSession?.pinned ? "pin-outline" : "pin"}
            size={22}
            color={colors.baseContent}
            style={{ marginRight: 12 }}
          />
          <Txt
            variant="md"
            weight="semibold"
            t={optionsSession?.pinned ? "nav.unpinChat" : "nav.pinChat"}
          >
            {optionsSession?.pinned ? "Unpin Chat" : "Pin Chat"}
          </Txt>
        </TouchableOpacity>

        <TouchableOpacity
          className="flex-row items-center p-4 mb-3 bg-base-200 rounded-xl"
          onPress={() => {
            if (optionsSession) {
              setRenameText(optionsSession.title);
              setRenameId(optionsSession.id);
              setOptionsSession(null);
            }
          }}
        >
          <Ionicons
            name="create-outline"
            size={22}
            color={colors.baseContent}
            style={{ marginRight: 12 }}
          />
          <Txt variant="md" weight="semibold" t="nav.rename">
            Rename
          </Txt>
        </TouchableOpacity>

        <TouchableOpacity
          className="flex-row items-center p-4 bg-error/10 rounded-xl border border-error/20"
          onPress={() => {
            if (optionsSession) {
              deleteSession(optionsSession.id);
              setOptionsSession(null);
            }
          }}
        >
          <Ionicons
            name="trash-outline"
            size={22}
            color={colors.error}
            style={{ marginRight: 12 }}
          />
          <Txt
            variant="md"
            weight="semibold"
            className="text-error"
            t="nav.deleteChat"
          >
            Delete Chat
          </Txt>
        </TouchableOpacity>
      </CustomDrawer>

      {/* Rename Modal */}
      <Modal visible={!!renameId} transparent animationType="fade">
        <View className="flex-1 bg-black/50 items-center justify-center px-4">
          <View className="bg-base-100 w-full p-6 rounded-2xl">
            <Txt
              variant="lg"
              weight="bold"
              className="mb-4 text-base-content"
              t="nav.renameChat"
            >
              Rename Chat
            </Txt>
            <TextInput
              className="bg-base-200 px-4 py-3 rounded-xl text-base-content mb-6"
              value={renameText}
              onChangeText={setRenameText}
              autoFocus
              selectionColor={colors.primary}
            />
            <View className="flex-row justify-end space-x-4 gap-4">
              <TouchableOpacity onPress={() => setRenameId(null)}>
                <Txt variant="md" className="text-secondary" t="common.cancel">
                  Cancel
                </Txt>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  if (renameId && renameText.trim()) {
                    renameSession(renameId, renameText.trim());
                  }
                  setRenameId(null);
                }}
              >
                <Txt
                  variant="md"
                  weight="bold"
                  className="text-primary"
                  t="common.save"
                >
                  Save
                </Txt>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Floating Bottom Section inside Drawer */}
      <View className="absolute bottom-5 left-4 right-4 flex-row items-center justify-between">
        {/* Primary Chat Pill Button */}
        <TouchableOpacity
          className="flex-row items-center bg-primary px-5 py-3 rounded-full shadow-md"
          onPress={() => {
            createSession();
            toast.success(translate("nav.newChatToast"));
            props.navigation.navigate("index");
          }}
        >
          <Ionicons
            name="create-outline"
            size={22}
            color={colors.primaryContent}
          />
          <Txt
            variant="md"
            weight="bold"
            style={{ color: colors.primaryContent, marginLeft: 8 }}
            t="nav.newChat"
          >
            Chat
          </Txt>
        </TouchableOpacity>

        {/* Profile Avatar */}
        <TouchableOpacity
          onPress={() => props.navigation.navigate("profile")}
          className="border-2 border-base-300 rounded-full"
        >
          <Avatar
            url={profile?.imageUri}
            fallbackSource={DefaultProfileImage}
            name={profile?.name}
            size={44}
          />
        </TouchableOpacity>
      </View>

      <CustomDrawer
        isOpen={isSearchModalVisible}
        onClose={() => {
          setIsSearchModalVisible(false);
          setSearchQuery("");
        }}
        heightPercent={0.9}
        title={translate("nav.searchChats")}
        paddingHorizontal="px-5"
        scrollContainer={false}
        footer={
          <Button
            label={translate("common.close")}
            variant="ghost"
            isFullWidth
            onPress={() => {
              setIsSearchModalVisible(false);
              setSearchQuery("");
            }}
          />
        }
      >
        <Searchbar
          placeholder={translate("nav.searchChatsPlaceholder")}
          placeholderTextColor={colors.secondary}
          value={searchQuery}
          onChangeText={setSearchQuery}
        />

        <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
          {searchQuery.trim() !== "" ? (
            searchedSessions.length > 0 ? (
              searchedSessions.map((session) => (
                <TouchableOpacity
                  key={session.id}
                  className="bg-base-200 p-3 rounded-xl mb-2 border border-base-300"
                  onPress={() => {
                    switchSession(session.id);
                    setIsSearchModalVisible(false);
                    setSearchQuery("");
                    props.navigation.navigate("index");
                  }}
                >
                  <Txt
                    weight="bold"
                    className="text-base-content mb-1"
                    numberOfLines={1}
                  >
                    {session.title}
                  </Txt>
                  <Txt
                    variant="sm"
                    className="text-secondary"
                    numberOfLines={2}
                  >
                    {session.messages[session.messages.length - 1]?.content ||
                      translate("nav.noMessages")}
                  </Txt>
                </TouchableOpacity>
              ))
            ) : (
              <Txt
                className="text-secondary text-center mt-4"
                t="nav.noMatchingChats"
              >
                No matching chats found.
              </Txt>
            )
          ) : (
            <Txt
              className="text-secondary text-center mt-4"
              t="nav.typeToSearchChats"
            >
              Type to search your chats.
            </Txt>
          )}
        </ScrollView>
      </CustomDrawer>
    </View>
  );
}

const ChatHeaderLeft = () => {
  const { colorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];
  const navigation = useNavigation<any>();

  return (
    <TouchableOpacity
      className="w-10 h-10 rounded-full items-center justify-center bg-base-200 ml-4"
      onPress={() => navigation.toggleDrawer?.()}
    >
      <Ionicons
        name="reorder-two-outline"
        size={24}
        color={colors.baseContent}
      />
    </TouchableOpacity>
  );
};

const ChatHeaderRight = () => {
  const { colorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];
  const { createSession } = useChatStore();
  const { setPromptLibraryVisible } = usePersonalizationStore();
  const { setPromptModalVisible } = usePromptStore();
  const openGoogleSearch = useGoogleSearchStore((s) => s.openSearch);

  return (
    <View className="flex-row items-center bg-base-200 rounded-full px-1.5 py-1 mr-4 gap-1">
      <TouchableOpacity
        className="p-1.5"
        onPress={() => {
          createSession();
          toast.success(translate("nav.newChatToast"));
        }}
      >
        <Ionicons name="create-outline" size={20} color={colors.baseContent} />
      </TouchableOpacity>
      <TouchableOpacity
        className="p-1.5"
        onPress={() => openGoogleSearch()}
        accessibilityLabel={translate("googleSearch.title")}
      >
        <Ionicons name="logo-google" size={20} color={colors.baseContent} />
      </TouchableOpacity>
      <TouchableOpacity
        className="p-1.5"
        onPress={() => setPromptLibraryVisible(true)}
      >
        <Ionicons name="people-outline" size={20} color={colors.baseContent} />
      </TouchableOpacity>
      <TouchableOpacity
        className="p-1.5"
        onPress={() => setPromptModalVisible(true)}
      >
        <Ionicons name="library-outline" size={20} color={colors.baseContent} />
      </TouchableOpacity>
    </View>
  );
};

const DrawerLayout = () => {
  const { colorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];
  useLanguageStore((s) => s.language);
  const {
    isOpen: isGoogleSearchOpen,
    initialQuery: googleInitialQuery,
    autoSearchInitialQuery: googleAutoSearch,
    suggestedQueries: googleSuggestedQueries,
    closeSearch: closeGoogleSearch,
  } = useGoogleSearchStore();

  return (
    <View style={{ flex: 1 }}>
      <Drawer
        drawerContent={CustomDrawerContent}
        screenOptions={{
          headerShown: true,
          sceneStyle: { backgroundColor: colors.base100 },
          headerStyle: {
            backgroundColor: colors.base100,
            shadowColor: "transparent",
            elevation: 0,
          },
          headerTintColor: colors.baseContent,
          headerTitleStyle: {
            fontWeight: "800",
            fontSize: 18,
            color: colors.baseContent,
          },
          headerLeft: DrawerToggleButton,
          drawerActiveBackgroundColor: colors.base200,
          drawerActiveTintColor: colors.primary,
          drawerInactiveTintColor: colors.baseContent,
        }}
      >
        <Drawer.Screen
          name="index"
          options={{
            title: translate("nav.chat"),
            headerTitle: "",
            headerLeft: () => <ChatHeaderLeft />,
            headerRight: () => <ChatHeaderRight />,
          }}
        />
        <Drawer.Screen
          name="models"
          options={{
            title: translate("nav.models"),
            headerTitle: () => (
              <Txt variant="lg" weight="black" t="nav.models">
                AI Models
              </Txt>
            ),
          }}
        />
        <Drawer.Screen
          name="documents"
          options={{
            title: translate("nav.documents"),
            headerTitle: () => (
              <Txt variant="lg" weight="black" t="nav.documents">
                Knowledge Base
              </Txt>
            ),
          }}
        />
        <Drawer.Screen
          name="prompts"
          options={{
            title: translate("nav.prompts"),
            headerTitle: () => (
              <Txt variant="lg" weight="black" t="nav.prompts">
                Prompt Library
              </Txt>
            ),
          }}
        />
        <Drawer.Screen
          name="personalization"
          options={{
            title: translate("nav.personalization"),
            headerTitle: () => (
              <Txt variant="lg" weight="black" t="nav.personalization">
                Personalization
              </Txt>
            ),
          }}
        />
        <Drawer.Screen
          name="profile"
          options={{
            title: translate("nav.profile"),
            headerTitle: () => (
              <Txt variant="lg" weight="black" t="nav.profile">
                Profile
              </Txt>
            ),
            drawerItemStyle: { display: "none" },
          }}
        />
      </Drawer>

      {isGoogleSearchOpen ? (
        <GoogleSearchModal
          isOpen={isGoogleSearchOpen}
          onClose={closeGoogleSearch}
          initialQuery={googleInitialQuery}
          autoSearchInitialQuery={googleAutoSearch}
          suggestedQueries={googleSuggestedQueries}
        />
      ) : null}
    </View>
  );
};

export default DrawerLayout;
