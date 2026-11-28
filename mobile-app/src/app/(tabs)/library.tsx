import { router } from "expo-router";
import { useState } from "react";
import { Pressable } from "react-native";
import { Text } from "@/components/text";
import { StudyScreen } from "@/components/study-ui";
import { CreateCourseModal } from "@/components/create-course-modal";
import { useAuth } from "@/providers/auth-provider";
import { LibraryDocuments } from "@/components/library-documents";

export default function Library() {
  const { user } = useAuth();
  const [creatingCourse, setCreatingCourse] = useState(false);
  return (
    <>
      <StudyScreen
        title="Library"
        action={
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              user ? setCreatingCourse(true) : router.push("../auth")
            }
            className="min-h-11 justify-center"
          >
            <Text className="font-semibold text-primary">Add course</Text>
          </Pressable>
        }
      >
        <LibraryDocuments />
      </StudyScreen>
      <CreateCourseModal
        visible={creatingCourse}
        onClose={() => setCreatingCourse(false)}
      />
    </>
  );
}
