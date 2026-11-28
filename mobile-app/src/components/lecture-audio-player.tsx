import Ionicons from "@expo/vector-icons/Ionicons";
import {
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
} from "expo-audio";
import { useEffect, useState } from "react";
import { AppState, Pressable, View } from "react-native";
import { Text } from "./text";

function time(seconds: number) {
  return `${Math.floor(seconds / 60)}:${Math.floor(seconds % 60)
    .toString()
    .padStart(2, "0")}`;
}

export function LectureAudioPlayer({
  uri,
  label,
}: {
  uri: string;
  label: string;
}) {
  const player = useAudioPlayer(uri);
  const status = useAudioPlayerStatus(player);
  const [error, setError] = useState<string>();
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") player.pause();
    });
    return () => subscription.remove();
  }, [player]);
  async function toggle() {
    try {
      setError(undefined);
      if (status.playing) {
        player.pause();
        return;
      }
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
        shouldPlayInBackground: false,
      });
      if (
        status.didJustFinish ||
        (status.duration > 0 && status.currentTime >= status.duration)
      )
        await player.seekTo(0);
      player.play();
    } catch {
      setError("Could not play recording.");
    }
  }
  return (
    <View className="rounded-2xl bg-[#EBE4FF] px-4 py-3 mb-3 gap-2">
      <View className="flex-row items-center gap-3">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${status.playing ? "Pause" : "Play"} ${label}`}
          onPress={() => {
            void toggle();
          }}
          className="h-11 w-11 rounded-full bg-primary items-center justify-center"
        >
          <Ionicons
            name={status.playing ? "pause" : "play"}
            size={20}
            color="white"
          />
        </Pressable>
        <View className="flex-1 gap-1">
          <Text className="font-semibold text-zinc-800">{label}</Text>
          <Text className="text-xs text-zinc-600">
            {time(status.currentTime)} / {time(status.duration)}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back 15 seconds"
          onPress={() => {
            void player.seekTo(Math.max(0, status.currentTime - 15));
          }}
          className="min-h-11 min-w-11 items-center justify-center"
        >
          <Text className="font-semibold text-primary">−15s</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Forward 15 seconds"
          onPress={() => {
            void player.seekTo(
              Math.min(status.duration, status.currentTime + 15),
            );
          }}
          className="min-h-11 min-w-11 items-center justify-center"
        >
          <Text className="font-semibold text-primary">+15s</Text>
        </Pressable>
      </View>
      {error ? (
        <Text accessibilityRole="alert" className="text-red-700">
          {error}
        </Text>
      ) : null}
    </View>
  );
}
