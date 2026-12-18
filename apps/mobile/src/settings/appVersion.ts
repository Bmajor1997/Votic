import Constants from "expo-constants";

/** "Votic 0.1.0", from the app's own configuration. */
export function app_version_label() {
  const version = Constants.expoConfig?.version;
  return version ? `Votic ${version}` : "Votic";
}
