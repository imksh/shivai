import { Drawer, DrawerItem, DrawerToggleButton } from "expo-router/drawer";
import { useColorScheme } from "nativewind";
import { Colors } from "../../constants/Colors";
import {
  View,
  Image,
  TouchableOpacity,
  Modal,
  TextInput,
  ScrollView,
} from "react-native";
import { useProfileStore } from "../../store/useProfileStore";
import { useChatStore } from "../../store/useChatStore";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation, useRouter, usePathname } from "expo-router";
import { useState, useEffect } from "react";
import { Txt } from "../../components/common/Typography";
import { toast } from "@/utils/toast";
import { aiService } from "../../services/ai.service";
import { documentDirectory } from "expo-file-system/legacy";
import BottomModal from "../../components/ui/BottomModal";
import { useModelStore } from "../../store/useModelStore";
import { usePersonalizationStore } from "../../store/usePersonalizationStore";
import { usePromptStore } from "../../store/usePromptStore";
import { useCodeStore } from "../../store/useCodeStore";


function CustomDrawerContent(props: any) {
  const { colorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];
  const profile = useProfileStore((state) => state?.profile);

  const {
    sessions,
    activeSessionId,
    switchSession,
    deleteSession,
    pinSession,
    renameSession,
    createSession,
  } = useChatStore((state) => state || {});
  const activeModelId = useModelStore((state) => state?.activeModelId);

  useEffect(() => {
    const autoLoadModel = async () => {
      if (activeModelId && !aiService.isLoaded) {
        try {
          console.log("[AutoLoad] Initializing model on startup...");
          const fileUri = `${documentDirectory}${activeModelId}.gguf`;
          useModelStore.getState().setIsModelLoaded(false);
          await aiService.loadModel(fileUri);
          useModelStore.getState().setIsModelLoaded(true);
        } catch (e) {
          console.error("Auto load failed", e);
          useModelStore.getState().setIsModelLoaded(false);
        }
      }
    };
    autoLoadModel();
  }, [activeModelId]);

  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState("");
  const [optionsSession, setOptionsSession] = useState<any>(null);

  const [isSearchModalVisible, setIsSearchModalVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const searchedSessions = searchQuery.trim() === "" ? [] : sessions.filter(
    (s) => s.title.toLowerCase().includes(searchQuery.toLowerCase()) || s.messages.some(m => m.content.toLowerCase().includes(searchQuery.toLowerCase()))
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
                case "index": return "chatbubbles-outline";
                case "models": return "cube-outline";
                case "documents": return "document-text-outline";
                case "prompts": return "library-outline";
                case "personalization": return "options-outline";
                case "profile": return "person-outline";
                case "code": return "code-slash-outline";
                default: return "chatbubble-outline";
              }
            };

            return (
              <DrawerItem
                key={route.key}
                label={({ color }) => (
                  <Txt
                    variant="md"
                    weight={focused ? "bold" : "semibold"}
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
                <Txt variant="sm" weight="semibold" className="text-secondary">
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
                <Txt variant="sm" weight="semibold" className="text-secondary">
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
      <BottomModal
        isOpen={!!optionsSession}
        onClose={() => setOptionsSession(null)}
        heightPercent={0.4}
      >
        <View className="flex-row justify-between items-center mb-6">
          <Txt
            variant="xl"
            weight="bold"
            numberOfLines={1}
            className="flex-1 mr-4"
          >
            {optionsSession?.title}
          </Txt>
          <TouchableOpacity onPress={() => setOptionsSession(null)}>
            <Ionicons name="close" size={24} color={colors.baseContent} />
          </TouchableOpacity>
        </View>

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
          <Txt variant="md" weight="semibold">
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
          <Txt variant="md" weight="semibold">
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
          <Txt variant="md" weight="semibold" className="text-error">
            Delete Chat
          </Txt>
        </TouchableOpacity>
      </BottomModal>

      {/* Rename Modal */}
      <Modal visible={!!renameId} transparent animationType="fade">
        <View className="flex-1 bg-black/50 items-center justify-center px-4">
          <View className="bg-base-100 w-full p-6 rounded-2xl">
            <Txt variant="lg" weight="bold" className="mb-4 text-base-content">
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
                <Txt variant="md" className="text-secondary">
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
                <Txt variant="md" weight="bold" className="text-primary">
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
            toast.success("New Chat started");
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
          >
            Chat
          </Txt>
        </TouchableOpacity>

        {/* Profile Avatar */}
        <TouchableOpacity
          onPress={() => props.navigation.navigate("profile")}
          className="border-2 border-base-300 rounded-full"
        >
          <Image
            source={{
              uri:
                profile.imageUri ||
                "https://res.cloudinary.com/ddwijawuc/image/upload/v1784397422/Screenshot_2026-07-18_at_11.26.53_PM_mubmqa.png",
            }}
            className="w-11 h-11 rounded-full"
          />
        </TouchableOpacity>
      </View>

      <BottomModal
        isOpen={isSearchModalVisible}
        onClose={() => {
          setIsSearchModalVisible(false);
          setSearchQuery("");
        }}
        heightPercent={0.7}
      >
        <View className="flex-row items-center justify-between mb-4">
          <Txt variant="xl" weight="bold">Search Chats</Txt>
          <TouchableOpacity onPress={() => setIsSearchModalVisible(false)}>
            <Ionicons name="close" size={24} color={colors.baseContent} />
          </TouchableOpacity>
        </View>

        <TextInput
          placeholder="Search in recent chats..."
          placeholderTextColor={colors.secondary}
          value={searchQuery}
          onChangeText={setSearchQuery}
          className="bg-base-200 px-4 py-3 rounded-xl mb-4 border border-base-300"
          style={{ color: colors.baseContent }}
          autoFocus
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
                  <Txt weight="bold" className="text-base-content mb-1" numberOfLines={1}>{session.title}</Txt>
                  <Txt variant="sm" className="text-secondary" numberOfLines={2}>
                    {session.messages[session.messages.length - 1]?.content || "No messages"}
                  </Txt>
                </TouchableOpacity>
              ))
            ) : (
              <Txt className="text-secondary text-center mt-4">No matching chats found.</Txt>
            )
          ) : (
            <Txt className="text-secondary text-center mt-4">Type to search your chats.</Txt>
          )}
        </ScrollView>
      </BottomModal>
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

  return (
    <View className="flex-row items-center bg-base-200 rounded-full px-1.5 py-1 mr-4 gap-1">
      <TouchableOpacity
        className="p-1.5"
        onPress={() => {
          createSession();
          toast.success("New Chat started");
        }}
      >
        <Ionicons name="create-outline" size={20} color={colors.baseContent} />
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

const EditorHeaderRight = () => {
  const { colorScheme, toggleColorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];
  const { 
    triggerFormat, 
    activeFileId, 
    setClearConfirmationOpen,
    clearTerminalLogs,
    triggerPreviewRefresh,
    triggerTerminalRun,
  } = useCodeStore();
  const router = useRouter();
  const pathname = usePathname();

  const handleClear = () => {
    if (!activeFileId) return;
    setClearConfirmationOpen(true);
  };

  return (
    <View className="flex-row items-center bg-base-200 rounded-full px-1.5 py-1 mr-4 gap-1">
      {/* Dynamic buttons based on the active tab */}
      
      {pathname === "/code" && (
        <>
          <TouchableOpacity 
            className="p-1.5"
            onPress={() => router.push("/code/preview")}
          >
            <Ionicons name="play-outline" size={20} color={colors.success} />
          </TouchableOpacity>
          <TouchableOpacity 
            className="p-1.5"
            onPress={handleClear}
          >
            <Ionicons name="trash-outline" size={20} color={colors.error} />
          </TouchableOpacity>
          <TouchableOpacity 
            className="p-1.5"
            onPress={() => {
              triggerFormat();
              toast.success("Formatting code...");
            }}
          >
            <Ionicons name="color-wand-outline" size={20} color={colors.baseContent} />
          </TouchableOpacity>
        </>
      )}

      {pathname === "/code/terminal" && (
        <>
          <TouchableOpacity 
            className="p-1.5"
            onPress={triggerTerminalRun}
          >
            <Ionicons name="play-outline" size={20} color={colors.success} />
          </TouchableOpacity>
          <TouchableOpacity 
            className="p-1.5"
            onPress={clearTerminalLogs}
          >
            <Ionicons name="trash-outline" size={20} color={colors.error} />
          </TouchableOpacity>
        </>
      )}

      {pathname === "/code/preview" && (
        <TouchableOpacity 
          className="p-1.5"
          onPress={triggerPreviewRefresh}
        >
          <Ionicons name="refresh-outline" size={20} color={colors.success} />
        </TouchableOpacity>
      )}

      {/* Theme toggle is common across all screens */}
      <TouchableOpacity 
        className="p-1.5"
        onPress={toggleColorScheme}
      >
        <Ionicons name={colorScheme === 'dark' ? "sunny-outline" : "moon-outline"} size={20} color={colors.baseContent} />
      </TouchableOpacity>
    </View>
  );
};

const DrawerLayout = () => {
  const { colorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];

  return (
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
          title: "Chat",
          headerTitle: "",
          headerLeft: () => <ChatHeaderLeft />,
          headerRight: () => <ChatHeaderRight />,
        }}
      />
      <Drawer.Screen
        name="models"
        options={{
          title: "AI Models",
          headerTitle: "AI Models",
        }}
      />
      <Drawer.Screen
        name="documents"
        options={{
          title: "Knowledge Base",
          headerTitle: "Knowledge Base",
        }}
      />
      <Drawer.Screen
        name="prompts"
        options={{
          title: "Prompt Library",
          headerTitle: "Prompt Library",
        }}
      />
      <Drawer.Screen
        name="personalization"
        options={{
          title: "Personalization",
          headerTitle: "Personalization",
        }}
      />
      <Drawer.Screen
        name="profile"
        options={{
          title: "Profile",
          headerTitle: "Profile",
          drawerItemStyle: { display: "none" },
        }}
      />
      <Drawer.Screen
        name="code"
        options={{
          title: "Code IDE",
          headerTitle: "",
          headerLeft: () => <ChatHeaderLeft />,
          headerRight: () => <EditorHeaderRight />,
        }}
      />
    </Drawer>
  );
};

export default DrawerLayout;
