import { StyleSheet, View } from "react-native";

/** A thin progress track; `value` runs 0 to 1. Decorative unless given an accessibility label. */
export function ProgressBar({
  value,
  track,
  fill,
  height = 6,
  accessibilityLabel,
}: {
  value: number;
  track: string;
  fill: string;
  height?: number;
  accessibilityLabel?: string;
}) {
  const percent = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <View
      accessible={Boolean(accessibilityLabel)}
      accessibilityRole={accessibilityLabel ? "progressbar" : undefined}
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={accessibilityLabel ? { min: 0, max: 100, now: percent } : undefined}
      importantForAccessibility={accessibilityLabel ? "auto" : "no-hide-descendants"}
      style={[s.track, { height, borderRadius: height / 2, backgroundColor: track }]}
    >
      <View style={[s.fill, { width: `${percent}%`, backgroundColor: fill, borderRadius: height / 2 }]} />
    </View>
  );
}

const s = StyleSheet.create({
  track: { overflow: "hidden", alignSelf: "stretch" },
  fill: { height: "100%" },
});
