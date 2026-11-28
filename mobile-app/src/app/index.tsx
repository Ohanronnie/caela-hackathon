import {
  Image,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
} from "react-native";
import { Text } from "@/components/text";
import { Redirect, router } from "expo-router";
import { useAuth } from "@/providers/auth-provider";
import { SafeAreaView } from "react-native-safe-area-context";
const OnboardingImage = require("@/assets/images/onboarding-transparent.png");
export default function Index() {
  const { user, ready } = useAuth();
  const { width } = useWindowDimensions();
  const imageWidth = Math.min(width - 32, 400);
  if (!ready) return null;
  if (user) return <Redirect href="/(tabs)" />;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#F5F6FB" }}>
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: "center",
          paddingVertical: 24,
          gap: 32,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View className="items-center px-6">
          <Text className="text-center font-semibold text-4xl">
            Meet Caela, your {"\n"} study companion
          </Text>
          <Text className="text-xl leading-7 text-zinc-600 text-center mt-5 max-w-sm">
            Record your lectures and follow the transcript as you go. Caela
            turns spoken math into readable equations, so you can focus on the
            lesson.
          </Text>
        </View>
        <View className="items-center">
          <Image
            source={OnboardingImage}
            style={{
              width: imageWidth,
              height: (imageWidth * 1163) / 1352,
              borderRadius: 24,
            }}
            resizeMode="contain"
          />
        </View>

        <Text className="text-xl leading-7 text-zinc-600 text-center mt-5 mx-8">
          After class, review a structured explanation built from your lecture
          transcript.
        </Text>
        <Pressable
          onPress={() => router.push("./microphone-access")}
          accessibilityRole="button"
          className="bg-primary mt-4 rounded-full min-h-14 items-center justify-center mx-8 px-6 py-4 active:opacity-80"
        >
          <Text className="text-white text-base font-semibold text-center">
            Get started
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
