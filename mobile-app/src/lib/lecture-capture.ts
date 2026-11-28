import { baseUrl, tokenStore } from "./auth";
import { storeLectureAudio } from "./lecture-audio";

export type LectureCapture = {
  start: (
    onText: (text: string, final: boolean) => void,
    onError: (message: string) => void,
    lectureId: string,
  ) => Promise<void>;
  stop: () => Promise<string[]>;
};

export async function createLectureCapture(): Promise<LectureCapture> {
  if (
    !navigator.mediaDevices?.getUserMedia ||
    typeof MediaRecorder === "undefined"
  )
    throw new Error(
      "Recording requires a supported browser on HTTPS or localhost.",
    );
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (cause) {
    throw new Error(
      cause instanceof DOMException && cause.name === "NotAllowedError"
        ? "Allow microphone access in your browser's site settings, then try again."
        : "Could not open your microphone. Check that it is connected and available.",
    );
  }
  const mimeType = [
    "audio/webm;codecs=opus",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ].find((type) => MediaRecorder.isTypeSupported(type));
  const paths: string[] = [];
  let recorder: MediaRecorder | undefined;
  let active = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending = Promise.resolve();
  let stopped: Promise<void> = Promise.resolve();
  let socket: WebSocket | undefined;
  let context: AudioContext | undefined;
  let processor: AudioWorkletNode | undefined;
  let ended = () => {};
  let sessionEnded = Promise.resolve();
  return {
    async start(onText, onError, lectureId) {
      active = true;
      const token = await tokenStore.get();
      if (!token) throw new Error("Sign in to record a lecture.");
      if (!baseUrl) throw new Error("Configure the Caela backend address.");
      context = new AudioContext({ sampleRate: 16000 });
      await context.audioWorklet.addModule("/lecture-pcm-worklet.js");
      await context.resume();
      if (context.sampleRate !== 16000)
        throw new Error(
          "This browser cannot capture audio at the required sample rate.",
        );
      socket = new WebSocket(
        `${baseUrl.replace(/^http/, "ws")}/lectures/transcribe-stream`,
      );
      const connection = socket;
      let transcript = "";
      sessionEnded = new Promise<void>((resolve) => {
        ended = resolve;
      });
      await new Promise<void>((resolve, reject) => {
        let ready = false;
        const timeout = setTimeout(
          () =>
            reject(
              new Error(
                "Live transcription took too long to connect. Try again.",
              ),
            ),
          20000,
        );
        connection.onopen = () =>
          connection.send(JSON.stringify({ type: "start", token, lectureId }));
        connection.onmessage = (event) => {
          const message = JSON.parse(event.data) as {
            type: string;
            text?: string;
            transcript?: string;
            message?: string;
          };
          if (message.type === "ready") {
            ready = true;
            clearTimeout(timeout);
            resolve();
          } else if (message.type === "interim") {
            onText(message.text ?? "", false);
          } else if (
            message.type === "transcript" ||
            message.type === "paused"
          ) {
            const next = message.transcript ?? transcript;
            const text = next.slice(transcript.length).trim();
            if (text) onText(text, true);
            transcript = next;
            if (message.type === "paused") ended();
          } else if (message.type === "error") {
            const error =
              message.message ?? "Live transcription was interrupted.";
            if (ready) {
              if (active) onError(error);
            } else {
              clearTimeout(timeout);
              reject(new Error(error));
            }
          }
        };
        connection.onerror = () => {
          const error =
            "Could not connect live transcription. Check your connection and resume.";
          if (ready) {
            if (active) onError(error);
          } else {
            clearTimeout(timeout);
            reject(new Error(error));
          }
        };
        connection.onclose = () => {
          clearTimeout(timeout);
          ended();
          if (!ready)
            reject(
              new Error("Live transcription disconnected before it was ready."),
            );
          else if (active)
            onError(
              "Live transcription disconnected. Tap Resume to reconnect.",
            );
        };
      });
      processor = new AudioWorkletNode(context, "lecture-pcm");
      processor.port.onmessage = (event: MessageEvent<ArrayBuffer>) => {
        if (!active || connection.readyState !== WebSocket.OPEN) return;
        if (connection.bufferedAmount > 512000) {
          onError(
            "Your connection cannot keep up with live audio. Recording has paused.",
          );
          return;
        }
        connection.send(event.data);
      };
      context.createMediaStreamSource(stream).connect(processor);
      processor.connect(context.destination);
      const beginSegment = () => {
        const chunks: Blob[] = [];
        const segment = new MediaRecorder(
          stream,
          mimeType ? { mimeType } : undefined,
        );
        recorder = segment;
        segment.ondataavailable = (event) => {
          if (event.data.size) chunks.push(event.data);
        };
        stopped = new Promise<void>((resolve) => {
          segment.onstop = () => {
            const blob = new Blob(chunks, { type: segment.mimeType });
            // Keep durable audio segments while the worklet streams continuously.
            if (active) beginSegment();
            pending = pending
              .then(async () => {
                if (!blob.size) return;
                paths.push(await storeLectureAudio(lectureId, blob));
              })
              .catch((cause: unknown) => {
                onError(
                  cause instanceof Error
                    ? cause.message
                    : "Could not save the recording.",
                );
              });
            resolve();
          };
        });
        segment.onerror = () =>
          onError(
            "Microphone recording failed. Check your microphone and resume.",
          );
        segment.start();
        timer = setTimeout(() => {
          if (segment.state === "recording") segment.stop();
        }, 15000);
      };
      stream.getAudioTracks().forEach((track) => {
        track.onended = () => {
          if (active)
            onError(
              "Microphone access ended. Reconnect your microphone and resume.",
            );
        };
      });
      beginSegment();
    },
    async stop() {
      active = false;
      clearTimeout(timer);
      if (recorder && recorder.state !== "inactive") recorder.stop();
      stream.getTracks().forEach((track) => track.stop());
      processor?.disconnect();
      if (context && context.state !== "closed") await context.close();
      if (socket?.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: "pause" }));
        let deadline: ReturnType<typeof setTimeout> | undefined;
        await Promise.race([
          sessionEnded,
          new Promise<void>((resolve) => {
            deadline = setTimeout(resolve, 20000);
          }),
        ]);
        clearTimeout(deadline);
      }
      socket?.close();
      await stopped;
      await pending;
      return paths;
    },
  };
}
