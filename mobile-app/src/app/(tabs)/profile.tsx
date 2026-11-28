import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { Text } from "@/components/text";
import { StudyScreen } from "@/components/study-ui";
import { useAuth } from "@/providers/auth-provider";
import { useState } from "react";

export default function Profile() {
  const { user, signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  async function leave() {
    setBusy(true);
    setError(undefined);
    try {
      await signOut();
      router.replace("../auth");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not sign out.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <StudyScreen title="Profile">
      <View className="items-center gap-4 py-8">
        <View className="w-24 h-24 rounded-full bg-[#F2EDFF] items-center justify-center">
          <Ionicons name="person-outline" size={42} color="#7848FF" />
        </View>
        <Text className="text-2xl font-bold">
          {user?.email ?? "Caela student"}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={leave}
        disabled={busy}
        className="rounded-full border border-zinc-200 items-center py-4"
      >
        <Text className="font-semibold">
          {busy ? "Please wait…" : user ? "Sign out" : "Sign in"}
        </Text>
      </Pressable>
      {error ? (
        <Text accessibilityRole="alert" className="text-red-700">
          {error}
        </Text>
      ) : null}
    </StudyScreen>
  );
}
