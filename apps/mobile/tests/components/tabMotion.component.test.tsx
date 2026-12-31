import { expect, it, jest } from "@jest/globals";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { ReactNode } from "react";
import { Pressable, StyleSheet, useWindowDimensions } from "react-native";
import TabLayout from "../../app/(tabs)/_layout";
import { useAccessibilityPreferences } from "../../src/accessibility/AccessibilityProvider";
import { AskTabIcon } from "../../src/components/AskTabIcon";
import { useWalkthrough } from "../../src/walkthrough/WalkthroughProvider";
import { AppProviders, render_with_providers } from "../renderWithProviders";

type TabScreen = { name: string; options: { title: string; href?: null; tabBarAccessibilityLabel: string } };
type TabOptions = { animation?: string; transitionSpec?: { config: { duration: number } } };
const tabs: { options: TabOptions[]; screens: TabScreen[] } = { options: [], screens: [] };
jest.mock("expo-router", () => {
  const mock = jest.requireActual<Record<string, unknown>>("../mocks/expoRouter");
  function Tabs({ screenOptions, children }: { screenOptions: TabOptions; children?: ReactNode }) {
    tabs.options.push(screenOptions);
    tabs.screens = (children as { props: TabScreen }[]).map((screen) => screen.props);
    return null;
  }
  Tabs.Screen = function TabsScreen() {
    return null;
  };
  return { ...mock, Tabs };
});

it("keeps the tab animation when Less motion is turned on, and makes it instant instead", async () => {
  let access: ReturnType<typeof useAccessibilityPreferences>;
  function AccessProbe() {
    access = useAccessibilityPreferences();
    return null;
  }
  await render_with_providers(
    <>
      <TabLayout />
      <AccessProbe />
    </>,
  );
  expect(tabs.options.at(-1)).toMatchObject({
    animation: "shift",
    transitionSpec: { config: { duration: 150 } },
  });
  // Switching the animation to "none" while the tabs were open left Home and Notes blank.
  await act(async () => access!.set_reduce_motion(true));
  expect(tabs.options.at(-1)).toMatchObject({
    animation: "shift",
    transitionSpec: { config: { duration: 0 } },
  });
  expect(new Set(tabs.options.map((options) => options.animation))).toEqual(new Set(["shift"]));
});

it("has Ask in the middle of the bar, and the walkthrough points at the tabs where they are", async () => {
  let targets: Record<string, { x: number; width: number } | null> = {};
  function Tour() {
    const { measure_target } = useWalkthrough();
    const width = useWindowDimensions().width;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Measure"
        onPress={async () => {
          targets = {
            documents: await measure_target("tab.documents"),
            notes: await measure_target("tab.notes"),
            bar: { x: 0, width },
          };
        }}
      />
    );
  }
  await render_with_providers(
    <>
      <TabLayout />
      <Tour />
    </>,
  );
  expect(tabs.screens.map((screen) => screen.options.title)).toEqual([
    "Home",
    "Documents",
    "Ask",
    "Notes",
    "Settings",
  ]);
  expect(tabs.screens.every((screen) => screen.options.href !== null)).toBe(true);
  await act(async () => fireEvent.press(screen.getByRole("button", { name: "Measure" })));
  const tab = targets.bar!.width / 5;
  expect(targets.documents).toMatchObject({ x: tab, width: tab });
  expect(targets.notes).toMatchObject({ x: tab * 3, width: tab });
});

it("draws the Ask button as decoration, with a ring while its tab is open", async () => {
  await render_with_providers(<AskTabIcon focused />);
  const ring = () => StyleSheet.flatten(screen.getByTestId("ask-tab-button").props.style).borderColor;
  const open = ring();
  await screen.rerender(
    <AppProviders>
      <AskTabIcon focused={false} />
    </AppProviders>,
  );
  expect(ring()).not.toBe(open);
  // The tab itself says "Ask"; the wings on the button say nothing.
  expect(screen.queryByTestId("document-wings")).toBeNull();
  expect(screen.getByTestId("document-wings", { includeHiddenElements: true })).toBeTruthy();
});
