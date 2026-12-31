const fs = require("node:fs/promises");
const path = require("node:path");

const LAUNCH_COLOR = '<item name="android:windowBackground">@color/splashscreen_background</item>';

/**
 * The window behind the app keeps the launch screen's own color, so neither the phone's black nor its
 * white shows between the launch screen and the first page.
 */
function with_launch_window(styles) {
  let found = false;
  const updated = styles.replace(
    /(<style name="AppTheme"[^>]*>)([\s\S]*?)(<\/style>)/,
    (_, open, items, close) => {
      found = true;
      const others = items.replace(/\s*<item name="android:windowBackground">[^<]*<\/item>/g, "");
      return `${open}\n    ${LAUNCH_COLOR}${others}${close}`;
    },
  );
  if (!found) throw new Error("AppTheme is missing, so the launch color has nowhere to go");
  return updated;
}

/** Only Android 13 and later know this setting. Older versions skip it, and the check for old versions is told so. */
function with_marked_behavior(styles) {
  return styles.replace(
    '<item name="android:windowSplashScreenBehavior">',
    '<item name="android:windowSplashScreenBehavior" tools:targetApi="33">',
  );
}

/** Expo still writes this value for its old launch screen, and nothing reads it. */
async function remove_unused_resize_mode(res) {
  const file = path.join(res, "values/strings.xml");
  const strings = await fs.readFile(file, "utf8");
  await fs.writeFile(
    file,
    strings.replace(/\s*<string name="expo_splash_screen_resize_mode"[^>]*>[^<]*<\/string>/, ""),
  );
}

async function configure_launcher_background(res, hasBackgroundImage) {
  const colorsPath = path.join(res, "values/colors.xml");
  const colors = await fs.readFile(colorsPath, "utf8");
  if (!colors.includes('name="splashscreen_background"')) throw new Error("The launch screen has no color");
  const stylesPath = path.join(res, "values/styles.xml");
  const styles = await fs.readFile(stylesPath, "utf8");
  await fs.writeFile(stylesPath, with_marked_behavior(with_launch_window(styles)));
  await remove_unused_resize_mode(res);
  // Expo's old launch drawing shares its name with the adaptive icon's background and is no longer used.
  await fs.rm(path.join(res, "drawable/ic_launcher_background.xml"), { force: true });
  // Adaptive icons use either the image or this color. Preserve the color-only configuration.
  if (hasBackgroundImage) {
    await fs.writeFile(colorsPath, colors.replace(/\s*<color name="iconBackground">[^<]*<\/color>/g, ""));
  }
}

module.exports = { configure_launcher_background };
