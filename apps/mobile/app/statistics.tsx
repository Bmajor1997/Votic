import { AppSwitch } from "../src/components/AppSwitch";
import { editorial } from "../src/design/editorial";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { ComponentProps, ReactNode, useState } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { Text } from "../src/design/Text";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  ACTIVE_DAY_MS,
  INSIGHT_MIN_DAYS,
  INSIGHT_MIN_MS,
  Period,
  PeriodKind,
  ask_summary,
  chart_series,
  document_ranking,
  format_duration,
  has_earlier_period,
  insights,
  month_calendar,
  period_for,
  shown_total,
  spoken_duration,
  streaks,
  summarize,
} from "../src/activity/activityModel";
import { useActivity } from "../src/activity/ActivityProvider";
import { ActivityLoadState } from "../src/activity/ActivityLoadState";
import { ASK_CATEGORY_LABELS } from "../src/activity/askCategories";
import { FadingScrollView } from "../src/components/FadingScrollView";
import { AppCard } from "../src/components/AppCard";
import { EmptyState } from "../src/components/EmptyState";
import { ScreenHeader } from "../src/components/ScreenHeader";
import { TimeChart, series_colors } from "../src/activity/TimeChart";
import { SOURCE_PHRASES, source_breakdown, type SourceKind } from "../src/activity/sourceBreakdown";
import { DocumentCover } from "../src/components/DocumentCover";
import { card, controlSizes, radii, spacing, type, typography } from "../src/design/tokens";
import { progress_label, readable_title } from "../src/documents/documentDisplay";
import { useDocumentLibrary } from "../src/documents/DocumentLibraryProvider";
import { useVoticTheme } from "../src/theme/ThemeProvider";

type Section = "ask" | "activity" | "documents" | "insights";
type IconName = ComponentProps<typeof Ionicons>["name"];
const SECTION_TITLES: Record<Section, string> = {
  ask: "Ask Votic",
  activity: "Activity",
  documents: "Documents",
  insights: "Personal insights",
};
const KINDS: { value: PeriodKind; label: string }[] = [
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
  { value: "all", label: "All time" },
];

function long_date(ms: number) {
  return new Date(ms).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" });
}

function selected_section(section?: Section): Section | null {
  return section && section in SECTION_TITLES ? section : null;
}

