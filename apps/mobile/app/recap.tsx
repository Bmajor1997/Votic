import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "../src/design/Text";
import { SafeAreaView } from "react-native-safe-area-context";
import { VoticLogo } from "../src/components/VoticLogo";
import { DocumentWings } from "../src/components/DocumentWings";
import { DOCUMENT_INK, document_color } from "../src/design/documentColors";
import { card, controlSizes, radii, spacing, type, typography } from "../src/design/tokens";
import { useDocumentLibrary } from "../src/documents/DocumentLibraryProvider";
import { readable_title } from "../src/documents/documentDisplay";
import {
  estimated_minutes_remaining,
  most_recent_incomplete,
  recent_week_activity,
  weekly_comparison,
} from "../src/documents/insights";
import { useVoticTheme } from "../src/theme/ThemeProvider";

function minutes(value: number) {
  return value === 1 ? "1 min" : value + " min";
}

export default function Recap() {
  const { theme } = useVoticTheme();
  const { documents, open_document } = useDocumentLibrary();
  const { current, change } = weekly_comparison(documents);
  const weeks = recent_week_activity(documents);
  const recent = most_recent_incomplete(documents);
  const color = document_color(recent?.id ?? "");
  const maxMinutes = Math.max(1, ...weeks.map((week) => week.readingMinutes));
  const comparison =
    change === null
      ? current.readingMinutes
        ? "Your first tracked week is underway."
        : "Your progress will build as you read."
      : change === 0
        ? "You matched last week’s focused reading time."
        : change > 0
          ? `You read ${change}% more than last week.`
          : `You read ${Math.abs(change)}% less than last week.`;
  function open(documentId: string, sentenceIndex?: number) {
    open_document(documentId, sentenceIndex);
    router.push("/reader");
  }
  return (
    <SafeAreaView
      edges={["top", "bottom", "left", "right"]}
      style={[s.safe, { backgroundColor: theme.background }]}
    >
      <View style={s.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close weekly recap"
          onPress={() => router.back()}
          style={s.close}
        >
          <Ionicons name="chevron-down" size={27} color={theme.text} />
        </Pressable>
        <VoticLogo compact />
        <View style={s.close} />
      </View>
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <View>
          <Text style={[s.eyebrow, { color: theme.accentText }]}>YOUR WEEK WITH VOTIC</Text>
          <Text accessibilityRole="header" style={[s.title, { color: theme.text }]}>
            Weekly recap
          </Text>
          <Text style={[s.lead, { color: theme.mutedText }]}>{comparison}</Text>
        </View>

        <View style={s.metrics}>
          <Metric icon="book-outline" value={minutes(current.readingMinutes)} label="Focused reading" />
          <Metric icon="headset-outline" value={minutes(current.listeningMinutes)} label="Listening" />
          <Metric
            icon="calendar-outline"
            value={String(current.activeDays)}
            label={current.activeDays === 1 ? "Active day" : "Active days"}
          />
          <Metric
            icon="checkmark-circle-outline"
            value={String(current.completed)}
            label={current.completed === 1 ? "Document finished" : "Documents finished"}
          />
        </View>

        <View style={[s.card, { borderColor: theme.cardBorder, backgroundColor: theme.surface }]}>
          <Text style={[s.cardTitle, { color: theme.text }]}>Four-week view</Text>
          <Text style={[s.cardCopy, { color: theme.mutedText }]}>
            Focused reading time—not a target you have to beat.
          </Text>
          <View accessibilityLabel="Focused reading over the last four weeks" style={s.chart}>
            {weeks.map((week, index) => {
              const height = Math.max(6, Math.round((week.readingMinutes / maxMinutes) * 100));
              return (
                <View key={week.start.toISOString()} style={s.barColumn}>
                  <Text style={[s.barValue, { color: theme.mutedText }]}>{week.readingMinutes}</Text>
                  <View style={[s.barTrack, { backgroundColor: theme.surfaceMuted }]}>
                    <View
                      style={[s.bar, { backgroundColor: theme.accent, height: `${height}%` as `${number}%` }]}
                    />
                  </View>
                  <Text style={[s.barLabel, { color: theme.mutedText }]}>
                    {index === weeks.length - 1
                      ? "This week"
                      : week.start.toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>

        <View style={s.section}>
          <View style={s.sectionHeading}>
            <Text style={[s.cardTitle, { color: theme.text }]}>Ideas you saved</Text>
            <View style={[s.count, { backgroundColor: theme.sentenceHighlight }]}>
              <Text style={[s.countText, { color: theme.accentText }]}>{current.saved}</Text>
            </View>
          </View>
          {current.savedPassages.length ? (
            current.savedPassages.slice(0, 3).map(({ document, passage }) => (
              <Pressable
                key={document.id + passage.id}
                accessibilityRole="button"
                accessibilityLabel={"Open saved passage from " + readable_title(document.title)}
                onPress={() => open(document.id, passage.sentenceIndex)}
                style={({ pressed }) => [
                  s.row,
                  {
                    borderColor: theme.cardBorder,
                    backgroundColor: pressed ? theme.surfaceMuted : theme.surface,
                  },
                ]}
              >
                <Ionicons name="bookmark" size={19} color={theme.accentText} />
                <View style={s.rowCopy}>
                  <Text numberOfLines={1} style={[s.rowTitle, { color: theme.text }]}>
                    {readable_title(document.title)}
                  </Text>
                  <Text numberOfLines={2} style={[s.rowDetail, { color: theme.mutedText }]}>
                    {passage.note || passage.text}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={theme.mutedText} />
              </Pressable>
            ))
          ) : (
            <Text style={[s.empty, { color: theme.mutedText }]}>
              Passages you bookmark this week will be collected here.
            </Text>
          )}
        </View>

        {current.completedDocuments.length ? (
          <View style={s.section}>
            <Text style={[s.cardTitle, { color: theme.text }]}>Completed this week</Text>
            {current.completedDocuments.map((document) => (
              <View
                key={document.id}
                style={[s.row, { borderColor: theme.cardBorder, backgroundColor: theme.surface }]}
              >
                <Ionicons name="checkmark-circle" size={21} color={theme.accentText} />
                <Text style={[s.rowTitle, { color: theme.text, flex: 1 }]}>
                  {readable_title(document.title)}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        {recent ? (
          <View testID="recap-document" style={[s.continueCard, { backgroundColor: color.main }]}>
            <DocumentWings color={color} width={170} style={s.continueWings} />
            <View style={s.continueCopy}>
              <Text style={[s.eyebrow, s.onDocument]}>KEEP GOING</Text>
              <Text numberOfLines={2} style={[s.continueTitle, s.onDocument]}>
                {readable_title(recent.title)}
              </Text>
              <Text style={[s.rowDetail, s.onDocument]}>
                About {minutes(estimated_minutes_remaining(recent))} remaining
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={"Continue " + readable_title(recent.title)}
              onPress={() => open(recent.id)}
              style={s.play}
            >
              <Ionicons name="play" size={22} color="#FFF" />
            </Pressable>
          </View>
        ) : null}

        {!current.readingMinutes && !current.saved && !current.completed ? (
          <View style={[s.gentleNote, { borderColor: theme.cardBorder, backgroundColor: theme.surface }]}>
            <Ionicons name="leaf-outline" size={22} color={theme.accentText} />
            <Text style={[s.gentleText, { color: theme.mutedText }]}>
              There is nothing to catch up on. Your recap is here to reflect your reading, not pressure you.
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Metric({
  icon,
  value,
  label,
}: {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  value: string;
  label: string;
}) {
  const { theme } = useVoticTheme();
  return (
    <View style={[s.metric, { backgroundColor: theme.surface }]}>
      <Ionicons name={icon} size={20} color={theme.accentText} />
      <Text style={[s.metricValue, { color: theme.text }]}>{value}</Text>
      <Text style={[s.metricLabel, { color: theme.mutedText }]}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
  },
  close: {
    width: controlSizes.minimumTouch,
    height: controlSizes.minimumTouch,
    alignItems: "center",
    justifyContent: "center",
  },
  content: { paddingHorizontal: spacing.xl, paddingBottom: spacing.section, gap: spacing.xl },
  eyebrow: { ...typography.eyebrow },
  title: { ...typography.screenTitle, marginTop: spacing.xs },
  lead: { ...typography.body, marginTop: spacing.sm },
  metrics: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  metric: {
    width: "48%",
    flexGrow: 1,
    minHeight: 104,
    borderRadius: radii.card,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  metricValue: { fontSize: 22, fontWeight: "800", marginTop: spacing.xs },
  metricLabel: { ...type.meta, fontSize: 14, lineHeight: 20 },
  card: { ...card, gap: spacing.xs },
  cardTitle: { ...typography.sectionTitle },
  cardCopy: { ...type.meta, fontSize: 14, lineHeight: 20 },
  chart: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  barColumn: { flex: 1, alignItems: "center", gap: spacing.xs },
  barValue: { ...type.meta, fontWeight: "700" },
  barTrack: {
    width: "70%",
    height: 120,
    borderRadius: radii.sm,
    overflow: "hidden",
    justifyContent: "flex-end",
  },
  bar: { width: "100%", borderRadius: radii.sm },
  barLabel: { ...type.meta, textAlign: "center" },
  section: { gap: spacing.md },
  sectionHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  count: {
    minWidth: 28,
    minHeight: 28,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  countText: { fontSize: 13, fontWeight: "800" },
  row: {
    ...card,
    minHeight: 68,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  rowCopy: { flex: 1, gap: 3 },
  rowTitle: { fontSize: 15, fontWeight: "800" },
  rowDetail: { ...type.meta, fontSize: 14, lineHeight: 20 },
  empty: { fontSize: 14, lineHeight: 20 },
  continueCard: {
    borderRadius: radii.lg,
    overflow: "hidden",
    padding: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  continueWings: { right: -48, top: -8 },
  onDocument: { color: DOCUMENT_INK },
  continueCopy: { flex: 1, gap: spacing.xs },
  continueTitle: { ...type.cardTitle, fontSize: 22, lineHeight: 28 },
  play: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: DOCUMENT_INK,
    alignItems: "center",
    justifyContent: "center",
  },
  gentleNote: {
    ...card,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.md,
  },
  gentleText: { ...type.meta, fontSize: 14, lineHeight: 20, flex: 1 },
});
