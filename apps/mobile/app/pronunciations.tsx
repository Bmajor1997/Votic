import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "../src/design/Text";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  load_pronunciations,
  normalize_pronunciation_entry,
  PronunciationEntry,
  save_pronunciations,
} from "../src/reader/pronunciationDictionary";
import { useVoticTheme } from "../src/theme/ThemeProvider";
import { useAuth } from "../src/auth/AuthProvider";
import { BackHeader } from "../src/components/BackHeader";
import { card, controlSizes, radii, spacing, type } from "../src/design/tokens";
import { PrimaryButton } from "../src/onboarding/components";

export default function PronunciationDictionaryScreen() {
  const { theme } = useVoticTheme();
  const uid = useAuth().user?.uid ?? "";
  const [entries, setEntries] = useState<PronunciationEntry[]>([]);
  const [term, setTerm] = useState("");
  const [pronunciation, setPronunciation] = useState("");
  useEffect(() => {
    let current = true;
    void load_pronunciations(uid).then((value) => {
      if (current) setEntries(value);
    });
    return () => {
      current = false;
    };
  }, [uid]);
  async function add() {
    try {
      const entry = normalize_pronunciation_entry(term, pronunciation);
      const next = [entry, ...entries.filter((item) => item.id !== entry.id)];
      await save_pronunciations(uid, next);
      setEntries(next);
      setTerm("");
      setPronunciation("");
    } catch (error) {
      Alert.alert("Could not save pronunciation", error instanceof Error ? error.message : "Try again.");
    }
  }
  async function remove(id: string) {
    try {
      const next = entries.filter((item) => item.id !== id);
      await save_pronunciations(uid, next);
      setEntries(next);
    } catch (error) {
      Alert.alert("Could not delete pronunciation", error instanceof Error ? error.message : "Try again.");
    }
  }
  return (
    <SafeAreaView style={[s.safe, { backgroundColor: theme.background }]}>
      <BackHeader title="Pronunciation dictionary" />
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <Text style={[s.copy, { color: theme.mutedText }]}>
          Teach Votic how to say names, acronyms, and technical terms. These replacements apply only to spoken
          narration; your document text stays unchanged.
        </Text>
        <TextInput
          accessibilityLabel="Word or phrase"
          value={term}
          onChangeText={setTerm}
          placeholder="Word or phrase"
          placeholderTextColor={theme.mutedText}
          style={[
            s.input,
            { color: theme.text, borderColor: theme.controlBorder, backgroundColor: theme.surface },
          ]}
        />
        <TextInput
          accessibilityLabel="How Votic should say it"
          value={pronunciation}
          onChangeText={setPronunciation}
          placeholder="How Votic should say it"
          placeholderTextColor={theme.mutedText}
          style={[
            s.input,
            { color: theme.text, borderColor: theme.controlBorder, backgroundColor: theme.surface },
          ]}
        />
        <PrimaryButton label="Save pronunciation" on_press={() => void add()} />
        <View style={s.list}>
          {entries.map((entry) => (
            <View
              key={entry.id}
              style={[s.row, { borderColor: theme.cardBorder, backgroundColor: theme.surface }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[s.term, { color: theme.text }]}>{entry.term}</Text>
                <Text style={[s.say, { color: theme.mutedText }]}>Say as: {entry.pronunciation}</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={"Delete pronunciation for " + entry.term}
                onPress={() => void remove(entry.id)}
                style={s.delete}
              >
                <Ionicons name="trash-outline" size={20} color={theme.mutedText} />
              </Pressable>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: spacing.screen, gap: spacing.md, paddingBottom: 50 },
  copy: { ...type.body, marginBottom: 6 },
  input: { minHeight: 50, borderWidth: 1, borderRadius: radii.md, paddingHorizontal: 14, fontSize: 16 },
  list: { gap: 10, marginTop: 10 },
  row: { ...card, flexDirection: "row", alignItems: "center" },
  term: { ...type.cardTitle },
  say: { fontSize: 14, marginTop: 3 },
  delete: {
    width: controlSizes.minimumTouch,
    height: controlSizes.minimumTouch,
    alignItems: "center",
    justifyContent: "center",
  },
});
