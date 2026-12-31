import { jest } from "@jest/globals";
import { ReactNode, useEffect } from "react";

/** A stand-in for expo-router: records navigation and the Stack screens a layout declares. */
export const router = {
  push: jest.fn(),
  back: jest.fn(),
  canGoBack: jest.fn(() => true),
  replace: jest.fn(),
  setParams: jest.fn(),
  dismissTo: jest.fn(),
  navigate: jest.fn(),
};
/** The current path, for code that shows something on one screen only. Tests set it before rendering. */
export const pathname: { current: string } = { current: "/" };
export function usePathname() {
  return pathname.current;
}
export const searchParams: { current: Record<string, string> } = { current: {} };
export function useLocalSearchParams() {
  return searchParams.current;
}

/** Screens rendered in a test count as focused while mounted; unmounting is leaving them. */
export function useFocusEffect(effect: () => void | (() => void)) {
  useEffect(() => effect(), [effect]);
}

export function useIsFocused() {
  return true;
}

export const stackScreens: { name: string; options?: Record<string, unknown> }[] = [];
function StackScreen(props: { name: string; options?: Record<string, unknown> }) {
  stackScreens.push(props);
  return null;
}
export function Stack({ children }: { children?: ReactNode }) {
  return <>{children}</>;
}
Stack.Screen = StackScreen;
/** Like expo-router, screens inside a group whose guard is false do not exist. */
Stack.Protected = function StackProtected({ guard, children }: { guard: boolean; children?: ReactNode }) {
  return guard ? <>{children}</> : null;
};

export function reset_expo_router_mock() {
  pathname.current = "/";
  router.push.mockReset();
  router.back.mockReset();
  router.canGoBack.mockReset().mockReturnValue(true);
  router.replace.mockReset();
  router.setParams.mockReset();
  router.dismissTo.mockReset();
  router.navigate.mockReset();
  searchParams.current = {};
  stackScreens.length = 0;
}
