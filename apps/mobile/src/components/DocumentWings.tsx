import { Image, StyleProp, StyleSheet, View, ViewStyle } from "react-native";
import type { DocumentColor } from "../design/documentColors";

/** The frame around the three wings of the logo, as wide as it is high times this. */
const ASPECT = 326 / 321;
/** Each wing's place in that frame, as fractions of its width and height. */
const WINGS = [
  {
    source: require("../../assets/votic-wing-large-top.png"),
    tone: "lightWing",
    place: { left: "0%", top: "0%", width: "100%", height: "53.58%" },
  },
  {
    source: require("../../assets/votic-wing-large-middle.png"),
    tone: "deepWing",
    place: { left: "11.66%", top: "33.96%", width: "81.9%", height: "43.61%" },
  },
  {
    source: require("../../assets/votic-wing-large-bottom.png"),
    tone: "lightWing",
    place: { left: "23.01%", top: "64.8%", width: "63.19%", height: "35.2%" },
  },
] as const;

/**
 * The logo's three wings, large, behind what is on a document's color. Put it first inside a box with
 * `overflow: "hidden"` and place it with `style`, partly off the edge. It is decoration: screen readers skip it, it
 * takes no taps, and dark ink stays readable on both of its tones.
 */
export function DocumentWings({
  color,
  width,
  style,
}: {
  color: Pick<DocumentColor, "lightWing" | "deepWing">;
  width: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      testID="document-wings"
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[s.frame, { width, height: width / ASPECT }, style]}
    >
      {WINGS.map((wing) => (
        <Image
          key={wing.place.top}
          source={wing.source}
          resizeMode="stretch"
          tintColor={color[wing.tone]}
          style={[s.wing, wing.place]}
        />
      ))}
    </View>
  );
}

const s = StyleSheet.create({ frame: { position: "absolute" }, wing: { position: "absolute" } });
