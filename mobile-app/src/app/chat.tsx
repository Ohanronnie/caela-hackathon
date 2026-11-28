import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useLocalSearchParams } from "expo-router";
import {
  memo,
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  TextInput,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Text } from "@/components/text";
import { ChatMarkdown } from "@/components/chat-markdown";
import { PdfPageSelector } from "@/components/pdf-page-selector";
import { useCourses } from "@/providers/courses-provider";
import { tokenStore } from "@/lib/auth";
import {
  chatHistory,
  sendChat,
  createConversation,
  listConversations,
  type ChatMessage,
  type Conversation,
} from "@/lib/chats";

const Message = memo(function Message({ item }: { item: ChatMessage }) {
  return (
    <View
      className={
        item.role === "user"
          ? "my-3 max-w-[90%] self-end rounded-3xl rounded-br-md bg-[#F2EDFF] px-5 py-3"
          : "my-3 w-full"
      }
    >
      {item.pages.length > 0 && (
        <Text className="mb-2 text-sm text-primary">
          Pages {item.pages.join(", ")}
        </Text>
      )}
      <View className="overflow-hidden">
        {item.id === -2 && !item.text ? (
          <Text style={{ fontSize: 16, lineHeight: 26 }}>Thinking…</Text>
        ) : (
          <ChatMarkdown streaming={item.id === -2}>{item.text}</ChatMarkdown>
        )}
      </View>
      {item.quizId && (
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            router.push({ pathname: "/quiz", params: { id: item.quizId! } })
          }
          className="z-10 mt-4 min-h-14 justify-center rounded-2xl bg-primary px-5 py-3"
        >
          <Text className="text-center font-semibold text-white">
            Open quiz
          </Text>
        </Pressable>
      )}
    </View>
  );
});

export default function Chat() {
  const {
    course: id,
    conversation,
    prompt,
  } = useLocalSearchParams<{
    course: string;
    conversation?: string;
    prompt?: string;
  }>();
  return (
    <CourseConversations
      key={`${id}:${conversation ?? ""}`}
      id={id}
      initialChatId={conversation}
      initialPrompt={prompt}
    />
  );
}

