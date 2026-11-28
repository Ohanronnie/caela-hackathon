import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Text } from "@/components/text";
import { StudyScreen } from "@/components/study-ui";
import { CreateCourseModal } from "@/components/create-course-modal";
import { LectureCourseModal } from "@/components/lecture-course-modal";
import { useAuth } from "@/providers/auth-provider";

export default function Create() {
  const { user } = useAuth();
  const [creatingCourse, setCreatingCourse] = useState(false);
  const [selectingLectureCourse, setSelectingLectureCourse] = useState(false);
  return (
    <>
      <StudyScreen title="Add new">
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            user ? setCreatingCourse(true) : router.push("/auth")
          }
          className="rounded-[28px] bg-[#F2EDFF] p-6 gap-8 active:opacity-70"
        >
          <View className="h-16 w-16 rounded-[22px] bg-white items-center justify-center">
            <Ionicons name="book-outline" size={32} color="#7848FF" />
          </View>
          <View className="flex-row items-center gap-4">
            <Text className="flex-1 text-2xl font-bold text-[#252522]">
              Add a new course
            </Text>
            <Ionicons name="arrow-forward" size={24} color="#7848FF" />
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            user ? setSelectingLectureCourse(true) : router.push("/auth")
          }
          className="rounded-[28px] bg-[#EAF5F0] p-6 gap-8 active:opacity-70"
        >
          <View className="h-16 w-16 rounded-[22px] bg-white items-center justify-center">
            <Ionicons name="mic-outline" size={32} color="#28745A" />
          </View>
          <View className="flex-row items-center gap-4">
            <Text className="flex-1 text-2xl font-bold text-[#252522]">
              Add lecture audio
            </Text>
            <Ionicons name="arrow-forward" size={24} color="#28745A" />
          </View>
        </Pressable>
      </StudyScreen>
      <CreateCourseModal
        visible={creatingCourse}
        onClose={() => setCreatingCourse(false)}
      />
      <LectureCourseModal
        visible={selectingLectureCourse}
        onClose={() => setSelectingLectureCourse(false)}
        onSelect={(courseId) => {
          setSelectingLectureCourse(false);
          router.push({ pathname: "/live-lecture", params: { courseId } });
        }}
        onCreate={() => {
          setSelectingLectureCourse(false);
          setCreatingCourse(true);
        }}
      />
    </>
  );
}
