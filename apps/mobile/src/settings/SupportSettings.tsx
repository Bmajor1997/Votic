import { useRef, useState } from "react";
import { Linking } from "react-native";
import { Text } from "../design/Text";
import { SettingsGroup, SettingsRow } from "./SettingsNavigation";
import { useVoticTheme } from "../theme/ThemeProvider";

export const SUPPORT_EMAIL = "votic.support@gmail.com";

export function SupportSettings() {
  const { theme } = useVoticTheme();
  const [error, setError] = useState<string | null>(null);
  const pending = useRef(false);
  async function compose(subject = "Votic support") {
    if (pending.current) return;
    pending.current = true;
    setError(null);
    try {
      await Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}`);
    } catch {
      setError(subject);
    } finally {
      pending.current = false;
    }
  }
  return (
    <>
      <Text style={{ color: theme.text, fontSize: 17, lineHeight: 27 }}>
        Get help with your account, membership, or using Votic.
      </Text>
      <SettingsGroup>
        <SettingsRow
          label="Email support"
          detail={SUPPORT_EMAIL}
          hint="Opens your email app with a new message to Votic support"
          icon="mail-outline"
          on_press={() => void compose()}
        />
      </SettingsGroup>
      <Text selectable style={{ color: theme.mutedText, fontSize: 15, lineHeight: 23 }}>
        You can also write to {SUPPORT_EMAIL}. Describe what happened and what you expected. Only share
        documents or screenshots if you are comfortable sending them.
      </Text>
      {error ? (
        <Text accessibilityRole="alert" style={{ color: theme.text }}>
          Could not open your email app. Copy the email address above and send a message from your usual email
          service. Use the subject: {error}.
        </Text>
      ) : null}
    </>
  );
}
