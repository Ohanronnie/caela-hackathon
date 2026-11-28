import { useLocalSearchParams, router } from "expo-router";
import { useState } from "react";
import { Modal, Pressable, View } from "react-native";
import { PdfPageSelector } from "@/components/pdf-page-selector";
import { tokenStore } from "@/lib/auth";
import { Text } from "@/components/text";
import { StudyRow, StudyScreen } from "@/components/study-ui";
import { CreateCourseModal } from "@/components/create-course-modal";
import { useCourses } from "@/providers/courses-provider";
import { useAuth } from "@/providers/auth-provider";

export default function Library() {
  const { course } = useLocalSearchParams<{ course?: string }>();
  const { courses, loading, error, reload } = useCourses();
  const { user } = useAuth();
  const [creatingCourse, setCreatingCourse] = useState(false);
  const selected = courses.find((item) => item.id === course);
  const [viewing, setViewing] = useState<"document" | "scheme">();
  const [token, setToken] = useState("");
  const [documentError, setDocumentError] = useState<string>();
  async function viewDocument(mode: "document" | "scheme") {
    try {
      const session = await tokenStore.get();
      if (!session) throw new Error("Sign in to view this document.");
      setToken(session);
      setViewing(mode);
      setDocumentError(undefined);
    } catch (error) {
      setDocumentError(
        error instanceof Error ? error.message : "Could not open document.",
      );
    }
  }

  return (
    <>
      <StudyScreen
        title="Library"
        action={
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              user ? setCreatingCourse(true) : router.push("../auth")
            }
            className="min-h-11 justify-center"
          >
            <Text className="font-semibold text-primary">Add course</Text>
          </Pressable>
        }
      >
        {loading ? (
          <Text className="text-zinc-500">Loading courses…</Text>
        ) : error ? (
          <View className="gap-2">
            <Text accessibilityRole="alert" className="text-red-700">
              {error}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={reload}
              className="min-h-11 justify-center"
            >
              <Text className="text-primary font-semibold">Retry</Text>
            </Pressable>
          </View>
        ) : course ? (
          <View className="bg-[#F2EDFF] rounded-3xl p-6 gap-4">
            <Text className="text-xl font-bold">
              {selected?.name ?? "Course unavailable"}
            </Text>
            {selected ? (
              <>
                <Text className="font-semibold text-primary">
                  {selected.code}
                </Text>
                <Text className="text-zinc-500">No lectures yet</Text>
                {selected.document ? (
                  <View className="gap-3">
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => viewDocument("document")}
                      className="min-h-14 rounded-2xl bg-white px-4 py-3 justify-center"
                    >
                      <Text
                        className="font-semibold text-primary"
                        numberOfLines={1}
                      >
                        {selected.document.name}
                      </Text>
                    </Pressable>
                    {selected.document.schemePages?.length ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => viewDocument("scheme")}
                        className="min-h-14 rounded-2xl bg-white px-4 py-3 justify-center"
                      >
                        <Text className="font-semibold text-primary">
                          Scheme of work
                        </Text>
                      </Pressable>
                    ) : null}
                    {documentError ? (
                      <Text accessibilityRole="alert" className="text-red-700">
                        {documentError}
                      </Text>
                    ) : null}
                  </View>
                ) : null}
              </>
            ) : null}
            <Pressable
              onPress={() => router.setParams({ course: "" })}
              accessibilityRole="button"
              className="min-h-11 justify-center"
            >
              <Text className="text-primary font-semibold">All courses</Text>
            </Pressable>
          </View>
        ) : courses.length ? (
          <View>
            {courses.map((item) => (
              <StudyRow
                key={item.id}
                title={item.name}
                source={item.code}
                book
                compact
                onPress={() => router.setParams({ course: item.id })}
              />
            ))}
          </View>
        ) : (
          <Text className="text-zinc-500">No courses yet</Text>
        )}
      </StudyScreen>
      <CreateCourseModal
        visible={creatingCourse}
        onClose={() => setCreatingCourse(false)}
      />
      <Modal
        visible={!!viewing}
        animationType="slide"
        onRequestClose={() => setViewing(undefined)}
      >
        {viewing && selected?.document ? (
          <PdfPageSelector
            key={viewing}
            document={selected.document}
            token={token}
            initialPages={[]}
            onBack={() => setViewing(undefined)}
            onConfirm={() => {}}
            readOnly
            onlyPages={
              viewing === "scheme" ? selected.document.schemePages : undefined
            }
          />
        ) : null}
      </Modal>
    </>
  );
}
