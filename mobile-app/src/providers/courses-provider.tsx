import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { request, tokenStore } from "@/lib/auth";
import { useAuth } from "./auth-provider";
import {
  appendDocument,
  type CourseDocument,
  type LocalCourseDocument,
} from "@/lib/documents";

export type Course = {
  id: string;
  name: string;
  code: string;
  createdAt: string;
  document: CourseDocument | null;
};
type CoursesContextValue = {
  courses: Course[];
  loading: boolean;
  error: string | undefined;
  reload: () => Promise<void>;
  addCourse: (
    name: string,
    code: string,
    document?: LocalCourseDocument,
    schemePages?: number[],
  ) => Promise<void>;
};
const CoursesContext = createContext<CoursesContextValue | null>(null);

export function CoursesProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  return (
    <CourseStore key={user?.id ?? "guest"} signedIn={!!user}>
      {children}
    </CourseStore>
  );
}

function CourseStore({
  children,
  signedIn,
}: {
  children: ReactNode;
  signedIn: boolean;
}) {
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(signedIn);
  const [error, setError] = useState<string>();

  async function reload() {
    if (!signedIn) return;
    setLoading(true);
    setError(undefined);
    try {
      const token = await tokenStore.get();
      if (!token) throw new Error("Sign in to view your courses.");
      setCourses(await request<Course[]>("courses", "GET", undefined, token));
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Could not load courses.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!signedIn) return;
    let active = true;
    async function load() {
      try {
        const token = await tokenStore.get();
        if (!token) throw new Error("Sign in to view your courses.");
        const items = await request<Course[]>(
          "courses",
          "GET",
          undefined,
          token,
        );
        if (active) setCourses(items);
      } catch (error) {
        if (active)
          setError(
            error instanceof Error ? error.message : "Could not load courses.",
          );
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [signedIn]);

  async function addCourse(
    name: string,
    code: string,
    document?: LocalCourseDocument,
    schemePages?: number[],
  ) {
    const token = await tokenStore.get();
    if (!signedIn || !token) throw new Error("Sign in to add a course.");
    let body: FormData | { name: string; code: string } = { name, code };
    if (document) {
      body = new FormData();
      body.append("name", name);
      body.append("code", code);
      body.append("schemePages", JSON.stringify(schemePages));
      appendDocument(body, document.asset);
    }
    const course = await request<Course>("courses", "POST", body, token);
    setCourses((items) => [
      course,
      ...items.filter((item) => item.id !== course.id),
    ]);
  }

  return (
    <CoursesContext.Provider
      value={{ courses, loading, error, reload, addCourse }}
    >
      {children}
    </CoursesContext.Provider>
  );
}

export function useCourses() {
  const context = useContext(CoursesContext);
  if (!context) throw new Error("useCourses requires CoursesProvider");
  return context;
}
