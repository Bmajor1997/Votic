import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Fragment, RefObject, useMemo, useRef, useState } from "react";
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
import type { StyleProp, ViewStyle } from "react-native";
import { FileTypeIcon } from "../../src/components/FileTypeIcon";
import { useAccessibilityPreferences } from "../../src/accessibility/AccessibilityProvider";
import { HomeDocumentArtwork } from "../../src/home/HomeCardArtwork";
import { DocumentsEmptyAnimation } from "../../src/components/EmptyStateIllustrations";
import { Screen } from "../../src/components/Screen";
import { EmptyState } from "../../src/components/EmptyState";
import { DocumentSelectButton, DocumentSelectionBar } from "../../src/documents/DocumentSelectionControls";
import { FilterChip } from "../../src/components/FilterChip";
import { useLibraryView } from "../../src/documents/useLibraryView";
import { useDocumentSelection } from "../../src/documents/useDocumentSelection";
import { card, controlSizes, radii, spacing, type, typography } from "../../src/design/tokens";
import { DocumentOpenSheet } from "../../src/documents/DocumentOpenSheet";
import { DocumentActionsSheet } from "../../src/documents/DocumentActionsSheet";
import {
  SORTS,
  DOCUMENT_TYPE_FILTERS,
  DocumentTypeFilter,
  document_type_filter,
  empty_filter_message,
  type_filter_noun,
  collection_summary,
  Sort,
  document_meta_line,
  document_type_label,
  progress_label,
  readable_title,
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

/** File type chips: a neutral outline until chosen, then a solid accent fill. */
function DocumentTypeFilters({
  hasDocuments,
  selected,
  on_select,
  scrollRef,
}: {
  hasDocuments: boolean;
  selected: DocumentTypeFilter;
  on_select: (filter: DocumentTypeFilter) => void;
  scrollRef: RefObject<ScrollView | null>;
}) {
  if (!hasDocuments) return null;
  return (
    <ScrollView
      ref={scrollRef}
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="radiogroup"
      accessibilityLabel="File type"
      style={s.typeFiltersScroll}
      contentContainerStyle={s.typeFilters}
    >
      {DOCUMENT_TYPE_FILTERS.map((item) => (
        <FilterChip
          key={item.value}
          label={item.label}
          accessibilityLabel={`${item.label} filter`}
          selected={selected === item.value}
          on_press={() => on_select(item.value)}
        />
      ))}
    </ScrollView>
  );
}

export default function Documents() {
  const { theme } = useVoticTheme();
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const { reduceMotion } = useAccessibilityPreferences();
  const transition = useDocumentTransition();
  const cardRefs = useRef<Record<string, View | null>>({});
  const titleRefs = useRef<Record<string, TextNode | null>>({});
  const uploadRef = useRef<View>(null);
  const typeFiltersRef = useRef<ScrollView>(null);
  const library = useDocumentLibrary();
  const { collections, loaded, open_document, add_collection } = library;
  // Quick Notes lives in Notes; it isn't a document to read.
  const documents = useMemo(() => readable_documents(library.documents), [library.documents]);
  const { importing, processingName, failure, dismiss_failure, retry_import, importDocument } =
    useDocumentImport(uploadRef, {
      inlineErrors: true,
    });
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<DocumentTypeFilter>("all");
  const [collection, setCollection] = useState("all");
  const [finishedOnly, setFinishedOnly] = useState(false);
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
  const newCollectionTarget = useWalkthroughTarget("documents.newCollection");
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
  const { filterCount, collectionLabel } = collection_summary(collection, sort, finishedOnly);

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
    setCollection(add_collection(clean));
    setCollectionName("");
    setCreateOpen(false);
  }

  const actions = (
    <Pressable
      ref={newCollectionTarget}
      accessibilityRole="button"
      accessibilityLabel="New collection"
      accessibilityHint="Creates a collection to group your documents"
      onPress={() => setCreateOpen(true)}
      style={({ pressed }) => [
        s.headerAction,
        { borderColor: theme.cardBorder, backgroundColor: pressed ? theme.surfaceMuted : theme.surface },
      ]}
    >
      <Ionicons name="folder-outline" size={19} color={theme.text} accessible={false} />
      <Text style={[s.headerActionText, { color: theme.text }]}>Collection</Text>
    </Pressable>
  );

  const floatingAction = (
    <View ref={uploadRef} collapsable={false} style={s.floatingAction}>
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
        style={({ pressed }) => [s.upload, { backgroundColor: theme.accent, opacity: pressed ? 0.85 : 1 }]}
      >
        {importing ? (
          <ActivityIndicator size="small" color={theme.onAccent} />
        ) : (
          <Ionicons name="add" size={30} color={theme.onAccent} />
        )}
      </Pressable>
    </View>
  );

  function document_accessibility(document: VoticDocument, title: string, selected: boolean) {
    return selection.selecting
      ? {
          accessibilityRole: "checkbox" as const,
          accessibilityLabel: `Select ${title}`,
          accessibilityState: { checked: selected },
          onPress: () => selection.toggle(document.id),
        }
      : {
          accessibilityRole: "button" as const,
          accessibilityLabel: `Open ${title}`,
          accessibilityHint: `${document_type_label(document)}. ${progress_label(document)}. Choose Read or Listen.`,
          onPress: () => setOpeningDocument(document),
        };
  }
  function document_card_style(): StyleProp<ViewStyle> {
    return listView
      ? [s.listRow, { borderColor: theme.cardBorder, backgroundColor: theme.surface }]
      : [s.row, { width: width < 360 || fontScale > 1.3 ? "100%" : "47.5%" }];
  }
  return (
    <Screen title="Documents" titleAction={actions} floatingAction={floatingAction}>
      {documents.length ? (
        <View
          ref={searchTarget}
          collapsable={false}
          style={[s.search, { backgroundColor: theme.surface, borderColor: theme.controlBorder }]}
        >
          <Ionicons name="search" size={19} color={theme.mutedText} />
          <TextInput
            accessibilityLabel="Search documents"
            value={query}
            onChangeText={setQuery}
            placeholder="Search documents"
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
          <Pressable
            ref={filtersTarget}
            accessibilityRole="button"
            accessibilityLabel={filterCount ? `Sort and filter, ${filterCount} active` : "Sort and filter"}
            onPress={() => setFiltersOpen(true)}
            style={[
              s.filterButton,
              {
                borderColor: filterCount ? theme.accent : theme.controlBorder,
                backgroundColor: filterCount ? theme.sentenceHighlight : theme.surface,
              },
            ]}
          >
            <Ionicons name="options-outline" size={20} color={filterCount ? theme.accentText : theme.text} />
          </Pressable>
        </View>
      ) : null}

      <DocumentTypeFilters
        hasDocuments={documents.length > 0}
        selected={typeFilter}
        on_select={setTypeFilter}
        scrollRef={typeFiltersRef}
      />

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
          style={[s.status, { borderColor: "#DC2626", backgroundColor: theme.surface }]}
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
          <View style={s.summaryRow}>
            <Text style={[s.summary, { color: theme.mutedText }]}>
              {summary_line({ count: visible.length, finishedOnly, collection, collectionLabel, typeFilter })}
            </Text>
            <DocumentSelectButton selection={selection} count={visible.length} />
          </View>
          <View style={s.sortRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Sort: ${SORTS.find((item) => item.value === sort)?.label}`}
              accessibilityHint="Opens sort, grouping and collection options"
              onPress={() => setFiltersOpen(true)}
              style={s.sortButton}
            >
              <Ionicons name="swap-vertical" size={17} color={theme.accentText} accessible={false} />
              <Text style={[s.sortText, { color: theme.accentText }]}>
                {SORTS.find((item) => item.value === sort)?.label}
              </Text>
              <Ionicons name="chevron-down" size={16} color={theme.accentText} accessible={false} />
            </Pressable>
            {filterCount ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Reset sort and filter"
                onPress={() => {
                  setCollection("all");
                  setSort("type");
                  setFinishedOnly(false);
                }}
                style={s.textButton}
              >
                <Text style={[s.textButtonLabel, { color: theme.accentText }]}>Reset</Text>
              </Pressable>
            ) : null}
            <View
              accessibilityRole="radiogroup"
              accessibilityLabel="Layout"
              style={[s.viewToggle, { borderColor: theme.controlBorder }]}
            >
              {(["grid", "list"] as const).map((option) => (
                <Pressable
                  key={option}
                  accessibilityRole="radio"
                  accessibilityLabel={option === "grid" ? "Grid view" : "List view"}
                  accessibilityState={{ checked: view === option }}
                  onPress={() => setView(option)}
                  style={[s.viewOption, view === option && { backgroundColor: theme.surfaceMuted }]}
                >
                  <Ionicons
                    name={option === "grid" ? "grid-outline" : "list-outline"}
                    size={19}
                    color={view === option ? theme.text : theme.mutedText}
                    accessible={false}
                  />
                </Pressable>
              ))}
            </View>
          </View>
          {/* Only while selecting: an empty wrapper would still take a layout gap above the list. */}
          {selection.selecting ? (
            <View ref={selectTarget} collapsable={false}>
              <DocumentSelectionBar selection={selection} total={visibleIds.length} />
            </View>
          ) : null}
          {visible.length ? (
            <View style={listView ? s.libraryList : s.libraryCards}>
              {visible.map((document, index) => {
                const title = readable_title(document.title);
                const meta = document_meta_line(document);
                const selected = selection.selectedIds.includes(document.id);
                return (
                  <Fragment key={document.id}>
                    <FileGroupHeading
                      enabled={sort === "type"}
                      document={document}
                      previous={visible[index - 1]}
                    />
                    <View
                      ref={(node) => {
                        cardRefs.current[document.id] = node;
                        if (index === 0) documentTarget(node);
                      }}
                      collapsable={false}
                      testID={listView ? "document-list-row" : "document-grid-card"}
                      style={document_card_style()}
                    >
                      <Pressable
                        {...document_accessibility(document, title, selected)}
                        style={({ pressed }) => [
                          listView ? s.listMain : s.rowMain,
                          { opacity: pressed ? 0.7 : 1 },
                        ]}
                      >
                        {selection.selecting ? (
                          <Ionicons
                            name={selected ? "checkmark-circle" : "ellipse-outline"}
                            size={26}
                            color={selected ? theme.accentText : theme.mutedText}
                          />
                        ) : null}
                        {listView ? (
                          <View style={[s.listIcon, { backgroundColor: theme.surfaceMuted }]}>
                            <Ionicons
                              name="document-text-outline"
                              size={22}
                              color={theme.text}
                              accessible={false}
                            />
                          </View>
                        ) : (
                          <View style={s.documentPreview}>
                            <HomeDocumentArtwork document={document} />
                          </View>
                        )}
                        <View style={listView ? s.listCopy : s.rowCopy}>
                          {sort === "recent" && index === 0 && document.lastOpenedAt ? (
                            <Text style={[s.recentLabel, { color: theme.mutedText }]}>RECENTLY OPENED</Text>
                          ) : null}
                          <Text
                            ref={(node) => {
                              titleRefs.current[document.id] = node;
                            }}
                            numberOfLines={fontScale > 1.3 ? undefined : 2}
                            style={[s.rowTitle, { color: theme.text }]}
                          >
                            {title}
                          </Text>
                          <Text style={[s.rowMeta, { color: theme.mutedText }]}>
                            {meta}
                            {document.collection ? ` · ${document.collection}` : ""}
                          </Text>
                        </View>
                      </Pressable>
                      {selection.selecting ? null : (
                        <Pressable
                          ref={index === 0 ? optionsTarget : undefined}
                          accessibilityRole="button"
                          accessibilityLabel={`More options for ${title}`}
                          onPress={() => setMenuDocument(document)}
                          style={listView ? s.listMore : s.more}
                        >
                          <Ionicons name="ellipsis-horizontal" size={21} color={theme.mutedText} />
                        </Pressable>
                      )}
                    </View>
                  </Fragment>
                );
              })}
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
                  setCollection("all");
                  setFinishedOnly(false);
                  setTypeFilter("all");
                  typeFiltersRef.current?.scrollTo({ x: 0, animated: !reduceMotion });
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
          message="Tap + to add a file, scan pages, or import a webpage to read and listen."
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

      <Modal
        visible={filtersOpen}
        transparent
        animationType={reduceMotion ? "none" : "slide"}
        onRequestClose={() => setFiltersOpen(false)}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close sort and filter"
          onPress={() => setFiltersOpen(false)}
          style={sheetStyles.modalBackdrop}
        >
          <Pressable
            accessibilityViewIsModal
            onPress={(event) => event.stopPropagation()}
            style={[sheetStyles.sheet, s.filterSheet, { backgroundColor: theme.surface }]}
          >
            <View style={[sheetStyles.handle, { backgroundColor: theme.border }]} />
            <ScrollView contentContainerStyle={s.sheetContent}>
              <Text accessibilityRole="header" style={[sheetStyles.sheetTitle, { color: theme.text }]}>
                Sort and filter
              </Text>
              <Text style={[s.groupLabel, { color: theme.mutedText }]}>SORT BY</Text>
              <View accessibilityRole="radiogroup">
                {SORTS.map((item) => (
                  <Choice
                    key={item.value}
                    label={item.label}
                    selected={sort === item.value}
                    on_press={() => setSort(item.value)}
                  />
                ))}
              </View>
              <Text style={[s.groupLabel, { color: theme.mutedText }]}>SHOW</Text>
              <View accessibilityRole="radiogroup">
                <Choice
                  label="All progress"
                  selected={!finishedOnly}
                  on_press={() => setFinishedOnly(false)}
                />
                <Choice label="Finished" selected={finishedOnly} on_press={() => setFinishedOnly(true)} />
              </View>
              <Text style={[s.groupLabel, { color: theme.mutedText }]}>COLLECTION</Text>
              <View accessibilityRole="radiogroup">
                <Choice
                  label="All documents"
                  selected={collection === "all"}
                  on_press={() => setCollection("all")}
                />
                <Choice
                  label="Unfiled"
                  selected={collection === "unfiled"}
                  on_press={() => setCollection("unfiled")}
                />
                {collections.map((name) => (
                  <Choice
                    key={name}
                    label={name}
                    selected={collection === name}
                    on_press={() => setCollection(name)}
                  />
                ))}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="New collection"
                onPress={() => {
                  setFiltersOpen(false);
                  setCreateOpen(true);
                }}
                style={[s.newCollection, { borderColor: theme.controlBorder }]}
              >
                <Ionicons name="add" size={20} color={theme.accentText} />
                <Text style={[s.textButtonLabel, { color: theme.accentText }]}>New collection</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => setFiltersOpen(false)}
                style={[s.done, { backgroundColor: theme.accent }]}
              >
                <Text style={s.uploadText}>
                  Show {visible.length} {visible.length === 1 ? "document" : "documents"}
                </Text>
              </Pressable>
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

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

function Choice({ label, selected, on_press }: { label: string; selected: boolean; on_press: () => void }) {
  const { theme } = useVoticTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected }}
      onPress={on_press}
      style={[s.choice, { borderBottomColor: theme.border }]}
    >
      <Ionicons
        name={selected ? "radio-button-on" : "radio-button-off"}
        size={22}
        color={selected ? theme.accentText : theme.mutedText}
      />
      <Text style={[s.choiceText, { color: theme.text }]}>{label}</Text>
    </Pressable>
  );
}

/** "2 PDFs in Work": what the list below shows. How it's ordered is the sort control beside it. */
function summary_line({
  count,
  finishedOnly,
  collection,
  collectionLabel,
  typeFilter,
}: {
  count: number;
  finishedOnly: boolean;
  collection: string;
  collectionLabel: string;
  typeFilter: DocumentTypeFilter;
}) {
  const noun = type_filter_noun(typeFilter, count);
  const place = collection !== "all" ? ` in ${collectionLabel}` : "";
  return `${count} ${finishedOnly ? "finished " : ""}${noun}${place}`;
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
  groupTitle: {
    width: "100%",
    fontSize: 16,
    fontWeight: "700",
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  firstGroupTitle: { marginTop: 0 },
  titleActions: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  iconButton: {
    width: controlSizes.minimumTouch,
    height: controlSizes.minimumTouch,
    alignItems: "center",
    justifyContent: "center",
  },
  upload: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    elevation: 4,
  },
  floatingAction: { position: "absolute", right: 20, bottom: 20 },
  typeFiltersScroll: { marginHorizontal: -spacing.screen },
  typeFilters: { gap: spacing.sm, alignItems: "center", paddingHorizontal: spacing.screen },
  headerAction: {
    minHeight: controlSizes.minimumTouch,
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  headerActionText: { ...type.label, fontSize: 14 },
  sortRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing.sm,
    marginTop: -spacing.md,
  },
  sortButton: {
    minHeight: controlSizes.minimumTouch,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 1,
  },
  sortText: { ...type.label, fontSize: 14, flexShrink: 1 },
  viewToggle: {
    marginLeft: "auto",
    flexDirection: "row",
    borderWidth: 1,
    borderRadius: radii.md,
    overflow: "hidden",
  },
  viewOption: {
    width: controlSizes.minimumTouch,
    height: controlSizes.minimumTouch - 2,
    alignItems: "center",
    justifyContent: "center",
  },
  libraryList: { gap: spacing.sm },
  listRow: { ...card, padding: 0, flexDirection: "row", alignItems: "center" },
  listMain: {
    flex: 1,
    minHeight: 72,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
  },
  listIcon: { width: 44, height: 44, borderRadius: radii.sm, alignItems: "center", justifyContent: "center" },
  listCopy: { flex: 1, minWidth: 0, gap: 2 },
  listMore: {
    width: controlSizes.minimumTouch,
    minHeight: controlSizes.minimumTouch,
    alignSelf: "stretch",
    alignItems: "center",
    justifyContent: "center",
  },
  uploadText: { color: "#FFF", fontSize: 15, fontWeight: "800" },
  search: {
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
  filterButton: {
    width: 48,
    height: 48,
    borderWidth: 1,
    borderRadius: radii.md,
    alignItems: "center",
    justifyContent: "center",
  },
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
  summaryRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  summary: { ...type.meta, fontSize: 14, flexShrink: 1 },
  libraryCards: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "flex-start",
    justifyContent: "space-between",
    rowGap: spacing.lg,
  },
  recentLabel: { ...typography.eyebrow, fontSize: 10 },
  row: { position: "relative" },
  rowMain: { gap: spacing.sm },
  documentPreview: { height: 200, width: "100%" },
  rowCopy: { minWidth: 0, gap: 4, paddingRight: 40 },
  rowTitle: { ...type.cardTitle, fontSize: 17, lineHeight: 22 },
  rowMeta: { ...type.meta },
  rowExcerpt: { fontSize: 14, lineHeight: 21, marginVertical: 3 },
  finished: { flexDirection: "row", alignItems: "center", gap: 4 },
  progressRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: 2 },
  track: { flex: 1, maxWidth: 140, height: 6, borderRadius: 3, overflow: "hidden" },
  fill: { height: "100%" },
  percent: { fontSize: 12, fontWeight: "600" },
  more: {
    position: "absolute",
    top: 200 + spacing.xs,
    right: -8,
    width: controlSizes.minimumTouch,
    height: controlSizes.minimumTouch,
    alignItems: "center",
    justifyContent: "center",
  },
  noResults: { alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xl },
  empty: { alignItems: "center", gap: spacing.sm, paddingVertical: spacing.lg },
  emptyTitle: { ...typography.sectionTitle, textAlign: "center" },
  emptyCopy: { fontSize: 16, lineHeight: 23, textAlign: "center" },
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
  filterSheet: { maxHeight: "80%" },
  sheetContent: { gap: spacing.xs, paddingBottom: spacing.md },
  groupLabel: { ...typography.eyebrow, marginTop: spacing.md },
  choice: {
    minHeight: 50,
    borderBottomWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  choiceText: { fontSize: 16, flex: 1 },
  newCollection: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: radii.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    marginTop: spacing.md,
  },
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
