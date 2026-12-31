import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useMemo, useRef } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { Text, TextNode } from "../design/Text";
import { format_duration, shown_total, spoken_duration } from "../activity/activityModel";
import { useActivity } from "../activity/ActivityProvider";
import { AppCard } from "../components/AppCard";
import { DocumentWings } from "../components/DocumentWings";
import { EmptyState } from "../components/EmptyState";
import { HorizontalShelf } from "../components/HorizontalShelf";
import { SectionHeader } from "../components/SectionHeader";
import { document_color, DOCUMENT_INK } from "../design/documentColors";
import { title_growth } from "../design/titleGrowth";
import { controlSizes, radii, spacing, type } from "../design/tokens";
import { document_meta_line, readable_title, time_left_label } from "../documents/documentDisplay";
import { VoticDocument } from "../documents/types";
import { NoteSnippetCard } from "../notes/components/NoteSnippetCard";
import { useVoticTheme } from "../theme/ThemeProvider";
import { useWalkthroughTarget } from "../walkthrough/WalkthroughProvider";
import { NoteItem, relative_day, this_week } from "./homeModel";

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

/** Reading and listening time this week, in one line at the top of Home that opens Statistics. */
export function WeekLine() {
  const { theme } = useVoticTheme();
  const { log, hydrated } = useActivity();
  const weekTarget = useWalkthroughTarget("home.week");
  // Until the log has loaded, nothing is shown rather than a misleading "0 min".
  if (!hydrated) return null;
  const week = this_week(log);
  const total = shown_total(week);
  return (
    <Pressable
      ref={weekTarget}
      testID="home-week-line"
      accessibilityRole="button"
      accessibilityLabel={
        week.total
          ? `This week: ${spoken_duration(total)}. Open Statistics.`
          : "This week: no reading or listening yet. Start listening to build your week. Open Statistics."
      }
      accessibilityHint="Shows your reading and listening activity"
      onPress={() => router.push("/statistics")}
      style={({ pressed }) => [s.week, { opacity: pressed ? 0.7 : 1 }]}
    >
      <Text style={[s.weekText, { color: theme.mutedText }]}>
        {week.total ? (
          <>
            <Text testID="home-week-total">{format_duration(total)}</Text> this week
          </>
        ) : (
          "Start listening to build your week"
        )}
      </Text>
      <Ionicons name="chevron-forward" size={18} color={theme.mutedText} accessible={false} />
    </Pressable>
  );
}

// ---------- Recent documents ----------

/** Recently opened documents, as covers in their own colors on a shelf that scrolls sideways. The Documents tab has the full library. */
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
        <SectionHeader title="Your shelf" />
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
        title="Your shelf"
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
  const { fontScale } = useWindowDimensions();
  const ref = useRef<View>(null);
  const titleRef = useRef<TextNode>(null);
  const title = readable_title(document.title);
  const color = document_color(document.id);
  const left = useMemo(() => time_left_label(document), [document]);
  const width = Math.min(300, 176 * Math.max(1, fontScale));
  // A long title, or a long word, is a little smaller so the cover stays a cover.
  const titleStyle = title.length > 40 || /\S{12}/.test(title) ? s.coverLongTitle : s.coverTitle;
  return (
    <View
      ref={ref}
      collapsable={false}
      testID="home-recent-card"
      style={[s.cover, { width, backgroundColor: color.main }]}
    >
      <DocumentWings color={color} width={130} style={s.coverWings} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${title}`}
        accessibilityHint={`${left}. ${document_meta_line(document, { opened: true })}`}
        onPress={() => on_open(ref, { text: title, node: titleRef.current })}
        style={({ pressed }) => [s.coverMain, { opacity: pressed ? 0.7 : 1 }]}
      >
        <Text
          ref={titleRef}
          maxFontSizeMultiplier={title_growth(title, titleStyle.fontSize, width - 2 * spacing.lg)}
          style={titleStyle}
        >
          {title}
        </Text>
        <Text style={s.coverLeft}>{left}</Text>
      </Pressable>
      <Pressable
        ref={moreRef}
        accessibilityRole="button"
        accessibilityLabel={`More options for ${title}`}
        accessibilityHint="Shows document actions"
        onPress={on_more}
        style={({ pressed }) => [s.coverMore, { opacity: pressed ? 0.6 : 1 }]}
      >
        <Ionicons name="ellipsis-horizontal" size={24} color={DOCUMENT_INK} />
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
  section: { gap: spacing.sm },
  // Close to the logo above it and the card below it, and still a full-size target.
  week: {
    minHeight: controlSizes.minimumTouch,
    marginVertical: -spacing.md,
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  weekText: { ...type.body, flexShrink: 1 },

  // Covers in one row are all as tall as the tallest, so a long title never gets cut.
  cover: { minHeight: 196, borderRadius: radii.lg, overflow: "hidden" },
  coverWings: { right: -34, bottom: -26 },
  // The bottom row is the menu's.
  coverMain: { flexGrow: 1, padding: spacing.lg, paddingBottom: controlSizes.minimumTouch, gap: spacing.sm },
  coverTitle: { ...type.cardTitle, fontSize: 22, lineHeight: 28, color: DOCUMENT_INK },
  coverLongTitle: { ...type.cardTitle, color: DOCUMENT_INK },
  coverLeft: { ...type.label, color: DOCUMENT_INK },
  coverMore: {
    position: "absolute",
    right: 0,
    bottom: 0,
    width: controlSizes.minimumTouch,
    height: controlSizes.minimumTouch,
    alignItems: "center",
    justifyContent: "center",
  },
});
