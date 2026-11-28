import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { Text } from "@/components/text";
import { StudyRow, StudyScreen } from "@/components/study-ui";
import { useCourses } from "@/providers/courses-provider";
import { useAuth } from "@/providers/auth-provider";
import { useState } from "react";
import { CreateCourseModal } from "@/components/create-course-modal";

export default function Home() {
  const { courses, loading, error, reload } = useCourses();
  const { user } = useAuth();
  const [creatingCourse, setCreatingCourse] = useState(false);
  return (
    <>
      <StudyScreen
        title="caela"
        action={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open profile"
            onPress={() => router.navigate("./profile")}
            className="w-12 h-12 items-center justify-center rounded-full border border-zinc-200"
          >
            <Ionicons name="person-outline" size={22} color="#252522" />
          </Pressable>
        }
      >
        <Pressable
          accessibilityRole="button"
          onPress={() => router.navigate("./create")}
          className="bg-[#F2EDFF] rounded-[28px] px-6 pt-6 pb-7 active:opacity-80"
        >
          <View className="h-32 items-center justify-center mb-4">
            <View
              style={{
                position: "absolute",
                width: 94,
                height: 100,
                backgroundColor: "#D5C6FF",
                borderRadius: 13,
                transform: [{ rotate: "-13deg" }],
                marginLeft: -20,
              }}
            />
            <View
              style={{
                width: 96,
                height: 108,
                backgroundColor: "white",
                borderRadius: 13,
                transform: [{ rotate: "8deg" }],
                padding: 14,
                gap: 8,
                marginLeft: 14,
              }}
            >
              <View className="h-1 w-14 bg-zinc-200 rounded-full" />
              <View className="h-1 w-10 bg-zinc-200 rounded-full" />
              <Text
                style={{
                  color: "#7848FF",
                  fontSize: 25,
                  fontFamily: "Georgia",
                  marginVertical: 3,
                }}
              >
                a² + b²
              </Text>
              <View className="h-1 w-14 bg-zinc-200 rounded-full" />
            </View>
            <View style={{ position: "absolute", left: "23%", top: 37 }}>
              <Ionicons name="add" size={23} color="#7848FF" />
            </View>
            <View style={{ position: "absolute", right: "20%", bottom: 14 }}>
              <Ionicons name="add" size={23} color="#7848FF" />
            </View>
          </View>
          <Text className="text-[25px] leading-9 font-bold text-[#252522]">
            What would you like to understand today?
          </Text>
        </Pressable>
        <View className="gap-4">
          <View className="flex-row items-center justify-between">
            <Text className="text-[21px] font-bold text-[#252522]">
              Your lectures
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.navigate("./library")}
              className="min-h-11 justify-center"
            >
              <Text className="text-sm text-primary font-semibold">
                Open library
              </Text>
            </Pressable>
          </View>
          <View className="items-center p-6 gap-4">
            <View className="w-12 h-12 rounded-2xl bg-[#F2EDFF] items-center justify-center">
              <Ionicons name="headset-outline" size={25} color="#7848FF" />
            </View>
            <Text className="text-base font-semibold text-[#514368]">
              Ready for your first lecture?
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("../live-lecture")}
              className="min-h-11 px-5 rounded-full bg-[#F2EDFF] flex-row items-center justify-center gap-2"
            >
              <Ionicons name="add" size={18} color="#7848FF" />
              <Text className="text-primary font-semibold text-sm">
                New lecture
              </Text>
            </Pressable>
          </View>
        </View>
        <View>
          <View className="flex-row items-center justify-between mb-2">
            <Text className="text-[21px] font-bold text-[#252522]">
              Your courses
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                user ? setCreatingCourse(true) : router.push("../auth")
              }
              className="min-h-11 justify-center"
            >
              <Text className="text-sm font-semibold">Add course</Text>
            </Pressable>
          </View>
          {courses.map((course) => (
            <StudyRow
              key={course.id}
              title={course.name}
              source={course.code}
              book
              onPress={() =>
                router.navigate({
                  pathname: "./library",
                  params: { course: course.id },
                })
              }
            />
          ))}
          {loading ? (
            <Text className="py-5 text-zinc-500">Loading courses…</Text>
          ) : error ? (
            <View className="gap-2 py-5">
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
          ) : courses.length === 0 ? (
            <Text className="py-5 text-zinc-500">No courses yet</Text>
          ) : null}
        </View>
      </StudyScreen>
      <CreateCourseModal
        visible={creatingCourse}
        onClose={() => setCreatingCourse(false)}
      />
    </>
  );
}
