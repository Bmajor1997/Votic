import { literal_matches } from "../documentFind";
import { FindHighlight } from "./FindHighlight";
import { useEffect, useMemo, useRef, useState } from "react";
import { FlatList, Pressable, StyleSheet, View, type TextStyle } from "react-native";
import { Text } from "../../design/Text";
import { word_matches } from "../readerText";
import { useVoticTheme } from "../../theme/ThemeProvider";

type Page = { text: string; start: number; end: number };
type Line = { text: string; height: number };

/** Native text measurements determine page breaks; saved positions remain document word locations. */
export function pages_from_lines(text: string, lines: Line[], height: number): Page[] {
  const pages: Page[] = [];
  let cursor = 0;
  let start = 0;
  let used = 0;
  for (const line of lines) {
    const content = line.text.trim();
    const found = content ? text.indexOf(content, cursor) : cursor;
    const lineStart = found < 0 ? cursor : found;
    if (used > 0 && used + line.height > height) {
      pages.push({ text: text.slice(start, lineStart), start, end: lineStart });
      start = lineStart;
      used = 0;
    }
    cursor = lineStart + (content.length || line.text.length);
    used += line.height;
  }
  pages.push({ text: text.slice(start), start, end: text.length });
  return pages;
}

export function ReadingPages({
  passages,
  index,
  wordIndex,
  textStyle,
  on_location,
  on_ready,
  findQuery = "",
}: {
  findQuery?: string;
  passages: string[];
  index: number;
  wordIndex: number;
  textStyle: TextStyle;
  on_location: (index: number, word: number) => void;
  on_ready: () => void;
}) {
  const { theme } = useVoticTheme();
  const list = useRef<FlatList<Page>>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [measurement, setMeasurement] = useState<{ key: string; lines: Line[] } | null>(null);
  const text = useMemo(() => passages.join("\n\n"), [passages]);
  const offsets = useMemo(() => {
    const starts = new Array<number>(passages.length);
    let offset = 0;
    for (let at = 0; at < passages.length; at += 1) {
      starts[at] = offset;
      offset += passages[at].length + 2;
    }
    return starts;
  }, [passages]);
  const findRanges = useMemo(() => literal_matches(text, findQuery), [text, findQuery]);
  const key = JSON.stringify([text, size, textStyle]);
  const pages = useMemo(
    () =>
      measurement?.key === key
        ? pages_from_lines(text, measurement.lines, Math.max(1, size.height - 32))
        : [],
    [key, measurement, text, size.height],
  );
  const location = (offsets[index] ?? 0) + (word_matches(passages[index] ?? "")[wordIndex]?.index ?? 0);
  const target = Math.max(
    0,
    pages.findIndex((entry) => location < entry.end),
  );
  const [page, setPage] = useState(0);
  const ready = useRef(on_ready);
  useEffect(() => {
    ready.current = on_ready;
  }, [on_ready]);
  const emitted = useRef<{ index: number; word: number; pages: Page[] } | null>(null);
  useEffect(() => {
    if (!pages.length || !size.width) return;
    const echo = emitted.current;
    if (echo?.pages === pages && echo.index === index && echo.word === wordIndex) return;
    emitted.current = null;
    setPage(target);
    // Right after pages are measured the list may not have laid out its pages yet, and a scroll then is
    // dropped (the label said "Page 8" over page 1). It also starts at the target, and scrolls again next frame.
    list.current?.scrollToOffset({ offset: target * size.width, animated: false });
    const frame = requestAnimationFrame(() =>
      list.current?.scrollToOffset({ offset: target * size.width, animated: false }),
    );
    ready.current();
    return () => cancelAnimationFrame(frame);
  }, [pages, target, size.width, index, wordIndex]);
  function turn(next: number, scroll = true) {
    if (!pages.length || !size.width) return;
    const bounded = Math.max(0, Math.min(pages.length - 1, next));
    setPage(bounded);
    if (scroll) list.current?.scrollToOffset({ offset: bounded * size.width, animated: false });
    const offset = pages[bounded].start;
    let passage = 0;
    offsets.forEach((start, at) => {
      if (start <= offset) passage = at;
    });
    const words = word_matches(passages[passage] ?? "");
    const first = words.findIndex(
      (match) => (match.index ?? 0) + match[0].length > offset - offsets[passage],
    );
    const word = first < 0 ? Math.max(0, words.length - 1) : first;
    emitted.current = { index: passage, word, pages };
    on_location(passage, word);
  }
  return (
    <View style={styles.container}>
      <View
        style={styles.viewport}
        onLayout={({ nativeEvent: { layout } }) => {
          if (layout.width !== size.width || layout.height !== size.height)
            setSize({ width: layout.width, height: layout.height });
        }}
        testID="reading-pages"
      >
        {size.width > 0 && measurement?.key !== key ? (
          <Text
            phoneFont
            key={key}
            accessible={false}
            importantForAccessibility="no-hide-descendants"
            testID="reading-measurement"
            style={[textStyle, styles.measurement, { width: size.width - 48 }]}
            onTextLayout={({ nativeEvent }) => setMeasurement({ key, lines: nativeEvent.lines })}
          >
            {text}
          </Text>
        ) : null}
        <FlatList
          ref={list}
          // Remounted once pages exist, so it opens on the saved page instead of scrolling there afterwards.
          key={pages.length ? `pages-${size.width}x${size.height}` : "measuring"}
          initialScrollIndex={pages.length ? Math.min(target, pages.length - 1) : undefined}
          testID="reading-page-list"
          data={pages}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          keyExtractor={(entry) => String(entry.start)}
          getItemLayout={(_, at) => ({ length: size.width, offset: size.width * at, index: at })}
          onMomentumScrollEnd={({ nativeEvent }) =>
            turn(Math.round(nativeEvent.contentOffset.x / size.width), false)
          }
          renderItem={({ item }) => (
            <View style={{ width: size.width, paddingHorizontal: 24, paddingVertical: 16 }}>
              <Text phoneFont selectable style={[textStyle, { color: theme.text }]}>
                <FindHighlight
                  text={item.text}
                  query={findQuery}
                  ranges={findRanges
                    .filter((m) => m.offset < item.end && m.offset + m.length > item.start)
                    .map((m) => ({
                      offset: Math.max(0, m.offset - item.start),
                      length: Math.min(item.end, m.offset + m.length) - Math.max(item.start, m.offset),
                    }))}
                />
              </Text>
            </View>
          )}
        />
      </View>
      <View style={styles.footer}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous page"
          disabled={page === 0}
          onPress={() => turn(page - 1)}
          style={styles.button}
        >
          <Text style={{ color: page === 0 ? theme.mutedText : theme.accentText }}>‹</Text>
        </Pressable>
        <Text style={{ color: theme.mutedText }}>
          {pages.length ? `Page ${page + 1} of ${pages.length}` : "Preparing pages…"}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next page"
          disabled={!pages.length || page === pages.length - 1}
          onPress={() => turn(page + 1)}
          style={styles.button}
        >
          <Text style={{ color: theme.accentText }}>›</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  viewport: { flex: 1, overflow: "hidden" },
  measurement: { position: "absolute", opacity: 0, left: 24, top: 16 },
  footer: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  button: { minWidth: 48, minHeight: 44, alignItems: "center", justifyContent: "center" },
});
