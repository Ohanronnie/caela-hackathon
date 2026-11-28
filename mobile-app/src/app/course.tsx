import { useCallback, useEffect, useState } from "react";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  Share,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Text } from "@/components/text";
import { StudyRow } from "@/components/study-ui";
import { WeeklyChallenge } from "@/components/weekly-challenge";
import { PdfPageSelector } from "@/components/pdf-page-selector";
import { baseUrl, request, tokenStore } from "@/lib/auth";
import type { CourseDocument } from "@/lib/documents";
import { useCourses } from "@/providers/courses-provider";

export default function CourseScreen() {
  const params = useLocalSearchParams<{
    id?: string;
    document?: string;
    public?: string;
  }>();
  const { courses, loading: coursesLoading } = useCourses();
  const course = courses.find((item) => item.id === params.id);
  const documentId = params.document ?? course?.document?.id;
  const isPublicView = params.public === "true";
  const insets = useSafeAreaInsets();
  const [document, setDocument] = useState<CourseDocument>();
  const [token, setToken] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [revision, setRevision] = useState(0);
  const [viewing, setViewing] = useState<"pdf" | "scheme">();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string>();

  useFocusEffect(
    useCallback(() => {
      setRevision((value) => value + 1);
    }, []),
  );
  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(undefined);
      setDocument(undefined);
      try {
        if (!documentId) return;
        const session = isPublicView ? "" : await tokenStore.get();
        if (!isPublicView && !session)
          throw new Error("Sign in to view this course.");
        const item = await request<CourseDocument>(
          `documents/${isPublicView ? "public/" : ""}${documentId}`,
          "GET",
          undefined,
          session ?? undefined,
        );
        if (active) {
          setDocument(item);
          setToken(session ?? "");
        }
      } catch (error) {
        if (active)
          setError(
            error instanceof Error ? error.message : "Could not load course.",
          );
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [documentId, isPublicView, revision]);

  async function action(work: () => Promise<void>) {
    setBusy(true);
    setActionError(undefined);
    try {
      await work();
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : "Could not update course.",
      );
    } finally {
      setBusy(false);
    }
  }
  const name =
    course?.name ??
    document?.course?.name ??
    document?.courseName ??
    "Course material";
  const code = course?.code ?? document?.course?.code ?? document?.courseCode;
  const visibilityLabel = document?.isPublic ? "Make private" : "Make public";
  const unavailable = !course && !document;
  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={{ flex: 1, backgroundColor: "white" }}
    >
      <View className="flex-row items-center gap-3 px-5 py-3 border-b border-zinc-100">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to library"
          onPress={() =>
            router.canGoBack()
              ? router.back()
              : router.replace("/(tabs)/library")
          }
          className="min-h-11 min-w-11 items-center justify-center"
        >
          <Ionicons name="arrow-back" size={24} color="#252522" />
        </Pressable>
        <Text className="text-xl font-bold flex-1">Course</Text>
        {document?.isPublic ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Share course PDF"
            disabled={busy}
            onPress={() =>
              void action(async () => {
                await Share.share({
                  message: `${name}\n${baseUrl}/documents/public/${document.id}/pdf`,
                });
              })
            }
            className="min-h-11 min-w-11 items-center justify-center"
          >
            <Ionicons name="share-outline" size={23} color="#7848FF" />
          </Pressable>
        ) : null}
      </View>
      {loading || coursesLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color="#7848FF" />
        </View>
      ) : (
        <>
          <ScrollView
            contentContainerStyle={{ padding: 24, gap: 20, flexGrow: 1 }}
          >
            {error ? (
              <View className="gap-2">
                <Text accessibilityRole="alert" className="text-red-700">
                  {error}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setRevision((value) => value + 1)}
                  className="min-h-11 justify-center"
                >
                  <Text className="text-primary font-semibold">Retry</Text>
                </Pressable>
              </View>
            ) : null}
            {unavailable ? (
              <Text className="text-zinc-500">Course unavailable</Text>
            ) : (
              <>
                <View className="rounded-3xl bg-[#FFEBDD] p-6 gap-5">
                  <View className="h-12 w-12 rounded-full bg-white items-center justify-center">
                    <Ionicons name="book-outline" size={25} color="#7848FF" />
                  </View>
                  <View className="gap-1.5">
                    {code ? (
                      <Text className="text-sm font-bold tracking-widest text-[#252522]">
                        {code}
                      </Text>
                    ) : null}
                    <Text className="text-[30px] font-bold text-[#252522]">
                      {name}
                    </Text>
                  </View>
                </View>
                <View>
                  {document?.schemePages?.length ? (
                    <StudyRow
                      title="Course outline"
                      source={`${document.schemePages.length} ${document.schemePages.length === 1 ? "page" : "pages"}`}
                      book
                      onPress={() => setViewing("scheme")}
                    />
                  ) : null}
                  {document ? (
                    <StudyRow
                      title="Materials"
                      source="1 PDF"
                      book
                      onPress={() => setViewing("pdf")}
                    />
                  ) : (
                    <Text className="text-zinc-500 py-5">No PDFs yet</Text>
                  )}
                </View>
                {document?.challengeDocumentId ? (
                  <WeeklyChallenge
                    key={document.challengeDocumentId}
                    documentId={document.challengeDocumentId}
                  />
                ) : null}
              </>
            )}
            {actionError && !confirming ? (
              <Text accessibilityRole="alert" className="text-red-700">
                {actionError}
              </Text>
            ) : null}
          </ScrollView>
          {document ? (
            <View
              className="px-6 pt-4 border-t border-zinc-100"
              style={{ paddingBottom: Math.max(insets.bottom, 16) }}
            >
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => {
                  if (!isPublicView) {
                    setActionError(undefined);
                    setConfirming(true);
                    return;
                  }
                  void action(async () => {
                    const session = await tokenStore.get();
                    if (!session) {
                      router.push("/auth");
                      return;
                    }
                    const imported = await request<CourseDocument>(
                      `documents/${document.id}/import`,
                      "POST",
                      undefined,
                      session,
                    );
                    router.replace({
                      pathname: "/course",
                      params: { document: imported.id, public: "false" },
                    });
                  });
                }}
                className="min-h-14 rounded-full bg-primary flex-row gap-2 items-center justify-center"
              >
                {busy ? (
                  <ActivityIndicator color="white" />
                ) : (
                  <>
                    <Ionicons
                      name={
                        isPublicView
                          ? "download-outline"
                          : document.isPublic
                            ? "lock-closed-outline"
                            : "globe-outline"
                      }
                      size={21}
                      color="white"
                    />
                    <Text className="font-semibold text-white">
                      {isPublicView ? "Import to library" : visibilityLabel}
                    </Text>
                  </>
                )}
              </Pressable>
            </View>
          ) : null}
        </>
      )}
      <Modal
        visible={!!viewing}
        animationType="slide"
        onRequestClose={() => setViewing(undefined)}
      >
        {viewing && document ? (
          <PdfPageSelector
            key={viewing}
            document={{ ...document, name }}
            token={token}
            initialPages={[]}
            onBack={() => setViewing(undefined)}
            onConfirm={() => {}}
            readOnly
            onlyPages={viewing === "scheme" ? document.schemePages : undefined}
          />
        ) : null}
      </Modal>
      <Modal
        visible={confirming}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => {
          if (!busy) setConfirming(false);
        }}
      >
        <View
          style={{
            flex: 1,
            justifyContent: "flex-end",
            backgroundColor: "rgba(9,13,25,0.5)",
            paddingTop: insets.top + 16,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cancel visibility change"
            disabled={busy}
            onPress={() => setConfirming(false)}
            style={{ position: "absolute", inset: 0 }}
          />
          <View
            accessibilityViewIsModal
            className="rounded-t-[32px] bg-white px-6 pt-3"
            style={{ paddingBottom: Math.max(insets.bottom, 16) }}
          >
            <View
              accessible={false}
              className="h-1 w-10 self-center rounded-full bg-zinc-300 mb-6"
            />
            <Text
              accessibilityRole="header"
              className="text-2xl font-bold mb-4"
            >
              {visibilityLabel}?
            </Text>
            <Text className="text-zinc-600 mb-6">
              {document?.isPublic
                ? "The PDF will disappear from Discover and its shared link will stop working. Copies already imported will remain in other libraries."
                : "Anyone will be able to find, preview, and import this course PDF."}
            </Text>
            {actionError ? (
              <Text accessibilityRole="alert" className="text-red-700 mb-4">
                {actionError}
              </Text>
            ) : null}
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() =>
                void action(async () => {
                  if (!document) return;
                  const updated = await request<CourseDocument>(
                    `documents/${document.id}/visibility`,
                    "PATCH",
                    { isPublic: !document.isPublic },
                    token,
                  );
                  setDocument(updated);
                  setConfirming(false);
                })
              }
              className="min-h-14 rounded-full bg-primary items-center justify-center"
            >
              {busy ? (
                <ActivityIndicator color="white" />
              ) : (
                <Text className="font-semibold text-white">
                  {visibilityLabel}
                </Text>
              )}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() => setConfirming(false)}
              className="min-h-11 items-center justify-center mt-2"
            >
              <Text className="font-semibold text-zinc-600">Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
