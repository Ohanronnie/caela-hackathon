import Ionicons from "@expo/vector-icons/Ionicons";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "@/components/text";
import { useCourses } from "@/providers/courses-provider";

export function LectureCourseModal({
  visible,
  onClose,
  onSelect,
  onCreate,
}: {
  visible: boolean;
  onClose: () => void;
  onSelect: (courseId: string) => void;
  onCreate: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { courses, loading, error, reload } = useCourses();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View
        style={{
          flex: 1,
          justifyContent: "flex-end",
          paddingTop: insets.top + 16,
          backgroundColor: "rgba(9,13,25,0.5)",
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close course selection"
          onPress={onClose}
          style={{ position: "absolute", inset: 0 }}
        />
        <View
          accessibilityViewIsModal
          className="rounded-t-[32px] bg-white px-6 pt-3"
          style={{
            maxHeight: "85%",
            paddingBottom: Math.max(insets.bottom, 16),
          }}
        >
          <View
            accessible={false}
            className="h-1 w-10 self-center rounded-full bg-zinc-300 mb-5"
          />
          <Text
            accessibilityRole="header"
            className="text-2xl font-bold text-zinc-950 mb-5"
          >
            Select course
          </Text>
          <ScrollView bounces={false} style={{ flexGrow: 0 }}>
            {courses.map((course) => (
              <Pressable
                key={course.id}
                accessibilityRole="button"
                accessibilityLabel={`${course.code}, ${course.name}`}
                onPress={() => onSelect(course.id)}
                className="flex-row items-center gap-3 py-4 border-b border-zinc-100 active:opacity-60"
              >
                <View className="h-11 w-11 rounded-2xl bg-[#F2EDFF] items-center justify-center">
                  <Ionicons name="book-outline" size={22} color="#7848FF" />
                </View>
                <View className="flex-1 gap-1">
                  <Text className="font-semibold text-zinc-950">
                    {course.name}
                  </Text>
                  <Text className="text-sm text-zinc-500">{course.code}</Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color="#7848FF" />
              </Pressable>
            ))}
            {loading ? (
              <ActivityIndicator color="#7848FF" className="py-6" />
            ) : error ? (
              <View className="gap-2 py-4">
                <Text accessibilityRole="alert" className="text-red-700">
                  {error}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={reload}
                  className="min-h-11 justify-center"
                >
                  <Text className="text-primary font-semibold">Retry</Text>
                </Pressable>
              </View>
            ) : !courses.length ? (
              <Text className="py-5 text-zinc-500">No courses yet</Text>
            ) : null}
          </ScrollView>
          <Pressable
            accessibilityRole="button"
            onPress={onCreate}
            className="min-h-14 rounded-full bg-primary items-center justify-center mt-5"
          >
            <Text className="text-white font-semibold">Add course</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={onClose}
            className="min-h-11 items-center justify-center mt-2"
          >
            <Text className="text-zinc-600 font-semibold">Cancel</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
