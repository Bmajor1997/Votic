import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Fragment, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import { Text, TextInput, TextNode } from "../../src/design/Text";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FileTypeIcon } from "../../src/components/FileTypeIcon";
import { useAccessibilityPreferences } from "../../src/accessibility/AccessibilityProvider";
import { DocumentsEmptyAnimation } from "../../src/components/EmptyStateIllustrations";
import { Screen } from "../../src/components/Screen";
import { EmptyState } from "../../src/components/EmptyState";
import { DocumentSelectionBar } from "../../src/documents/DocumentSelectionControls";
import { LibraryCard } from "../../src/documents/LibraryCard";
import { library_card_width } from "../../src/documents/libraryLayout";
import { LibraryOptions, LibraryOptionsSheet } from "../../src/documents/LibraryOptionsSheet";
import { useLibraryView } from "../../src/documents/useLibraryView";
import { useDocumentSelection } from "../../src/documents/useDocumentSelection";
import { controlSizes, radii, spacing, type, typography } from "../../src/design/tokens";
import { DocumentOpenSheet } from "../../src/documents/DocumentOpenSheet";
import { DocumentActionsSheet } from "../../src/documents/DocumentActionsSheet";
import {
  document_type_filter,
  document_type_label,
  empty_filter_message,
  filter_line,
  filter_summary,
  LibraryFilters,
  NO_FILTERS,
  readable_title,
  Sort,
  sort_documents,
} from "../../src/documents/documentDisplay";
import { useDocumentLibrary } from "../../src/documents/DocumentLibraryProvider";
import { readable_documents, VoticDocument } from "../../src/documents/types";
import { open_from, useDocumentImport } from "../../src/documents/useDocumentImport";
import {
  useWalkthrough,
  useWalkthroughTarget,
  useWalkthroughTrigger,
} from "../../src/walkthrough/WalkthroughProvider";
import { useDocumentTransition } from "../../src/navigation/DocumentTransitionProvider";
import { sheetStyles } from "../../src/reader/components/sheetStyles";
import { is_finished } from "../../src/reader/finish";
import { useVoticTheme } from "../../src/theme/ThemeProvider";

