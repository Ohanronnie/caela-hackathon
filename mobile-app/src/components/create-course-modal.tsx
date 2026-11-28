import { useRef, useState, type ComponentRef } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "@/components/text";
import { useCourses } from "@/providers/courses-provider";
import * as DocumentPicker from "expo-document-picker";
import { prepareDocument, type LocalCourseDocument } from "@/lib/documents";
import { PdfPageSelector } from "./pdf-page-selector";

export function CreateCourseModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const { addCourse, loading } = useCourses();
  const insets = useSafeAreaInsets();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string>();
  const [document, setDocument] = useState<LocalCourseDocument>();
  const [pages, setPages] = useState<number[]>([]);
  const [choosingPages, setChoosingPages] = useState(false);
  const [uploading, setUploading] = useState(false);
  const nameInput = useRef<ComponentRef<typeof TextInput>>(null);
  const codeInput = useRef<ComponentRef<typeof TextInput>>(null);

  function reset() {
    setName("");
    setCode("");
    setMessage(undefined);
    setDocument(undefined);
    setPages([]);
    setChoosingPages(false);
  }
  function close() {
    if (!saving && !uploading) {
      onClose();
      reset();
    }
  }
  async function pickDocument() {
    if (saving || uploading) return;
    setMessage(undefined);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "application/pdf",
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (asset.size && asset.size > 20 * 1024 * 1024)
        throw new Error("Choose a PDF smaller than 20 MB.");
      setUploading(true);
      const uploaded = await prepareDocument(asset);
      setDocument(uploaded);
      setPages([]);
      setChoosingPages(true);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Could not open PDF.",
      );
    } finally {
      setUploading(false);
    }
  }
  async function save() {
    if (saving || loading || uploading) return;
    if (!name.trim() || !code.trim()) {
      setMessage("Enter a course name and code.");
      return;
    }
    if (document && !pages.length) {
      setChoosingPages(true);
      return;
    }
    setSaving(true);
    setMessage(undefined);
    try {
      await addCourse(
        name.trim(),
        code.trim(),
        document,
        document ? pages : undefined,
      );
      onClose();
      reset();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Could not add course.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={() => (choosingPages ? setChoosingPages(false) : close())}
      statusBarTranslucent
    >
      {choosingPages && document ? (
        <PdfPageSelector
          key={document.id}
          document={document}
          token=""
          initialPages={pages}
          onBack={() => setChoosingPages(false)}
          onConfirm={(selected) => {
            setPages(selected);
            setChoosingPages(false);
          }}
        />
      ) : (
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={{
            flex: 1,
            justifyContent: "flex-end",
            paddingTop: insets.top + 16,
            backgroundColor: "rgba(9,13,25,0.5)",
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close new course"
            disabled={saving || uploading}
            onPress={close}
            style={{
              position: "absolute",
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
            }}
          />
          <ScrollView
            style={{
              flexGrow: 0,
              borderTopLeftRadius: 32,
              borderTopRightRadius: 32,
              backgroundColor: "white",
            }}
            bounces={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              paddingBottom: Math.max(insets.bottom, 16),
            }}
          >
            <View
              accessibilityViewIsModal
              className="w-full self-center bg-white px-6 pt-3 pb-2 gap-5"
            >
              <View
                accessible={false}
                className="h-1 w-10 self-center rounded-full bg-zinc-300 mb-1"
              />
              <Text
                accessibilityRole="header"
                className="text-2xl font-bold text-zinc-950"
              >
                New course
              </Text>
              <View className="gap-2">
                <Text className="font-semibold text-zinc-800">Course name</Text>
                <View className="h-14 justify-center px-4 border border-zinc-200 rounded-2xl">
                  <TextInput
                    ref={nameInput}
                    accessibilityLabel="Course name"
                    placeholder="Applied mathematics"
                    placeholderTextColor="#9CA3AF"
                    value={name}
                    onChangeText={setName}
                    maxLength={120}
                    editable={!saving && !uploading}
                    returnKeyType="next"
                    onSubmitEditing={() => codeInput.current?.focus()}
                    className="text-[16px] font-sans text-zinc-950 p-0"
                  />
                </View>
              </View>
              <View className="gap-2">
                <Text className="font-semibold text-zinc-800">Course code</Text>
                <View className="h-14 justify-center px-4 border border-zinc-200 rounded-2xl">
                  <TextInput
                    ref={codeInput}
                    accessibilityLabel="Course code"
                    placeholder="MTH 103"
                    placeholderTextColor="#9CA3AF"
                    value={code}
                    onChangeText={setCode}
                    maxLength={30}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    editable={!saving && !uploading}
                    returnKeyType="done"
                    onSubmitEditing={save}
                    className="text-[16px] font-sans text-zinc-950 p-0"
                  />
                </View>
              </View>
              <View className="gap-2">
                <Text className="font-semibold text-zinc-800">
                  Course material
                </Text>
                <Pressable
                  accessibilityRole="button"
                  disabled={saving || uploading}
                  onPress={pickDocument}
                  className="min-h-14 px-4 py-3 border border-dashed border-zinc-300 rounded-2xl justify-center"
                >
                  <Text
                    className="font-semibold text-primary"
                    numberOfLines={1}
                  >
                    {uploading
                      ? "Opening PDF…"
                      : document
                        ? document.name
                        : "Attach PDF"}
                  </Text>
                </Pressable>
                {document ? (
                  <Pressable
                    accessibilityRole="button"
                    disabled={saving || uploading}
                    onPress={() => setChoosingPages(true)}
                    className="min-h-11 justify-center"
                  >
                    <Text className="font-semibold text-primary">
                      {pages.length
                        ? `Scheme of work · ${pages.length} ${pages.length === 1 ? "page" : "pages"}`
                        : "Select scheme-of-work pages"}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
              {message ? (
                <Text accessibilityRole="alert" className="text-red-700">
                  {message}
                </Text>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityState={{
                  disabled: saving || loading || uploading,
                  busy: saving,
                }}
                disabled={saving || loading || uploading}
                onPress={save}
                className="bg-primary rounded-full min-h-14 items-center justify-center disabled:opacity-40"
              >
                <Text className="font-semibold text-white">
                  {saving ? "Saving…" : "Add course"}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={saving || uploading}
                onPress={close}
                className="min-h-11 items-center justify-center"
              >
                <Text className="font-semibold text-zinc-600">Cancel</Text>
              </Pressable>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </Modal>
  );
}
