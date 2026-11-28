import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { Text } from "@/components/text";
import { StudyScreen } from "@/components/study-ui";

export default function Create() {
  const [title, setTitle] = useState("");
  return (
    <StudyScreen title="New session">
      <View className="bg-[#F2EDFF] rounded-3xl p-7 items-center">
        <Ionicons name="chatbubbles-outline" size={56} color="#7848FF" />
      </View>
      <View className="gap-3">
        <Text className="font-semibold">Topic</Text>
        <View className="h-14 justify-center rounded-2xl border border-zinc-200 px-4">
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="What are you studying?"
            accessibilityLabel="Study topic"
            className="text-[16px] font-sans p-0"
            returnKeyType="done"
          />
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        disabled={!title.trim()}
        onPress={() => {
          router.navigate({
            pathname: "./chats",
            params: { title: title.trim() },
          });
          setTitle("");
        }}
        className="bg-primary rounded-full items-center py-4 disabled:opacity-40"
      >
        <Text className="text-base font-semibold text-white">Create chat</Text>
      </Pressable>
    </StudyScreen>
  );
}
