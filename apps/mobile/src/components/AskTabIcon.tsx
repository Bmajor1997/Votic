import { StyleSheet, View } from "react-native";
import { useVoticTheme } from "../theme/ThemeProvider";
import { DocumentWings } from "./DocumentWings";

/** How wide and high the round button is. */
export const ASK_BUTTON = 54;
/** Votic's blue, whatever accent someone chose. White wings on it, and it on the bar, stand out in light and dark. */
export const ASK_BLUE = "#2563EB";
const WHITE_WINGS = { lightWing: "#FFFFFF", deepWing: "#FFFFFF" };

/** The Ask tab's round blue button with the logo's wings, raised above the bar. The open tab has a ring around it. */
export function AskTabIcon({ focused }: { focused: boolean }) {
  const { theme } = useVoticTheme();
  return (
    <View
      testID="ask-tab-button"
      style={[s.button, { borderColor: focused ? theme.text : theme.surface, backgroundColor: ASK_BLUE }]}
    >
      <DocumentWings color={WHITE_WINGS} width={28} style={s.wings} />
    </View>
  );
}

const s = StyleSheet.create({
  // It stands on the same line as the other icons and rises above the bar.
  button: {
    position: "absolute",
    bottom: 0,
    width: ASK_BUTTON,
    height: ASK_BUTTON,
    borderRadius: ASK_BUTTON / 2,
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  wings: { position: "relative" },
});
