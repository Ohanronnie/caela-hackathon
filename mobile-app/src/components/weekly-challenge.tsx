import { useCallback, useRef, useState } from "react";
import { router, useFocusEffect } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { ActivityIndicator, AppState, Pressable, View } from "react-native";
import { Text } from "@/components/text";
import { ApiError, tokenStore } from "@/lib/auth";
import {
  getChallenge,
  joinChallenge,
  type ChallengeSummary,
} from "@/lib/challenges";

export function WeeklyChallenge({ documentId }: { documentId: string }) {
  const [summary, setSummary] = useState<ChallengeSummary>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const active = useRef(false);
  const joiningRef = useRef(false);
  const load = useCallback(async () => {
    try {
      const value = await getChallenge(documentId);
      if (active.current) {
        setSummary(value);
        setError("");
        setUnavailable(false);
      }
    } catch (cause) {
      if (active.current) {
        if (cause instanceof ApiError && cause.status === 404)
          setUnavailable(true);
        else
          setError(
            cause instanceof Error
              ? cause.message
              : "Could not load challenge.",
          );
      }
    } finally {
      if (active.current) setLoading(false);
    }
  }, [documentId]);
  useFocusEffect(
    useCallback(() => {
      active.current = true;
      setJoining(joiningRef.current);
      void load();
      const timer = setInterval(() => {
        if (!joiningRef.current) void load();
      }, 30000);
      const listener = AppState.addEventListener("change", (state) => {
        if (state === "active") void load();
      });
      return () => {
        active.current = false;
        clearInterval(timer);
        listener.remove();
      };
    }, [load]),
  );

  async function join() {
    if (joiningRef.current) return;
    joiningRef.current = true;
    setJoining(true);
    setError("");
    try {
      if (!(await tokenStore.get())) {
        router.push("/auth");
        return;
      }
      const attempt = summary?.attempt ?? (await joinChallenge(documentId));
      if (active.current)
        router.push({
          pathname: "/quiz",
          params: { id: attempt.id, challenge: "true" },
        });
    } catch (cause) {
      if (active.current)
        setError(
          cause instanceof Error ? cause.message : "Could not join challenge.",
        );
    } finally {
      joiningRef.current = false;
      if (active.current) setJoining(false);
    }
  }

  if (unavailable) return null;
  const format = (value: string) =>
    new Date(value).toLocaleDateString("en-GB", {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
  const entries = summary?.leaderboard ?? [];
  const attempt = summary?.attempt;
  return (
    <View className="gap-5">
      <View className="rounded-3xl bg-[#F2EDFF] p-5 gap-5">
        <View className="flex-row items-center justify-between">
          <View className="h-11 w-11 rounded-2xl bg-white items-center justify-center">
            <Ionicons name="trophy-outline" size={24} color="#7848FF" />
          </View>
          {summary ? (
            <Text className="text-sm text-primary font-semibold">
              {summary.participants} joined
            </Text>
          ) : null}
        </View>
        <View className="gap-2">
          <Text className="text-2xl font-bold">Weekly challenge</Text>
          {summary ? (
            <Text className="text-sm text-zinc-600">
              {format(summary.startsAt)} –{" "}
              {format(
                new Date(new Date(summary.endsAt).getTime() - 1).toISOString(),
              )}
            </Text>
          ) : null}
        </View>
        <View className="flex-row justify-between">
          {(
            [
              {
                icon: "help-circle-outline",
                label: `${summary?.count ?? 20} questions`,
              },
              {
                icon: "timer-outline",
                label: `${(summary?.seconds ?? 300) / 60} minutes`,
              },
              { icon: "ticket-outline", label: "1 attempt" },
            ] as const
          ).map(({ icon, label }) => (
            <View key={label} className="gap-2 items-center">
              <Ionicons name={icon} size={21} color="#7848FF" />
              <Text className="text-xs font-semibold">{label}</Text>
            </View>
          ))}
        </View>
        <Text className="text-sm text-zinc-600">Feedback after the quiz</Text>
        {loading ? (
          <ActivityIndicator color="#7848FF" />
        ) : summary ? (
          <Pressable
            accessibilityRole="button"
            disabled={joining || (!summary.canJoin && !attempt)}
            onPress={() => void join()}
            className="min-h-14 rounded-full bg-primary flex-row gap-2 items-center justify-center disabled:opacity-50"
          >
            {joining ? (
              <ActivityIndicator color="white" />
            ) : (
              <>
                <Text className="font-semibold text-white">
                  {attempt?.finished
                    ? "View results"
                    : attempt
                      ? "Continue challenge"
                      : summary.canJoin
                        ? "Join challenge"
                        : "Joining closed"}
                </Text>
                <Ionicons name="arrow-forward" size={19} color="white" />
              </>
            )}
          </Pressable>
        ) : null}
        {joining ? (
          <Text
            accessibilityLiveRegion="polite"
            className="text-sm text-primary"
          >
            Preparing your quiz…
          </Text>
        ) : null}
        {error ? (
          <View className="gap-2">
            <Text accessibilityRole="alert" className="text-red-700">
              {error}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => void load()}
              className="min-h-11 justify-center"
            >
              <Text className="font-semibold text-primary">
                Refresh challenge
              </Text>
            </Pressable>
          </View>
        ) : null}
      </View>
      {summary ? (
        <View className="gap-4">
          <Text className="text-lg font-bold">This week’s leaderboard</Text>
          {entries.length === 0 ? (
            <Text className="text-zinc-500">No scores yet</Text>
          ) : (
            entries.map((entry) => (
              <View
                key={entry.id}
                className={`flex-row items-center gap-3 rounded-2xl p-3 ${entry.name === "You" ? "bg-[#F2EDFF]" : "bg-zinc-50"}`}
              >
                <Text className="w-7 text-center font-bold text-zinc-500">
                  {entry.rank}
                </Text>
                <View className="h-10 w-10 items-center justify-center rounded-full bg-white">
                  <Ionicons name="person-outline" size={20} color="#7848FF" />
                </View>
                <Text className="flex-1 font-semibold">{entry.name}</Text>
                {entry.rank === 1 ? (
                  <Ionicons name="trophy" size={18} color="#B7791F" />
                ) : null}
                <Text className="font-bold">
                  {entry.score}
                  <Text className="text-zinc-500 font-normal">
                    {" "}
                    / {summary.count}
                  </Text>
                </Text>
              </View>
            ))
          )}
          {!entries.some((entry) => entry.id === attempt?.id) ? (
            <View className="flex-row justify-between px-3 py-2">
              <Text className="font-semibold">
                {attempt?.rank ? `#${attempt.rank} · You` : "You"}
              </Text>
              <Text className="text-zinc-500">
                {attempt?.finished
                  ? `${attempt.score} / ${summary.count}`
                  : attempt
                    ? "In progress"
                    : "Not joined"}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
