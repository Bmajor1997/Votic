import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useRef } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { Text, TextNode } from "../design/Text";
import { format_duration, shown_total, spoken_duration } from "../activity/activityModel";
import { useActivity } from "../activity/ActivityProvider";
import { AppCard } from "../components/AppCard";
import { EmptyState } from "../components/EmptyState";
import { HorizontalShelf } from "../components/HorizontalShelf";
import { SectionHeader } from "../components/SectionHeader";
import { controlSizes, radii, spacing, type } from "../design/tokens";
import { document_meta_line, readable_title } from "../documents/documentDisplay";
import { useDocumentLibrary } from "../documents/DocumentLibraryProvider";
import { VoticDocument } from "../documents/types";
import { NoteSnippetCard } from "../notes/components/NoteSnippetCard";
import { useVoticTheme } from "../theme/ThemeProvider";
import { useWalkthroughTarget } from "../walkthrough/WalkthroughProvider";
import { HomeDocumentArtwork } from "./HomeCardArtwork";
import { NoteItem, change_label, home_insight, relative_day, week_activity } from "./homeModel";

type Target = (node: View | null) => void;

// ---------- Nothing to continue ----------

/** Home points to Documents when there is no unfinished document to continue. */
export function EmptyContinueWidget({
  hasDocuments,
  on_browse,
  targetRef,
}: {
  hasDocuments: boolean;
  on_browse: () => void;
  targetRef?: Target;
}) {
  return (
    <View ref={targetRef} collapsable={false} testID="home-empty-continue">
      <AppCard>
        <EmptyState
          icon="document-text-outline"
          title="Your next read starts here"
          message={
            hasDocuments
              ? "Go to Documents to choose your next read."
              : "Go to Documents to upload your first file."
          }
          actionLabel={hasDocuments ? "Browse documents" : undefined}
          actionHint="Opens Documents, where you can choose a file or add one"
          on_action={hasDocuments ? on_browse : undefined}
        />
      </AppCard>
    </View>
  );
}

// ---------- This week ----------

/**
 * This week at a glance. With no activity it's one compact row that points to Statistics; with activity it shows
 * the time and a small day-by-day chart. The whole card opens Statistics.
 */
export function WeekWidget() {
  const { theme } = useVoticTheme();
  const { log, hydrated } = useActivity();
  const { documents } = useDocumentLibrary();
  const weekTarget = useWalkthroughTarget("home.week");
  // Until the log has loaded, nothing is shown rather than a misleading "0 min".
  if (!hydrated) return null;
  const week = week_activity(log);
  if (!week.total)
    return (
      <Pressable
        ref={weekTarget}
        testID="home-week-card"
        accessibilityRole="button"
        accessibilityLabel="This week: no reading or listening yet. Start listening to build your week. Open Statistics."
        accessibilityHint="Shows your reading and listening activity"
        onPress={() => router.push("/statistics")}
        style={({ pressed }) => [
          s.weekCompact,
          { borderColor: theme.cardBorder, backgroundColor: pressed ? theme.surfaceMuted : theme.surface },
        ]}
      >
        <Ionicons name="stats-chart-outline" size={20} color={theme.mutedText} accessible={false} />
        <Text style={[s.weekCompactText, { color: theme.text }]}>Start listening to build your week</Text>
        <View style={s.link}>
          <Text style={[s.linkText, { color: theme.accentText }]}>Statistics</Text>
          <Ionicons name="chevron-forward" size={16} color={theme.accentText} accessible={false} />
        </View>
      </Pressable>
    );
  const insight = home_insight(log, documents);
  const peak = Math.max(...week.days.map((day) => day.total), 1);
  const spoken = [
    `This week: ${spoken_duration(shown_total(week))}`,
    `reading ${spoken_duration(week.reading)}, listening ${spoken_duration(week.listening)}`,
    week.change !== null ? change_label(week.change) : null,
    insight,
    "Open Statistics.",
  ]
    .filter(Boolean)
    .join(". ");
  return (
    <Pressable
      ref={weekTarget}
      testID="home-week-card"
      accessibilityRole="button"
      accessibilityLabel={spoken}
      accessibilityHint="Shows your reading and listening activity"
      onPress={() => router.push("/statistics")}
      style={({ pressed }) => [
        s.week,
        { borderColor: theme.cardBorder, backgroundColor: pressed ? theme.surfaceMuted : theme.surface },
      ]}
    >
      <View style={s.weekHeader}>
        <Text style={[s.eyebrow, { color: theme.mutedText }]}>THIS WEEK</Text>
        <View style={s.link}>
          <Text style={[s.linkText, { color: theme.accentText }]}>Statistics</Text>
          <Ionicons name="chevron-forward" size={16} color={theme.accentText} accessible={false} />
        </View>
      </View>
      <View style={s.weekBody}>
        <View style={s.grow}>
          <Text testID="home-week-total" style={[s.weekTotal, { color: theme.text }]}>
            {format_duration(shown_total(week))}
          </Text>
          <Text style={[s.meta, { color: theme.mutedText }]}>
            {week.change !== null
              ? change_label(week.change)
              : `Reading ${format_duration(week.reading)} · Listening ${format_duration(week.listening)}`}
          </Text>
        </View>
        <View style={s.days} importantForAccessibility="no-hide-descendants">
          {week.days.map((day, index) => (
            <View key={index} style={s.day}>
              <View style={s.dayBarArea}>
                <View
                  style={[
                    s.dayBar,
                    {
                      height: day.total ? Math.max(4, (day.total / peak) * 36) : 3,
                      backgroundColor: day.total ? theme.accent : theme.border,
                    },
                  ]}
                />
              </View>
              <Text
                style={[
                  s.dayLabel,
                  {
                    color: day.isToday ? theme.text : theme.mutedText,
                    fontWeight: day.isToday ? "800" : "600",
                  },
                ]}
              >
                {day.label}
              </Text>
            </View>
          ))}
        </View>
      </View>
      {insight ? <Text style={[s.meta, { color: theme.mutedText }]}>{insight}</Text> : null}
    </Pressable>
  );
}

