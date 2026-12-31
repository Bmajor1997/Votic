import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { Text, TextNode } from "../../src/design/Text";
import { EmptyContinueWidget, NotesShelf, RecentShelf, WeekLine } from "../../src/home/HomeWidgets";
import { home_notes } from "../../src/home/homeModel";
import { HomeLogoEntrance } from "../../src/home/HomeLogoEntrance";
import { DocumentWings } from "../../src/components/DocumentWings";
import { Screen } from "../../src/components/Screen";
import { document_color, DOCUMENT_INK } from "../../src/design/documentColors";
import { title_growth } from "../../src/design/titleGrowth";
import { radii, spacing, type } from "../../src/design/tokens";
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
      {loaded ? <WeekLine /> : null}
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

/** The widest a page's content gets. See Screen. */
const WIDEST = 760;

/**
 * The one thing Home is for: picking up where you left off. A large card in the document's own color, with its title,
 * the time left in words, then Listen (the main action) and Read.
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
  const { width } = useWindowDimensions();
  const cardRef = useRef<View>(null);
  const titleRef = useRef<TextNode>(null);
  const title = readable_title(document.title);
  const color = document_color(document.id);
  const titleStyle = title.length > 60 ? s.longTitle : s.title;
  const room = Math.min(width, WIDEST) - 2 * spacing.screen - 2 * spacing.xl;
  return (
    <View
      ref={(node) => {
        cardRef.current = node;
        target_ref?.(node);
      }}
      collapsable={false}
      testID="home-continue-card"
      style={[s.card, { backgroundColor: color.main }]}
    >
      <DocumentWings color={color} width={300} style={s.wings} />
      <View style={s.copy}>
        <Text accessibilityRole="header" style={s.eyebrow}>
          Keep going
        </Text>
        <Text
          ref={titleRef}
          maxFontSizeMultiplier={title_growth(title, titleStyle.fontSize, room)}
          style={titleStyle}
        >
          {title}
        </Text>
        <Text style={s.left}>{continue_progress_label(document)}</Text>
      </View>
      <View testID="home-continue-actions" style={s.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Listen: ${title}`}
          accessibilityHint="Opens the Reader and plays from where you left off"
          onPress={() => on_open(cardRef, true, { text: title, node: titleRef.current })}
          style={({ pressed }) => [s.button, s.listen, { opacity: pressed ? 0.85 : 1 }]}
        >
          <Ionicons name="play" size={18} color="#FFFFFF" accessible={false} />
          <Text style={[s.buttonText, s.listenText]}>Listen</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Read: ${title}`}
          accessibilityHint="Opens the document for reading, without audio controls"
          onPress={() => on_open(cardRef, false, { text: title, node: titleRef.current })}
          style={({ pressed }) => [
            s.button,
            s.read,
            { backgroundColor: pressed ? color.lightWing : "transparent" },
          ]}
        >
          <Text style={s.buttonText}>Read</Text>
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  loading: { paddingVertical: spacing.xxl, alignItems: "center", gap: spacing.sm },
  loadingText: { ...type.meta },
  card: { borderRadius: radii.lg, padding: spacing.xl, gap: spacing.xl, overflow: "hidden" },
  wings: { right: -90, bottom: -70 },
  copy: { gap: spacing.sm },
  eyebrow: { ...type.label, fontSize: 16, lineHeight: 22, color: DOCUMENT_INK },
  title: { ...type.pageTitle, color: DOCUMENT_INK },
  // A title of several lines, a little smaller so the buttons stay close.
  longTitle: { ...type.pageTitle, fontSize: 28, lineHeight: 35, color: DOCUMENT_INK },
  left: { ...type.label, fontSize: 16, lineHeight: 22, color: DOCUMENT_INK },
  // Listen is the main action and takes more room. With large text the buttons stack, Listen first.
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  button: {
    minHeight: 56,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  listen: { flexGrow: 2, flexBasis: 150, backgroundColor: DOCUMENT_INK },
  read: { flexGrow: 1, flexBasis: 100, borderWidth: 2, borderColor: DOCUMENT_INK },
  buttonText: {
    ...type.label,
    fontSize: 18,
    lineHeight: 24,
    textAlign: "center",
    flexShrink: 1,
    color: DOCUMENT_INK,
  },
  listenText: { color: "#FFFFFF" },
});
