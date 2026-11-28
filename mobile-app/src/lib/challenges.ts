import { request, tokenStore } from "./auth";
import type { Quiz } from "./quizzes";

export type ChallengeSummary = {
  startsAt: string;
  endsAt: string;
  count: number;
  seconds: number;
  canJoin: boolean;
  participants: number;
  leaderboard: { id: string; name: string; score: number; rank: number }[];
  attempt: {
    id: string;
    finished: boolean;
    score: number | null;
    rank: number | null;
  } | null;
};

export async function getChallenge(documentId: string) {
  const token = await tokenStore.get();
  return request<ChallengeSummary>(
    `documents/${documentId}/challenge${token ? "/mine" : ""}`,
    "GET",
    undefined,
    token ?? undefined,
  );
}

export async function joinChallenge(documentId: string) {
  const token = await tokenStore.get();
  if (!token) throw new Error("Sign in to join the challenge.");
  return request<{ id: string }>(
    `documents/${documentId}/challenge/join`,
    "POST",
    undefined,
    token,
    150000,
  );
}

export async function challengeRequest(id: string, action?: object) {
  const token = await tokenStore.get();
  if (!token) throw new Error("Sign in to continue.");
  return request<Quiz>(
    `challenge-attempts/${id}`,
    action ? "POST" : "GET",
    action,
    token,
  );
}
