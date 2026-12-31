import { useEffect, useState } from "react";
import { Animated, Easing, StyleSheet } from "react-native";
import { useAccessibilityPreferences } from "../../accessibility/AccessibilityProvider";
import { DocumentWings } from "../../components/DocumentWings";
import type { DocumentColor } from "../../design/documentColors";
import { MOTION } from "../../motion/motionSpec";

/** The logo's wings, large behind the Listen page. They sway while Votic speaks and stop where they are on a pause. */
export function SwayingWings({
  color,
  width,
  speaking,
}: {
  color: Pick<DocumentColor, "lightWing" | "deepWing">;
  width: number;
  speaking: boolean;
}) {
  const { reduceMotion } = useAccessibilityPreferences();
  const [sway] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduceMotion) sway.setValue(0);
    if (reduceMotion || !speaking) return;
    let swaying = true;
    function swing_to(side: number) {
      Animated.timing(sway, {
        toValue: side,
        duration: MOTION.sway.duration,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
        isInteraction: false,
      }).start(({ finished }) => {
        if (finished && swaying) swing_to(-side);
      });
    }
    swing_to(1);
    return () => {
      swaying = false;
      sway.stopAnimation();
    };
  }, [speaking, reduceMotion, sway]);
  const { angle, distance } = MOTION.sway;
  return (
    <Animated.View
      testID="swaying-wings"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        StyleSheet.absoluteFill,
        {
          transform: [
            { translateY: sway.interpolate({ inputRange: [-1, 1], outputRange: [distance, -distance] }) },
            {
              rotate: sway.interpolate({ inputRange: [-1, 1], outputRange: [`-${angle}deg`, `${angle}deg`] }),
            },
          ],
        },
      ]}
    >
      <DocumentWings color={color} width={width} style={{ right: -width * 0.22, top: "24%" }} />
    </Animated.View>
  );
}
