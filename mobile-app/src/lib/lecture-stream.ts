import { AppState } from "react-native";
import { request, tokenStore } from "./auth";
import { createLectureCapture, type LectureCapture } from "./lecture-capture";
import {
  lectureAudio,
  saveLectureAudio,
  readLectureDraft,
  saveLectureDraft,
} from "./lecture-audio";

export type Lecture = {
  id: string;
  courseId: string | null;
  course: { id: string; name: string; code: string } | null;
  transcript: string;
  notes: string;
  equations: string;
  durationMs: number;
  createdAt: string;
  endedAt: string | null;
};
export type LectureSummary = Pick<
  Lecture,
  "id" | "course" | "createdAt" | "endedAt" | "durationMs"
>;
export type RecordingState = {
  status:
    "idle" | "connecting" | "recording" | "finishing" | "paused" | "finished";
  lectureId?: string;
  courseId?: string;
  transcript: string;
  interim: string;
  notes: string;
  equations: string;
  durationMs: number;
  processing: boolean;
  reconnecting: boolean;
  error: string | null;
  recordings: string[];
};
export const initialRecordingState: RecordingState = {
  status: "idle",
  transcript: "",
  interim: "",
  notes: "",
  equations: "",
  durationMs: 0,
  processing: false,
  reconnecting: false,
  error: null,
  recordings: [],
};

export async function savedLectures() {
  const token = await tokenStore.get();
  return token
    ? request<LectureSummary[]>("lectures", "GET", undefined, token)
    : [];
}

export class LectureRecorder {
  state: RecordingState = { ...initialRecordingState };
  private capture?: LectureCapture;
  private disposed = false;
  private operation = 0;
  private clock?: ReturnType<typeof setInterval>;
  private autosave?: ReturnType<typeof setInterval>;
  private notesTimer?: ReturnType<typeof setInterval>;
  private saving?: Promise<void>;
  private processing?: Promise<void>;
  private closing?: Promise<void>;

