import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { Text } from "@/components/text";
import { StudyRow, StudyScreen } from "@/components/study-ui";
import { useCourses } from "@/providers/courses-provider";

export default function Chats() {
  const { courses, loading } = useCourses();
  return (
    <StudyScreen
      title="Chats"
      action={
        <Pressable
          accessibilityRole="button"
          onPress={() => router.navigate("./library")}
          className="min-h-11 justify-center"
        >
          <Text className="font-semibold text-primary">Library</Text>
        </Pressable>
      }
    >
      {loading ? (
        <Text>Loading courses…</Text>
      ) : courses.length ? (
        courses.map((course) => (
          <View key={course.id}>
            <StudyRow
              title={course.name}
              source={course.code}
              book
              onPress={() =>
                router.push({
                  pathname: "/chat",
                  params: { course: course.id },
                })
              }
            />
          </View>
        ))
      ) : (
        <Text className="text-zinc-500">
          Add a course in your library to start a chat.
        </Text>
      )}
    </StudyScreen>
  );
}
