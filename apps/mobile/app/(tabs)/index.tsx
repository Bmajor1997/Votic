import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { Text, TextNode } from "../../src/design/Text";
import { ContinuePreview } from "../../src/home/ContinuePreview";
import { EmptyContinueWidget, NotesShelf, RecentShelf, WeekWidget } from "../../src/home/HomeWidgets";
import { home_notes } from "../../src/home/homeModel";
import { HomeLogoEntrance } from "../../src/home/HomeLogoEntrance";
import { AppCard } from "../../src/components/AppCard";
import { ProgressBar } from "../../src/components/ProgressBar";
import { Screen } from "../../src/components/Screen";
import { controlSizes, radii, spacing, type } from "../../src/design/tokens";
import { DocumentActionsSheet } from "../../src/documents/DocumentActionsSheet";
import { continue_progress_label, readable_title } from "../../src/documents/documentDisplay";
import { useDocumentLibrary } from "../../src/documents/DocumentLibraryProvider";
import { most_recent_incomplete } from "../../src/documents/insights";
import { readable_documents, VoticDocument } from "../../src/documents/types";
import { open_from } from "../../src/documents/useDocumentImport";
import { useDocumentTransition } from "../../src/navigation/DocumentTransitionProvider";
import { useVoticTheme } from "../../src/theme/ThemeProvider";
import { useWalkthroughTarget, useWalkthroughTrigger } from "../../src/walkthrough/WalkthroughProvider";

export default function Home() {
  const { theme } = useVoticTheme();
  const { documents: everything, loaded, open_document } = useDocumentLibrary();
  // Quick Notes is a notebook: its notes still show under Recent notes, but it isn't a document to continue.
  const documents = readable_documents(everything);
  const transition = useDocumentTransition();
  const [menuDocument, setMenuDocument] = useState<VoticDocument | null>(null);
  const featured = most_recent_incomplete(documents);
  const recent = [...documents]
    .filter((document) => document.id !== featured?.id)
    .sort((a, b) => (b.lastOpenedAt || b.updatedAt) - (a.lastOpenedAt || a.updatedAt))
    .slice(0, 8);
  const notes = home_notes(everything);
  // With nothing added yet, Home keeps its usual sections, each saying what will show up there.
  const empty = loaded && !documents.length;
  const continueTarget = useWalkthroughTarget("home.continue");
  const recentTarget = useWalkthroughTarget("home.recent");
  const startTarget = useWalkthroughTarget("home.start");
  const optionsTarget = useWalkthroughTarget("home.documentOptions");
  useWalkthroughTrigger(
    [{ id: "intro" }, { id: "home" }, { id: "home.documentOptions", when: recent.length > 0 }],
    {
      hasDocuments: documents.length > 0,
      hasContinue: Boolean(featured),
      hasStart: !featured,
      hasRecent: recent.length > 0,
      hasNotes: notes.length > 0,
    },
  );

  return (
    <Screen title="Home" variant="home" brand={<HomeLogoEntrance ready={loaded} />}>
      {!loaded ? (
        <View accessible accessibilityLabel="Loading your library" style={s.loading}>
          <ActivityIndicator color={theme.accentText} />
          <Text style={[s.loadingText, { color: theme.mutedText }]}>Preparing your library…</Text>
        </View>
      ) : null}
      {loaded && !featured ? (
        <EmptyContinueWidget
          hasDocuments={documents.length > 0}
          on_browse={() => router.push("/documents")}
          targetRef={startTarget}
        />
      ) : null}
      {featured ? (
        <ContinueCard
          document={featured}
          target_ref={continueTarget}
          on_open={(source, listen, heading) => {
            if (transition.transitioning) return;
            open_document(featured.id);
            // Listen opens with narration controls and starts playing; Read opens without audio controls.
            open_from(
              source,
              transition,
              listen ? { mode: "listen", autoplay: "1" } : { mode: "read" },
              heading,
            );
          }}
        />
      ) : null}
      {loaded ? <WeekWidget /> : null}
      {recent.length || empty ? (
        <RecentShelf
          documents={recent}
          targetRef={recentTarget}
          optionsTargetRef={optionsTarget}
          on_open={(document, source, heading) => {
            if (transition.transitioning) return;
            open_document(document.id);
            open_from(source, transition, { mode: "read" }, heading);
          }}
          on_more={setMenuDocument}
        />
      ) : null}
      {loaded ? (
        <NotesShelf
          notes={notes}
          on_open={({ document, passage }) => {
            if (transition.transitioning) return;
            // A Quick Note has no document passage to show; open that one note instead of the whole notebook.
            if (document.notebookKind) {
              router.push({
                pathname: "/notes",
                params: { note: passage.id, notebook: document.id, from: "home" },
              });
              return;
            }
            open_document(document.id, passage.sentenceIndex);
            router.push("/reader");
          }}
        />
      ) : null}
      <DocumentActionsSheet
        document={menuDocument}
        on_close={() => setMenuDocument(null)}
        on_open={(document) => {
          open_document(document.id);
          router.push("/reader");
        }}
      />
    </Screen>
  );
}

