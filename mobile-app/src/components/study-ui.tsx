import Ionicons from "@expo/vector-icons/Ionicons";
import { type ReactNode } from "react";
import { Pressable, ScrollView, View } from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { Text } from "@/components/text";

export const chats = [
  { title: "VECTORS", source: "MTH 103 Pdf_compressed" },
  {
    title: "Vectors and Fundamental Laws of Mechanics",
    source: "PHY 101 PDF_compressed (2)",
  },
];

export function StudyScreen({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={{ flex: 1, backgroundColor: "white" }}
    >
      <View className="px-6 pt-4 pb-5 flex-row items-center justify-between border-b border-zinc-100">
        <Text className="text-[32px] font-bold text-[#252522]">{title}</Text>
        {action}
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          padding: 24,
          paddingBottom: insets.bottom + 110,
          gap: 28,
        }}
      >
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function StudyRow({
  title,
  source,
  book = false,
  compact = false,
  onPress,
}: {
  title: string;
  source: string;
  book?: boolean;
  compact?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className={`flex-row items-center border-b border-zinc-100 active:opacity-60 ${compact ? "gap-3 py-3" : "gap-3.5 py-5"}`}
    >
      <View
        style={{
          width: compact ? 40 : book ? 60 : 44,
          height: compact ? 40 : book ? 60 : 44,
          borderRadius: compact ? 12 : book ? 30 : 14,
          backgroundColor: "#F2EDFF",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Ionicons
          name={book ? "book-outline" : "chatbubble-outline"}
          size={compact ? 20 : 24}
          color="#7848FF"
        />
      </View>
      <View className={`flex-1 ${compact ? "gap-0.5" : "gap-1.5"}`}>
        <Text
          className={`${compact ? "text-[15px]" : "text-[16px]"} font-semibold text-[#252522]`}
          numberOfLines={compact ? 2 : undefined}
        >
          {title}
        </Text>
        <Text className="text-[13px] text-zinc-500" numberOfLines={1}>
          {source}
        </Text>
      </View>
      <Ionicons
        name="chevron-forward"
        size={compact ? 18 : 22}
        color="#858580"
      />
    </Pressable>
  );
}
