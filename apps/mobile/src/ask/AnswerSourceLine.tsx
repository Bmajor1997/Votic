import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, View } from "react-native";
import { Text } from "../design/Text";
import { type } from "../design/tokens";
import { useVoticTheme } from "../theme/ThemeProvider";

/**
 * The line above an answer that doesn't rest on one passage (including "the document doesn't say"), and above a
 * notice that didn't use the document at all. An answer that does rest on one has a HearInDocumentCard instead.
 */
export function AnswerSourceLine({ kind }: { kind: "document" | "help" }) {
  const { theme } = useVoticTheme();
  const help = kind === "help";
  return (
    <View style={s.line}>
      <Ionicons
        accessible={false}
        name={help ? "help-circle-outline" : "search-outline"}
        size={17}
        color={theme.mutedText}
      />
      <Text style={[s.text, { color: theme.mutedText }]}>
        {help ? "Votic help" : "Searched this document"}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  line: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 24 },
  text: { ...type.meta, flexShrink: 1, fontSize: 14, lineHeight: 20 },
});