  constructor(private readonly onChange: (state: RecordingState) => void) {}
  activate() {
    this.disposed = false;
  }
  private update(patch: Partial<RecordingState>) {
    this.state = { ...this.state, ...patch };
    if (!this.disposed) this.onChange(this.state);
  }
  private async api<T>(path: string, method: string, body?: unknown) {
    const token = await tokenStore.get();
    if (!token) throw new Error("Sign in to access your lectures.");
    return request<T>(
      path,
      method,
      body,
      token,
      path.endsWith("/notes") ? 45000 : undefined,
    );
  }
  private text() {
    return [this.state.transcript, this.state.interim]
      .filter(Boolean)
      .join(" ");
  }
  private draft() {
    if (this.state.lectureId)
      saveLectureDraft(this.state.lectureId, {
        transcript: this.text(),
        durationMs: this.state.durationMs,
      });
  }
  async load(id: string) {
    if (!["idle", "finished"].includes(this.state.status)) return;
    this.update({ status: "connecting", error: null });
    try {
      const lecture = await this.api<Lecture>(`lectures/${id}`, "GET");
      if (this.disposed) return;
      const draft = lecture.endedAt ? undefined : readLectureDraft(id);
      const useDraft = draft && draft.durationMs >= lecture.durationMs;
      this.update({
        ...initialRecordingState,
        lectureId: id,
        courseId: lecture.courseId ?? undefined,
        transcript: useDraft ? draft.transcript : lecture.transcript,
        durationMs: useDraft ? draft.durationMs : lecture.durationMs,
        notes: lecture.notes,
        equations: lecture.equations,
        recordings: await lectureAudio(id),
        status: lecture.endedAt ? "finished" : "paused",
      });
    } catch (cause) {
      this.fail(cause);
    }
  }
  async start(courseId = this.state.courseId) {
    if (this.closing) await this.closing;
    if (this.disposed || !["idle", "paused"].includes(this.state.status))
      return;
    const operation = ++this.operation;
    this.update({
      status: "connecting",
      courseId,
      error: null,
      reconnecting: false,
    });
    try {
      const capture = await createLectureCapture();
      if (operation !== this.operation || this.disposed) {
        await capture.stop();
        return;
      }
      this.capture = capture;
      if (!this.state.lectureId) {
        if (!courseId) throw new Error("Select a course before recording.");
        const lecture = await this.api<Lecture>("lectures", "POST", {
          courseId,
        });
        this.update({ lectureId: lecture.id });
      }
      if (
        operation !== this.operation ||
        this.disposed ||
        AppState.currentState !== "active"
      ) {
        await this.stopCapture();
        this.update({ status: "paused" });
        return;
      }
      await capture.start(
        (text, final) => {
          if (final)
            this.update({
              transcript: [this.state.transcript, text || this.state.interim]
                .filter(Boolean)
                .join(" "),
              interim: "",
            });
          else this.update({ interim: text });
          this.draft();
        },
        (message) => {
          void this.pause().then(() => this.update({ error: message }));
        },
        this.state.lectureId!,
      );
      if (operation !== this.operation || this.disposed) {
        await this.stopCapture();
        return;
      }
      const began = Date.now();
      const duration = this.state.durationMs;
      this.update({ status: "recording" });
      this.clock = setInterval(() => {
        this.update({ durationMs: duration + Date.now() - began });
        if (this.state.durationMs >= 7200000) void this.stop();
      }, 1000);
      this.autosave = setInterval(() => {
        void this.save().catch((cause: unknown) =>
          this.update({ error: this.message(cause) }),
        );
      }, 5000);
      this.notesTimer = setInterval(() => {
        void this.updateNotes();
      }, 15000);
    } catch (cause) {
      await this.stopCapture().catch(() => {});
      this.fail(cause);
    }
  }
  private clearTimers() {
    clearInterval(this.clock);
    clearInterval(this.autosave);
    clearInterval(this.notesTimer);
  }
  private async stopCapture() {
    this.clearTimers();
    const capture = this.capture;
    this.capture = undefined;
    if (capture) {
      const paths = await capture.stop();
      const recordings = [...this.state.recordings, ...paths];
      this.update({ recordings });
      if (this.state.lectureId)
        saveLectureAudio(this.state.lectureId, recordings);
    }
    if (this.state.interim)
      this.update({ transcript: this.text(), interim: "" });
    this.draft();
  }
  private save(): Promise<void> {
    const previous = this.saving ?? Promise.resolve();
    const saving = previous
      .catch(() => {})
      .then(async () => {
        if (!this.state.lectureId) return;
        const snapshot = {
          transcript: this.text(),
          durationMs: Math.min(7200000, this.state.durationMs),
        };
        this.draft();
        await this.api<Lecture>(
          `lectures/${this.state.lectureId}`,
          "PATCH",
          snapshot,
        );
        this.update({ error: null });
      });
    this.saving = saving;
    return saving.finally(() => {
      if (this.saving === saving) this.saving = undefined;
    });
  }
  private async updateNotes() {
    if (this.processing) return this.processing;
    if (!this.state.lectureId || !this.text().trim()) return;
    this.update({ processing: true });
    this.processing = (async () => {
      try {
        await this.save();
        const lecture = await this.api<Lecture>(
          `lectures/${this.state.lectureId}/notes`,
          "POST",
        );
        this.update({ notes: lecture.notes, equations: lecture.equations });
      } catch (cause) {
        this.update({ error: `Notes: ${this.message(cause)}` });
      } finally {
        this.update({ processing: false });
        this.processing = undefined;
      }
    })();
    return this.processing;
  }
  async pause() {
    await this.finish(false);
  }
  async stop() {
    await this.finish(true);
  }
  private async finish(end: boolean) {
    if (this.closing) {
      await this.closing;
      if (end) await this.finish(true);
      return;
    }
    if (this.state.status === "finished" || this.state.status === "idle")
      return;
    ++this.operation;
    this.update({ status: "finishing", reconnecting: false });
    this.closing = (async () => {
      try {
        await this.stopCapture();
        if (!this.state.lectureId) {
          this.update({ status: "idle" });
          return;
        }
        await this.save();
        if (end) {
          // Finish any in-flight notes before the final snapshot is processed.
          if (this.processing) await this.processing;
          await this.updateNotes();
          await this.api<Lecture>(
            `lectures/${this.state.lectureId}/end`,
            "POST",
          );
        }
        this.update({ status: end ? "finished" : "paused" });
      } catch (cause) {
        this.fail(cause);
      } finally {
        this.closing = undefined;
      }
    })();
    await this.closing;
  }
  private message(cause: unknown) {
    return cause instanceof Error ? cause.message : "Could not save lecture.";
  }
  private fail(cause: unknown) {
    this.update({
      status: this.state.lectureId ? "paused" : "idle",
      error: this.message(cause),
      processing: false,
    });
  }
  dispose() {
    this.disposed = true;
    ++this.operation;
    this.clearTimers();
    if (!this.closing && (this.capture || this.state.status === "recording")) {
      void this.stopCapture()
        .then(() => this.save())
        .catch(() => {});
    }
  }
}
