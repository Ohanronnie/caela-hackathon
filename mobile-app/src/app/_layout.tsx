import { Stack } from "expo-router";
import {
  Manrope_200ExtraLight,
  Manrope_300Light,
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
} from "@expo-google-fonts/manrope";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import "../../global.css";
import { AuthProvider } from "@/providers/auth-provider";
import { CoursesProvider } from "@/providers/courses-provider";

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts([
    {
      fontFamily: "Manrope",
      fontDefinitions: [
        { path: Manrope_200ExtraLight, weight: 200 },
        { path: Manrope_300Light, weight: 300 },
        { path: Manrope_400Regular, weight: 400 },
        { path: Manrope_500Medium, weight: 500 },
        { path: Manrope_600SemiBold, weight: 600 },
        { path: Manrope_700Bold, weight: 700 },
        { path: Manrope_800ExtraBold, weight: 800 },
      ],
    },
  ]);

  useEffect(() => {
    if (loaded || error) {
      void SplashScreen.hideAsync();
    }
  }, [loaded, error]);

  if (error) throw error;
  if (!loaded) return null;

  return (
    <AuthProvider>
      <CoursesProvider>
        <Stack
          screenOptions={{
            headerShown: false,
            statusBarStyle: "dark",
            headerTitleStyle: { fontFamily: "Manrope" },
            headerBackTitleStyle: { fontFamily: "Manrope" },
          }}
        />
      </CoursesProvider>
    </AuthProvider>
  );
}
