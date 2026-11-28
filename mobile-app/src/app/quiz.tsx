import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Pressable,
  FlatList,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Text } from "@/components/text";
import { ChatMarkdown } from "@/components/chat-markdown";
import { quizRequest, type Quiz, type QuizQuestion } from "@/lib/quizzes";
import { challengeRequest } from "@/lib/challenges";

function answerMarkdown(answer: string) {
  return !/\$|\\\(|\\\[/.test(answer) && /\\[a-zA-Z]+/.test(answer)
    ? `$${answer}$`
    : answer;
}

function Button({
  label,
  onPress,
  disabled = false,
  primary = false,
  selected = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  primary?: boolean;
  selected?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      className={`min-h-12 justify-center rounded-2xl px-4 py-3 ${primary ? "bg-primary" : selected ? "bg-[#F2EDFF]" : "bg-zinc-100"} disabled:opacity-40`}
    >
      <Text
        className={`text-center font-semibold ${primary ? "text-white" : selected ? "text-primary" : "text-ink"}`}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export default function QuizRoute() {
  const { id, challenge } = useLocalSearchParams<{
    id: string;
    challenge?: string;
  }>();
  return <QuizScreen key={id} id={id} challenge={challenge === "true"} />;
}

function QuizScreen({ id, challenge }: { id: string; challenge: boolean }) {
  const [quiz, setQuiz] = useState<Quiz>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [count, setCount] = useState(1);
  const [seconds, setSeconds] = useState(0);
  const [feedback, setFeedback] = useState<"each" | "end">("each");
  const [draft, setDraft] = useState("");
  const [remaining, setRemaining] = useState<number | null>(null);
  const pending = useRef(false);
  const alive = useRef(true);
  const clock = useRef({ server: 0, received: 0 });
  const update = useCallback((value: Quiz) => {
    if (!alive.current) return;
    clock.current = { server: value.serverTime, received: Date.now() };
    setQuiz(value);
    setCount(value.count);
    setSeconds(value.seconds);
    setFeedback(value.feedback);
    setDraft(value.questions[value.index]?.submitted ?? "");
    setRemaining(
      value.deadline === null
        ? null
        : Math.max(0, Math.ceil((value.deadline - value.serverTime) / 1000)),
    );
  }, []);
  const load = useCallback(async () => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      update(await (challenge ? challengeRequest(id) : quizRequest(id)));
    } catch (cause) {
      if (alive.current)
        setError(
          cause instanceof Error ? cause.message : "Could not load quiz.",
        );
    } finally {
      pending.current = false;
      if (alive.current) setBusy(false);
    }
  }, [id, update, challenge]);
  useFocusEffect(
    useCallback(() => {
      alive.current = true;
      void load();
      const subscription = AppState.addEventListener("change", (state) => {
        if (state === "active") void load();
      });
      return () => {
        alive.current = false;
        subscription.remove();
      };
    }, [load]),
  );
  useEffect(() => {
    if (!quiz?.started || quiz.finish || quiz.deadline === null) return;
    const tick = () => {
      if (!alive.current) return;
      const left = Math.max(
        0,
        Math.ceil(
          (quiz.deadline! -
            clock.current.server -
            (Date.now() - clock.current.received)) /
            1000,
        ),
      );
      setRemaining(left);
      if (!left && !pending.current && !error) void load();
    };
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [quiz, load, error]);

  async function act(action: object) {
    if (!quiz || pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      update(
        await (challenge
          ? challengeRequest(id, { ...action, revision: quiz.revision })
          : quizRequest(id, { ...action, revision: quiz.revision })),
      );
    } catch (cause) {
      if (alive.current)
        setError(
          cause instanceof Error ? cause.message : "Could not update quiz.",
        );
    } finally {
      pending.current = false;
      if (alive.current) setBusy(false);
    }
  }
  async function review(index: number) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await quizRequest<{
        courseId: string;
        chatId: string;
        prompt: string;
      }>(id, { index }, "/review");
      if (alive.current)
        router.push({
          pathname: "/chat",
          params: {
            course: result.courseId,
            conversation: result.chatId,
            prompt: result.prompt,
          },
        });
    } catch (cause) {
      if (alive.current)
        setError(
          cause instanceof Error ? cause.message : "Could not open tutor.",
        );
    } finally {
      pending.current = false;
      if (alive.current) setBusy(false);
    }
  }
  function feedbackPanel(question: QuizQuestion, index: number) {
    if (!question.feedback) return null;
    return (
      <View className="gap-3 border-t border-zinc-200 pt-4">
        <Text className="text-lg font-bold">
          {question.submitted === null
            ? "Unanswered"
            : question.feedback.correct
              ? "Correct"
              : "Missed"}
        </Text>
        <View className="gap-2">
          <Text className="font-semibold">Your answer</Text>
          <ChatMarkdown>
            {answerMarkdown(question.submitted ?? "Unanswered")}
          </ChatMarkdown>
        </View>
        <View className="gap-2">
          <Text className="font-semibold">Correct answer</Text>
          <ChatMarkdown>
            {answerMarkdown(question.feedback.answer)}
          </ChatMarkdown>
        </View>
        <ChatMarkdown>{question.feedback.explanation}</ChatMarkdown>
        {question.feedback.pages.length > 0 && (
          <Text className="text-sm text-primary">
            Pages {question.feedback.pages.join(", ")}
          </Text>
        )}
        {!challenge && (
          <Button
            label="Show worked solution"
            disabled={busy}
            onPress={() => void review(index)}
          />
        )}
      </View>
    );
  }
  const question = quiz?.questions[quiz.index];
  const locked = busy || remaining === 0;
  const submitted = question?.submitted != null;
  return (
    <SafeAreaView className="flex-1 bg-white">
      <View className="flex-row items-center gap-3 border-b border-zinc-100 px-5 py-3">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={() => router.back()}
          className="h-11 w-11 items-center justify-center"
        >
          <Ionicons name="chevron-back" size={25} color="#252522" />
        </Pressable>
        <Text className="flex-1 text-lg font-bold" numberOfLines={1}>
          {quiz?.title ?? "Quiz"}
        </Text>
        {busy && <ActivityIndicator color="#7848FF" />}
      </View>
      <FlatList
        style={{ flex: 1 }}
        data={quiz?.score ? quiz.questions : []}
        keyExtractor={(_, index) => String(index)}
        initialNumToRender={2}
        maxToRenderPerBatch={2}
        windowSize={5}
        removeClippedSubviews={false}
        renderItem={({ item, index }) => (
          <View className="gap-4">
            <ChatMarkdown>{`${index + 1}. ${item.prompt}`}</ChatMarkdown>
            {feedbackPanel(item, index)}
          </View>
        )}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 24, gap: 24, paddingBottom: 40 }}
        ListFooterComponent={
          quiz?.score ? (
            <Button
              label={challenge ? "View leaderboard" : "Done"}
              primary
              onPress={() => router.back()}
            />
          ) : undefined
        }
        ListHeaderComponent={
          <View className="gap-6">
            {!!error && (
              <View className="gap-3">
                <Text className="text-red-600">{error}</Text>
                <Button
                  label="Refresh quiz"
                  onPress={() => void load()}
                  disabled={busy}
                />
              </View>
            )}
            {quiz && !quiz.started && !challenge && (
              <>
                <Text className="text-lg font-bold">Questions</Text>
                <View className="flex-row items-center gap-6">
                  <Button
                    label="−"
                    disabled={busy || count <= 1}
                    onPress={() => setCount(count - 1)}
                  />
                  <Text className="text-xl font-bold">{count}</Text>
                  <Button
                    label="+"
                    disabled={busy || count >= quiz.availableQuestions}
                    onPress={() => setCount(count + 1)}
                  />
                </View>
                <Text className="text-lg font-bold">Timer</Text>
                <View className="flex-row flex-wrap gap-2">
                  {[0, 30, 120, 300].map((value) => (
                    <Button
                      key={value}
                      label={
                        value === 0
                          ? "Off"
                          : value < 60
                            ? `${value} sec`
                            : `${value / 60} min`
                      }
                      selected={seconds === value}
                      disabled={busy}
                      onPress={() => setSeconds(value)}
                    />
                  ))}
                </View>
                <Text className="text-lg font-bold">Feedback</Text>
                <View className="flex-row flex-wrap gap-2">
                  <Button
                    label="After each answer"
                    selected={feedback === "each"}
                    disabled={busy}
                    onPress={() => setFeedback("each")}
                  />
                  <Button
                    label="After the quiz"
                    selected={feedback === "end"}
                    disabled={busy}
                    onPress={() => setFeedback("end")}
                  />
                </View>
                <Button
                  label="Start quiz"
                  primary
                  disabled={busy}
                  onPress={() =>
                    void act({ type: "start", count, seconds, feedback })
                  }
                />
              </>
            )}
            {quiz?.score ? (
              <>
                <Text className="text-center text-xl font-bold">
                  {quiz.finish === "expired" ? "Time’s up" : "Quiz results"}
                </Text>
                <Text className="text-center text-5xl font-bold">
                  {quiz.score.correct} / {quiz.count}
                </Text>
                {challenge && quiz.rank ? (
                  <Text className="text-center text-lg font-bold text-primary">
                    Course rank #{quiz.rank}
                  </Text>
                ) : null}
                <Text className="text-center">
                  {quiz.score.missed} missed · {quiz.score.unanswered}{" "}
                  unanswered
                </Text>
              </>
            ) : (
              quiz?.started &&
              question && (
                <>
                  <View className="flex-row justify-between">
                    <Text className="font-bold">
                      Question {quiz.index + 1} of {quiz.count}
                    </Text>
                    {remaining !== null && (
                      <Text
                        accessibilityLabel={`Time remaining ${remaining} seconds`}
                        className="font-bold"
                      >
                        {Math.floor(remaining / 60)
                          .toString()
                          .padStart(2, "0")}
                        :{(remaining % 60).toString().padStart(2, "0")}
                      </Text>
                    )}
                  </View>
                  <ChatMarkdown>{question.prompt}</ChatMarkdown>
                  {question.choices.length ? (
                    <View className="gap-2">
                      {question.choices.map((choice, index) => (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityState={{
                            selected: draft === choice,
                            disabled: submitted || locked,
                          }}
                          key={choice}
                          disabled={submitted || locked}
                          onPress={() => setDraft(choice)}
                          className={`min-h-14 flex-row items-center gap-3 rounded-2xl border p-4 ${draft === choice ? "border-primary bg-[#F2EDFF]" : "border-zinc-200"}`}
                        >
                          <Text className="font-bold">{"ABCD"[index]}</Text>
                          <View className="flex-1" pointerEvents="none">
                            <ChatMarkdown>
                              {answerMarkdown(choice)}
                            </ChatMarkdown>
                          </View>
                        </Pressable>
                      ))}
                    </View>
                  ) : (
                    <View className="h-14 justify-center border-b border-zinc-300">
                      <TextInput
                        accessibilityLabel="Your answer"
                        placeholder="Your answer"
                        value={draft}
                        onChangeText={setDraft}
                        editable={!submitted && !locked}
                        maxLength={500}
                        autoCorrect={false}
                        className="p-0 text-[16px] text-ink"
                      />
                    </View>
                  )}
                  {feedbackPanel(question, quiz.index)}
                </>
              )
            )}
          </View>
        }
      />
      {quiz?.started && !quiz.finish && question && (
        <View className="gap-3 border-t border-zinc-100 px-6 py-4">
          {!submitted && quiz.feedback === "each" && (
            <Button
              label="Submit answer"
              primary
              disabled={locked || !draft.trim()}
              onPress={() =>
                void act({ type: "answer", index: quiz.index, answer: draft })
              }
            />
          )}
          <Button
            label={
              quiz.index + 1 === quiz.count
                ? "Finish quiz"
                : submitted || (quiz.feedback === "end" && draft.trim())
                  ? "Next question"
                  : "Skip question"
            }
            primary={submitted || quiz.feedback === "end"}
            disabled={locked}
            onPress={() =>
              void act({
                type: "advance",
                index: quiz.index,
                ...(quiz.feedback === "end" && !submitted && draft.trim()
                  ? { answer: draft }
                  : {}),
              })
            }
          />
        </View>
      )}
    </SafeAreaView>
  );
}
