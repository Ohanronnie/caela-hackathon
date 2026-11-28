import { request, tokenStore } from "./auth";

export type QuizQuestion = {
  prompt: string;
  choices: string[];
  submitted: string | null;
  feedback: {
    correct: boolean;
    answer: string;
    explanation: string;
    pages: number[];
  } | null;
};
export type Quiz = {
  id: string;
  title: string;
  revision: number;
  serverTime: number;
  availableQuestions: number;
  count: number;
  seconds: number;
  feedback: "each" | "end";
  started: boolean;
  deadline: number | null;
  index: number;
  finish: "completed" | "expired" | null;
  questions: QuizQuestion[];
  score: { correct: number; missed: number; unanswered: number } | null;
  rank?: number | null;
};
export async function quizRequest<T = Quiz>(
  id: string,
  action?: object,
  suffix = "",
) {
  const token = await tokenStore.get();
  if (!token) throw new Error("Sign in to continue.");
  return request<T>(
    `quizzes/${id}${suffix}`,
    action ? "POST" : "GET",
    action,
    token,
  );
}
