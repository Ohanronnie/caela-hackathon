import Ionicons from "@expo/vector-icons/Ionicons";
import { router, Stack } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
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

const sections = ["Transcript", "Equations", "Notes"] as const;
type Section = (typeof sections)[number];

export default function LiveLecture() {
  const insets = useSafeAreaInsets();
  const [section, setSection] = useState<Section>("Transcript");
  const [started, setStarted] = useState(false);
  const [running, setRunning] = useState(false);
  const [finished, setFinished] = useState(false);
  const [seconds, setSeconds] = useState(0);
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
    if (!running) return;
    const interval = setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => clearInterval(interval);
  }, [running]);

  const time = `${Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;

  return (
    <View style={{ flex: 1, backgroundColor: "#090D19" }}>
      <Stack.Screen
        options={{ statusBarStyle: "light", gestureEnabled: !running }}
      />
      <ScrollView
        contentContainerStyle={{ flexGrow: 1 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ paddingTop: insets.top + 12 }} className="px-6 pb-7">
          <View className="flex-row items-center justify-between">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back to home"
              onPress={() => router.back()}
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
                  ? "Preview ended"
                  : running
                    ? "Preview running"
                    : started
                      ? "Preview paused"
                      : "Session preview"}
              </Text>
            </View>
            <View className="w-11" />
          </View>
          <View className="items-center mt-7 gap-2">
            <Text className="text-white text-[26px] font-semibold">
              New lecture
            </Text>
            <Text className="text-[#A29AB5] text-sm">
              Live transcript · Equations · Study notes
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
          className="flex-1 rounded-t-[36px] bg-[#F5F6FB] px-6 pt-7"
          style={{ paddingBottom: Math.max(insets.bottom, 24) }}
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

          <View className="min-h-56 py-7">
            {!started ? (
              <View className="items-center justify-center flex-1 gap-4 py-6">
                <View className="w-12 h-12 bg-[#EBE4FF] rounded-2xl items-center justify-center">
                  <Ionicons
                    name={
                      section === "Equations"
                        ? "calculator-outline"
                        : section === "Notes"
                          ? "document-text-outline"
                          : "reader-outline"
                    }
                    size={25}
                    color="#7848FF"
                  />
                </View>
                <Text className="text-[#635875] text-center font-semibold">
                  {section === "Transcript"
                    ? "Your lecture, word for word"
                    : section === "Equations"
                      ? "Spoken math, made readable"
                      : "Clear notes for after class"}
                </Text>
              </View>
            ) : (
              <View className="gap-4">
                <Text className="text-xs font-semibold text-zinc-400">
                  SAMPLE {section.toUpperCase()}
                </Text>
                {section === "Transcript" ? (
                  <>
                    <Text className="text-xs font-semibold text-primary">
                      00:00
                    </Text>
                    <Text className="text-[17px] leading-8 text-zinc-800">
                      For a right triangle, the square of the hypotenuse equals
                      the sum of the squares of the other two sides.
                    </Text>
                  </>
                ) : section === "Equations" ? (
                  <View className="bg-white rounded-2xl p-6 gap-3 border border-[#EAE5F2]">
                    <Text className="text-xs text-zinc-500">
                      Pythagorean theorem
                    </Text>
                    <Text className="text-[28px] font-semibold text-primary text-center">
                      a² + b² = c²
                    </Text>
                  </View>
                ) : (
                  <View className="gap-3">
                    <Text className="text-lg font-bold">
                      The Pythagorean theorem
                    </Text>
                    <Text className="text-base leading-7 text-zinc-600">
                      Use this relationship to find a missing side in a right
                      triangle. Here, c is the hypotenuse, and a and b are the
                      two shorter sides.
                    </Text>
                  </View>
                )}
              </View>
            )}
          </View>

          <View className="flex-row items-center gap-3 mt-auto pt-3">
            {started && !finished ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="End preview"
                onPress={() => {
                  setRunning(false);
                  setFinished(true);
                  setSection("Notes");
                }}
                className="w-14 h-14 rounded-full border border-[#DED7EA] items-center justify-center"
              >
                <Ionicons name="stop" size={20} color="#655573" />
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                if (finished) {
                  router.back();
                  return;
                }
                setStarted(true);
                setRunning(!running);
              }}
              className="flex-1 bg-primary rounded-full min-h-14 flex-row items-center justify-center gap-2 px-5 py-4 active:opacity-80"
            >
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
              <Text className="font-semibold text-white text-base">
                {finished
                  ? "Done"
                  : running
                    ? "Pause"
                    : started
                      ? "Resume preview"
                      : "Start preview"}
              </Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}
