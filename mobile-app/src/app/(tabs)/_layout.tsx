import { Tabs } from "expo-router/js-tabs";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { FluidTabBar } from "@/components/fluid-tab-bar";

export default function TabsLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <Tabs
        tabBar={(props) => <FluidTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: "white" },
          animation: "shift",
        }}
      >
        <Tabs.Screen name="index" options={{ title: "Home" }} />
        <Tabs.Screen name="chats" options={{ title: "Chats" }} />
        <Tabs.Screen name="create" options={{ title: "New" }} />
        <Tabs.Screen name="library" options={{ title: "Library" }} />
        <Tabs.Screen name="profile" options={{ title: "Profile" }} />
      </Tabs>
    </GestureHandlerRootView>
  );
}
