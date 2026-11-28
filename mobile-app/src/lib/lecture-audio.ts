import { get, set } from "idb-keyval";

type LectureDraft = { transcript: string; durationMs: number };
const audioKeys = new Map<string, string>();

export function readLectureDraft(id: string): LectureDraft | undefined {
  if (typeof window === "undefined") return undefined;
  const draft = window.localStorage.getItem(`caela.lecture.${id}.draft`);
  return draft ? (JSON.parse(draft) as LectureDraft) : undefined;
}

export function saveLectureDraft(id: string, draft: LectureDraft) {
  window.localStorage.setItem(
    `caela.lecture.${id}.draft`,
    JSON.stringify(draft),
  );
}

export async function lectureAudio(id: string): Promise<string[]> {
  if (typeof window === "undefined") return [];
  const paths = window.localStorage.getItem(`caela.lecture.${id}.audio`);
  const keys = paths ? (JSON.parse(paths) as string[]) : [];
  const urls: string[] = [];
  for (const key of keys) {
    const blob = await get<Blob>(key);
    if (!blob) continue;
    const url = URL.createObjectURL(blob);
    audioKeys.set(url, key);
    urls.push(url);
  }
  return urls;
}

export async function storeLectureAudio(
  id: string,
  blob: Blob,
): Promise<string> {
  const key = `caela.audio.${crypto.randomUUID()}`;
  await set(key, blob);
  const manifest = `caela.lecture.${id}.audio`;
  const keys = JSON.parse(
    window.localStorage.getItem(manifest) ?? "[]",
  ) as string[];
  window.localStorage.setItem(manifest, JSON.stringify([...keys, key]));
  const url = URL.createObjectURL(blob);
  audioKeys.set(url, key);
  return url;
}

export function saveLectureAudio(id: string, paths: string[]) {
  window.localStorage.setItem(
    `caela.lecture.${id}.audio`,
    JSON.stringify(paths.map((path) => audioKeys.get(path)).filter(Boolean)),
  );
}
