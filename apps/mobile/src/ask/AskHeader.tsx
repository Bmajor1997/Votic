import { Ionicons } from "@expo/vector-icons";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { DocumentWings } from "../components/DocumentWings";
import type { DocumentColor } from "../design/documentColors";
import { Text } from "../design/Text";
import { title_growth } from "../design/titleGrowth";
import { controlSizes, radii, spacing, type } from "../design/tokens";
import { useVoticTheme } from "../theme/ThemeProvider";

/** What Ask Votic is asking about, in the document's color, with the button that changes it. */
export function AskHeader({
  eyebrow,
  title,
  color,
  action,
  menu,
  on_close,
}: {
  eyebrow: string;
  title: string;
  /** Null for notes and for help with Votic, which have no document color. */
  color: DocumentColor | null;
  action: { label: string; hint: string; icon: "swap-horizontal" | "add"; on_press: () => void } | null;
  menu: ReactNode;
  /** Only when Ask Votic was opened over another screen. */
  on_close?: () => void;
}) {
  const { theme } = useVoticTheme();
  const { width } = useWindowDimensions();
  const titleStyle = title.length > 60 ? s.longTitle : s.title;
  return (
    <View
      testID="ask-header"
      style={[s.header, { backgroundColor: color ? theme.background : theme.surface }]}
    >
      {color ? <DocumentWings color={color} width={210} style={s.wings} /> : null}
      <View style={s.top}>
        {on_close ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close Ask Votic"
            onPress={on_close}
            style={s.close}
          >
            <Ionicons accessible={false} name="chevron-down" size={27} color={theme.text} />
          </Pressable>
        ) : null}
        <Text
          // Read with the title below as one heading.
          accessible={false}
          importantForAccessibility="no"
          style={[s.eyebrow, { color: theme.text }]}
        >
          {eyebrow}
        </Text>
        {menu}
      </View>
      <Text
        accessibilityRole="header"
        accessibilityLabel={`${eyebrow} ${title}`}
        maxFontSizeMultiplier={title_growth(title, titleStyle.fontSize, width - 2 * spacing.screen)}
        style={[titleStyle, { color: theme.text }]}
      >
        {title}
      </Text>
      {action ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={action.label}
          accessibilityHint={action.hint}
          onPress={action.on_press}
          style={({ pressed }) => [
            s.action,
            { borderColor: theme.controlBorder, opacity: pressed ? 0.6 : 1 },
          ]}
        >
          <Ionicons accessible={false} name={action.icon} size={20} color={theme.text} />
          <Text style={[s.actionText, { color: theme.text }]}>{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  header: { overflow: "hidden", paddingHorizontal: spacing.screen, paddingBottom: spacing.lg },
  wings: { right: -64, top: -8 },
  top: { flexDirection: "row", alignItems: "center", minHeight: controlSizes.minimumTouch },
  close: {
    width: controlSizes.minimumTouch,
    height: controlSizes.minimumTouch,
    marginLeft: -spacing.md,
    alignItems: "center",
    justifyContent: "center",
  },
  eyebrow: { ...type.body, flex: 1 },
  title: { ...type.cardTitle, fontSize: 26, lineHeight: 32 },
  longTitle: { ...type.cardTitle, fontSize: 20, lineHeight: 26 },
  action: {
    alignSelf: "flex-start",
    maxWidth: "100%",
    minHeight: controlSizes.minimumTouch,
    marginTop: spacing.md,
    borderWidth: 1.5,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  actionText: { ...type.label, flexShrink: 1, fontSize: 16, lineHeight: 22 },
});
