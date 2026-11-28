import Ionicons from "@expo/vector-icons/Ionicons";
import { Image } from "expo-image";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "./text";
import { pageSource, type CourseDocument } from "@/lib/documents";
import { LocalPdfPage } from "./local-pdf-page";

function PageImage({
  documentId,
  page,
  token,
  isPublic = false,
  large = false,
  localUri,
}: {
  documentId: string;
  page: number;
  token: string;
  isPublic?: boolean;
  large?: boolean;
  localUri?: string;
}) {
  const [failedSource, setFailedSource] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const [webImage, setWebImage] = useState<{ source: string; uri: string }>();
  const imageToken = isPublic ? "" : token;
  const source = pageSource(documentId, page, imageToken, large);
  const sourceKey = `${source.uri}|${imageToken}`;
  const webUri = webImage?.source === sourceKey ? webImage.uri : undefined;
  const failed = failedSource === sourceKey;
  useEffect(() => {
    if (localUri || Platform.OS !== "web") return;
    let objectUrl: string | undefined;
    let cancelled = false;
    fetch(source.uri, {
      headers: imageToken
        ? { Authorization: `Bearer ${imageToken}` }
        : undefined,
    })
      .then((response) => {
        if (!response.ok) throw new Error("Could not load PDF page.");
        return response.blob();
      })
      .then((blob) => {
        objectUrl = URL.createObjectURL(blob);
        if (cancelled) URL.revokeObjectURL(objectUrl);
        else setWebImage({ source: sourceKey, uri: objectUrl });
      })
      .catch(() => {
        if (!cancelled) setFailedSource(sourceKey);
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [localUri, source.uri, sourceKey, imageToken, attempt]);
  return (
    <View
      style={{ width: "100%", aspectRatio: 0.707, backgroundColor: "#F5F6FB" }}
    >
      {localUri ? (
        <LocalPdfPage
          key={attempt}
          uri={localUri}
          page={page}
          onError={() => setFailedSource(sourceKey)}
        />
      ) : Platform.OS === "web" && !webUri ? (
        <View
          style={{ flex: 1, alignItems: "center", justifyContent: "center" }}
        >
          {!failed ? <ActivityIndicator color="#7848FF" /> : null}
        </View>
      ) : (
        <Image
          key={attempt}
          source={
            webUri
              ? { uri: webUri }
              : pageSource(documentId, page, token, large)
          }
          style={{ width: "100%", height: "100%" }}
          contentFit="contain"
          onError={() => setFailedSource(sourceKey)}
          accessibilityLabel={`PDF page ${page}`}
        />
      )}
      {failed ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Retry page ${page}`}
          onPress={() => {
            setFailedSource(undefined);
            setAttempt(attempt + 1);
          }}
          style={{
            position: "absolute",
            inset: 0,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: "#F5F6FB",
          }}
        >
          <Text className="text-primary font-semibold">Retry page {page}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function PdfPageSelector({
  document,
  token,
  initialPages,
  onBack,
  onConfirm,
  readOnly = false,
  onlyPages,
  maxPages = 20,
  title = "Choose outline pages",
}: {
  document: CourseDocument;
  token: string;
  initialPages: number[];
  onBack: () => void;
  onConfirm: (pages: number[]) => void;
  readOnly?: boolean;
  onlyPages?: number[];
  maxPages?: number;
  title?: string;
}) {
  const insets = useSafeAreaInsets();
  const [pages, setPages] = useState(initialPages);
  const [preview, setPreview] = useState<number>();
  const data =
    onlyPages ?? Array.from({ length: document.pageCount }, (_, i) => i + 1);
  function toggle(page: number) {
    setPages((current) =>
      current.includes(page)
        ? current.filter((item) => item !== page)
        : current.length < maxPages
          ? [...current, page].sort((a, b) => a - b)
          : current,
    );
  }
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: "white",
        paddingTop: insets.top,
        paddingBottom: insets.bottom,
      }}
    >
      <View className="px-6 py-4 flex-row items-center gap-3 border-b border-zinc-100">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={preview ? "Back to pages" : "Back"}
          onPress={() => (preview ? setPreview(undefined) : onBack())}
          className="min-h-11 min-w-11 items-center justify-center"
        >
          <Ionicons name="arrow-back" size={24} color="#252522" />
        </Pressable>
        <Text className="text-xl font-bold flex-1">
          {preview ? `Page ${preview}` : readOnly ? "Course document" : title}
        </Text>
      </View>
      {preview ? (
        <>
          <ScrollView
            maximumZoomScale={4}
            minimumZoomScale={1}
            centerContent
            contentContainerStyle={{ padding: 16 }}
          >
            <PageImage
              documentId={document.id}
              localUri={document.localUri}
              page={preview}
              token={token}
              isPublic={document.isPublic}
              large
            />
          </ScrollView>
          <View className="flex-row items-center justify-between px-6 py-3">
            <Pressable
              accessibilityRole="button"
              disabled={data.indexOf(preview) === 0}
              onPress={() => setPreview(data[data.indexOf(preview) - 1])}
              className="min-h-11 justify-center disabled:opacity-30"
            >
              <Text className="text-primary font-semibold">Previous</Text>
            </Pressable>
            {!readOnly ? (
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: pages.includes(preview) }}
                onPress={() => toggle(preview)}
                className="min-h-11 justify-center"
              >
                <Text className="text-primary font-semibold">
                  {pages.includes(preview) ? "Deselect page" : "Select page"}
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              disabled={data.indexOf(preview) === data.length - 1}
              onPress={() => setPreview(data[data.indexOf(preview) + 1])}
              className="min-h-11 justify-center disabled:opacity-30"
            >
              <Text className="text-primary font-semibold">Next</Text>
            </Pressable>
          </View>
        </>
      ) : (
        <>
          <View className="px-6 pt-5 pb-3 gap-2">
            <Text className="font-semibold text-zinc-800" numberOfLines={1}>
              {document.name}
            </Text>
            {!readOnly && maxPages === 20 ? (
              <Text className="text-zinc-600">
                Select the pages containing the scheme of work. Hold a page to
                preview it.
              </Text>
            ) : null}
            <Text className="text-sm text-zinc-500">
              {readOnly
                ? `${data.length} pages`
                : `${pages.length} of ${maxPages} selected`}
            </Text>
          </View>
          <FlatList
            data={data}
            numColumns={2}
            keyExtractor={(page) => String(page)}
            initialNumToRender={6}
            windowSize={5}
            contentContainerStyle={{ padding: 24, gap: 20 }}
            columnWrapperStyle={{ gap: 16 }}
            renderItem={({ item }) => {
              const checked = pages.includes(item);
              const disabled =
                !readOnly && !checked && pages.length >= maxPages;
              return (
                <View style={{ width: "47.5%" }}>
                  <Pressable
                    accessibilityRole={readOnly ? "button" : "checkbox"}
                    accessibilityLabel={`Page ${item}`}
                    accessibilityHint="Hold to preview this page"
                    accessibilityState={{ checked, disabled }}
                    disabled={disabled}
                    onPress={() => (readOnly ? setPreview(item) : toggle(item))}
                    onLongPress={() => setPreview(item)}
                    style={{ opacity: disabled ? 0.45 : 1 }}
                  >
                    <View
                      style={{
                        borderWidth: 2,
                        borderColor:
                          checked && !readOnly ? "#7848FF" : "#E4E4E7",
                        borderRadius: 14,
                        overflow: "hidden",
                      }}
                    >
                      <PageImage
                        documentId={document.id}
                        localUri={document.localUri}
                        page={item}
                        token={token}
                        isPublic={document.isPublic}
                      />
                    </View>
                    <View className="flex-row items-center justify-between mt-3">
                      <Text className="font-semibold text-zinc-800">
                        Page {item}
                      </Text>
                      {!readOnly ? (
                        <Ionicons
                          name={
                            checked ? "checkmark-circle" : "ellipse-outline"
                          }
                          size={23}
                          color={checked ? "#7848FF" : "#A1A1AA"}
                        />
                      ) : null}
                    </View>
                  </Pressable>
                </View>
              );
            }}
          />
          {!readOnly ? (
            <View className="px-6 py-4 border-t border-zinc-100">
              <Pressable
                accessibilityRole="button"
                disabled={!pages.length}
                onPress={() => onConfirm(pages)}
                className="min-h-14 bg-primary rounded-full items-center justify-center disabled:opacity-40"
              >
                <Text className="text-white font-semibold">
                  Use {pages.length || ""}{" "}
                  {pages.length === 1 ? "page" : "pages"}
                </Text>
              </Pressable>
            </View>
          ) : null}
        </>
      )}
    </View>
  );
}
