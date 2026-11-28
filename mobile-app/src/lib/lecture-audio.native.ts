import { Directory, File, Paths } from "expo-file-system";

const directory = new Directory(Paths.document, "lectures");

type LectureDraft = { transcript: string; durationMs: number };
export function readLectureDraft(id: string): LectureDraft | undefined {
  const file = new File(directory, `${id}.draft.json`);
  return file.exists
    ? (JSON.parse(file.textSync()) as LectureDraft)
    : undefined;
}
export function saveLectureDraft(id: string, draft: LectureDraft) {
  directory.create({ idempotent: true, intermediates: true });
  new File(directory, `${id}.draft.json`).write(JSON.stringify(draft));
}

export function lectureAudio(id: string): string[] {
  const manifest = new File(directory, `${id}.json`);
  if (!manifest.exists) return [];
  const names = JSON.parse(manifest.textSync()) as string[];
  return names
    .map((name) => new File(directory, name))
    .filter((file) => file.exists)
    .map((file) => file.uri);
}

export function saveLectureAudio(id: string, paths: string[]) {
  directory.create({ idempotent: true, intermediates: true });
  new File(directory, `${id}.json`).write(
    JSON.stringify(paths.map((path) => path.slice(path.lastIndexOf("/") + 1))),
  );
}
