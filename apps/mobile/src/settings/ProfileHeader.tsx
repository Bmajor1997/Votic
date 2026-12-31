import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../design/Text";
import { useAuth } from "../auth/AuthProvider";
import { ProgressBar } from "../components/ProgressBar";
import { card, controlSizes, radii, spacing, type } from "../design/tokens";
import { has_access } from "../subscription/entitlement";
import { useSubscription } from "../subscription/SubscriptionProvider";
import { useVoticTheme } from "../theme/ThemeProvider";
import { account_initial, account_label } from "./accountDisplay";
import { useAiUsage } from "./AiUsageSettings";

/**
 * The top of Settings: who is signed in, their plan, and how much of this month's AI allowance is left. The top row
 * opens Account & Membership; the credits row opens AI Credits & Usage; Free accounts get a small way to Votic Plus.
 */
export function ProfileHeader() {
  const auth = useAuth();
  const { theme } = useVoticTheme();
  const subscription = useSubscription();
  const plus = has_access(subscription.entitlement.status);
  const label = account_label(auth.user, auth.configured);
  const initial = account_initial(auth.user);
  const plan = subscription.beta && !plus ? "Beta" : plus ? "Plus" : "Free";
  return (
    <View
      testID="settings-profile"
      style={[s.card, { borderColor: theme.cardBorder, backgroundColor: theme.surface }]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Account & Membership. ${label}. Votic ${plan}.`}
        accessibilityHint="Opens Account & Membership settings"
        onPress={() => router.push({ pathname: "/settings/[category]", params: { category: "account" } })}
        style={({ pressed }) => [s.identity, pressed && { backgroundColor: theme.surfaceMuted }]}
      >
        <View style={[s.avatar, { backgroundColor: theme.featured }]}>
          {initial ? (
            <Text style={[s.initial, { color: theme.featuredText }]}>{initial}</Text>
          ) : (
            <Ionicons name="person" size={22} color={theme.featuredText} accessible={false} />
          )}
        </View>
        <View style={s.copy}>
          <Text style={[s.email, { color: theme.text }]}>{label}</Text>
          <View style={s.badgeRow}>
            <View
              style={[
                s.badge,
                plus
                  ? { backgroundColor: theme.accent, borderColor: theme.accent }
                  : { borderColor: theme.cardBorder, backgroundColor: theme.surfaceMuted },
              ]}
            >
              <Text style={[s.badgeText, { color: plus ? theme.onAccent : theme.text }]}>{plan}</Text>
            </View>
            <Text style={[s.meta, { color: theme.mutedText }]}>Account & Membership</Text>
          </View>
        </View>
        <Ionicons name="chevron-forward" size={20} color={theme.mutedText} accessible={false} />
      </Pressable>
      {auth.user && auth.configured ? <CreditsRow /> : null}
      {!plus && !subscription.beta ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="Upgrade to Plus"
          accessibilityHint="Opens Votic Plus"
          onPress={() => router.push("/paywall")}
          style={[s.upgrade, { borderTopColor: theme.border }]}
        >
          <Ionicons name="sparkles-outline" size={18} color={theme.accentText} accessible={false} />
          <Text style={[s.upgradeText, { color: theme.accentText }]}>Upgrade to Plus</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** "52% of this month's AI credits left", with a small bar, as Votic's server reports it. */
function CreditsRow() {
  const { theme } = useVoticTheme();
  const { load } = useAiUsage();
  const monthly = load.state === "ready" ? load.usage.monthly : null;
  const extra = load.state === "ready" ? (load.usage.purchased?.remaining ?? 0) : 0;
  const unmetered = load.state === "ready" && load.usage.status === "unmetered";
  const text =
    load.state === "loading"
      ? "Checking AI credits…"
      : load.state === "error"
        ? "AI credits and usage"
        : unmetered
          ? "AI credits: unlimited in this build"
          : monthly
            ? `${monthly.percentRemaining}% of this month's AI credits left${extra ? ` · ${extra.toLocaleString()} extra` : ""}`
            : "AI credits and usage";
  return (
    <Pressable
      testID="settings-profile-credits"
      accessibilityRole="button"
      accessibilityLabel={text}
      accessibilityHint="Opens AI Credits & Usage"
      onPress={() => router.push("/ai-usage")}
      style={({ pressed }) => [
        s.credits,
        { borderTopColor: theme.border },
        pressed && { backgroundColor: theme.surfaceMuted },
      ]}
    >
      <View style={s.copy}>
        <Text style={[s.creditsText, { color: theme.text }]}>{text}</Text>
        {monthly ? (
          <ProgressBar
            value={monthly.percentRemaining / 100}
            track={theme.surfaceMuted}
            fill={theme.accent}
          />
        ) : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={theme.mutedText} accessible={false} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: { ...card, padding: 0, overflow: "hidden" },
  identity: {
    minHeight: 80,
    padding: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  avatar: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  initial: { fontSize: 20, fontWeight: "800" },
  copy: { flex: 1, minWidth: 0, gap: spacing.xs },
  email: { ...type.label, fontSize: 16 },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm },
  badge: { borderWidth: 1, borderRadius: radii.pill, paddingHorizontal: spacing.sm, paddingVertical: 1 },
  badgeText: { ...type.eyebrow, letterSpacing: 0.4 },
  meta: { ...type.meta },
  credits: {
    minHeight: controlSizes.minimumTouch + 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  creditsText: { ...type.body, fontSize: 15, lineHeight: 20 },
  upgrade: {
    minHeight: controlSizes.minimumTouch + 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  upgradeText: { ...type.label },
});