// ---------- Recent documents ----------

/** Recently opened documents as a short horizontal shelf. The Documents tab has the full library. */
export function RecentShelf({
  documents,
  on_open,
  on_more,
  targetRef,
  optionsTargetRef,
}: {
  documents: VoticDocument[];
  on_open: (
    document: VoticDocument,
    source: React.RefObject<View | null>,
    heading: { text: string; node: TextNode | null },
  ) => void;
  on_more: (document: VoticDocument) => void;
  targetRef?: Target;
  optionsTargetRef?: Target;
}) {
  if (!documents.length)
    return (
      <View style={s.section}>
        <SectionHeader title="Recent files" />
        <EmptyState
          compact
          icon="time-outline"
          title="Your shelf starts here"
          message="Documents you open will line up here."
        />
      </View>
    );
  return (
    <View ref={targetRef} collapsable={false} style={s.section}>
      <SectionHeader
        title="Recent files"
        actionLabel="See all documents"
        on_action={() => router.push("/documents")}
      />
      <Shelf>
        {documents.map((document, index) => (
          <RecentCard
            key={document.id}
            document={document}
            on_open={(source, heading) => on_open(document, source, heading)}
            on_more={() => on_more(document)}
            moreRef={index === 0 ? optionsTargetRef : undefined}
          />
        ))}
      </Shelf>
    </View>
  );
}