function CourseConversations({
  id,
  initialChatId,
  initialPrompt,
}: {
  id: string;
  initialChatId?: string;
  initialPrompt?: string;
}) {
  const [active, setActive] = useState<
    | {
        chatId: string | null;
        key: number;
      }
    | undefined
  >(initialChatId ? { chatId: initialChatId, key: 0 } : undefined);
  const [error, setError] = useState("");
  useEffect(() => {
    if (initialChatId) return;
    let alive = true;
    void listConversations(id).then(
      (result) => {
        if (alive)
          setActive({ chatId: result.conversations[0]?.id ?? null, key: 0 });
      },
      (cause: unknown) => {
        if (alive)
          setError(
            cause instanceof Error
              ? cause.message
              : "Could not load conversations.",
          );
      },
    );
    return () => {
      alive = false;
    };
  }, [id, initialChatId]);
  if (!active)
    return (
      <SafeAreaView
        style={{
          flex: 1,
          backgroundColor: "white",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {error ? (
          <>
            <Text>{error}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => setActive({ chatId: null, key: 0 })}
              className="min-h-11 justify-center"
            >
              <Text className="text-primary">New conversation</Text>
            </Pressable>
          </>
        ) : (
          <ActivityIndicator color="#7848FF" />
        )}
      </SafeAreaView>
    );
  return (
    <CourseChat
      key={active.key}
      id={id}
      initialChatId={active.chatId}
      initialPrompt={active.key === 0 ? initialPrompt : undefined}
      onSelect={(chatId) =>
        setActive((current) => ({ chatId, key: (current?.key ?? 0) + 1 }))
      }
    />
  );
}

function CourseChat({
  id,
  initialChatId,
  onSelect,
  initialPrompt,
}: {
  id: string;
  initialChatId: string | null;
  initialPrompt?: string;
  onSelect: (chatId: string | null) => void;
}) {
  const { courses } = useCourses();
  const course = courses.find((item) => item.id === id);
  const [draft, setDraft] = useState(initialPrompt ?? "");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pending, setPending] = useState<ChatMessage[]>([]);
  const [pages, setPages] = useState<number[]>([]);
  const [selector, setSelector] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [paging, setPaging] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState("");
  const [reading, setReading] = useState<number[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [historyMore, setHistoryMore] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const historyBusy = useRef(false);
  const chatId = useRef(initialChatId);
  const abort = useRef<AbortController | null>(null);
  const list = useRef<FlatList<ChatMessage>>(null);
  const nearBottom = useRef(true);
  const userScrolling = useRef(false);
  const autoFollow = useRef(true);
  const scrollSize = useRef({ content: 0, viewport: 0, offset: 0 });
  const loadingOlder = useRef(false);
  const sendingRef = useRef(false);
  const generation = useRef(0);
  const reviewSent = useRef(false);
  const startReview = useEffectEvent(() => {
    void send(initialPrompt);
  });
  useEffect(() => {
    if (initialPrompt && !loading && !error && !reviewSent.current) {
      reviewSent.current = true;
      startReview();
    }
  }, [initialPrompt, loading, error]);

  function followResponse() {
    const { content, viewport, offset } = scrollSize.current;
    const bottom = Math.max(0, content - viewport);
    if (
      nearBottom.current &&
      autoFollow.current &&
      !userScrolling.current &&
      !loadingOlder.current &&
      Math.abs(bottom - offset) > 1
    ) {
      scrollSize.current.offset = bottom;
      list.current?.scrollToOffset({ offset: bottom, animated: false });
    }
  }

  function updateScrollPosition(
    event: NativeSyntheticEvent<NativeScrollEvent>,
  ) {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    scrollSize.current = {
      content: contentSize.height,
      viewport: layoutMeasurement.height,
      offset: contentOffset.y,
    };
    nearBottom.current =
      contentSize.height - contentOffset.y - layoutMeasurement.height <= 24;
  }

  const load = useCallback(async () => {
    const version = generation.current;
    try {
      const [history, accessToken] = await Promise.all([
        chatId.current
          ? chatHistory(id, chatId.current)
          : Promise.resolve({ messages: [], hasMore: false }),
        tokenStore.get(),
      ]);
      if (version !== generation.current) return;
      setMessages(history.messages);
      setHasMore(history.hasMore);
      setToken(accessToken);
      setError("");
    } catch (cause) {
      if (version === generation.current)
        setError(
          cause instanceof Error ? cause.message : "Could not load chat.",
        );
    } finally {
      if (version === generation.current) setLoading(false);
    }
  }, [id]);

  function reload() {
    setLoading(true);
    setError("");
    nearBottom.current = true;
    autoFollow.current = true;
    void load();
  }

  const dispose = useCallback(() => {
    generation.current++;
    abort.current?.abort();
  }, []);
  useEffect(() => {
    const version = generation.current;
    void Promise.all([
      initialChatId
        ? chatHistory(id, initialChatId)
        : Promise.resolve({ messages: [], hasMore: false }),
      tokenStore.get(),
    ]).then(
      ([history, accessToken]) => {
        if (version !== generation.current) return;
        setMessages(history.messages);
        setHasMore(history.hasMore);
        setToken(accessToken);
        setLoading(false);
      },
      (cause: unknown) => {
        if (version !== generation.current) return;
        setError(
          cause instanceof Error ? cause.message : "Could not load chat.",
        );
        setLoading(false);
      },
    );
    return dispose;
  }, [id, initialChatId, dispose]);

  async function openHistory(more = false) {
    if (historyBusy.current) return;
    historyBusy.current = true;
    const version = generation.current;
    setHistoryOpen(true);
    setHistoryLoading(true);
    setError("");
    try {
      const result = await listConversations(
        id,
        more ? conversations.at(-1)?.id : undefined,
      );
      if (version !== generation.current) return;
      setConversations((current) =>
        more
          ? [
              ...current,
              ...result.conversations.filter(
                (item) => !current.some((existing) => existing.id === item.id),
              ),
            ].slice(-120)
          : result.conversations,
      );
      setHistoryMore(result.hasMore);
    } catch (cause) {
      if (version === generation.current) {
        setHistoryOpen(false);
        setError(
          cause instanceof Error
            ? cause.message
            : "Could not load conversations.",
        );
      }
    } finally {
      historyBusy.current = false;
      if (version === generation.current) setHistoryLoading(false);
    }
  }

  async function older() {
    if (
      !hasMore ||
      loadingOlder.current ||
      sendingRef.current ||
      !messages.length ||
      !chatId.current
    )
      return;
    const version = generation.current;
    loadingOlder.current = true;
    setPaging(true);
    nearBottom.current = false;
    try {
      const history = await chatHistory(id, chatId.current!, messages[0].id);
      if (version !== generation.current) return;
      // Bound JS memory while keeping all messages available through server pagination.
      setMessages([...history.messages, ...messages].slice(0, 120));
      setHasMore(history.hasMore);
    } catch (cause) {
      if (version === generation.current)
        setError(
          cause instanceof Error
            ? cause.message
            : "Could not load earlier messages.",
        );
    } finally {
      loadingOlder.current = false;
      if (version === generation.current) setPaging(false);
    }
  }

  async function send(override?: string) {
    if (
      !(override ?? draft).trim() ||
      sendingRef.current ||
      loading ||
      loadingOlder.current
    )
      return;
    sendingRef.current = true;
    const version = generation.current;
    const text = (override ?? draft).trim();
    const attached = pages;
    const controller = new AbortController();
    abort.current = controller;
    const timeout = setTimeout(() => controller.abort(), 225000);
    const createdAt = new Date().toISOString();
    setSending(true);
    setDraft("");
    setPages([]);
    setError("");
    setReading([]);
    let answer = "";
    let timer: ReturnType<typeof setTimeout> | undefined;
    const optimistic: ChatMessage = {
      id: -1,
      role: "user",
      text,
      pages: attached,
      createdAt,
    };
    const assistant: ChatMessage = {
      id: -2,
      role: "model",
      text: "",
      pages: [],
      createdAt,
    };
    const flush = () => {
      timer = undefined;
      if (version === generation.current)
        setPending([optimistic, { ...assistant, text: answer }]);
    };
    nearBottom.current = true;
    autoFollow.current = true;
    setPending([optimistic, assistant]);
    try {
      if (!chatId.current) {
        const conversation = await createConversation(id);
        if (version !== generation.current) return;
        chatId.current = conversation.id;
      }
      const history = await chatHistory(id, chatId.current);
      if (controller.signal.aborted) throw new Error("Response stopped.");
      if (version !== generation.current) return;
      setMessages(history.messages);
      setHasMore(history.hasMore);
      await sendChat(
        id,
        chatId.current,
        text,
        attached,
        controller.signal,
        (event) => {
          if (version !== generation.current) return;
          if (event.type === "delta") {
            answer += event.text;
            if (!timer) timer = setTimeout(flush, 60);
          } else if (event.type === "pages") setReading(event.pages);
          else if (event.type === "done") {
            if (timer) clearTimeout(timer);
            timer = undefined;
            setPending([]);
            setMessages((current) =>
              [...current, ...event.messages].slice(-120),
            );
          }
        },
      );
    } catch (cause) {
      if (version === generation.current) {
        setError(
          controller.signal.aborted
            ? "Response stopped. Reload chat before retrying."
            : cause instanceof Error
              ? cause.message
              : "Could not send message.",
        );
        setDraft(text);
        setPages(attached);
        setPending([]);
      }
    } finally {
      clearTimeout(timeout);
      if (timer) clearTimeout(timer);
      sendingRef.current = false;
      if (version === generation.current) {
        setSending(false);
        setReading([]);
        setPending([]);
      }
      abort.current = null;
    }
  }

  const renderItem = useCallback(
    ({ item }: { item: ChatMessage }) => <Message item={item} />,
    [],
  );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "white" }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <View className="flex-row items-center gap-3 border-b border-zinc-100 px-4 py-3">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={() => router.back()}
            className="h-11 w-11 items-center justify-center"
          >
            <Ionicons name="chevron-back" size={25} color="#252522" />
          </Pressable>
          <Text className="flex-1 text-[17px] font-semibold" numberOfLines={1}>
            {course?.name ?? "Course chat"}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Create quiz"
            disabled={sending || loading}
            onPress={() =>
              void send(
                "Create an interactive quiz on the topics we have discussed. Use the course material when available.",
              )
            }
            className="h-11 w-11 items-center justify-center disabled:opacity-30"
          >
            <Ionicons name="checkbox-outline" size={24} color="#7848FF" />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Conversation history"
            disabled={sending || paging}
            onPress={() => void openHistory()}
            className="h-11 w-11 items-center justify-center disabled:opacity-30"
          >
            <Ionicons name="time-outline" size={24} color="#252522" />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="New conversation"
            disabled={sending || paging}
            onPress={() => onSelect(null)}
            className="h-11 w-11 items-center justify-center disabled:opacity-30"
          >
            <Ionicons name="add" size={27} color="#252522" />
          </Pressable>
        </View>
        {loading ? (
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator color="#7848FF" />
          </View>
        ) : (
          <FlatList
            ref={list}
            data={[...messages, ...pending]}
            keyExtractor={(item) => String(item.id)}
            renderItem={renderItem}
            initialNumToRender={6}
            maxToRenderPerBatch={4}
            windowSize={5}
            removeClippedSubviews={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ flexGrow: 1, padding: 24 }}
            maintainVisibleContentPosition={{ minIndexForVisible: 1 }}
            onScrollBeginDrag={() => {
              userScrolling.current = true;
              autoFollow.current = false;
              nearBottom.current = false;
            }}
            onScroll={(event) => {
              if (userScrolling.current) updateScrollPosition(event);
              else
                scrollSize.current.offset = event.nativeEvent.contentOffset.y;
            }}
            onScrollEndDrag={(event) => {
              userScrolling.current = false;
              updateScrollPosition(event);
            }}
            onMomentumScrollBegin={() => {
              userScrolling.current = true;
            }}
            onMomentumScrollEnd={(event) => {
              userScrolling.current = false;
              updateScrollPosition(event);
            }}
            scrollEventThrottle={16}
            onContentSizeChange={(_, height) => {
              scrollSize.current.content = height;
              followResponse();
            }}
            onLayout={(event) => {
              scrollSize.current.viewport = event.nativeEvent.layout.height;
              followResponse();
            }}
            ListHeaderComponent={
              messages.length ? (
                <View className="flex-row justify-between">
                  {hasMore && (
                    <Pressable
                      accessibilityRole="button"
                      disabled={paging || sending}
                      onPress={older}
                      className="min-h-11 justify-center"
                    >
                      <Text className="text-primary">
                        {paging ? "Loading…" : "Earlier messages"}
                      </Text>
                    </Pressable>
                  )}
                  <Pressable
                    accessibilityRole="button"
                    disabled={sending || paging}
                    onPress={() => {
                      reload();
                    }}
                    className="min-h-11 justify-center"
                  >
                    <Text className="text-primary">Latest messages</Text>
                  </Pressable>
                </View>
              ) : undefined
            }
            ListEmptyComponent={
              <View className="flex-1 items-center justify-center gap-7 py-12">
                <View className="h-16 w-16 items-center justify-center rounded-3xl bg-[#F2EDFF]">
                  <Ionicons name="sparkles-outline" size={30} color="#7848FF" />
                </View>
                <Text className="text-center text-[28px]">
                  What would you like to learn?
                </Text>
                <View className="w-full gap-3">
                  {[
                    "Summarize the key ideas",
                    "Explain a concept",
                    "Create practice questions",
                  ].map((prompt) => (
                    <Pressable
                      key={prompt}
                      accessibilityRole="button"
                      onPress={() => setDraft(prompt)}
                      className="flex-row items-center justify-between rounded-2xl border border-zinc-200 px-4 py-4"
                    >
                      <Text>{prompt}</Text>
                      <Ionicons
                        name="arrow-forward"
                        size={18}
                        color="#858580"
                      />
                    </Pressable>
                  ))}
                </View>
              </View>
            }
          />
        )}
        {error ? (
          <View className="px-6 py-2">
            <Text accessibilityRole="alert" className="text-red-600">
              {error}
            </Text>
            <Pressable
              accessibilityRole="button"
              disabled={sending}
              onPress={reload}
              className="min-h-11 justify-center"
            >
              <Text className="text-primary">Reload chat</Text>
            </Pressable>
          </View>
        ) : null}
        {sending && reading.length > 0 && (
          <Text className="px-6 py-2 text-sm text-zinc-500">
            Reading pages {reading.join(", ")}
          </Text>
        )}
        <View className="mx-3 mb-2 rounded-[26px] border border-[#E1DFDA] bg-white p-2">
          {pages.length > 0 && (
            <View className="m-2 flex-row items-center gap-2 rounded-xl bg-[#F6F5F8] p-3">
              <Text className="flex-1 text-sm">Pages {pages.join(", ")}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Remove pages"
                onPress={() => setPages([])}
                className="h-8 w-8 items-center justify-center"
              >
                <Ionicons name="close" size={18} />
              </Pressable>
            </View>
          )}
          <TextInput
            accessibilityLabel="Message"
            value={draft}
            onChangeText={setDraft}
            editable={!sending}
            placeholder="Ask anything…"
            placeholderTextColor="#858580"
            multiline
            maxLength={12000}
            className="mx-3 my-3 p-0 text-[16px]"
            style={{ fontFamily: "Manrope", maxHeight: 132, minHeight: 24 }}
          />
          <View className="flex-row items-center justify-between">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add course pages"
              disabled={sending || !course?.document || !token}
              onPress={() => setSelector(true)}
              className="h-11 w-11 items-center justify-center disabled:opacity-30"
            >
              <Ionicons name="add" size={26} color="#252522" />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={sending ? "Stop response" : "Send message"}
              disabled={!sending && (!draft.trim() || loading || paging)}
              onPress={() => (sending ? abort.current?.abort() : void send())}
              className={`h-11 w-11 items-center justify-center rounded-full ${sending || draft.trim() ? "bg-[#7848FF]" : "bg-[#F1F0ED]"}`}
            >
              <Ionicons
                name={sending ? "stop" : "arrow-up"}
                size={23}
                color={sending || draft.trim() ? "white" : "#858580"}
              />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
      <Modal
        visible={historyOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setHistoryOpen(false)}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: "white" }}>
          <View className="flex-row items-center justify-between border-b border-zinc-100 px-6 py-4">
            <Text className="text-2xl font-bold">Conversations</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close history"
              onPress={() => setHistoryOpen(false)}
              className="h-11 w-11 items-center justify-center"
            >
              <Ionicons name="close" size={24} />
            </Pressable>
          </View>
          <FlatList
            data={conversations}
            keyExtractor={(item) => item.id}
            initialNumToRender={15}
            windowSize={5}
            contentContainerStyle={{ padding: 24 }}
            renderItem={({ item }) => (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: item.id === chatId.current }}
                onPress={() => onSelect(item.id)}
                className="mb-3 flex-row items-center gap-3 rounded-2xl border border-zinc-200 p-4"
              >
                <Ionicons name="chatbubble-outline" size={21} color="#7848FF" />
                <Text className="flex-1" numberOfLines={2}>
                  {item.title}
                </Text>
                {item.id === chatId.current && (
                  <Ionicons name="checkmark" size={21} color="#7848FF" />
                )}
              </Pressable>
            )}
            ListEmptyComponent={
              historyLoading ? undefined : (
                <Text className="text-zinc-500">No conversations yet</Text>
              )
            }
            ListFooterComponent={
              historyLoading ? (
                <ActivityIndicator color="#7848FF" />
              ) : historyMore ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void openHistory(true)}
                  className="min-h-11 items-center justify-center"
                >
                  <Text className="text-primary">Earlier conversations</Text>
                </Pressable>
              ) : undefined
            }
          />
        </SafeAreaView>
      </Modal>
      <Modal
        visible={selector}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setSelector(false)}
      >
        {selector && course?.document && token && (
          <PdfPageSelector
            document={course.document}
            token={token}
            initialPages={pages}
            maxPages={4}
            title="Choose course pages"
            onBack={() => setSelector(false)}
            onConfirm={(selected) => {
              setPages(selected);
              setSelector(false);
            }}
          />
        )}
      </Modal>
    </SafeAreaView>
  );
}
