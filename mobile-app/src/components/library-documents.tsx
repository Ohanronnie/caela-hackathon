import { useCallback, useEffect, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { request, tokenStore } from "@/lib/auth";
import type { CourseDocument } from "@/lib/documents";
import { useAuth } from "@/providers/auth-provider";
import { useCourses } from "@/providers/courses-provider";
import { StudyRow } from "./study-ui";
import { Text } from "./text";

export function LibraryDocuments() {
  const { user } = useAuth();
  const {
    courses,
    loading: coursesLoading,
    error: coursesError,
    reload,
  } = useCourses();
  const [scope, setScope] = useState<"mine" | "public">("mine");
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [documents, setDocuments] = useState<CourseDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string>();
  const [revision, setRevision] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const refreshKey = courses.map((course) => course.id).join(",");
  useFocusEffect(
    useCallback(() => {
      setRevision((value) => value + 1);
    }, []),
  );

  useEffect(() => {
    let active = true;
    const timer = setTimeout(
      async () => {
        setLoading(true);
        setError(undefined);
        setHasMore(false);
        try {
          const token = scope === "mine" ? await tokenStore.get() : undefined;
          const items =
            scope === "mine" && !token
              ? []
              : await request<CourseDocument[]>(
                  scope === "public"
                    ? `documents/public?q=${encodeURIComponent(query)}`
                    : "documents",
                  "GET",
                  undefined,
                  token ?? undefined,
                );
          if (active) {
            setDocuments(items);
            setHasMore(scope === "public" && items.length === 30);
          }
        } catch (error) {
          if (active)
            setError(
              error instanceof Error
                ? error.message
                : "Could not load library.",
            );
        } finally {
          if (active) setLoading(false);
        }
      },
      scope === "public" ? 250 : 0,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [scope, query, user?.id, refreshKey, revision]);

  const term = query.trim().toLowerCase();
  const matches = (...values: (string | null | undefined)[]) =>
    values.some((value) => value?.toLowerCase().includes(term));
  const visibleCourses = courses.filter((course) =>
    matches(course.name, course.code),
  );
  const visibleDocuments =
    scope === "public"
      ? documents
      : documents.filter(
          (document) =>
            !document.course &&
            matches(document.courseName, document.courseCode, document.name),
        );
  function openDocument(document: CourseDocument) {
    router.push({
      pathname: "/course",
      params: {
        document: document.id,
        public: scope === "public" ? "true" : "false",
      },
    });
  }
  function changeQuery(value: string) {
    setQuery(value);
    if (scope === "public") {
      setDocuments([]);
      setLoading(true);
      setHasMore(false);
    }
  }
  return (
    <View className="gap-5">
      <View
        className="flex-row bg-[#EAE7F1] p-1 rounded-full"
        accessibilityRole="tablist"
      >
        {(["mine", "public"] as const).map((value) => (
          <Pressable
            key={value}
            accessibilityRole="tab"
            disabled={loadingMore}
            accessibilityState={{ selected: scope === value }}
            onPress={() => {
              if (value === scope) return;
              setDocuments([]);
              setLoading(true);
              setHasMore(false);
              setScope(value);
            }}
            className={`flex-1 min-h-11 rounded-full items-center justify-center ${scope === value ? "bg-white" : ""}`}
          >
            <Text
              className={`text-sm font-semibold ${scope === value ? "text-primary" : "text-zinc-500"}`}
            >
              {value === "mine" ? "My library" : "Discover"}
            </Text>
          </Pressable>
        ))}
      </View>
      <View
        className={`flex-row items-center gap-3 rounded-2xl border px-4 ${focused ? "bg-white border-primary" : "bg-[#F5F6FB] border-[#EAE7F1]"}`}
      >
        <Ionicons
          name="search-outline"
          size={20}
          color={focused ? "#7848FF" : "#858580"}
        />
        <View className="h-14 flex-1 justify-center">
          <TextInput
            accessibilityLabel="Search by course name or code"
            placeholder="Search courses"
            placeholderTextColor="#858580"
            value={query}
            editable={!loadingMore}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onChangeText={changeQuery}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            selectionColor="#7848FF"
            underlineColorAndroid="transparent"
            className="text-[16px] p-0 text-[#252522]"
          />
        </View>
        {query ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            disabled={loadingMore}
            onPress={() => changeQuery("")}
            className="min-h-11 min-w-11 items-center justify-center -mr-2"
          >
            <Ionicons name="close-circle" size={20} color="#858580" />
          </Pressable>
        ) : null}
      </View>
      {error || (scope === "mine" && coursesError) ? (
        <View>
          <Text accessibilityRole="alert" className="text-red-700">
            {error ?? coursesError}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setRevision((value) => value + 1);
              if (scope === "mine") void reload();
            }}
            className="min-h-11 justify-center"
          >
            <Text className="text-primary font-semibold">Retry</Text>
          </Pressable>
        </View>
      ) : null}
      {loading || (scope === "mine" && coursesLoading) ? (
        <Text className="text-zinc-500">Loading library…</Text>
      ) : (
        <View>
          {scope === "mine"
            ? visibleCourses.map((course) => (
                <StudyRow
                  key={course.id}
                  title={course.name}
                  source={course.code}
                  book
                  onPress={() =>
                    router.push({
                      pathname: "/course",
                      params: { id: course.id },
                    })
                  }
                />
              ))
            : null}
          {visibleDocuments.map((document) => (
            <StudyRow
              key={document.id}
              title={
                document.course?.name ??
                document.courseName ??
                "Course material"
              }
              source={
                document.course?.code ??
                document.courseCode ??
                `${document.pageCount} pages`
              }
              book
              onPress={() => openDocument(document)}
            />
          ))}
          {!visibleDocuments.length &&
          (scope === "public" || !visibleCourses.length) ? (
            <Text className="text-zinc-500">
              {query
                ? "No matching courses"
                : scope === "mine"
                  ? "Your library is empty"
                  : "No public courses yet"}
            </Text>
          ) : null}
        </View>
      )}
      {hasMore && !loading ? (
        <Pressable
          accessibilityRole="button"
          disabled={loadingMore}
          onPress={async () => {
            setLoadingMore(true);
            try {
              const items = await request<CourseDocument[]>(
                `documents/public?q=${encodeURIComponent(query)}&cursor=${encodeURIComponent(documents[documents.length - 1].id)}`,
                "GET",
              );
              setDocuments((current) => [...current, ...items]);
              setHasMore(items.length === 30);
            } catch (error) {
              setError(
                error instanceof Error
                  ? error.message
                  : "Could not load more courses.",
              );
            } finally {
              setLoadingMore(false);
            }
          }}
          className="min-h-11 justify-center"
        >
          <Text className="text-primary font-semibold">
            {loadingMore ? "Loading…" : "Load more"}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
