import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useFocusEffect } from "expo-router";
import { Pressable, View } from "react-native";
import { Text } from "@/components/text";
import { StudyRow, StudyScreen } from "@/components/study-ui";
import { useCourses } from "@/providers/courses-provider";
import { useAuth } from "@/providers/auth-provider";
import { useCallback, useState } from "react";
import { CreateCourseModal } from "@/components/create-course-modal";
import { LectureCourseModal } from "@/components/lecture-course-modal";
import { savedLectures, type LectureSummary } from "@/lib/lecture-stream";

function lectureDate(value: string) {
  const date = new Date(value);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const day =
    date.toDateString() === today.toDateString()
      ? "Today"
      : date.toDateString() === yesterday.toDateString()
        ? "Yesterday"
        : date.toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
            ...(date.getFullYear() !== today.getFullYear()
              ? { year: "numeric" as const }
              : {}),
          });
  return `${day} ${date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", hour12: false })}`;
}

export default function Home() {
  const { courses, loading, error, reload } = useCourses();
  const { user } = useAuth();
  const [creatingCourse, setCreatingCourse] = useState(false);
  const [selectingLectureCourse, setSelectingLectureCourse] = useState(false);
  const [lectures, setLectures] = useState<LectureSummary[]>([]);
  const [lecturesLoading, setLecturesLoading] = useState(true);
  const [lecturesError, setLecturesError] = useState<string>();
  const [lectureReload, setLectureReload] = useState(0);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLecturesLoading(true);
      setLecturesError(undefined);
      setLectures([]);
      savedLectures()
        .then((items) => {
          if (active) setLectures(items);
        })
        .catch(() => {
          if (active) setLecturesError("Could not load lectures.");
        })
        .finally(() => {
          if (active) setLecturesLoading(false);
        });
      return () => {
        active = false;
      };
    }, [user?.id, lectureReload]),
  );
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
              onPress={() =>
                user ? setSelectingLectureCourse(true) : router.push("../auth")
              }
              className="min-h-11 justify-center"
            >
              <Text className="text-sm text-primary font-semibold">
                New lecture
              </Text>
            </Pressable>
          </View>
          {lecturesLoading ? (
            <Text className="py-5 text-zinc-500">Loading lectures…</Text>
          ) : lecturesError ? (
            <View className="gap-2 py-5">
              <Text accessibilityRole="alert" className="text-red-700">
                {lecturesError}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => setLectureReload((value) => value + 1)}
                className="min-h-11 justify-center"
              >
                <Text className="text-primary font-semibold">Retry</Text>
              </Pressable>
            </View>
          ) : lectures.length ? (
            <View>
              {lectures.map((lecture) => (
                <Pressable
                  key={lecture.id}
                  accessibilityRole="button"
                  onPress={() =>
                    router.push({
                      pathname: "../live-lecture",
                      params: {
                        lectureId: lecture.id,
                        ...(lecture.course
                          ? { courseId: lecture.course.id }
                          : {}),
                      },
                    })
                  }
                  className="min-h-16 flex-row items-center gap-3 py-4 border-b border-zinc-100 active:opacity-60"
                >
                  <View className="w-11 h-11 rounded-2xl bg-[#F2EDFF] items-center justify-center">
                    <Ionicons
                      name="headset-outline"
                      size={22}
                      color="#7848FF"
                    />
                  </View>
                  <Text className="flex-1 font-semibold text-zinc-800">
                    {lecture.course?.code ?? "Lecture"} ·{" "}
                    {lectureDate(lecture.createdAt)}
                  </Text>
                  <Ionicons name="chevron-forward" size={18} color="#7848FF" />
                </Pressable>
              ))}
            </View>
          ) : (
            <View className="items-center p-6 gap-4">
              <View className="w-12 h-12 rounded-2xl bg-[#F2EDFF] items-center justify-center">
                <Ionicons name="headset-outline" size={25} color="#7848FF" />
              </View>
              <Text className="text-base font-semibold text-[#514368]">
                No lectures recorded yet
              </Text>
            </View>
          )}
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
                  pathname: "/course",
                  params: { id: course.id },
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
      <LectureCourseModal
        visible={selectingLectureCourse}
        onClose={() => setSelectingLectureCourse(false)}
        onSelect={(courseId) => {
          setSelectingLectureCourse(false);
          router.push({ pathname: "../live-lecture", params: { courseId } });
        }}
        onCreate={() => {
          setSelectingLectureCourse(false);
          setCreatingCourse(true);
        }}
      />
    </>
  );
}