/**
 * The one thing Home is for: picking up where you left off. The screen's one featured (navy) card: the title, a
 * glimpse of the page, one progress line, then Listen (the main action) and Read.
 */
function ContinueCard({
  document,
  on_open,
  target_ref,
}: {
  document: VoticDocument;
  on_open: (
    source: React.RefObject<View | null>,
    listen: boolean,
    heading: { text: string; node: TextNode | null },
  ) => void;
  target_ref?: (node: View | null) => void;
}) {
  const { theme } = useVoticTheme();
  const cardRef = useRef<View>(null);
  const titleRef = useRef<TextNode>(null);
  const title = readable_title(document.title);
  const progress = continue_progress_label(document);
  return (
    <View
      ref={(node) => {
        cardRef.current = node;
        target_ref?.(node);
      }}
      collapsable={false}
      testID="home-continue-card"
    >
      <AppCard tone="featured" style={s.featured}>
        <View style={s.featuredTop}>
          <View style={s.featuredCopy}>
            <Text style={[s.eyebrow, { color: theme.featuredMuted }]}>CONTINUE</Text>
            <Text ref={titleRef} style={[s.featuredTitle, { color: theme.featuredText }]}>
              {title}
            </Text>
          </View>
          <ContinuePreview document={document} />
        </View>
        <View style={s.progress}>
          {document.progress > 0 && document.progress < 1 ? (
            <ProgressBar
              value={document.progress}
              track={theme.featuredTrack}
              fill={theme.featuredAccent}
              accessibilityLabel={`${title} progress`}
            />
          ) : null}
          <Text style={[s.progressText, { color: theme.featuredMuted }]}>{progress}</Text>
        </View>
        <View testID="home-continue-actions" style={s.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Listen: ${title}`}
            accessibilityHint="Opens the Reader and plays from where you left off"
            onPress={() => on_open(cardRef, true, { text: title, node: titleRef.current })}
            style={({ pressed }) => [
              s.button,
              s.listen,
              { backgroundColor: theme.accent, opacity: pressed ? 0.88 : 1 },
            ]}
          >
            <Ionicons name="play" size={18} color={theme.onAccent} accessible={false} />
            <Text style={[s.buttonText, { color: theme.onAccent }]}>Listen</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Read: ${title}`}
            accessibilityHint="Opens the document for reading, without audio controls"
            onPress={() => on_open(cardRef, false, { text: title, node: titleRef.current })}
            style={({ pressed }) => [
              s.button,
              s.read,
              {
                borderColor: theme.featuredMuted,
                backgroundColor: pressed ? theme.featuredBorder : "transparent",
              },
            ]}
          >
            <Text style={[s.buttonText, { color: theme.featuredText }]}>Read</Text>
          </Pressable>
        </View>
      </AppCard>
    </View>
  );
}

const s = StyleSheet.create({
  loading: { paddingVertical: spacing.xxl, alignItems: "center", gap: spacing.sm },
  loadingText: { ...type.meta },
  featured: { padding: spacing.xl, gap: spacing.lg },
  featuredTop: { flexDirection: "row", gap: spacing.lg, alignItems: "flex-start" },
  featuredCopy: { flex: 1, minWidth: 0, gap: spacing.xs },
  eyebrow: { ...type.eyebrow },
  featuredTitle: { ...type.cardTitle, fontSize: 24, lineHeight: 31 },
  progress: { gap: spacing.sm },
  progressText: { ...type.meta, fontSize: 14 },
  // Listen is the main action and takes more room. With large text the buttons stack, Listen first.
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  button: {
    minHeight: controlSizes.minimumTouch + 4,
    borderRadius: radii.md,
    paddingHorizontal: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  listen: { flexGrow: 2, flexBasis: 160 },
  read: { flexGrow: 1, flexBasis: 100, borderWidth: 1 },
  buttonText: { ...type.label, fontSize: 16, textAlign: "center", flexShrink: 1 },
});
