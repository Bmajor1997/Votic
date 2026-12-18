import { Platform, Switch, SwitchProps } from "react-native";
import { useVoticTheme } from "../theme/ThemeProvider";

/** A Switch in the person's accent on every platform; without colors Android draws its own teal. */
export function AppSwitch(props: Omit<SwitchProps, "trackColor" | "thumbColor" | "ios_backgroundColor">) {
  const { theme } = useVoticTheme();
  return (
    <Switch
      {...props}
      trackColor={{ false: theme.switchTrackOff, true: theme.switchTrackOn }}
      thumbColor={theme.switchThumb}
      ios_backgroundColor={theme.switchTrackOff}
      // On the web the thumb otherwise takes the browser's own accent.
      {...(Platform.OS === "web" ? { activeThumbColor: theme.switchThumb } : null)}
    />
  );
}
