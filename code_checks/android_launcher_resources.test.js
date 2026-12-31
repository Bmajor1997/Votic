import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, mkdir, readFile, writeFile, access, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import resources from "../apps/mobile/plugins/androidLauncherResources.cjs";

const old_drawing = '<layer-list><item android:drawable="@color/splashscreen_background"/></layer-list>';
const app_theme = '<style name="AppTheme" parent="Theme.AppCompat.DayNight.NoActionBar">\n    <item name="colorPrimary">@color/colorPrimary</item>\n  </style>';
const launch_theme = '<style name="Theme.App.SplashScreen" parent="Theme.SplashScreen">\n    <item name="windowSplashScreenAnimatedIcon">@drawable/splashscreen_logo</item>\n    <item name="android:windowSplashScreenBehavior">icon_preferred</item>\n  </style>';
async function fixture() {
  const res = await mkdtemp(join(tmpdir(), "votic-launcher-"));
  for (const folder of ["drawable", "values", "mipmap-hdpi"]) await mkdir(join(res, folder));
  await writeFile(join(res, "drawable/ic_launcher_background.xml"), old_drawing);
  await writeFile(join(res, "values/styles.xml"), `<resources>\n  ${app_theme}\n  ${launch_theme}\n</resources>`);
  await writeFile(join(res, "values/strings.xml"), '<resources>\n  <string name="app_name">Votic</string>\n  <string name="expo_splash_screen_resize_mode" translatable="false">contain</string>\n</resources>');
  await writeFile(join(res, "values/colors.xml"), '<resources>\n  <color name="iconBackground">#D6EAFD</color>\n  <color name="splashscreen_background">#F3F6FD</color>\n</resources>');
  await writeFile(join(res, "mipmap-hdpi/ic_launcher_background.png"), "launcher artwork");
  return res;
}
const window_backgrounds = (styles) => styles.match(/android:windowBackground">[^<]*/g);

test("the app's window keeps the launch color, and image-backed icons keep their artwork", async () => {
  const res = await fixture();
  try {
    await resources.configure_launcher_background(res, true);
    await assert.rejects(access(join(res, "drawable/ic_launcher_background.xml")));
    assert.equal(await readFile(join(res, "mipmap-hdpi/ic_launcher_background.png"), "utf8"), "launcher artwork");
    const styles = await readFile(join(res, "values/styles.xml"), "utf8");
    assert.match(styles, /<style name="AppTheme"[^>]*>\s*<item name="android:windowBackground">@color\/splashscreen_background</);
    assert.match(styles, /name="colorPrimary"/);
    assert.ok(styles.includes(launch_theme.replace('Behavior">', 'Behavior" tools:targetApi="33">')), "the launch screen's own style only gains the mark for newer Android");
    const strings = await readFile(join(res, "values/strings.xml"), "utf8");
    assert.match(strings, /name="app_name">Votic</);
    assert.doesNotMatch(strings, /expo_splash_screen_resize_mode/);
    const colors = await readFile(join(res, "values/colors.xml"), "utf8");
    assert.doesNotMatch(colors, /iconBackground/);
    assert.match(colors, /splashscreen_background/);
    await resources.configure_launcher_background(res, true);
    assert.equal(await readFile(join(res, "values/styles.xml"), "utf8"), styles);
    assert.equal(await readFile(join(res, "values/colors.xml"), "utf8"), colors);
    // A new prebuild can regenerate the old files. The transformation must still work.
    await writeFile(join(res, "drawable/ic_launcher_background.xml"), old_drawing);
    await writeFile(join(res, "values/styles.xml"), `<resources>${app_theme.replace("<item", '<item name="android:windowBackground">@drawable/ic_launcher_background</item><item')}</resources>`);
    await resources.configure_launcher_background(res, true);
    assert.deepEqual(window_backgrounds(await readFile(join(res, "values/styles.xml"), "utf8")), ['android:windowBackground">@color/splashscreen_background']);
    await assert.rejects(access(join(res, "drawable/ic_launcher_background.xml")));
  } finally { await rm(res, { recursive: true, force: true }); }
});

test("color-backed adaptive icons retain the background color they use", async () => {
  const res = await fixture();
  try {
    await resources.configure_launcher_background(res, false);
    assert.match(await readFile(join(res, "values/colors.xml"), "utf8"), /name="iconBackground">#D6EAFD/);
  } finally { await rm(res, { recursive: true, force: true }); }
});

test("a missing app theme or launch color fails instead of silently leaving a flash", async () => {
  const res = await fixture();
  try {
    await writeFile(join(res, "values/styles.xml"), `<resources>${launch_theme}</resources>`);
    await assert.rejects(resources.configure_launcher_background(res, true), /AppTheme is missing/);
    await writeFile(join(res, "values/colors.xml"), "<resources></resources>");
    await assert.rejects(resources.configure_launcher_background(res, true), /launch screen has no color/);
  } finally { await rm(res, { recursive: true, force: true }); }
});
