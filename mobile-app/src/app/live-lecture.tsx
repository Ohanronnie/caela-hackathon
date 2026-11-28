import Ionicons from "@expo/vector-icons/Ionicons";
import {
  router,
  Stack,
  useLocalSearchParams,
  usePreventRemove,
} from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Share,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { Text } from "@/components/text";
import { ChatMarkdown } from "@/components/chat-markdown";
import { LectureAudioPlayer } from "@/components/lecture-audio-player";
import { useLectureRecorder } from "@/hooks/use-lecture-recorder";
import { savedLectures, type LectureSummary } from "@/lib/lecture-stream";
import { useCourses } from "@/providers/courses-provider";

const sections = ["Transcript", "Notes"] as const;
type Section = (typeof sections)[number];

export default function LiveLecture() {
  const insets = useSafeAreaInsets();
  const [section, setSection] = useState<Section>("Transcript");
  const [audioPart, setAudioPart] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const recording = useLectureRecorder();
  const { recorder, status, transcript, interim, notes, error, processing } =
    recording;
  const [recent, setRecent] = useState<LectureSummary[]>([]);
  const { courses } = useCourses();
  const { courseId: selectedCourseId, lectureId: selectedLectureId } =
    useLocalSearchParams<{
      courseId?: string;
      lectureId?: string;
    }>();
  const running = status === "recording";
  const finished = status === "finished";
  const started = !!recording.lectureId;
  const busy = status === "connecting" || status === "finishing";
  const seconds = Math.floor(recording.durationMs / 1000);
  const pulse = useSharedValue(0);
  const reducedMotion = useReducedMotion();
  const pulsing = !started || running;

  useEffect(() => {
    pulse.set(0);
    if (pulsing && !reducedMotion) {
      pulse.set(
        withRepeat(
          withTiming(1, {
            duration: running ? 1600 : 2800,
            easing: Easing.linear,
          }),
          -1,
          false,
        ),
      );
    }
    return () => cancelAnimation(pulse);
  }, [pulse, pulsing, running, reducedMotion]);

  const outerRing = useAnimatedStyle(() => {
    const progress = pulse.get();
    return {
      transform: [{ scale: 0.78 + progress * 0.48 }],
      opacity: pulsing && !reducedMotion ? (1 - progress) * 0.85 : 0.4,
    };
  });
  const innerRing = useAnimatedStyle(() => {
    const progress = (pulse.get() + 0.5) % 1;
    return {
      transform: [{ scale: 0.78 + progress * 0.48 }],
      opacity: pulsing && !reducedMotion ? (1 - progress) * 0.85 : 0.4,
    };
  });

  useEffect(() => {
    let mounted = true;
    if (selectedLectureId) {
      void recorder.load(selectedLectureId);
      return () => {
        mounted = false;
      };
    }
    savedLectures()
      .then((lectures) => {
        if (!mounted) return;
        setRecent(
          lectures
            .filter((lecture) => lecture.course?.id === selectedCourseId)
            .slice(0, 5),
        );
        const unfinished = lectures.find(
          (lecture) =>
            !lecture.endedAt &&
            (!selectedCourseId || lecture.course?.id === selectedCourseId),
        );
        if (unfinished) {
          void recorder.load(unfinished.id).then(() => {
            if (mounted && recorder.state.status === "paused")
              void recorder.start();
          });
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [recorder, selectedCourseId, selectedLectureId]);

  usePreventRemove(!leaving && (running || busy), ({ repeat }) => {
    Alert.alert(
      "Leave this lecture?",
      "Your saved transcript will remain available.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Save and leave",
          onPress: () => {
            void recorder.pause().then(() => {
              setLeaving(true);
              repeat();
            });
          },
        },
      ],
    );
  });

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)");
  }

  const time = `${Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;

  return (
    <View style={{ flex: 1, backgroundColor: "#090D19" }}>
      <Stack.Screen
        options={{
          statusBarStyle: "light",
          gestureEnabled: true,
          headerBackButtonMenuEnabled: false,
        }}
      />
      <View className="flex-1">
        <View style={{ paddingTop: insets.top + 12 }} className="px-6 pb-7">
          <View className="flex-row items-center justify-between">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back to home"
              onPress={goBack}
              className="h-11 w-11 rounded-full border border-[#FFFFFF20] items-center justify-center"
            >
              <Ionicons name="chevron-back" size={22} color="white" />
            </Pressable>
            <View className="flex-row items-center gap-2 bg-[#FFFFFF0D] rounded-full px-3 py-2">
              <View
                className={`h-1.5 w-1.5 rounded-full ${running ? "bg-[#BAA0FF]" : "bg-zinc-400"}`}
              />
              <Text className="text-[#D7CBEF] text-xs font-semibold">
                {finished
                  ? "Lecture saved"
                  : status === "connecting"
                    ? "Connecting…"
                    : status === "finishing"
                      ? "Finishing…"
                      : recording.reconnecting
                        ? "Reconnecting…"
                        : running
                          ? "Recording"
                          : started
                            ? "Paused"
                            : "Ready to record"}
              </Text>
            </View>
            <View className="w-11" />
          </View>
          <View className="items-center mt-7">
            <Text
              numberOfLines={2}
              className="text-white text-[24px] font-semibold text-center"
            >
              {courses.find(
                (course) =>
                  course.id === (recording.courseId ?? selectedCourseId),
              )?.name ?? "New lecture"}
            </Text>
          </View>
          <View
            className="h-44 items-center justify-center mt-4"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Animated.View
              style={[
                {
                  position: "absolute",
                  width: 170,
                  height: 170,
                  borderRadius: 85,
                  borderWidth: 1,
                  borderColor: "#A98AFF",
                },
                outerRing,
              ]}
            />
            <Animated.View
              style={[
                {
                  position: "absolute",
                  width: 138,
                  height: 138,
                  borderRadius: 69,
                  borderWidth: 1,
                  borderColor: "#BFA8FF",
                },
                innerRing,
              ]}
            />
            <View
              style={{
                position: "absolute",
                width: "100%",
                height: 1,
                backgroundColor: "#7848FF30",
              }}
            />
            <View
              style={{
                width: 104,
                height: 104,
                borderRadius: 52,
                backgroundColor: "#7848FF",
                alignItems: "center",
                justifyContent: "center",
                shadowColor: "#7848FF",
                shadowOpacity: 0.55,
                shadowRadius: 28,
                shadowOffset: { width: 0, height: 0 },
              }}
            >
              <Ionicons name="mic-outline" size={46} color="white" />
            </View>
          </View>
          <Text
            style={{ fontVariant: ["tabular-nums"] }}
            className="text-white text-[32px] font-semibold text-center mt-2"
          >
            {time}
          </Text>
        </View>

        <View
          className="flex-1 rounded-t-[36px] bg-[#F5F6FB] px-6 pt-4"
          style={{ minHeight: 0, paddingBottom: Math.max(insets.bottom, 16) }}
        >
          <View
            className="flex-row bg-[#EAE7F1] p-1 rounded-full"
            accessibilityRole="tablist"
          >
            {sections.map((item) => (
              <Pressable
                key={item}
                accessibilityRole="tab"
                accessibilityState={{ selected: section === item }}
                onPress={() => setSection(item)}
                className={`flex-1 min-h-11 rounded-full items-center justify-center ${section === item ? "bg-white" : ""}`}
              >
                <Text
                  className={`text-sm font-semibold ${section === item ? "text-primary" : "text-zinc-500"}`}
                >
                  {item}
                </Text>
              </Pressable>
            ))}
          </View>

          <ScrollView
            key={section}
            style={{ flex: 1 }}
            contentContainerStyle={{ flexGrow: 1, paddingVertical: 16 }}
            bounces={false}
            overScrollMode="never"
          >
            {!running && !busy && recording.recordings.length ? (
              <View>
                {recording.recordings.length > 1 ? (
                  <View className="flex-row flex-wrap gap-2 mb-3">
                    {recording.recordings.map((path, index) => (
                      <Pressable
                        key={path}
                        accessibilityRole="button"
                        accessibilityState={{ selected: audioPart === index }}
                        onPress={() => setAudioPart(index)}
                        className={`min-h-11 px-3 rounded-full items-center justify-center ${audioPart === index ? "bg-primary" : "bg-[#EBE4FF]"}`}
                      >
                        <Text
                          className={
                            audioPart === index
                              ? "text-white font-semibold"
                              : "text-primary font-semibold"
                          }
                        >
                          Part {index + 1}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
                <LectureAudioPlayer
                  key={
                    recording.recordings[audioPart] ?? recording.recordings[0]
                  }
                  uri={
                    recording.recordings[audioPart] ?? recording.recordings[0]!
                  }
                  label={
                    recording.recordings.length > 1
                      ? `Lecture audio · Part ${audioPart + 1}`
                      : "Lecture audio"
                  }
                />
              </View>
            ) : null}
            {error ? (
              <Text accessibilityRole="alert" className="text-red-700 mb-3">
                {error}
              </Text>
            ) : null}
            {processing && section !== "Transcript" ? (
              <View className="flex-row items-center gap-2 mb-4">
                <ActivityIndicator size="small" color="#7848FF" />
                <Text className="text-primary text-sm">
                  Updating {section.toLowerCase()}…
                </Text>
              </View>
            ) : null}
            {section === "Transcript" && (transcript || interim) ? (
              <View className="gap-2">
                {transcript ? (
                  <Text
                    selectable
                    className="text-[17px] leading-6 text-zinc-800"
                  >
                    {transcript}
                  </Text>
                ) : null}
                {interim ? (
                  <Text className="text-[17px] leading-6 text-zinc-500">
                    {interim}
                  </Text>
                ) : null}
              </View>
            ) : section === "Notes" && notes ? (
              <ChatMarkdown>{notes}</ChatMarkdown>
            ) : (
              <View className="items-center justify-center flex-1 gap-4 py-6">
                <View className="w-12 h-12 bg-[#EBE4FF] rounded-2xl items-center justify-center">
                  <Ionicons
                    name={
                      section === "Notes"
                        ? "document-text-outline"
                        : "reader-outline"
                    }
                    size={25}
                    color="#7848FF"
                  />
                </View>
                <Text className="text-[#635875] text-center font-semibold">
                  {section === "Transcript"
                    ? finished && !transcript
                      ? "No speech detected in this recording"
                      : running
                        ? "Listening…"
                        : "Your lecture, word for word"
                    : finished
                      ? "No study notes generated"
                      : "Notes appear as you speak"}
                </Text>
              </View>
            )}
            {!started && recent.length ? (
              <View className="gap-2 mb-6">
                <Text className="font-semibold text-zinc-800 mb-1">
                  Saved lectures
                </Text>
                {recent.map((lecture) => (
                  <Pressable
                    key={lecture.id}
                    accessibilityRole="button"
                    disabled={busy}
                    onPress={() => {
                      void recorder.load(lecture.id);
                    }}
                    className="flex-row items-center justify-between py-3 border-b border-[#EAE5F2]"
                  >
                    <Text className="text-zinc-700">
                      {lecture.course ? `${lecture.course.code} · ` : ""}
                      {new Date(lecture.createdAt).toLocaleString(undefined, {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </Text>
                    <Text className="text-primary font-semibold">
                      {lecture.endedAt ? "Open" : "Resume"}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}

            {finished && transcript ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  void Share.share({
                    message: [transcript, notes && `Study notes\n${notes}`]
                      .filter(Boolean)
                      .join("\n\n"),
                  }).catch(() => {});
                }}
                className="min-h-11 items-center justify-center mb-3"
              >
                <Text className="text-primary font-semibold">
                  Share lecture
                </Text>
              </Pressable>
            ) : null}

            {!running && !busy
              ? recording.recordings.map((path, index) => (
                  <Pressable
                    key={path}
                    accessibilityRole="button"
                    className="min-h-11 items-center justify-center mb-2"
                    onPress={() => {
                      void import("expo-sharing")
                        .then(async (sharing) => {
                          if (!(await sharing.isAvailableAsync()))
                            throw new Error(
                              "Audio sharing is unavailable on this device.",
                            );
                          await sharing.shareAsync(
                            path.startsWith("file://")
                              ? path
                              : `file://${path}`,
                            {
                              mimeType: path.endsWith(".wav")
                                ? "audio/wav"
                                : "audio/mp4",
                              UTI: path.endsWith(".wav")
                                ? "com.microsoft.waveform-audio"
                                : "public.mpeg-4-audio",
                            },
                          );
                        })
                        .catch((cause: unknown) =>
                          Alert.alert(
                            "Could not share recording",
                            cause instanceof Error
                              ? cause.message
                              : "Please try again.",
                          ),
                        );
                    }}
                  >
                    <Text className="text-primary font-semibold">
                      {recording.recordings.length === 1
                        ? "Share audio recording"
                        : `Share audio recording ${index + 1}`}
                    </Text>
                  </Pressable>
                ))
              : null}
          </ScrollView>

          <View className="flex-row items-center gap-3 pt-3">
            {started && !finished ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="End lecture"
                disabled={busy}
                onPress={() => {
                  void recorder.stop();
                }}
                className="w-14 h-14 rounded-full border border-[#DED7EA] items-center justify-center"
              >
                <Ionicons name="stop" size={20} color="#655573" />
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              disabled={busy || (!started && !selectedCourseId)}
              onPress={() => {
                if (finished) {
                  router.back();
                  return;
                }
                if (running) void recorder.pause();
                else void recorder.start(selectedCourseId);
              }}
              className={`flex-1 bg-primary rounded-full min-h-14 flex-row items-center justify-center gap-2 px-5 py-4 ${busy || (!started && !selectedCourseId) ? "opacity-50" : "active:opacity-80"}`}
            >
              {busy ? (
                <ActivityIndicator color="white" />
              ) : (
                <Ionicons
                  name={
                    finished
                      ? "checkmark"
                      : running
                        ? "pause"
                        : started
                          ? "play"
                          : "mic-outline"
                  }
                  size={21}
                  color="white"
                />
              )}
              <Text className="font-semibold text-white text-base">
                {finished
                  ? "Done"
                  : status === "connecting"
                    ? "Connecting…"
                    : status === "finishing"
                      ? "Saving lecture…"
                      : running
                        ? "Pause"
                        : started
                          ? "Resume recording"
                          : "Start recording"}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}
