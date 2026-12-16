const { withDangerousMod, withPodfile, withProjectBuildGradle } = require("expo/config-plugins");
const { harden_android, harden_podfile, pin_android_cmake } = require("./nativeDependencyHardening.cjs");

module.exports = function withNativeDependencyHardening(config) {
  config = withDangerousMod(config, [
    "android",
    async (mod) => {
      harden_android(mod.modRequest.projectRoot);
      return mod;
    },
  ]);
  config = withProjectBuildGradle(config, (mod) => {
    mod.modResults.contents = pin_android_cmake(mod.modResults.contents);
    return mod;
  });
  return withPodfile(config, (mod) => {
    mod.modResults.contents = harden_podfile(mod.modResults.contents);
    return mod;
  });
};
