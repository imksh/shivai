import {
  Drawer,
  DrawerContentScrollView,
  DrawerItem,
  DrawerToggleButton,
} from "expo-router/drawer";
import { useColorScheme } from "nativewind";
import { Colors } from "../../constants/Colors";
import { View, Image, TouchableOpacity } from "react-native";
import { useProfileStore } from "../../store/useProfileStore";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "expo-router";
import { Txt } from "../../components/common/Typography";
import { toast } from "@/utils/toast";

function CustomDrawerContent(props: any) {
  const { colorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];
  const { profile } = useProfileStore();

  // Example recent chats
  return (
    <View className="flex-1 bg-base-100">
      <DrawerContentScrollView
        {...props}
        contentContainerStyle={{ paddingTop: 0, paddingBottom: 80 }}
      >
        {/* Top Bar with ShivAi Title & Action Icons */}
        <View className="flex-row items-center justify-between px-5 pt-14 pb-4">
          <Txt variant="3xl" weight="black" className="tracking-wide">
            ShivAi
          </Txt>
          <View className="flex-row items-center space-x-2 gap-2">
            <TouchableOpacity className="w-10 h-10 rounded-full bg-base-200 items-center justify-center">
              <Ionicons name="search" size={20} color={colors.baseContent} />
            </TouchableOpacity>
            <TouchableOpacity className="w-10 h-10 rounded-full bg-base-200 items-center justify-center">
              <Ionicons
                name="ellipsis-vertical"
                size={20}
                color={colors.baseContent}
              />
            </TouchableOpacity>
          </View>
        </View>

        {/* Primary Navigation Options */}
        <View className="mt-2">
          {props.state.routes.map((route: any, i: number) => {
            const { options } = props.descriptors[route.key];
            if (options.drawerItemStyle?.display === "none") return null;

            const focused = i === props.state.index;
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
                    name={options.customIcon || "chatbubble-outline"}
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

        {/* Pinned Section */}
        <View className="px-5 mt-6 mb-2">
          <Txt variant="sm" weight="semibold" className="text-secondary">
            Pinned
          </Txt>
        </View>
        <TouchableOpacity
          className="flex-row items-center px-5 py-3"
          onPress={() => props.navigation.navigate("index")}
        >
          <Ionicons
            name="chatbubble-outline"
            size={20}
            color={colors.baseContent}
          />
          <Txt variant="md" weight="medium" className="ml-3">
            General Chat
          </Txt>
        </TouchableOpacity>

        {/* Recents Section */}
        <View className="px-5 mt-5 mb-2">
          <Txt variant="sm" weight="semibold" className="text-secondary">
            Recents
          </Txt>
        </View>

        {/* {sampleRecents.map((item, index) => {
          const isSelected = index === 0;
          return (
            <TouchableOpacity
              key={index}
              className={`px-5 py-3.5 mx-2 rounded-xl ${isSelected ? 'bg-base-200' : ''}`}
              onPress={() => props.navigation.navigate("index")}
            >
              <Txt
                variant="md"
                weight={isSelected ? "semibold" : "normal"}
                numberOfLines={1}
              >
                {item}
              </Txt>
            </TouchableOpacity>
          );
        })} */}
      </DrawerContentScrollView>

      {/* Floating Bottom Section inside Drawer */}
      <View className="absolute bottom-5 left-4 right-4 flex-row items-center justify-between">
        {/* Primary Chat Pill Button */}
        <TouchableOpacity
          className="flex-row items-center bg-primary px-5 py-3 rounded-full shadow-md"
          onPress={() => props.navigation.navigate("index")}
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
      <Ionicons name="reorder-two-outline" size={24} color={colors.baseContent} />
    </TouchableOpacity>
  );
};

const ChatHeaderRight = () => {
  const { colorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];

  return (
    <View className="flex-row items-center bg-base-200 rounded-full px-1.5 py-1 mr-4 gap-1">
      <TouchableOpacity
        className="p-1.5"
        onPress={() => toast.info("Comming Soon")}
      >
        <Ionicons name="create-outline" size={20} color={colors.baseContent} />
      </TouchableOpacity>
      <TouchableOpacity
        className="p-1.5"
        onPress={() => toast.info("Comming Soon")}
      >
        <Ionicons name="ellipsis-vertical" size={20} color={colors.baseContent} />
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
          customIcon: "chatbubbles-outline",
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
          customIcon: "cube-outline",
        }}
      />
      <Drawer.Screen
        name="documents"
        options={{
          title: "Knowledge Base",
          headerTitle: "Knowledge Base",
          customIcon: "document-text-outline",
        }}
      />
      <Drawer.Screen
        name="prompts"
        options={{
          title: "Prompt Library",
          headerTitle: "Prompt Library",
          customIcon: "library-outline",
        }}
      />
      <Drawer.Screen
        name="personalization"
        options={{
          title: "Personalization",
          headerTitle: "Personalization",
          customIcon: "options-outline",
        }}
      />
      <Drawer.Screen
        name="profile"
        options={{
          title: "Profile",
          headerTitle: "Profile",
          customIcon: "person-outline",
        }}
      />
      <Drawer.Screen
        name="dashboard"
        options={{ drawerItemStyle: { display: "none" } }}
      />
    </Drawer>
  );
};

export default DrawerLayout;
