import { fetch } from "expo/fetch";
import { baseUrl, request, tokenStore } from "./auth";

export type ChatMessage = {
  id: number;
  role: "user" | "model";
  text: string;
  pages: number[];
  createdAt: string;
  quizId?: string | null;
};
export type ChatHistory = { messages: ChatMessage[]; hasMore: boolean };
export type Conversation = {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
};
export type ConversationHistory = {
  conversations: Conversation[];
  hasMore: boolean;
};

export async function listConversations(courseId: string, before?: string) {
  const token = await tokenStore.get();
  if (!token) throw new Error("Sign in to continue.");
  return request<ConversationHistory>(
    `courses/${courseId}/chat${before ? `?before=${encodeURIComponent(before)}` : ""}`,
    "GET",
    undefined,
    token,
  );
}

export async function createConversation(courseId: string) {
  const token = await tokenStore.get();
  if (!token) throw new Error("Sign in to continue.");
  return request<Conversation>(
    `courses/${courseId}/chat`,
    "POST",
    undefined,
    token,
  );
}
export type ChatEvent =
  | { type: "delta"; text: string }
  | { type: "pages"; pages: number[] }
  | { type: "done"; messages: ChatMessage[] }
  | { type: "error"; message: string };

export async function chatHistory(
  courseId: string,
  chatId: string,
  before?: number,
) {
  const token = await tokenStore.get();
  if (!token) throw new Error("Sign in to continue.");
  return request<ChatHistory>(
    `courses/${courseId}/chat/${chatId}/messages${before ? `?before=${before}` : ""}`,
    "GET",
    undefined,
    token,
  );
}

export async function sendChat(
  courseId: string,
  chatId: string,
  text: string,
  pages: number[],
  signal: AbortSignal,
  onEvent: (event: ChatEvent) => void,
) {
  const token = await tokenStore.get();
  if (!baseUrl || !token) throw new Error("Sign in to continue.");
  const response = await fetch(
    `${baseUrl}/courses/${courseId}/chat/${chatId}/messages`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ text, pages }),
      signal,
    },
  );
  if (!response.ok) {
    const error = (await response.json().catch(() => ({}))) as {
      message?: string;
    };
    throw new Error(error.message ?? "Could not send your message.");
  }
  if (!response.body) throw new Error("The response stream is unavailable.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let completed = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      let end: number;
      while ((end = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 1);
        if (!line.trim()) continue;
        const event = JSON.parse(line) as ChatEvent;
        if (event.type === "error") throw new Error(event.message);
        if (event.type === "done") completed = true;
        onEvent(event);
      }
      if (done) break;
    }
    if (!completed) throw new Error("Response interrupted. Try again.");
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
