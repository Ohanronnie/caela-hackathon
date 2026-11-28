import { Platform } from "react-native";
import { File } from "expo-file-system";
import type { DocumentPickerAsset } from "expo-document-picker";
import { PDFDocument } from "pdf-lib";
import { baseUrl } from "./auth";

export type CourseDocument = {
  id: string;
  name: string;
  pageCount: number;
  schemePages?: number[];
  localUri?: string;
  isPublic?: boolean;
  challengeDocumentId?: string | null;
  sourceDocumentId?: string | null;
  courseName?: string | null;
  courseCode?: string | null;
  course?: { name: string; code: string } | null;
};

export type LocalCourseDocument = CourseDocument & {
  asset: DocumentPickerAsset;
};

export function appendDocument(data: FormData, asset: DocumentPickerAsset) {
  if (Platform.OS === "web") {
    if (!asset.file) throw new Error("Choose the PDF again.");
    data.append("file", asset.file, asset.name);
  } else {
    const file = new File(asset.uri);
    if (!file.exists)
      throw new Error(
        "The selected PDF is no longer available. Choose it again.",
      );
    if (file.size === 0)
      throw new Error("The selected PDF is empty. Choose another file.");
    data.append("file", file, asset.name);
  }
}

export async function prepareDocument(
  asset: DocumentPickerAsset,
): Promise<LocalCourseDocument> {
  const bytes =
    Platform.OS === "web"
      ? new Uint8Array(await asset.file!.arrayBuffer())
      : await new File(asset.uri).bytes();
  if (bytes.length > 20 * 1024 * 1024)
    throw new Error("Choose a PDF smaller than 20 MB.");
  let pdf: PDFDocument;
  try {
    pdf = await PDFDocument.load(bytes);
  } catch {
    throw new Error("Choose a valid, unencrypted PDF.");
  }
  const pageCount = pdf.getPageCount();
  if (!pageCount || pageCount > 500)
    throw new Error("Choose a PDF with 1–500 pages.");
  return {
    id: asset.uri,
    name: asset.name,
    pageCount,
    localUri: asset.uri,
    asset,
  };
}

export const pageSource = (
  id: string,
  page: number,
  token: string,
  large = false,
) => ({
  uri: `${baseUrl}/documents/${token ? "" : "public/"}${id}/pages/${page}?large=${large}`,
  ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
});
