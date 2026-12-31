import { Ionicons } from "@expo/vector-icons";
import { ComponentProps, useEffect, useRef, useState } from "react";
import { Modal, Platform, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { Text } from "../design/Text";
import { useVoticTheme } from "../theme/ThemeProvider";

export type AskConversationAction = {
  label: string;
  icon: ComponentProps<typeof Ionicons>["name"];
  on_press: () => void;
  /** Shown but not pressable, such as "Conversation saved to Notes" once it's done. */
  done?: boolean;
  disabled?: boolean;
  /** Opens a sheet of its own (such as the quick-note editor), so it waits until this menu has fully closed. */
  opens_sheet?: boolean;
};

const MENU_WIDTH = 264;
/** If the button's position hasn't come back by then, the menu opens at its default place rather than staying hidden. */
const PLACE_FALLBACK_MS = 150;
/** Long enough for this menu's fade-out on iOS, so a sheet opened from it isn't dropped. */
const SHEET_HANDOFF_MS = 350;

/**
 * The "⋯" button in the Ask Votic header. It holds what applies to the whole conversation (saving it,
 * summarizing it), so those choices don't sit under every answer.
 */
export function AskConversationMenu({
  actions,
  ink,
}: {
  actions: AskConversationAction[];
  /** The button's color on a header that has a color of its own. */
  ink?: string;
}) {
  const { theme } = useVoticTheme();
  const { width, height } = useWindowDimensions();
  const button = useRef<View>(null);
  const [anchor, setAnchor] = useState<{ top: number; right: number; placed: boolean } | null>(null);
  /** The chosen action, run once the menu has fully closed so a sheet it opens isn't lost behind this one. */
  const pending = useRef<(() => void) | null>(null);
  const fallback = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (fallback.current) clearTimeout(fallback.current);
    },
    [],
  );
  if (!actions.length) return null;
  function open() {
    const node = button.current;
    // Shown at once at a sensible place, then moved beside the button when its position comes back. The
    // measurement can fail to answer (the button is inside a moving sheet), and the menu must never stay invisible.
    setAnchor({ top: 96, right: 16, placed: !node?.measureInWindow });
    if (fallback.current) clearTimeout(fallback.current);
    fallback.current = setTimeout(
      () => setAnchor((current) => (current && !current.placed ? { ...current, placed: true } : current)),
      PLACE_FALLBACK_MS,
    );
    node?.measureInWindow?.((x, y, w, h) =>
      setAnchor((current) =>
        current && (w > 0 || h > 0)
          ? {
              // Open above a bottom-docked header when the menu would fall outside the screen.
              top: Math.max(
                8,
                y + h + 4 + actions.length * 48 > height - 24 ? y - actions.length * 48 - 4 : y + h + 4,
              ),
              right: Math.max(8, width - (x + w)),
              placed: true,
            }
          : current,
      ),
    );
  }
  function run_pending() {
    const action = pending.current;
    pending.current = null;
    action?.();
  }
  function close() {
    setAnchor(null);
    // iOS can't present a new sheet while this one is still leaving: onDismiss runs it there, with a timer as a
    // backstop in case onDismiss never comes. Whichever is first runs it; the other finds nothing left to run.
    if (pending.current) setTimeout(run_pending, Platform.OS === "ios" ? SHEET_HANDOFF_MS : 0);
  }
  return (
    <>
      <Pressable
        ref={button}
        collapsable={false}
        accessibilityRole="button"
        accessibilityLabel="Conversation options"
        accessibilityState={{ expanded: Boolean(anchor) }}
        onPress={open}
        style={({ pressed }) => [s.button, { opacity: pressed ? 0.55 : 1 }]}
      >
        <Ionicons name="ellipsis-horizontal" size={22} color={ink ?? theme.text} />
      </Pressable>
      <Modal
        visible={Boolean(anchor)}
        transparent
        animationType="fade"
        onRequestClose={close}
        onDismiss={run_pending}
      >
        <Pressable accessibilityLabel="Close conversation options" style={s.backdrop} onPress={close} />
        {anchor ? (
          <View
            accessibilityRole="menu"
            style={[
              s.menu,
              {
                top: anchor.top,
                right: anchor.right,
                opacity: anchor.placed ? 1 : 0,
                width: Math.min(MENU_WIDTH, width - 16),
                backgroundColor: theme.surface,
                borderColor: theme.border,
              },
            ]}
          >
            {actions.map((action, index) => (
              <Pressable
                key={action.label}
                accessibilityRole="menuitem"
                accessibilityLabel={action.label}
                accessibilityState={{ disabled: Boolean(action.done || action.disabled) }}
                disabled={action.done || action.disabled}
                onPress={() => {
                  if (action.opens_sheet) pending.current = action.on_press;
                  close();
                  if (!action.opens_sheet) action.on_press();
                }}
                style={({ pressed }) => [
                  s.item,
                  index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
                  { backgroundColor: pressed ? theme.surfaceMuted : "transparent" },
                ]}
              >
                <Ionicons
                  name={action.done ? "checkmark-circle" : action.icon}
                  size={19}
                  color={action.done ? theme.mutedText : theme.text}
                />
                <Text style={[s.itemText, { color: action.done ? theme.mutedText : theme.text }]}>
                  {action.label}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </Modal>
    </>
  );
}

const s = StyleSheet.create({
  button: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  backdrop: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
  menu: {
    position: "absolute",
    borderWidth: 1,
    borderRadius: 14,
    overflow: "hidden",
    shadowColor: "#071A38",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 20,
    elevation: 8,
  },
  item: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16 },
  itemText: { flexShrink: 1, fontSize: 15, fontWeight: "600" },
});
