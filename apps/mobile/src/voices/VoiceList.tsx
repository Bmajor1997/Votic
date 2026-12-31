import { StyleSheet, View } from "react-native";
import { Text } from "../design/Text";
import { spacing } from "../design/tokens";
import { VoiceChoice } from "../reader/components/ReaderControls";
import type { DeviceVoice } from "../reader/voices";
import { useVoticTheme } from "../theme/ThemeProvider";
import { voice_detail } from "./voiceDetails";

/** Every voice with a preview button and its accent, shared by the Reader, Settings and setup. */
export function VoiceList({
  voices,
  names,
  selected,
  previewing,
  on_preview,
  on_select,
  loaded = true,
}: {
  voices: DeviceVoice[];
  names: Record<string, string>;
  selected: string | null;
  previewing: string | null;
  on_preview: (voice: DeviceVoice, name: string) => void;
  on_select: (voice: DeviceVoice) => void;
  loaded?: boolean;
}) {
  const { theme } = useVoticTheme();
  if (!voices.length)
    return (
      <Text style={[s.empty, { color: theme.mutedText }]}>
        {loaded ? "Your device voice will be used." : "Loading voices…"}
      </Text>
    );
  return (
    <View testID="voice-list" accessibilityRole="radiogroup" accessibilityLabel="Voices" style={s.list}>
      {voices.map((voice) => {
        const name = names[voice.identifier];
        return (
          <VoiceChoice
            key={voice.identifier}
            name={name}
            detail={voice_detail(voice)}
            selected={selected === voice.identifier}
            previewing={previewing === voice.identifier}
            on_preview={() => on_preview(voice, name)}
            on_select={() => on_select(voice)}
          />
        );
      })}
    </View>
  );
}
const s = StyleSheet.create({
  // Full width: the Reader's sheet lays a section's contents in a row, which would squash an unsized list.
  list: { gap: spacing.sm, width: "100%", alignSelf: "stretch" },
  empty: { fontSize: 14, paddingVertical: spacing.sm },
});
