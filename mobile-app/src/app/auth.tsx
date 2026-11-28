import { router, Stack } from "expo-router";
import { type ComponentRef, useRef, useState } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "@/components/text";
import { useAuth } from "@/providers/auth-provider";

const artwork = require("@/assets/images/microphone-onboarding.png");

export default function Auth() {
  const { signIn } = useAuth();
  const [busy, setBusy] = useState(false);
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const passwordInput = useRef<ComponentRef<typeof TextInput>>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [message, setMessage] = useState<string>();

  async function submit() {
    if (busy) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setMessage("Enter a valid email address.");
      return;
    }
    if (!password) {
      setMessage("Enter your password.");
      return;
    }
    if (!signingIn && password.length < 8) {
      setMessage("Use at least 8 characters for your password.");
      return;
    }
    setBusy(true);
    setMessage(undefined);
    try {
      await signIn(email.trim().toLowerCase(), password, !signingIn);
      setPassword("");
      router.replace("./(tabs)");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not sign in. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  function switchMode() {
    setSigningIn(!signingIn);
    setPassword("");
    setPasswordVisible(false);
    setMessage(undefined);
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: "#090D19" }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <Stack.Screen options={{ statusBarStyle: "light" }} />
      <ScrollView
        contentContainerStyle={{ flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        bounces={false}
      >
        <View
          style={{
            height: Math.max(230, height * 0.45),
            paddingTop: insets.top,
            alignItems: "center",
          }}
        >
          <Image
            source={artwork}
            resizeMode="contain"
            style={{ width: "100%", height: "100%", maxWidth: 400 }}
          />
        </View>
        <View
          className="flex-1 items-center bg-[#F5F6FB] rounded-t-[40px] px-7 pt-9"
          style={{ paddingBottom: Math.max(insets.bottom, 24) }}
        >
          <Text className="text-[30px] leading-10 font-semibold text-center text-zinc-950">
            {signingIn ? "Welcome back" : "Create your account"}
          </Text>
          <View className="w-full max-w-lg mt-8 gap-5">
            <View className="gap-2">
              <Text
                nativeID="email-label"
                className="text-sm font-semibold text-zinc-800"
              >
                Email
              </Text>
              <View className="h-14 justify-center rounded-2xl border border-zinc-200 bg-white px-4">
                <TextInput
                  accessibilityLabel="Email"
                  accessibilityLabelledBy="email-label"
                  className="text-[16px] font-sans text-zinc-950 p-0"
                  placeholder="you@example.com"
                  placeholderTextColor="#9CA3AF"
                  value={email}
                  editable={!busy}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  autoComplete="email"
                  textContentType="emailAddress"
                  returnKeyType="next"
                  onSubmitEditing={() => passwordInput.current?.focus()}
                />
              </View>
            </View>
            <View className="gap-2">
              <Text
                nativeID="password-label"
                className="text-sm font-semibold text-zinc-800"
              >
                Password
              </Text>
              <View className="h-14 flex-row items-center rounded-2xl border border-zinc-200 bg-white px-4">
                <View className="flex-1 justify-center">
                  <TextInput
                    ref={passwordInput}
                    accessibilityLabel="Password"
                    accessibilityLabelledBy="password-label"
                    className="text-[16px] font-sans text-zinc-950 p-0"
                    placeholder={
                      signingIn ? "Enter your password" : "Create a password"
                    }
                    placeholderTextColor="#9CA3AF"
                    value={password}
                    editable={!busy}
                    onChangeText={setPassword}
                    secureTextEntry={!passwordVisible}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete={
                      signingIn ? "current-password" : "new-password"
                    }
                    textContentType={signingIn ? "password" : "newPassword"}
                    returnKeyType="go"
                    onSubmitEditing={submit}
                  />
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    passwordVisible ? "Hide password" : "Show password"
                  }
                  onPress={() => setPasswordVisible(!passwordVisible)}
                  className="min-h-11 justify-center pl-3"
                >
                  <Text className="text-primary text-sm font-semibold">
                    {passwordVisible ? "Hide" : "Show"}
                  </Text>
                </Pressable>
              </View>
            </View>
            {message ? (
              <Text accessibilityRole="alert" className="text-sm text-red-700">
                {message}
              </Text>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={submit}
              disabled={busy}
              accessibilityState={{ disabled: busy, busy }}
              className="mt-3 bg-primary rounded-full min-h-14 items-center justify-center px-6 py-4 active:opacity-80"
            >
              <Text className="text-white text-lg font-semibold">
                {busy ? "Please wait…" : signingIn ? "Sign in" : "Sign up"}
              </Text>
            </Pressable>
            <View className="flex-row flex-wrap items-center justify-center gap-1">
              <Text className="text-zinc-600 text-sm">
                {signingIn ? "New to Caela?" : "Already have an account?"}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={switchMode}
                disabled={busy}
                className="min-h-11 justify-center px-1"
              >
                <Text className="text-primary text-sm font-semibold">
                  {signingIn ? "Sign up" : "Sign in"}
                </Text>
              </Pressable>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.replace("./(tabs)")}
              disabled={busy}
              className="min-h-11 items-center justify-center"
            >
              <Text className="text-zinc-500 text-sm font-semibold">
                Explore Caela
              </Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
