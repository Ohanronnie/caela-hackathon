import { useLocalSearchParams, router } from "expo-router";
import { Pressable, View } from "react-native";
import { Text } from "@/components/text";
import { chats, StudyRow, StudyScreen } from "@/components/study-ui";

export default function Chats() {
  const { title } = useLocalSearchParams<{ title?: string }>();
  return (
    <StudyScreen
      title="Chats"
      action={
        <Pressable
          accessibilityRole="button"
          onPress={() => router.navigate("./create")}
          className="min-h-11 justify-center"
        >
          <Text className="font-semibold text-primary">New chat</Text>
        </Pressable>
      }
    >
      {title ? (
        <View className="bg-[#F2EDFF] p-6 rounded-3xl gap-4">
          <Text className="text-xl font-bold">{title}</Text>
          <Text className="text-zinc-500">No messages yet.</Text>
          <Pressable
            onPress={() => router.setParams({ title: "" })}
            accessibilityRole="button"
          >
            <Text className="font-semibold text-primary">All chats</Text>
          </Pressable>
        </View>
      ) : (
        chats.map((chat) => (
          <StudyRow
            key={chat.title}
            {...chat}
            onPress={() => router.setParams({ title: chat.title })}
          />
        ))
      )}
    </StudyScreen>
  );
}
