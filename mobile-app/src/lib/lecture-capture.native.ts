import { AppState } from "react-native";
import { Directory, Paths } from "expo-file-system";
import type { LectureCapture } from "./lecture-capture";

export async function createLectureCapture(): Promise<LectureCapture> {
  let speech: typeof import("expo-speech-recognition");
  try {
    speech = await import("expo-speech-recognition");
  } catch {
    throw new Error("Rebuild the native app to enable speech recognition.");
  }
  const recognition = speech.ExpoSpeechRecognitionModule;
  const permission = await recognition.requestPermissionsAsync();
  if (!permission.granted)
    throw new Error(
      "Allow microphone and speech recognition access in Settings.",
    );
  if (!recognition.isRecognitionAvailable())
    throw new Error("Speech recognition is unavailable on this device.");
  if (!recognition.supportsRecording())
    throw new Error(
      "Recording with transcription requires iOS or Android 13 or later.",
    );
  const directory = new Directory(Paths.document, "lectures");
  directory.create({ idempotent: true, intermediates: true });
  const paths: string[] = [];
  const subscriptions: { remove: () => void }[] = [];
  let active = false;
  let listening = false;
  let restart: ReturnType<typeof setTimeout> | undefined;
  let ended: (() => void) | undefined;
  let onText: (text: string, final: boolean) => void;
  let onError: (message: string) => void;
  function startSession() {
    if (!active || AppState.currentState !== "active") return;
    listening = true;
    recognition.start({
      lang: "en-US",
      interimResults: true,
      continuous: true,
      requiresOnDeviceRecognition: recognition.supportsOnDeviceRecognition(),
      addsPunctuation: true,
      iosTaskHint: "dictation",
      recordingOptions: {
        persist: true,
        outputDirectory: directory.uri,
        outputSampleRate: 16000,
        outputEncoding: "pcmFormatInt16",
      },
    });
  }
  return {
    async start(text, error) {
      onText = text;
      onError = error;
      if (AppState.currentState !== "active")
        throw new Error("Return to Caela to start recording.");
      subscriptions.push(
        recognition.addListener("result", (event) => {
          const result = event.results[0]?.transcript;
          if (result) onText(result, event.isFinal);
        }),
        recognition.addListener("audioend", (event) => {
          if (event.uri && !paths.includes(event.uri)) paths.push(event.uri);
        }),
        recognition.addListener("error", (event) => {
          if (
            !active ||
            event.error === "no-speech" ||
            event.error === "speech-timeout"
          )
            return;
          active = false;
          onError(
            event.message ||
              "Speech recognition stopped. Tap Resume to continue.",
          );
        }),
        recognition.addListener("end", () => {
          listening = false;
          ended?.();
          if (active && AppState.currentState === "active") {
            onText("", true);
            restart = setTimeout(() => {
              try {
                startSession();
              } catch (cause) {
                active = false;
                onError(
                  cause instanceof Error
                    ? cause.message
                    : "Could not restart speech recognition.",
                );
              }
            }, 300);
          }
        }),
      );
      active = true;
      startSession();
    },
    async stop() {
      active = false;
      clearTimeout(restart);
      try {
        if (listening)
          await new Promise<void>((resolve) => {
            const deadline = setTimeout(() => {
              recognition.abort();
              resolve();
            }, 5000);
            ended = () => {
              clearTimeout(deadline);
              resolve();
            };
            recognition.stop();
          });
        return paths;
      } finally {
        ended = undefined;
        subscriptions.forEach((subscription) => subscription.remove());
      }
    },
  };
}
