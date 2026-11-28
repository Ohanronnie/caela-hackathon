import Ionicons from "@expo/vector-icons/Ionicons";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import { useEffect, useState } from "react";
import { Keyboard, Pressable, StyleSheet, View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { Text } from "@/components/text";

const icons = [
  "home-outline",
  "chatbubble-outline",
  "add",
  "library-outline",
  "person-circle-outline",
] as const;
const spring = { damping: 24, stiffness: 280, mass: 0.8 };

export function FluidTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets,
}: BottomTabBarProps) {
  const [width, setWidth] = useState(0);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const slot = Math.max(0, width - 10) / state.routes.length;
  const position = useSharedValue(0);
  const dragging = useSharedValue(false);
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);
  const selected = useSharedValue(state.index);
  const isCreate = state.routes[state.index].name === "create";

  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () =>
      setKeyboardVisible(true),
    );
    const hide = Keyboard.addListener("keyboardDidHide", () =>
      setKeyboardVisible(false),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  useEffect(() => {
    selected.set(state.index);
    position.set(withSpring(state.index * slot, spring));
    opacity.set(withTiming(isCreate ? 0 : 1, { duration: 140 }));
  }, [state.index, isCreate, slot, selected, position, opacity]);

  function select(index: number) {
    const route = state.routes[index];
    const event = emitter.emit({
      type: "tabPress",
      target: route.key,
      canPreventDefault: true,
    });
    if (!event.defaultPrevented) navigateToTab(route.key);
    else {
      selected.set(state.index);
      position.set(withSpring(state.index * slot, spring));
      opacity.set(withTiming(isCreate ? 0 : 1, { duration: 140 }));
    }
  }

  const pan = usePanGesture({
    enabled: slot > 0,
    activeOffsetX: [-5, 5],
    failOffsetY: [-18, 18],
    onActivate: (event) => {
      "worklet";
      dragging.set(true);
      cancelAnimation(position);
      opacity.set(withTiming(1, { duration: 80 }));
      scale.set(withSpring(1.04, spring));
      position.set(Math.max(0, Math.min(slot * 4, event.x - 5 - slot / 2)));
    },
    onUpdate: (event) => {
      "worklet";
      position.set(Math.max(0, Math.min(slot * 4, event.x - 5 - slot / 2)));
    },
    onDeactivate: (event) => {
      "worklet";
      if (!event.canceled) {
        const index = Math.max(
          0,
          Math.min(4, Math.floor((event.x - 5) / slot)),
        );
        selected.set(index);
        position.set(withSpring(index * slot, spring));
        scheduleOnRN(select, index);
      }
    },
    onFinalize: (event) => {
      "worklet";
      if (!dragging.get()) return;
      dragging.set(false);
      scale.set(withSpring(1, spring));
      if (event.canceled)
        position.set(withSpring(selected.get() * slot, spring));
      opacity.set(
        withTiming(selected.get() === 2 ? 0 : 1, {
          duration: 140,
        }),
      );
    },
  });

  const indicator = useAnimatedStyle(() => ({
    transform: [{ translateX: position.get() }, { scale: scale.get() }],
    opacity: opacity.get(),
  }));
  if (keyboardVisible) return null;

  return (
    <View
      pointerEvents="box-none"
      style={[styles.position, { bottom: Math.max(insets.bottom, 14) }]}
    >
      <GestureDetector gesture={pan}>
        <View
          onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
          style={styles.shell}
        >
          <Animated.View
            pointerEvents="none"
            style={[styles.indicator, { width: slot }, indicator]}
          />
          {state.routes.map((route, index) => {
            const active = state.index === index;
            const create = route.name === "create";
            const title = descriptors[route.key].options.title ?? route.name;
            return (
              <Pressable
                key={route.key}
                accessibilityRole="tab"
                accessibilityLabel={
                  create ? "Add course or lecture audio" : title
                }
                accessibilityState={{ selected: active }}
                onPress={() => select(index)}
                onLongPress={() =>
                  emitter.emit({ type: "tabLongPress", target: route.key })
                }
                style={styles.item}
              >
                {create ? (
                  <View style={styles.create}>
                    <Ionicons name="add" size={32} color="white" />
                  </View>
                ) : (
                  <>
                    <Ionicons
                      name={icons[index]}
                      size={25}
                      color={active ? "#7848FF" : "#35323E"}
                    />
                    <Text
                      style={{
                        fontSize: 10,
                        fontWeight: active ? "700" : "500",
                        color: active ? "#7848FF" : "#35323E",
                      }}
                    >
                      {title}
                    </Text>
                  </>
                )}
              </Pressable>
            );
          })}
        </View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  position: { position: "absolute", left: 15, right: 15 },
  shell: {
    height: 68,
    borderRadius: 34,
    backgroundColor: "#FFFFFFF5",
    borderWidth: 1,
    borderColor: "#E9E5F1",
    padding: 5,
    flexDirection: "row",
    alignItems: "center",
    shadowColor: "#30224F",
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.08,
    shadowRadius: 18,
    elevation: 6,
  },
  indicator: {
    position: "absolute",
    left: 5,
    top: 5,
    height: 58,
    borderRadius: 29,
    backgroundColor: "#7848FF24",
  },
  item: {
    flex: 1,
    height: 58,
    borderRadius: 29,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  create: {
    width: 51,
    height: 51,
    borderRadius: 26,
    backgroundColor: "#7848FF",
    alignItems: "center",
    justifyContent: "center",
  },
});
