import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { ApiError, authApi, tokenStore, type User } from "@/lib/auth";

type AuthContextValue = {
  user: User | null;
  ready: boolean;
  signIn: (
    email: string,
    password: string,
    registering: boolean,
  ) => Promise<void>;
  signOut: () => Promise<void>;
};
const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    async function restore() {
      try {
        const token = await tokenStore.get();
        if (token) setUser(await authApi.me(token));
      } catch (error) {
        if (error instanceof ApiError && error.status === 401)
          await tokenStore.clear();
      } finally {
        setReady(true);
      }
    }
    void restore();
  }, []);

  async function signIn(email: string, password: string, registering: boolean) {
    const result = await (registering
      ? authApi.register(email, password)
      : authApi.login(email, password));
    await tokenStore.set(result.accessToken);
    setUser(result.user);
  }

  async function signOut() {
    const token = await tokenStore.get();
    if (token) {
      try {
        await authApi.logout(token);
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 401)) throw error;
      }
    }
    await tokenStore.clear();
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, ready, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth requires AuthProvider");
  return context;
}