export default function Statistics() {
  const { theme } = useVoticTheme();
  const { section, kind, setKind, offset, setOffset } = useStatisticsSelection();
  const { log, sampleData, set_sample_data, hydrated, loadError, retry_load } = useActivity();
  const { documents } = useDocumentLibrary();
  const now = new Date();
  const period = period_for(kind, offset, now, log.trackingStartedAt);
  const canGoBack = has_earlier_period(period, log.trackingStartedAt);

  function open_section(next: Section) {
    router.push({ pathname: "/statistics", params: { section: next, kind, offset: String(offset) } });
  }

  if (!hydrated) return <ActivityLoadState error={loadError} retry={retry_load} />;
  // A period with nothing in it gets one calm empty state instead of a wall of zeros.
  const has_activity = period_has_activity();
  function period_has_activity() {
    return (
      summarize(log, period.start, period.end).total > 0 ||
      ask_summary(log, period.start, period.end).questions > 0
    );
  }

  function period_controls() {
    return (
      <View style={s.periodRow}>
        {kind !== "all" ? (
          <PeriodArrow
            icon="chevron-back"
            label={`Previous ${kind}`}
            disabled={!canGoBack}
            on_press={() => setOffset(offset + 1)}
          />
        ) : null}
        <Text accessibilityRole="header" style={[s.periodLabel, { color: theme.text }]}>
          {period.label}
        </Text>
        {kind !== "all" ? (
          <PeriodArrow
            icon="chevron-forward"
            label={`Next ${kind}`}
            disabled={offset === 0}
            on_press={() => setOffset(Math.max(0, offset - 1))}
          />
        ) : null}
      </View>
    );
  }
  return (
    <SafeAreaView edges={["top", "left", "right"]} style={[s.safe, { backgroundColor: theme.background }]}>
      <FadingScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <ScreenHeader
          variant="pushed"
          title={section ? SECTION_TITLES[section] : "Statistics"}
          on_back={() => router.back()}
        />
        <View accessibilityRole="radiogroup" style={[s.segmented, { backgroundColor: theme.surfaceMuted }]}>
          {KINDS.map((item) => {
            const active = item.value === kind;
            return (
              <Pressable
                key={item.value}
                accessibilityRole="radio"
                accessibilityState={{ checked: active }}
                onPress={() => {
                  setKind(item.value);
                  setOffset(0);
                }}
                style={[
                  s.segment,
                  active && { backgroundColor: theme.surface, borderColor: theme.controlBorder },
                ]}
              >
                <Text style={[s.segmentText, { color: active ? theme.text : theme.mutedText }]}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {period_controls()}
        {sampleData ? (
          <Notice
            icon="flask-outline"
            text="Showing sample data for development. Your real statistics are unchanged."
          />
        ) : log.trackingStartedAt > period.start.getTime() ? (
          <Notice
            icon="information-circle-outline"
            text={`Votic started measuring on ${long_date(log.trackingStartedAt)}. Earlier reading and listening isn't included.`}
          />
        ) : null}

        {section === "ask" ? <AskDetail period={period} /> : null}
        {section === "activity" ? <ActivityDetail period={period} /> : null}
        {section === "documents" ? <DocumentsDetail period={period} /> : null}
        {section === "insights" ? <InsightsDetail period={period} /> : null}
        {!section && !has_activity ? (
          <EmptyState
            testID="statistics-empty"
            icon="stats-chart-outline"
            title={`No activity ${kind === "all" ? "yet" : `this ${kind}`}`}
            message="Read or listen to a document and your time will show up here."
            actionLabel="Open a document"
            actionHint="Opens Documents"
            on_action={() => router.push("/documents")}
          />
        ) : null}
        {!section && has_activity ? (
          <>
            <Overview period={period} />
            <Card title={kind === "all" ? "Your time, month by month" : "Your time, day by day"}>
              <TimeChart points={chart_series(log, period, now)} title={`Time for ${period.label}`} />
            </Card>
            <SourcesCard period={period} />
            <InsightsPreview period={period} on_open={() => open_section("insights")} />
            <Text accessibilityRole="header" style={[s.sectionTitle, { color: theme.text }]}>
              Explore your activity
            </Text>
            <AskPreview period={period} on_open={() => open_section("ask")} />
            <ActivityPreview period={period} on_open={() => open_section("activity")} />
            <DocumentsPreview period={period} on_open={() => open_section("documents")} />
            <Text style={[s.footnote, { color: theme.mutedText }]}>
              Reading counts while the Reader is open and you&apos;re scrolling or using it, and pauses after
              two minutes without activity. Listening counts while narration plays with Votic in the
              foreground. Native Android listening is measured during confirmed speech playback, including in
              the background. Time spent listening isn&apos;t also counted as reading. Statistics stay on this
              device.
            </Text>
          </>
        ) : null}
        {!section && __DEV__ ? (
          <View style={[s.devRow, { borderColor: theme.cardBorder }]}>
            <Text style={[s.devText, { color: theme.mutedText }]}>Development: show sample data</Text>
            <AppSwitch
              accessibilityLabel="Show sample data (development only)"
              value={sampleData}
              onValueChange={(on) => set_sample_data(on ? documents.map((document) => document.id) : null)}
            />
          </View>
        ) : null}
      </FadingScrollView>
    </SafeAreaView>
  );
}

function Overview({ period }: { period: Period }) {
  const { theme } = useVoticTheme();
  const { log } = useActivity();
  const summary = summarize(log, period.start, period.end);
  const comparison = insights(log, period).comparison;
  const ask = ask_summary(log, period.start, period.end);
  const tracked = summary.reading + summary.listening;
  const readingShare = tracked ? summary.reading / tracked : 0;
  return (
    <>
      {/* The screen's one featured card: the total, and how it splits between reading and listening. */}
      <AppCard tone="featured" style={s.heroCard}>
        <Text style={[s.eyebrow, { color: theme.featuredMuted }]}>TIME WITH YOUR DOCUMENTS</Text>
        <View accessible accessibilityLabel={`Total time, ${spoken_duration(shown_total(summary))}`}>
          <Text testID="statistics-total" style={[s.hero, { color: theme.featuredText }]}>
            {format_duration(shown_total(summary))}
          </Text>
          {comparison ? (
            <Text style={[s.sub, { color: theme.featuredMuted }]}>
              {`${Math.abs(Math.round(comparison.change * 100))}% ${comparison.change >= 0 ? "more" : "less"} time than ${comparison.previousLabel}`}
            </Text>
          ) : null}
        </View>
        <View
          accessible
          accessibilityLabel={`Reading ${spoken_duration(summary.reading)}, listening ${spoken_duration(summary.listening)}`}
          style={s.splitBlock}
        >
          <View testID="statistics-split" style={[s.split, { backgroundColor: theme.featuredTrack }]}>
            {summary.reading ? (
              <View style={[s.splitPart, { flex: readingShare, backgroundColor: theme.featuredText }]} />
            ) : null}
            {summary.listening ? (
              <View
                style={[s.splitPart, { flex: 1 - readingShare, backgroundColor: theme.featuredAccent }]}
              />
            ) : null}
          </View>
          <View style={s.splitLegend}>
            <View style={s.legendRow}>
              <View style={[s.legendSwatch, { backgroundColor: theme.featuredText }]} />
              <Text style={[s.splitLabel, { color: theme.featuredMuted }]}>
                Reading {format_duration(summary.reading)}
              </Text>
            </View>
            <View style={s.legendRow}>
              <View style={[s.legendSwatch, { backgroundColor: theme.featuredAccent }]} />
              <Text style={[s.splitLabel, { color: theme.featuredMuted }]}>
                Listening {format_duration(summary.listening)}
              </Text>
            </View>
          </View>
        </View>
      </AppCard>
      <View style={s.metricGrid}>
        <MetricTile label="Active days" value={String(summary.activeDays)} icon="calendar-outline" />
        <MetricTile
          label="Questions asked"
          value={String(ask.questions)}
          icon="chatbubble-ellipses-outline"
        />
      </View>
    </>
  );
}
/** A standard stat tile: icon on top, the number, then its label. */
function MetricTile({ label, value, icon }: { label: string; value: string; icon: IconName }) {
  const { theme } = useVoticTheme();
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 340 || fontScale > 1.5;
  return (
    <View
      accessible
      accessibilityLabel={`${label}, ${value}`}
      style={[
        s.metricTile,
        {
          flexBasis: stacked ? "100%" : "45%",
          backgroundColor: theme.surface,
          borderColor: theme.cardBorder,
        },
      ]}
    >
      <Ionicons accessible={false} name={icon} size={22} color={theme.accentText} />
      <Text style={[s.metricValue, { color: theme.text }]}>{value}</Text>
      <Text style={[s.metricLabel, { color: theme.mutedText }]}>{label}</Text>
    </View>
  );
}
function AskPreview({ period, on_open }: { period: Period; on_open: () => void }) {
  const { log } = useActivity();
  const ask = ask_summary(log, period.start, period.end);
  return (
    <ExploreRow
      icon="sparkles-outline"
      title="Ask Votic"
      detail={
        ask.questions
          ? `${ask.questions} ${ask.questions === 1 ? "question" : "questions"} · ${ask.conversations} ${ask.conversations === 1 ? "conversation" : "conversations"}`
          : "Explore the questions you ask about your documents."
      }
      on_open={on_open}
    />
  );
}
function ActivityPreview({ period, on_open }: { period: Period; on_open: () => void }) {
  const { log } = useActivity();
  const streak = streaks(log);
  const summary = summarize(log, period.start, period.end);
  return (
    <ExploreRow
      icon="calendar-outline"
      title="Activity"
      detail={`${summary.activeDays} active ${summary.activeDays === 1 ? "day" : "days"} in this period · Current streak: ${streak.current} ${streak.current === 1 ? "day" : "days"}`}
      on_open={on_open}
    />
  );
}
function DocumentsPreview({ period, on_open }: { period: Period; on_open: () => void }) {
  const { log } = useActivity();
  const { documents } = useDocumentLibrary();
  const top = document_ranking(log, period.start, period.end)
    .map((entry) => ({ entry, document: documents.find((document) => document.id === entry.documentId) }))
    .find((item) => item.document);
  return (
    <ExploreRow
      icon="documents-outline"
      title="Documents"
      detail={
        top?.document
          ? `Most read: ${readable_title(top.document.title)} · ${format_duration(top.entry.total)}`
          : "See the documents you spend time reading and listening to."
      }
      on_open={on_open}
    />
  );
}
const SOURCE_ICONS: Record<SourceKind, IconName> = {
  file: "document-text-outline",
  webpage: "globe-outline",
  scan: "camera-outline",
  guide: "book-outline",
  earlier: "time-outline",
};
/** What people read and listen to: uploaded files, webpages, or scans, by time in the period. */
function SourcesCard({ period }: { period: Period }) {
  const { theme } = useVoticTheme();
  const { log } = useActivity();
  const { documents } = useDocumentLibrary();
  const sources = source_breakdown(document_ranking(log, period.start, period.end), documents);
  const total = sources.reduce((sum, source) => sum + source.total, 0);
  const top = sources[0];
  const share = (value: number) => (total ? Math.round((value / total) * 100) : 0);
  // Shown only once there's time to break down.
  if (!top) return null;
  return (
    <Card title="Where your time goes">
      {top ? (
        <Text style={[s.sourceHeadline, { color: theme.text }]}>
          {sources.length === 1
            ? `All of your time in this period was with ${SOURCE_PHRASES[top.kind]}.`
            : `Most of your time in this period was with ${SOURCE_PHRASES[top.kind]} (${share(top.total)}%).`}
        </Text>
      ) : (
        <EmptyLine text="Read or listen to a document to see whether you spend more time with uploaded files, webpages, or scans." />
      )}
      {sources.map((source) => (
        <View
          key={source.kind}
          accessible
          accessibilityLabel={`${source.label}, ${spoken_duration(source.total)}, ${share(source.total)} percent. Reading ${spoken_duration(source.reading)}, listening ${spoken_duration(source.listening)}, ${source.documents} ${source.documents === 1 ? "document" : "documents"}.`}
          style={[s.sourceRow, { borderBottomColor: theme.border }]}
        >
          <View style={[s.sourceIcon, { backgroundColor: theme.surfaceMuted }]}>
            <Ionicons
              accessible={false}
              name={SOURCE_ICONS[source.kind]}
              size={20}
              color={theme.accentText}
            />
          </View>
          <View style={s.grow}>
            <View style={s.sourceTitleRow}>
              <Text style={[s.docTitle, s.grow, { color: theme.text }]}>{source.label}</Text>
              <Text style={[s.docTitle, { color: theme.text }]}>{format_duration(source.total)}</Text>
            </View>
            <View style={[s.sourceTrack, { backgroundColor: theme.surfaceMuted }]}>
              <View
                style={[
                  s.sourceFill,
                  { backgroundColor: theme.accent, width: `${Math.max(2, share(source.total))}%` },
                ]}
              />
            </View>
            <Text style={[s.sub, { color: theme.mutedText }]}>
              Reading {format_duration(source.reading)} · Listening {format_duration(source.listening)} ·{" "}
              {source.documents} {source.documents === 1 ? "document" : "documents"}
            </Text>
          </View>
        </View>
      ))}
      {sources.some((source) => source.kind === "earlier") ? (
        <Text style={[s.sub, { color: theme.mutedText }]}>
          Earlier documents were added before Votic began noting whether a document was uploaded, imported
          from a webpage, or scanned.
        </Text>
      ) : null}
    </Card>
  );
}
function InsightsPreview({ period, on_open }: { period: Period; on_open: () => void }) {
  const { theme } = useVoticTheme();
  const { log } = useActivity();
  const result = insights(log, period);
  // Shown only once there's enough activity to say something true.
  if (!result.enough || !result.mostActiveTime) return null;
  const observation =
    result.enough && result.mostActiveTime
      ? `You read and listen most ${result.mostActiveTime.id === "night" ? "at night" : `in the ${result.mostActiveTime.label.toLowerCase()}`}.`
      : `Your personal insights take shape after ${INSIGHT_MIN_MS / 60_000} minutes across ${INSIGHT_MIN_DAYS} different days in this period.`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Personal insights details"
      accessibilityHint={`${observation} Opens your reading and listening insights`}
      onPress={on_open}
      style={({ pressed }) => [
        s.insightCard,
        { backgroundColor: pressed ? theme.surfaceMuted : theme.surface, borderColor: theme.cardBorder },
      ]}
    >
      <View style={s.heroHeading}>
        <Text style={[s.eyebrow, { color: theme.accentText }]}>A LITTLE ABOUT YOUR RHYTHM</Text>
        <Ionicons accessible={false} name="bulb-outline" size={24} color={theme.accentText} />
      </View>
      <Text style={[s.insightObservation, { color: theme.text }]}>{observation}</Text>
      <View style={s.insightLink}>
        <Text style={[s.details, { color: theme.accentText }]}>Personal insights</Text>
        <Ionicons accessible={false} name="arrow-forward" size={20} color={theme.accentText} />
      </View>
    </Pressable>
  );
}
function ExploreRow({
  icon,
  title,
  detail,
  on_open,
}: {
  icon: IconName;
  title: string;
  detail: string;
  on_open: () => void;
}) {
  const { theme } = useVoticTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title} details`}
      accessibilityHint={`${detail} Opens detailed statistics for the selected period`}
      onPress={on_open}
      style={({ pressed }) => [
        s.exploreRow,
        { backgroundColor: pressed ? theme.surfaceMuted : theme.surface, borderColor: theme.cardBorder },
      ]}
    >
      <View style={[s.exploreIcon, { backgroundColor: theme.surfaceMuted }]}>
        <Ionicons accessible={false} name={icon} size={22} color={theme.text} />
      </View>
      <View style={s.grow}>
        <Text style={[s.cardTitle, { color: theme.text }]}>{title}</Text>
        <Text style={[s.exploreDetail, { color: theme.mutedText }]}>{detail}</Text>
      </View>
      <Ionicons accessible={false} name="chevron-forward" size={20} color={theme.mutedText} />
    </Pressable>
  );
}

function AskDetail({ period }: { period: Period }) {
  const { theme } = useVoticTheme();
  const { log } = useActivity();
  const ask = ask_summary(log, period.start, period.end);
  const largest = Math.max(1, ...ask.categories.map((item) => item.count));
  return (
    <>
      <Card>
        <View style={s.stats}>
          <Stat label="Questions asked" value={String(ask.questions)} />
          <Stat label="Conversations started" value={String(ask.conversations)} />
        </View>
      </Card>
      <Card title="Question types">
        {ask.categories.length ? (
          ask.categories.map((item) => (
            <View
              key={item.category}
              accessible
              accessibilityLabel={`${ASK_CATEGORY_LABELS[item.category]}: ${item.count}`}
              style={s.barRow}
            >
              <View style={s.barLabelRow}>
                <Text style={[s.barLabel, { color: theme.text }]}>{ASK_CATEGORY_LABELS[item.category]}</Text>
                <Text style={[s.barValue, { color: theme.mutedText }]}>{item.count}</Text>
              </View>
              <View style={[s.barTrack, { backgroundColor: theme.surfaceMuted }]}>
                <View
                  style={[
                    s.barFill,
                    { width: `${(item.count / largest) * 100}%`, backgroundColor: theme.accent },
                  ]}
                />
              </View>
            </View>
          ))
        ) : (
          <EmptyLine text="No questions in this period yet." />
        )}
      </Card>
      <Card title="Suggestions you use most">
        {ask.recurringPrompts.length ? (
          ask.recurringPrompts.map((item) => (
            <View key={item.prompt} accessible style={[s.listRow, { borderBottomColor: theme.border }]}>
              <Text style={[s.listTitle, { color: theme.text }]}>{item.prompt}</Text>
              <Text style={[s.barValue, { color: theme.mutedText }]}>{item.count} times</Text>
            </View>
          ))
        ) : (
          <EmptyLine text="Suggestions you use at least twice in this period appear here." />
        )}
      </Card>
      <Text style={[s.footnote, { color: theme.mutedText }]}>
        A question is each message you send to Ask Votic; trying a failed question again isn&apos;t counted
        twice. A conversation starts with the first question after you open Ask Votic. Types come from simple
        word rules on this device (for example &ldquo;summarize&rdquo; or &ldquo;compare&rdquo;); questions
        that don&apos;t match are counted as Other questions. Your question text isn&apos;t stored for
        Statistics.
      </Text>
    </>
  );
}

function ActivityDetail({ period }: { period: Period }) {
  const { theme } = useVoticTheme();
  const { log } = useActivity();
  const streak = streaks(log);
  const summary = summarize(log, period.start, period.end);
  const [monthOffset, setMonthOffset] = useState(0);
  const now = new Date();
  const month = new Date(now.getFullYear(), now.getMonth() - monthOffset, 1);
  const calendar = month_calendar(log, month);
  const trackingMonth = new Date(log.trackingStartedAt);
  const earliest =
    month.getFullYear() * 12 + month.getMonth() <=
    trackingMonth.getFullYear() * 12 + trackingMonth.getMonth();
  return (
    <>
      <Card>
        <View style={s.stats}>
          <Stat label="Active days" value={String(summary.activeDays)} />
          <Stat label="Current streak" value={`${streak.current} ${streak.current === 1 ? "day" : "days"}`} />
          <Stat label="Longest streak" value={`${streak.longest} ${streak.longest === 1 ? "day" : "days"}`} />
        </View>
      </Card>
      <Card>
        <View style={s.periodRow}>
          <PeriodArrow
            icon="chevron-back"
            label="Previous month"
            disabled={earliest}
            on_press={() => setMonthOffset(monthOffset + 1)}
          />
          <Text style={[s.periodLabel, { color: theme.text }]}>{calendar.label}</Text>
          <PeriodArrow
            icon="chevron-forward"
            label="Next month"
            disabled={monthOffset === 0}
            on_press={() => setMonthOffset(Math.max(0, monthOffset - 1))}
          />
        </View>
        <View style={s.weekHeader}>
          {["M", "T", "W", "T", "F", "S", "S"].map((day, index) => (
            <Text key={index} style={[s.weekday, { color: theme.mutedText }]}>
              {day}
            </Text>
          ))}
        </View>
        {calendar.weeks.map((week, row) => (
          <View key={row} style={s.weekRow}>
            {week.map((cell, column) =>
              cell ? (
                <View
                  key={cell.key}
                  accessible
                  accessibilityLabel={`${calendar.label.split(" ")[0]} ${cell.day}, ${cell.active ? "active" : "no activity"}`}
                  style={[
                    s.day,
                    cell.active
                      ? { backgroundColor: theme.accent }
                      : { borderColor: theme.border, borderWidth: 1 },
                  ]}
                >
                  <Text
                    style={[
                      s.dayText,
                      {
                        color: cell.active ? "#FFF" : theme.mutedText,
                        fontWeight: cell.active ? "800" : "500",
                      },
                    ]}
                  >
                    {cell.day}
                  </Text>
                </View>
              ) : (
                <View key={`blank-${column}`} style={s.dayBlank} />
              ),
            )}
          </View>
        ))}
        <View style={s.legendRow}>
          <View style={[s.legendSwatch, { backgroundColor: theme.accent }]} />
          <Text style={[s.sub, { color: theme.mutedText }]}>Active day (filled, bold date)</Text>
        </View>
      </Card>
      <Text style={[s.footnote, { color: theme.mutedText }]}>
        A day is active after at least {ACTIVE_DAY_MS / 60_000} minute of reading or listening, in your
        device&apos;s time zone. Opening the app doesn&apos;t count. Your current streak counts back from
        today, or from yesterday if you haven&apos;t read yet today.
      </Text>
    </>
  );
}

function DocumentsDetail({ period }: { period: Period }) {
  const { theme } = useVoticTheme();
  const { log } = useActivity();
  const { documents, open_document } = useDocumentLibrary();
  const ranked = document_ranking(log, period.start, period.end)
    .map((entry) => ({ entry, document: documents.find((document) => document.id === entry.documentId) }))
    .filter(
      (item): item is { entry: (typeof item)["entry"]; document: NonNullable<(typeof item)["document"]> } =>
        Boolean(item.document),
    );
  const recent = [...ranked].sort((a, b) => b.entry.lastActiveAt - a.entry.lastActiveAt).slice(0, 5);
  function open(id: string) {
    open_document(id);
    router.push("/reader");
  }
  const row = ({ entry, document }: (typeof ranked)[number], index?: number) => (
    <Pressable
      key={document.id + (index ?? "r")}
      accessibilityRole="button"
      accessibilityLabel={`${index !== undefined ? `${index + 1}. ` : ""}${readable_title(document.title)}, ${spoken_duration(entry.total)}, ${progress_label(document)}. Open.`}
      onPress={() => open(document.id)}
      style={({ pressed }) => [
        s.docRow,
        s.listRow,
        { borderBottomColor: theme.border, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      {index !== undefined ? <Text style={[s.rank, { color: theme.mutedText }]}>{index + 1}</Text> : null}
      <DocumentCover document={document} size="sm" />
      <View style={s.grow}>
        <Text numberOfLines={2} style={[s.docTitle, { color: theme.text }]}>
          {readable_title(document.title)}
        </Text>
        <Text style={[s.sub, { color: theme.mutedText }]}>
          {format_duration(entry.total)} · {progress_label(document)}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={theme.mutedText} />
    </Pressable>
  );
  return (
    <>
      <Card title="Most read">
        {ranked.length ? (
          ranked.slice(0, 5).map((item, index) => row(item, index))
        ) : (
          <EmptyLine text="No documents read in this period." />
        )}
      </Card>
      {recent.length ? <Card title="Recently active">{recent.map((item) => row(item))}</Card> : null}
      <Text style={[s.footnote, { color: theme.mutedText }]}>
        Most read ranks documents by reading and listening time in this period. Progress is your position in
        each document; reading part of it again doesn&apos;t count as finishing it again.
      </Text>
    </>
  );
}

function InsightsDetail({ period }: { period: Period }) {
  const { theme } = useVoticTheme();
  const { log } = useActivity();
  const result = insights(log, period);
  const colors = series_colors(theme);
  if (!result.enough)
    return (
      <Card>
        <EmptyLine
          text={`Insights appear after at least ${INSIGHT_MIN_MS / 60_000} minutes of reading or listening on ${INSIGHT_MIN_DAYS} different days in this period. So far: ${format_duration(result.summary.total)} on ${result.summary.activeDays} ${result.summary.activeDays === 1 ? "day" : "days"}.`}
        />
      </Card>
    );
  const listeningPercent = Math.round(result.listeningShare * 100);
  return (
    <>
      <Card title="Reading and listening">
        <View
          accessible
          accessibilityLabel={`Reading ${100 - listeningPercent} percent, listening ${listeningPercent} percent`}
          style={s.split}
        >
          {100 - listeningPercent > 0 ? (
            <View style={[s.splitPart, { flex: 100 - listeningPercent, backgroundColor: colors.reading }]} />
          ) : null}
          {listeningPercent > 0 ? (
            <View style={[s.splitPart, { flex: listeningPercent, backgroundColor: colors.listening }]} />
          ) : null}
        </View>
        <View style={s.stats}>
          <Stat label="Reading" value={`${100 - listeningPercent}%`} swatch={colors.reading} />
          <Stat label="Listening" value={`${listeningPercent}%`} swatch={colors.listening} />
        </View>
      </Card>
      <Card title="When you're most active">
        {result.mostActiveWeekday ? (
          <InsightLine label="Day of the week" value={result.mostActiveWeekday} />
        ) : null}
        {result.mostActiveTime ? (
          <InsightLine
            label="Time of day"
            value={`${result.mostActiveTime.label} (${result.mostActiveTime.range})`}
          />
        ) : null}
        {!result.mostActiveWeekday && period.kind === "week" ? (
          <Text style={[s.sub, { color: theme.mutedText }]}>
            Choose Month or All time to see your most active day.
          </Text>
        ) : null}
      </Card>
      {result.comparison ? (
        <Card title="Compared with before">
          <InsightLine
            label={`Versus ${result.comparison.previousLabel}`}
            value={`${Math.abs(Math.round(result.comparison.change * 100))}% ${result.comparison.change >= 0 ? "more" : "less"} time`}
          />
        </Card>
      ) : null}
      <Text style={[s.footnote, { color: theme.mutedText }]}>
        Based on {format_duration(result.summary.total)} across {result.summary.activeDays} active days in
        this period. &ldquo;Most active&rdquo; means when you read or listen the most, not how productive that
        time was. Comparisons appear only when both periods have at least 10 minutes.
      </Text>
    </>
  );
}

function Card({ title, children }: { title?: string; children: ReactNode }) {
  const { theme } = useVoticTheme();
  return (
    <View style={[s.card, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
      {title ? (
        <Text accessibilityRole="header" style={[s.cardTitle, { color: theme.text }]}>
          {title}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

function Stat({
  label,
  value,
  spoken,
  swatch,
  small = false,
}: {
  label: string;
  value: string;
  spoken?: string;
  swatch?: string;
  small?: boolean;
}) {
  const { theme } = useVoticTheme();
  return (
    <View accessible accessibilityLabel={`${label}, ${spoken ?? value}`} style={s.stat}>
      <View style={s.statLabelRow}>
        {swatch ? <View style={[s.legendSwatch, { backgroundColor: swatch }]} /> : null}
        <Text style={[s.label, { color: theme.mutedText }]}>{label}</Text>
      </View>
      <Text style={[small ? s.statValueSmall : s.statValue, { color: theme.text }]}>{value}</Text>
    </View>
  );
}

function InsightLine({ label, value }: { label: string; value: string }) {
  const { theme } = useVoticTheme();
  return (
    <View accessible style={s.insightLine}>
      <Text style={[s.label, { color: theme.mutedText }]}>{label}</Text>
      <Text style={[s.insightValue, { color: theme.text }]}>{value}</Text>
    </View>
  );
}

function EmptyLine({ text }: { text: string }) {
  const { theme } = useVoticTheme();
  return <Text style={[s.sub, { color: theme.mutedText }]}>{text}</Text>;
}

function Notice({ icon, text }: { icon: IconName; text: string }) {
  const { theme } = useVoticTheme();
  return (
    <View style={[s.notice, { backgroundColor: theme.surfaceMuted }]}>
      <Ionicons name={icon} size={18} color={theme.text} />
      <Text style={[s.noticeText, { color: theme.text }]}>{text}</Text>
    </View>
  );
}

function PeriodArrow({
  icon,
  label,
  disabled,
  on_press,
}: {
  icon: IconName;
  label: string;
  disabled: boolean;
  on_press: () => void;
}) {
  const { theme } = useVoticTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={on_press}
      style={s.iconButton}
    >
      <Ionicons name={icon} size={22} color={disabled ? theme.border : theme.text} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  sourceHeadline: { fontSize: 16, lineHeight: 23, fontWeight: "600" },
  sourceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  sourceIcon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  sourceTitleRow: { flexDirection: "row", alignItems: "baseline", gap: 8 },
  sourceTrack: { height: 8, borderRadius: 4, overflow: "hidden", marginVertical: 6 },
  sourceFill: { height: 8, borderRadius: 4 },
  intro: { ...typography.body, marginBottom: spacing.sm },
  sectionTitle: { ...typography.sectionTitle, marginTop: spacing.sm },
  eyebrow: { ...typography.eyebrow, flexShrink: 1 },
  heroCard: { padding: spacing.xl, gap: spacing.md },
  heroHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  heroNote: {
    borderTopWidth: 1,
    paddingTop: spacing.md,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
  },
  heroNoteText: { fontSize: 15, lineHeight: 23, flex: 1 },
  metricGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  metricTile: { ...card, flexGrow: 1, minWidth: 0, gap: spacing.xs },
  metricValue: { fontSize: 28, lineHeight: 34, fontWeight: "800", marginTop: spacing.xs },
  metricLabel: { ...type.meta, fontSize: 14 },
  insightCard: { ...card, minHeight: controlSizes.minimumTouch, gap: spacing.md },
  insightObservation: { ...typography.sectionTitle, lineHeight: 29 },
  insightLink: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  exploreRow: {
    ...card,
    minHeight: 72,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  exploreIcon: {
    width: 40,
    height: 40,
    borderRadius: radii.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  exploreDetail: { fontSize: 14, lineHeight: 21, marginTop: spacing.xs },
  safe: { flex: 1 },
  topBar: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.sm,
    gap: spacing.xs,
  },
  title: { ...editorial, fontSize: 28, lineHeight: 36, flex: 1 },
  iconButton: {
    width: controlSizes.minimumTouch,
    height: controlSizes.minimumTouch,
    alignItems: "center",
    justifyContent: "center",
  },
  content: {
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.sm,
    paddingBottom: spacing.section,
    gap: spacing.sectionGap,
    width: "100%",
    maxWidth: 760,
    alignSelf: "center",
  },
  segmented: { flexDirection: "row", flexWrap: "wrap", padding: 3, borderRadius: 12, gap: 2 },
  segment: {
    flexGrow: 1,
    flexBasis: "auto",
    minHeight: controlSizes.minimumTouch,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.xs,
  },
  segmentText: { fontSize: 15, fontWeight: "700" },
  periodRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.xs },
  periodLabel: { fontSize: 17, fontWeight: "800", textAlign: "center", flexShrink: 1 },
  notice: {
    borderRadius: radii.md,
    padding: spacing.md,
    flexDirection: "row",
    gap: spacing.sm,
    alignItems: "flex-start",
  },
  noticeText: { flex: 1, fontSize: 14, lineHeight: 20 },
  card: { ...card, gap: spacing.md },
  cardTitle: { ...type.sectionTitle, fontSize: 17 },
  details: { fontSize: 14, fontWeight: "800" },
  label: { fontSize: 14 },
  hero: { fontSize: 44, lineHeight: 52, fontWeight: "800", letterSpacing: -1 },
  splitBlock: { gap: spacing.sm },
  splitLegend: { flexDirection: "row", flexWrap: "wrap", columnGap: spacing.lg, rowGap: spacing.xs },
  splitLabel: { ...type.meta, fontSize: 14 },
  sub: { fontSize: 14, lineHeight: 20 },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: spacing.lg },
  stat: { minWidth: 92, flexGrow: 1, gap: 2 },
  statLabelRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  statValue: { fontSize: 22, fontWeight: "800" },
  statValueSmall: { fontSize: 17, fontWeight: "800" },
  legendSwatch: { width: 10, height: 10, borderRadius: 3 },
  legendRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  grow: { flex: 1, minWidth: 0 },
  docRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  docTitle: { fontSize: 15, lineHeight: 20, fontWeight: "700" },
  rank: { width: 18, fontSize: 15, fontWeight: "800", textAlign: "center" },
  listRow: {
    minHeight: 64,
    borderBottomWidth: 1,
    paddingVertical: spacing.sm,
    justifyContent: "space-between",
  },
  listTitle: { fontSize: 15, fontWeight: "700", flex: 1 },
  barRow: { gap: 6 },
  barLabelRow: { flexDirection: "row", justifyContent: "space-between" },
  barLabel: { fontSize: 15, fontWeight: "600" },
  barValue: { fontSize: 14 },
  barTrack: { height: 8, borderRadius: 4, overflow: "hidden" },
  barFill: { height: "100%", borderRadius: 4 },
  weekHeader: { flexDirection: "row" },
  weekday: { flex: 1, textAlign: "center", fontSize: 12, fontWeight: "700" },
  weekRow: { flexDirection: "row", gap: 4 },
  day: { flex: 1, aspectRatio: 1, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  dayBlank: { flex: 1, aspectRatio: 1 },
  dayText: { fontSize: 13 },
  split: { height: 14, borderRadius: 7, overflow: "hidden", flexDirection: "row", gap: 2 },
  splitPart: { height: "100%" },
  insightLine: { gap: 2 },
  insightValue: { fontSize: 18, fontWeight: "800" },
  footnote: { fontSize: 13, lineHeight: 19 },
  devRow: {
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  devText: { fontSize: 14, flex: 1 },
});

function useStatisticsSelection() {
  const params = useLocalSearchParams<{ section?: Section; kind?: PeriodKind; offset?: string }>();
  const section = selected_section(params.section);
  const [kind, setKind] = useState<PeriodKind>(
    params.kind && KINDS.some((item) => item.value === params.kind) ? params.kind : "week",
  );
  const [offset, setOffset] = useState(Number(params.offset) || 0);
  return { section, kind, setKind, offset, setOffset };
}