export default function Documents() {
  const { theme } = useVoticTheme();
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const { reduceMotion } = useAccessibilityPreferences();
  const transition = useDocumentTransition();
  const cardRefs = useRef<Record<string, View | null>>({});
  const titleRefs = useRef<Record<string, TextNode | null>>({});
  const uploadRef = useRef<View>(null);
  const library = useDocumentLibrary();
  const { collections, loaded, open_document, add_collection } = library;
  // Quick Notes lives in Notes; it isn't a document to read.
  const documents = useMemo(() => readable_documents(library.documents), [library.documents]);
  const { importing, processingName, failure, dismiss_failure, retry_import, importDocument } =
    useDocumentImport(uploadRef, {
      inlineErrors: true,
    });
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<LibraryFilters>(NO_FILTERS);
  const { typeFilter, finishedOnly, collection } = filters;
  const [sort, setSort] = useState<Sort>("type");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [addDocumentOpen, setAddDocumentOpen] = useState(false);
  const [collectionName, setCollectionName] = useState("");
  const [openingDocument, setOpeningDocument] = useState<VoticDocument | null>(null);
  const [menuDocument, setMenuDocument] = useState<VoticDocument | null>(null);
  const [view, setView] = useLibraryView();
  const listView = view === "list";
  const walkthrough = useWalkthrough();
  const uploadTarget = useWalkthroughTarget("documents.upload");
  const searchTarget = useWalkthroughTarget("documents.search");
  const optionsTarget = useWalkthroughTarget("documents.documentOptions");
  const documentTarget = useWalkthroughTarget("documents.document");
  const filtersTarget = useWalkthroughTarget("documents.filters");
  const selectTarget = useWalkthroughTarget("documents.select");
  useWalkthroughTrigger([{ id: "documents" }, { id: "documents.collections", when: documents.length > 0 }], {
    hasDocuments: documents.length > 0,
  });

  const visible = useMemo(() => {
    const scoped =
      collection === "all"
        ? documents
        : collection === "unfiled"
          ? documents.filter((document) => !document.collection)
          : documents.filter((document) => document.collection === collection);
    const typed =
      typeFilter === "all"
        ? scoped
        : scoped.filter((document) => document_type_filter(document) === typeFilter);
    const shelf = finishedOnly ? typed.filter(is_finished) : typed;
    const search = query.trim().toLowerCase();
    const matching = search
      ? shelf.filter(
          (document) =>
            readable_title(document.title).toLowerCase().includes(search) ||
            document.sourceName.toLowerCase().includes(search),
        )
      : shelf;
    return sort_documents(matching, sort);
  }, [documents, collection, finishedOnly, query, sort, typeFilter]);
  const visibleIds = useMemo(() => visible.map((document) => document.id), [visible]);
  const choosing = useDocumentSelection(visibleIds, library.remove_document);
  // The first time someone starts choosing documents, explain what they can do with them.
  const selection = {
    ...choosing,
    start() {
      choosing.start();
      setTimeout(() => walkthrough.request("documents.select"), 300);
    },
  };
  const { filterCount, collectionLabel } = filter_summary(filters);

  function open(document: VoticDocument, mode: "read" | "listen") {
    const source = cardRefs.current[document.id];
    if (transition.transitioning) return;
    setOpeningDocument(null);
    open_document(document.id);
    open_from(
      { current: source },
      transition,
      // "Listen" promises to read the document aloud, so it starts playing, as Continue Listening does.
      mode === "listen" ? { mode, autoplay: "1" } : { mode },
      { text: readable_title(document.title), node: titleRefs.current[document.id] },
    );
  }

  function create_collection() {
    const clean = collectionName.trim();
    if (!clean) return;
    // Reuse an existing collection whose name differs only in capitals, rather than filtering on a name that isn't saved.
    const saved = add_collection(clean);
    // With nothing to show yet, a filter would only hide the first document that is added.
    if (documents.length) setFilters((current) => ({ ...current, collection: saved }));
    setCollectionName("");
    setCreateOpen(false);
  }

  function change_options({ sort: nextSort, view: nextView, ...change }: Partial<LibraryOptions>) {
    if (nextSort) setSort(nextSort);
    if (nextView) setView(nextView);
    setFilters((current) => ({ ...current, ...change }));
  }

  const cardWidth = library_card_width({ width, insets, fontScale, wide: listView });

  const addButton = (
    <View ref={uploadRef} collapsable={false}>
      <Pressable
        ref={uploadTarget}
        accessibilityRole="button"
        accessibilityLabel="Add document"
        accessibilityHint="Choose a file, scan, or import a webpage"
        accessibilityState={{ busy: importing }}
        disabled={importing}
        onPress={() => {
          walkthrough.pressed("documents.upload");
          setAddDocumentOpen(true);
        }}
        style={({ pressed }) => [s.add, { backgroundColor: theme.accent, opacity: pressed ? 0.85 : 1 }]}
      >
        {importing ? (
          <ActivityIndicator size="small" color={theme.onAccent} />
        ) : (
          <Ionicons name="add" size={24} color={theme.onAccent} accessible={false} />
        )}
        <Text style={[s.addText, { color: theme.onAccent }]}>Add</Text>
      </Pressable>
    </View>
  );

  return (
    <Screen title="Documents" titleAction={addButton}>
      {documents.length ? (
        <View style={s.find}>
          <View style={s.searchRow}>
            <View
              ref={searchTarget}
              collapsable={false}
              style={[s.search, { backgroundColor: theme.surface, borderColor: theme.controlBorder }]}
            >
              <Ionicons name="search" size={20} color={theme.mutedText} accessible={false} />
              <TextInput
                accessibilityLabel="Search documents"
                value={query}
                onChangeText={setQuery}
                placeholder="Search"
                placeholderTextColor={theme.mutedText}
                style={[s.searchInput, { color: theme.text }]}
              />
              {query ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear search"
                  onPress={() => setQuery("")}
                  style={s.iconButton}
                >
                  <Ionicons name="close-circle" size={20} color={theme.mutedText} />
                </Pressable>
              ) : null}
            </View>
            <Pressable
              ref={filtersTarget}
              accessibilityRole="button"
              accessibilityLabel={filterCount ? `Sort and filter, ${filterCount} active` : "Sort and filter"}
              accessibilityHint="Also changes the layout, makes collections, and selects documents"
              onPress={() => setFiltersOpen(true)}
              style={({ pressed }) => [
                s.optionsButton,
                {
                  borderColor: filterCount ? theme.accent : theme.controlBorder,
                  backgroundColor: filterCount || pressed ? theme.sentenceHighlight : theme.surface,
                },
              ]}
            >
              <Ionicons
                name="options-outline"
                size={22}
                color={filterCount ? theme.accentText : theme.text}
                accessible={false}
              />
            </Pressable>
          </View>
          {filterCount && visible.length ? (
            <View style={s.filterLine}>
              <Text accessibilityLiveRegion="polite" style={[s.filterText, { color: theme.text }]}>
                {filter_line(visible.length, filters)}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear filters"
                onPress={() => setFilters(NO_FILTERS)}
                style={s.clear}
              >
                <Text style={[s.clearText, { color: theme.accentText }]}>Clear</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      ) : null}

      {processingName ? (
        <View
          accessible
          accessibilityLiveRegion="polite"
          accessibilityLabel={`Processing ${processingName}`}
          style={[s.status, { borderColor: theme.cardBorder, backgroundColor: theme.surface }]}
        >
          <FileTypeIcon filename={processingName} status="processing" decorative />
          <ActivityIndicator color={theme.accentText} />
          <View style={s.grow}>
            <Text numberOfLines={2} style={[s.statusTitle, { color: theme.text }]}>
              Processing {processingName}
            </Text>
            <Text style={[s.statusCopy, { color: theme.mutedText }]}>
              Getting the text ready. This can take a moment.
            </Text>
          </View>
        </View>
      ) : null}
      {failure ? (
        <View
          accessibilityRole="alert"
          style={[s.status, { borderColor: theme.danger, backgroundColor: theme.surface }]}
        >
          <FileTypeIcon filename={failure.name} status="failed" decorative />
          <View style={s.grow}>
            <Text style={[s.statusTitle, { color: theme.text }]}>
              {failure.name ? `Couldn't add ${failure.name}` : "Couldn't add that document"}
            </Text>
            <Text style={[s.statusCopy, { color: theme.text }]}>{failure.message}</Text>
            <View style={s.statusActions}>
              {failure.can_retry ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityHint="Sends the same file again"
                  onPress={() => void retry_import()}
                  style={[s.retry, { backgroundColor: theme.accent }]}
                >
                  <Text style={[s.textButtonLabel, { color: theme.onAccent }]}>Try again</Text>
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Choose another file"
                onPress={() => void importDocument()}
                style={s.textButton}
              >
                <Text style={[s.textButtonLabel, { color: theme.accentText }]}>Choose another file</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={dismiss_failure} style={s.textButton}>
                <Text style={[s.textButtonLabel, { color: theme.mutedText }]}>Dismiss</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}

      {!loaded ? (
        <View accessible accessibilityLabel="Loading your documents" style={s.loading}>
          <ActivityIndicator color={theme.accentText} />
        </View>
      ) : documents.length ? (
        <>
          {/* Only while selecting: an empty wrapper would still take a layout gap above the list. */}
          {selection.selecting ? (
            <View ref={selectTarget} collapsable={false}>
              <DocumentSelectionBar selection={selection} total={visibleIds.length} />
            </View>
          ) : null}
          {visible.length ? (
            <View style={s.library}>
              {visible.map((document, index) => (
                <Fragment key={document.id}>
                  <FileGroupHeading
                    enabled={sort === "type"}
                    document={document}
                    previous={visible[index - 1]}
                  />
                  <LibraryCard
                    document={document}
                    wide={listView}
                    width={cardWidth}
                    choosing={selection.selecting}
                    selected={selection.selectedIds.includes(document.id)}
                    recent={sort === "recent" && index === 0 && Boolean(document.lastOpenedAt)}
                    on_open={() => setOpeningDocument(document)}
                    on_toggle={() => selection.toggle(document.id)}
                    on_listen={() => open(document, "listen")}
                    on_more={() => setMenuDocument(document)}
                    cardRef={(node) => {
                      cardRefs.current[document.id] = node;
                      if (index === 0) documentTarget(node);
                    }}
                    titleRef={(node) => {
                      titleRefs.current[document.id] = node;
                    }}
                    moreRef={index === 0 ? optionsTarget : undefined}
                  />
                </Fragment>
              ))}
            </View>
          ) : (
            <View style={s.noResults}>
              <Ionicons name="search-outline" size={30} color={theme.mutedText} />
              <Text style={[s.emptyTitle, { color: theme.text }]}>
                {empty_filter_message({ query, typeFilter, finishedOnly, collectionLabel })}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setQuery("");
                  setFilters(NO_FILTERS);
                }}
                style={s.textButton}
              >
                <Text style={[s.textButtonLabel, { color: theme.accentText }]}>Show all documents</Text>
              </Pressable>
            </View>
          )}
        </>
      ) : (
        <EmptyState
          art={<DocumentsEmptyAnimation />}
          title="No documents yet"
          message={`Tap Add to add a file, scan pages, or import a webpage to read and listen.${
            collections.length ? ` Your collections: ${collections.join(", ")}.` : ""
          }`}
          actionLabel="New collection"
          actionHint="Creates a collection to group your documents"
          on_action={() => setCreateOpen(true)}
        />
      )}

      <DocumentActionsSheet
        document={menuDocument}
        on_close={() => setMenuDocument(null)}
        on_open={setOpeningDocument}
      />
      <DocumentOpenSheet
        document={openingDocument}
        on_close={() => setOpeningDocument(null)}
        on_open={open}
      />

      <Modal
        visible={addDocumentOpen}
        transparent
        animationType={reduceMotion ? "none" : "slide"}
        onRequestClose={() => setAddDocumentOpen(false)}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close add document"
          onPress={() => setAddDocumentOpen(false)}
          style={sheetStyles.modalBackdrop}
        >
          <Pressable
            testID="document-import-sheet"
            accessibilityViewIsModal
            onPress={(event) => event.stopPropagation()}
            style={[
              sheetStyles.sheet,
              {
                maxHeight: "90%",
                paddingBottom: Math.max(insets.bottom, spacing.md) + spacing.md,
                backgroundColor: theme.surface,
              },
            ]}
          >
            <View style={[sheetStyles.handle, { backgroundColor: theme.border }]} />
            <ScrollView
              testID="document-import-options"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={s.addDocumentContent}
            >
              <View style={s.addDocumentHeading}>
                <Text accessibilityRole="header" style={[sheetStyles.sheetTitle, { color: theme.text }]}>
                  Add a document
                </Text>
                <Text style={[s.addDocumentCopy, { color: theme.mutedText }]}>
                  Choose a file on this device or browse a connected cloud provider. You do not need to
                  download it first.
                </Text>
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Choose file or cloud storage"
                accessibilityHint="Opens your phone's file browser, including available cloud storage providers"
                disabled={importing}
                onPress={() => {
                  setAddDocumentOpen(false);
                  void importDocument();
                }}
                style={({ pressed }) => [
                  s.importChoice,
                  {
                    borderColor: theme.controlBorder,
                    backgroundColor: theme.surface,
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}
              >
                <View style={[s.importChoiceIcon, { backgroundColor: theme.surfaceMuted }]}>
                  <Ionicons name="folder-open-outline" size={22} color={theme.accentText} />
                </View>
                <View style={s.grow}>
                  <Text style={[s.importChoiceTitle, { color: theme.text }]}>Files or cloud storage</Text>
                  <Text style={[s.importChoiceCopy, { color: theme.mutedText }]}>
                    Browse Files, Google Drive, OneDrive, Dropbox, or other providers available on your phone.
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={theme.mutedText} />
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Scan with camera"
                accessibilityHint="Opens the camera to scan one or more document pages"
                onPress={() => {
                  setAddDocumentOpen(false);
                  router.push("/scan");
                }}
                style={({ pressed }) => [
                  s.importChoice,
                  {
                    borderColor: theme.controlBorder,
                    backgroundColor: theme.surface,
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}
              >
                <View style={[s.importChoiceIcon, { backgroundColor: theme.surfaceMuted }]}>
                  <Ionicons name="scan-outline" size={22} color={theme.accentText} />
                </View>
                <View style={s.grow}>
                  <Text style={[s.importChoiceTitle, { color: theme.text }]}>Scan with camera</Text>
                  <Text style={[s.importChoiceCopy, { color: theme.mutedText }]}>
                    Capture pages and turn them into a document. Votic Free includes 3 scan pages per month,
                    using AI credits.
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={theme.mutedText} />
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Import webpage"
                accessibilityHint="Paste a public webpage link and turn it into a clean Votic document"
                onPress={() => {
                  setAddDocumentOpen(false);
                  router.push("/import-web");
                }}
                style={({ pressed }) => [
                  s.importChoice,
                  {
                    borderColor: theme.controlBorder,
                    backgroundColor: theme.surface,
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}
              >
                <View style={[s.importChoiceIcon, { backgroundColor: theme.surfaceMuted }]}>
                  <Ionicons name="link-outline" size={22} color={theme.accentText} />
                </View>
                <View style={s.grow}>
                  <Text style={[s.importChoiceTitle, { color: theme.text }]}>Webpage link</Text>
                  <Text style={[s.importChoiceCopy, { color: theme.mutedText }]}>
                    Paste a public article or webpage. Votic cleans away navigation and common page clutter.
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={theme.mutedText} />
              </Pressable>

              <View style={[s.comingSoon, { backgroundColor: theme.surfaceMuted }]}>
                <Ionicons name="phone-portrait-outline" size={18} color={theme.accentText} />
                <Text style={[s.comingSoonText, { color: theme.mutedText }]}>
                  You can also share a supported document from another app directly to Votic.
                </Text>
              </View>
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      <LibraryOptionsSheet
        visible={filtersOpen}
        options={{ ...filters, sort, view }}
        collections={collections}
        count={visible.length}
        can_reset={filterCount > 0 || sort !== "type"}
        on_change={change_options}
        on_reset={() => {
          setFilters(NO_FILTERS);
          setSort("type");
        }}
        on_select={() => {
          setFiltersOpen(false);
          if (!selection.selecting) selection.start();
        }}
        on_new_collection={() => {
          setFiltersOpen(false);
          setCreateOpen(true);
        }}
        on_close={() => setFiltersOpen(false)}
      />

      <Modal
        visible={createOpen}
        transparent
        animationType={reduceMotion ? "none" : "fade"}
        onRequestClose={() => setCreateOpen(false)}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close new collection"
          onPress={() => setCreateOpen(false)}
          style={s.backdrop}
        >
          <Pressable
            accessibilityRole="none"
            onPress={(event) => event.stopPropagation()}
            style={[s.modalCard, { backgroundColor: theme.surface }]}
          >
            <View style={s.modalHeader}>
              <Text accessibilityRole="header" style={[sheetStyles.sheetTitle, { color: theme.text }]}>
                New collection
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close new collection"
                onPress={() => setCreateOpen(false)}
                style={s.iconButton}
              >
                <Ionicons name="close" size={23} color={theme.text} />
              </Pressable>
            </View>
            <TextInput
              autoFocus
              accessibilityLabel="Collection name"
              value={collectionName}
              onChangeText={setCollectionName}
              placeholder="School, work, personal…"
              placeholderTextColor={theme.mutedText}
              maxLength={40}
              returnKeyType="done"
              onSubmitEditing={create_collection}
              style={[
                s.collectionInput,
                { borderColor: theme.controlBorder, color: theme.text, backgroundColor: theme.background },
              ]}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Save collection"
              accessibilityState={{ disabled: !collectionName.trim() }}
              disabled={!collectionName.trim()}
              onPress={create_collection}
              style={[s.done, { backgroundColor: collectionName.trim() ? theme.accent : theme.surfaceMuted }]}
            >
              <Text style={[s.uploadText, { color: collectionName.trim() ? "#FFF" : theme.mutedText }]}>
                Create collection
              </Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}

function FileGroupHeading({
  enabled,
  document,
  previous,
}: {
  enabled: boolean;
  document: VoticDocument;
  previous?: VoticDocument;
}) {
  const { theme } = useVoticTheme();
  const label = document_type_label(document);
  if (!enabled || (previous && document_type_label(previous) === label)) return null;
  return (
    <Text
      accessibilityRole="header"
      style={[s.groupTitle, !previous && s.firstGroupTitle, { color: theme.text }]}
    >
      {label}
    </Text>
  );
}

const s = StyleSheet.create({
  add: {
    minHeight: controlSizes.minimumTouch,
    borderRadius: radii.pill,
    paddingLeft: spacing.lg,
    paddingRight: spacing.xl,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  addText: { ...type.label, fontSize: 17, lineHeight: 24 },
  find: { gap: spacing.xs },
  searchRow: { flexDirection: "row", alignItems: "stretch", gap: spacing.sm },
  optionsButton: {
    width: 52,
    minHeight: 52,
    borderWidth: 1,
    borderRadius: radii.md,
    alignItems: "center",
    justifyContent: "center",
  },
  filterLine: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.md },
  filterText: { ...type.body, fontSize: 16, lineHeight: 22, flexShrink: 1 },
  clear: {
    minWidth: controlSizes.minimumTouch,
    minHeight: controlSizes.minimumTouch,
    justifyContent: "center",
  },
  clearText: { ...type.label, fontSize: 16, lineHeight: 22, textDecorationLine: "underline" },
  library: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: spacing.md },
  groupTitle: {
    width: "100%",
    fontSize: 16,
    fontWeight: "700",
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  firstGroupTitle: { marginTop: 0 },
  iconButton: {
    width: controlSizes.minimumTouch,
    height: controlSizes.minimumTouch,
    alignItems: "center",
    justifyContent: "center",
  },
  uploadText: { color: "#FFF", fontSize: 15, fontWeight: "800" },
  search: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    minHeight: 52,
    borderRadius: radii.md,
    paddingLeft: spacing.md,
    paddingRight: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  searchInput: { flex: 1, minHeight: 48, fontSize: 16 },
  status: {
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.md,
  },
  grow: { flex: 1, minWidth: 0 },
  statusTitle: { fontSize: 15, fontWeight: "800" },
  statusCopy: { fontSize: 14, lineHeight: 20, marginTop: 2 },
  statusActions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  textButton: { minHeight: controlSizes.minimumTouch, justifyContent: "center" },
  retry: {
    minHeight: controlSizes.minimumTouch,
    borderRadius: radii.md,
    paddingHorizontal: spacing.lg,
    justifyContent: "center",
  },
  textButtonLabel: { fontSize: 15, fontWeight: "800" },
  loading: { paddingVertical: spacing.xxl, alignItems: "center" },
  noResults: { alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xl },
  emptyTitle: { ...typography.sectionTitle, textAlign: "center" },
  addDocumentContent: { gap: spacing.lg, paddingBottom: spacing.md },
  addDocumentHeading: { gap: spacing.xs },
  addDocumentCopy: { fontSize: 15, lineHeight: 21 },
  importChoice: {
    minHeight: 84,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  importChoiceIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  importChoiceTitle: { fontSize: 16, lineHeight: 21, fontWeight: "800" },
  importChoiceCopy: { fontSize: 13, lineHeight: 18, marginTop: 2 },
  comingSoon: {
    borderRadius: radii.md,
    padding: spacing.md,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
  },
  comingSoonText: { flex: 1, fontSize: 13, lineHeight: 18 },
  done: {
    minHeight: 52,
    borderRadius: radii.md,
    alignItems: "center",
    justifyContent: "center",
    marginTop: spacing.sm,
  },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,.38)", justifyContent: "center", padding: spacing.xl },
  modalCard: { borderRadius: radii.lg, padding: spacing.lg, gap: spacing.sm },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  collectionInput: {
    minHeight: 52,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    fontSize: 16,
  },
});
