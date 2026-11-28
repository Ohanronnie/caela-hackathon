import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { initialRecordingState, LectureRecorder } from "@/lib/lecture-stream";

export function useLectureRecorder() {
  const [state, setState] = useState(initialRecordingState);
  const [recorder] = useState(() => new LectureRecorder(setState));
  const retryCount = useRef(0);
  useEffect(() => {
    recorder.activate();
    const subscription = AppState.addEventListener("change", (next) => {
      if (
        (next !== "active" && recorder.state.status === "recording") ||
        (next === "background" && recorder.state.status === "connecting")
      )
        void recorder.pause();
    });
    return () => {
      subscription.remove();
      recorder.dispose();
    };
  }, [recorder]);
  useEffect(() => {
    if (state.status === "recording") retryCount.current = 0;
    if (
      state.status !== "paused" ||
      !state.reconnecting ||
      AppState.currentState !== "active"
    )
      return;
    const delay = Math.min(1000 * 2 ** retryCount.current++, 30000);
    const retry = setTimeout(() => void recorder.start(), delay);
    return () => clearTimeout(retry);
  }, [recorder, state.status, state.reconnecting]);
  return { ...state, recorder };
}
