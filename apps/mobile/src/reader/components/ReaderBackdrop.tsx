import { StatusBar, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { DocumentColor } from "../../design/documentColors";
import { useVoticTheme } from "../../theme/ThemeProvider";
import { SwayingWings } from "./SwayingWings";

/**
 * What lies behind the Reader: the document's color at the top, up to the edges of the screen, and the large wings
 * behind Listen. High contrast has neither.
 */
export function ReaderBackdrop({
  color,
  listening,
  filled,
  headerHeight,
  speaking,
}: {
  color: DocumentColor;
  listening: boolean;
  /** The whole page has the document's color already. */
  filled: boolean;
  headerHeight: number;
  speaking: boolean;
}) {
  const { theme } = useVoticTheme();
  const { width } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  if (theme.highContrast) return <StatusBar barStyle={theme.isDark ? "light-content" : "dark-content"} />;
  // On a white, navy or sepia page the wings are only a shade of that page.
  const wings = filled ? color : { lightWing: theme.surfaceMuted, deepWing: theme.surfaceMuted };
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, s.clip]}>
      <StatusBar barStyle="dark-content" />
      {listening ? <SwayingWings color={wings} width={Math.min(width, 620)} speaking={speaking} /> : null}
      {filled ? null : (
        <View
          testID="reader-color-header"
          style={[s.header, { height: top + headerHeight, backgroundColor: color.main }]}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  clip: { overflow: "hidden" },
  header: { position: "absolute", top: 0, left: 0, right: 0 },
});