function RecentCard({
  document,
  on_open,
  on_more,
  moreRef,
}: {
  document: VoticDocument;
  on_open: (source: React.RefObject<View | null>, heading: { text: string; node: TextNode | null }) => void;
  on_more: () => void;
  moreRef?: Target;
}) {
  const { theme } = useVoticTheme();
  const { fontScale } = useWindowDimensions();
  const ref = useRef<View>(null);
  const titleRef = useRef<TextNode>(null);
  const title = readable_title(document.title);
  const meta = document_meta_line(document, { opened: true });
  return (
    <View
      ref={ref}
      collapsable={false}
      testID="home-recent-card"
      style={[s.recent, { width: Math.min(300, 176 * Math.max(1, fontScale)) }]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${title}`}
        accessibilityHint={meta}
        onPress={() => on_open(ref, { text: title, node: titleRef.current })}
        style={({ pressed }) => [s.recentMain, { opacity: pressed ? 0.7 : 1 }]}
      >
        <View style={s.recentCover}>
          <HomeDocumentArtwork document={document} />
        </View>
        <View style={s.recentCopy}>
          <Text
            ref={titleRef}
            numberOfLines={fontScale > 1.2 ? undefined : 2}
            style={[s.recentTitle, { color: theme.text }]}
          >
            {title}
          </Text>
          <Text style={[s.meta, { color: theme.mutedText }]}>{meta}</Text>
        </View>
      </Pressable>
      <Pressable
        ref={moreRef}
        accessibilityRole="button"
        accessibilityLabel={`More options for ${title}`}
        accessibilityHint="Shows document actions"
        onPress={on_more}
        style={s.recentMore}
      >
        <Ionicons name="ellipsis-horizontal" size={20} color={theme.mutedText} />
      </Pressable>
    </View>
  );
}

// ---------- Notes ----------

/**
 * Notes worth coming back to: pinned ones first, then the newest, as small snippet cards with their source.
 * Each opens its document at the exact spot.
 */
export function NotesShelf({ notes, on_open }: { notes: NoteItem[]; on_open: (item: NoteItem) => void }) {
  const { fontScale } = useWindowDimensions();
  const notesTarget = useWalkthroughTarget("home.notes");
  return (
    <View ref={notes.length ? notesTarget : undefined} collapsable={false} style={s.section}>
      <SectionHeader
        title="Recent notes"
        actionLabel={notes.length ? "See all notes" : undefined}
        on_action={() => router.push("/notes")}
      />
      {!notes.length ? (
        <EmptyState
          compact
          icon="create-outline"
          title="No notes yet"
          message="Save a passage while you read and it lands here."
        />
      ) : (
        <Shelf>
          {notes.map((item) => (
            <NoteSnippetCard
              key={item.document.id + item.passage.id}
              document={item.document}
              passage={item.passage}
              when={relative_day(item.passage.updatedAt)}
              width={Math.min(300, 220 * Math.max(1, fontScale))}
              hint={item.document.notebookKind ? "Opens this note" : "Opens the document at this passage"}
              on_press={() => on_open(item)}
            />
          ))}
        </Shelf>
      )}
    </View>
  );
}

const Shelf = HorizontalShelf;

const s = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  section: { gap: spacing.sm },
  eyebrow: { ...type.eyebrow },
  meta: { ...type.meta },
  link: { minHeight: controlSizes.minimumTouch, flexDirection: "row", alignItems: "center", gap: 2 },
  linkText: { ...type.label, fontSize: 14 },

  weekCompact: {
    minHeight: 64,
    borderWidth: 1,
    borderRadius: radii.card,
    paddingLeft: spacing.lg,
    paddingRight: spacing.md,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing.md,
  },
  weekCompactText: { ...type.label, flex: 1, minWidth: 160 },
  week: {
    borderWidth: 1,
    borderRadius: radii.card,
    padding: spacing.lg,
    paddingTop: spacing.xs,
    gap: spacing.sm,
  },
  weekHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  weekBody: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", gap: spacing.lg },
  weekTotal: { fontSize: 28, lineHeight: 34, fontWeight: "800", letterSpacing: -0.4 },
  days: { flexDirection: "row", gap: 6 },
  day: { alignItems: "center", gap: 4, minWidth: 14 },
  dayBarArea: { height: 36, justifyContent: "flex-end" },
  dayBar: { width: 10, borderRadius: 3 },
  dayLabel: { fontSize: 12 },

  recent: { width: 176 },
  recentMain: { gap: spacing.sm },
  recentCover: { height: 200 },
  recentCopy: { paddingRight: 40, gap: 4 },
  recentTitle: { ...type.cardTitle, fontSize: 16, lineHeight: 21 },
  // Beside the title, under the cover, never on top of the artwork.
  recentMore: {
    position: "absolute",
    top: 200 + spacing.xs,
    right: -8,
    width: controlSizes.minimumTouch,
    height: controlSizes.minimumTouch,
    alignItems: "center",
    justifyContent: "center",
  },
});
