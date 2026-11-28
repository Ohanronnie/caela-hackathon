import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { fetch } from "expo/fetch";

export type User = { id: string; email: string; createdAt: string };
type AuthResult = { user: User; accessToken: string; expiresAt: string };
export const baseUrl = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, "");
const key = "caela.session";

export const tokenStore = {
  get: async () => {
    if (Platform.OS !== "web") return SecureStore.getItemAsync(key);
    if (typeof window === "undefined") return null;
    return window.localStorage.getItem(key);
  },
  set: async (token: string) => {
    if (Platform.OS === "web") {
      window.localStorage.setItem(key, token);
    } else await SecureStore.setItemAsync(key, token);
  },
  clear: async () => {
    if (Platform.OS === "web") {
      window.localStorage.removeItem(key);
    } else await SecureStore.deleteItemAsync(key);
  },
};

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export async function request<T>(
  path: string,
  method: string,
  body?: unknown,
  token?: string,
  timeoutMs?: number,
): Promise<T> {
  if (!baseUrl)
    throw new Error("Set EXPO_PUBLIC_API_URL to your Caela backend address.");
  let response: Awaited<ReturnType<typeof fetch>>;
  try {
    response = await fetch(`${baseUrl}/${path}`, {
      method,
      headers: {
        ...(body instanceof FormData
          ? {}
          : { "Content-Type": "application/json" }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body:
        body instanceof FormData
          ? body
          : body === undefined
            ? undefined
            : JSON.stringify(body),
      signal: AbortSignal.timeout(
        timeoutMs ?? (body instanceof FormData ? 60000 : 15000),
      ),
    });
  } catch (error) {
    if (__DEV__) console.error(`Caela ${method} ${path} failed`, error);
    if (
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError")
    ) {
      throw new Error("The request took too long. Try again.");
    }
    throw new Error(
      "Could not reach Caela. Check your connection and try again.",
    );
  }
  if (!response.ok) {
    const error = (await response.json().catch(() => ({}))) as {
      message?: string | string[];
    };
    throw new ApiError(
      Array.isArray(error.message)
        ? error.message.join("\n")
        : (error.message ?? "Something went wrong. Try again."),
      response.status,
    );
  }
  return response.status === 204 ? (undefined as T) : response.json();
}

export const authApi = {
  register: (email: string, password: string) =>
    request<AuthResult>("auth/register", "POST", { email, password }),
  login: (email: string, password: string) =>
    request<AuthResult>("auth/login", "POST", { email, password }),
  me: (token: string) => request<User>("auth/me", "GET", undefined, token),
  logout: (token: string) =>
    request<void>("auth/logout", "POST", undefined, token),
};
