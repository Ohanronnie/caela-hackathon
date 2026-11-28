import { AudioModule } from "expo-audio";
import { router, Stack } from "expo-router";
import { useState } from "react";
import {
  Image,
  Linking,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "@/components/text";

const artwork = require("@/assets/images/microphone-onboarding.png");

export default function MicrophoneAccess() {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [pending, setPending] = useState(false);
  const [granted, setGranted] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [error, setError] = useState<string>();

  async function continueWithMicrophone() {
    setPending(true);
    setError(undefined);
    try {
      if (blocked) {
        await Linking.openSettings();
        setBlocked(false);
        return;
      }
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      setGranted(permission.granted);
      if (permission.granted) router.push("./auth");
      setBlocked(!permission.granted && !permission.canAskAgain);
      if (!permission.granted)
        setError("Allow microphone access so Caela can record your lectures.");
    } catch (err) {
      console.log(err);
      setError("Caela couldn’t access your microphone. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: "#090D19" }}>
      <Stack.Screen options={{ statusBarStyle: "light" }} />
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} bounces={false}>
        <View
          style={{
            height: Math.max(300, height * 0.51),
            paddingTop: insets.top,
            alignItems: "center",
          }}
        >
          <Image
            source={artwork}
            resizeMode="contain"
            style={{ width: "100%", height: "100%", maxWidth: 480 }}
          />
        </View>
        <View
          className="items-center gap-6 bg-[#F5F6FB] rounded-t-[40px] px-7 pt-9"
          style={{ flex: 1, paddingBottom: Math.max(insets.bottom, 24) }}
        >
          <Text className="text-[27px] mt-4 leading-9 font-semibold text-center text-zinc-950 max-w-sm">
            Turn your lectures into clear study notes
          </Text>
          <Text className="text-[17px] leading-7 text-zinc-600 text-center mt-5 max-w-sm">
            Caela records lectures and transcribes them as you go, formats
            spoken math as readable equations, and turns each transcript into a
            structured explanation you can review after class. Allow microphone
            access to get started.
          </Text>
          {error ? (
            <Text
              accessibilityRole="alert"
              className="text-center text-red-700 mt-4"
            >
              {error}
            </Text>
          ) : null}

          <Pressable
            accessibilityRole="button"
            disabled={pending || granted}
            onPress={continueWithMicrophone}
            className="bg-primary mt-12 rounded-full min-h-14 w-full max-w-sm items-center justify-center px-6 py-4 active:opacity-80 disabled:opacity-60"
          >
            <Text className="text-white text-lg font-semibold">
              {pending
                ? "Enabling microphone…"
                : granted
                  ? "Ready to record lectures"
                  : blocked
                    ? "Enable microphone in settings"
                    : "Enable microphone"}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}
