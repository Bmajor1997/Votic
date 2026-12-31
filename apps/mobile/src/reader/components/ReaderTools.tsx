import { useMotionValue } from "../../motion/useMotionValue";
import { MOTION } from "../../motion/motionSpec";
import { router } from "expo-router";
import { Animated, Pressable, useWindowDimensions, View } from "react-native";
import { Text, TextInput } from "../../design/Text";
import { useVoticTheme } from "../../theme/ThemeProvider";
import type { useReaderFind } from "../useReaderFind";
import { useWalkthroughTarget } from "../../walkthrough/WalkthroughProvider";
import { SleepTimerControl } from "./SleepTimerControl";

export function ReaderTools({
  listening,
  stop,
  find,
}: {
  listening: boolean;
  stop: () => Promise<void>;
  find: ReturnType<typeof useReaderFind>;
}) {
  const { theme } = useVoticTheme();
  const modeProgress = useMotionValue(listening ? 1 : 0, MOTION.mode.duration);
  const button = { minHeight: 48, paddingHorizontal: 12, justifyContent: "center" as const };
  const modeTarget = useWalkthroughTarget("reader.mode");
  const findTarget = useWalkthroughTarget("reader.find");
  // Read and Listen grow with the text, up to half the row each.
  const { width, fontScale } = useWindowDimensions();
  const pillWidth = Math.min((width - 32) / 2, MOTION.mode.pillWidth * Math.max(1, fontScale));
  return (
    <View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center" }}>
        <View
          ref={modeTarget}
          collapsable={false}
          style={{ flexDirection: "row", borderRadius: 24, backgroundColor: theme.surfaceMuted }}
        >
          <Animated.View
            pointerEvents="none"
            style={{
              position: "absolute",
              top: 3,
              bottom: 3,
              left: 3,
              width: pillWidth - 6,
              borderRadius: 22,
              backgroundColor: theme.sentenceHighlight,
              transform: [
                {
                  translateX: modeProgress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, pillWidth],
                  }),
                },
              ],
            }}
          />
          {(["read", "listen"] as const).map((mode) => (
            <Pressable
              key={mode}
              accessibilityRole="tab"
              accessibilityState={{ selected: listening === (mode === "listen") }}
              style={[button, { width: pillWidth, alignItems: "center" }]}
              onPress={() => {
                if (listening === (mode === "listen")) return;
                find.close();
                void stop().then(() => router.setParams({ mode, autoplay: "0" }));
              }}
            >
              <Text
                style={{
                  color: listening === (mode === "listen") ? theme.accentText : theme.mutedText,
                  fontWeight: "700",
                }}
              >
                {mode === "read" ? "Read" : "Listen"}
              </Text>
            </Pressable>
          ))}
        </View>
        <Pressable
          ref={findTarget}
          accessibilityRole="button"
          accessibilityLabel="Find within document"
          onPress={find.show}
          style={button}
        >
          <Text style={{ color: theme.accentText, fontWeight: "700" }}>Find</Text>
        </Pressable>
        {listening ? <SleepTimerControl /> : null}
      </View>
      {find.open ? (
        <View style={{ paddingHorizontal: 12, gap: 4 }}>
          <TextInput
            autoFocus
            accessibilityLabel="Search document text"
            placeholder="Find in this document"
            placeholderTextColor={theme.mutedText}
            value={find.query}
            maxLength={120}
            onChangeText={find.set_query}
            style={{
              minHeight: 48,
              color: theme.text,
              borderColor: theme.controlBorder,
              borderWidth: 1,
              padding: 8,
              borderRadius: 8,
            }}
          />
          <Text accessibilityLiveRegion="polite" style={{ color: theme.mutedText }}>
            {find.busy
              ? "Searching…"
              : !find.query.trim()
                ? "Enter text to find"
                : !find.matches.length
                  ? "No results"
                  : `${find.selected + 1} of ${Math.min(find.matches.length, 1000)}${find.matches.length > 1000 ? "+ (first 1,000 shown)" : ""}${find.context ? `: ${find.context}` : ""}`}
          </Text>
          <View style={{ flexDirection: "row" }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Previous match"
              disabled={!find.matches.length}
              onPress={() => find.move(-1)}
              style={button}
            >
              <Text style={{ color: theme.accentText }}>Previous</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Next match"
              disabled={!find.matches.length}
              onPress={() => find.move(1)}
              style={button}
            >
              <Text style={{ color: theme.accentText }}>Next</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close document search"
              onPress={find.close}
              style={button}
            >
              <Text style={{ color: theme.accentText }}>Close</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}
