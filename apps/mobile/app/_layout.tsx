import { UpdateNotice } from "../src/UpdateNotice";
import { AiConsentProvider } from "../src/api/AiConsentProvider";
import { MotionFeedbackProvider } from "../src/motion/MotionFeedback";
import { NativeActivitySync } from "../src/playback/NativeActivitySync";
import { OcrReviewProvider } from "../src/documents/OcrReviewProvider";
import { report_crash } from "../src/crashReporting";
import { AccountDataProvider } from "../src/storage/AccountDataProvider";
import { take_feedback_destination } from "../src/feedback/feedbackNavigation";
import { router, Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import { ActivityIndicator, StatusBar, StyleSheet, View } from "react-native";
import { SetupAccent, ThemeProvider, useVoticTheme } from "../src/theme/ThemeProvider";
import { WordmarkEntranceProvider } from "../src/home/WordmarkEntrance";
import {
  AccessibilityProvider,
  useAccessibilityPreferences,
} from "../src/accessibility/AccessibilityProvider";
import { ActivityProvider } from "../src/activity/ActivityProvider";
import { AuthProvider, useAuth } from "../src/auth/AuthProvider";
import { DocumentLibraryProvider } from "../src/documents/DocumentLibraryProvider";
import { DocumentTransitionProvider } from "../src/navigation/DocumentTransitionProvider";
import { AccountSetupProvider, useAccountSetup } from "../src/onboarding/AccountSetupProvider";
import { IntroProvider, useIntro } from "../src/onboarding/IntroProvider";
import { OnboardingProvider } from "../src/onboarding/OnboardingProvider";
import { PurposeProvider } from "../src/personalization/PurposeProvider";
import { SubscriptionProvider, useSubscription } from "../src/subscription/SubscriptionProvider";
import { WalkthroughProvider } from "../src/walkthrough/WalkthroughProvider";
import { NotificationPlaybackSync } from "../src/playback/NotificationPlaybackSync";
import { WidgetSync } from "../src/widgets/WidgetSync";
import { AppFontsProvider, useAppFonts } from "../src/design/Text";
import { AppErrorScreen } from "../src/components/AppErrorScreen";

export function ErrorBoundary({ retry, error }: { error: Error; retry: () => Promise<void> }) {
  useEffect(() => {
    void report_crash(error, "screen");
  }, [error]);
  return <AppErrorScreen retry={retry} />;
}

// Keep the launch screen up until Votic knows whether to show Welcome, setup, or Home.
Promise.resolve(SplashScreen.preventAutoHideAsync?.()).catch(() => {});

type StageInputs = {
  setup: { personalized: boolean; loading: boolean };
  subscription: { access: boolean; checking: boolean };
};

/** Where this person is: signed in, set up, subscribed, or still waiting to find out. */
function app_stage(
  signedIn: boolean,
  { personalized: setupDone, loading }: StageInputs["setup"],
  subscription: StageInputs["subscription"],
) {
  const personalized = signedIn && setupDone;
  // Signing in, finishing setup, and subscribing are separate facts. Only the store grants access.
  const subscribed = personalized;
  // Wait for this account's setup, and for a returning subscriber's status, rather than flash the wrong screen.
  const waiting = (signedIn && loading) || (personalized && !subscription.access && subscription.checking);
  return { signedIn, personalized, subscribed, waiting };
}

/** Whether the first screen can open. Until then the launch screen stays. */
function useFirstScreenReady(fontsReady: boolean) {
  const { hydrated: themeReady } = useVoticTheme();
  const { hydrated: accountReady } = useAuth();
  const { hydrated: tourReady } = useIntro();
  // The font and the saved colors are part of the first screen, so it doesn't open in one look and jump to another.
  const ready = [accountReady, tourReady, fontsReady, themeReady].every(Boolean);
  useEffect(() => {
    if (ready) Promise.resolve(SplashScreen.hideAsync?.()).catch(() => {});
  }, [ready]);
  return ready;
}

function ThemedStack({ fontsReady }: { fontsReady: boolean }) {
  const { theme } = useVoticTheme();
  const { user, hydrated } = useAuth();
  const setup = useAccountSetup();
  const tour = useIntro();
  const subscription = useSubscription();
  const { reduceMotion } = useAccessibilityPreferences();
  const ready = useFirstScreenReady(fontsReady);
  useEffect(() => {
    if (!user || !hydrated || setup.loading || subscription.checking) return;
    const frame = requestAnimationFrame(() => {
      const destination = take_feedback_destination();
      if (destination) router.replace(destination);
    });
    return () => cancelAnimationFrame(frame);
  }, [user, hydrated, setup.loading, subscription.checking]);
  if (!ready) return null;
  const { signedIn, personalized, subscribed, waiting } = app_stage(Boolean(user), setup, subscription);
  if (waiting)
    return (
      <View
        accessible
        accessibilityLabel="Loading Votic"
        style={[s.loading, { backgroundColor: theme.background }]}
      >
        <ActivityIndicator color={theme.accent} />
      </View>
    );
  const slide = { animation: reduceMotion ? ("none" as const) : ("slide_from_right" as const) };
  const fade = { animation: reduceMotion ? ("none" as const) : ("fade" as const) };
  return (
    <DocumentLibraryProvider>
      <StatusBar barStyle={theme.isDark ? "light-content" : "dark-content"} />
      <MotionFeedbackProvider>
        <OcrReviewProvider>
          {/* Keeps the iPhone and Android home-screen widgets up to date. */}
          <WidgetSync />
          <NotificationPlaybackSync />
          <NativeActivitySync />
          <DocumentTransitionProvider>
            <WalkthroughProvider>
              {/* Welcome through "Votic is ready for you" use a lighter orange; Votic itself keeps the chosen accent. */}
              <SetupAccent active={!(subscribed && setup.handedOff)}>
                {/* One wordmark entrance after sign-in, shared by every page header so it continues across pages. */}
                <WordmarkEntranceProvider>
                  <Stack
                    screenOptions={{
                      headerShown: false,
                      contentStyle: { backgroundColor: theme.background },
                      animation: "none",
                    }}
                  >
                    {/* Only the screens for the current stage exist, so the router always lands on the right one. */}
                    {/* A new install's first launch: the tour, then the account screens. */}
                    <Stack.Protected guard={!signedIn && !tour.intro.done}>
                      <Stack.Screen name="intro" />
                    </Stack.Protected>
                    <Stack.Protected guard={!signedIn && tour.intro.done}>
                      <Stack.Screen name="welcome" />
                      <Stack.Screen name="create-account" options={slide} />
                      <Stack.Screen name="sign-in" options={slide} />
                      <Stack.Screen name="forgot-password" options={slide} />
                    </Stack.Protected>
                    <Stack.Protected guard={signedIn && !personalized}>
                      <Stack.Screen name="personalize" options={fade} />
                    </Stack.Protected>
                    <Stack.Protected
                      guard={
                        personalized && !setup.handedOff && !setup.widgetsIntroduced && !setup.widgetsLater
                      }
                    >
                      <Stack.Screen name="widgets-intro" options={fade} />
                    </Stack.Protected>
                    <Stack.Protected
                      guard={
                        personalized && !setup.handedOff && (setup.widgetsIntroduced || setup.widgetsLater)
                      }
                    >
                      <Stack.Screen name="ready" options={fade} />
                    </Stack.Protected>
                    <Stack.Protected guard={subscribed && setup.handedOff}>
                      <Stack.Screen name="(tabs)" options={fade} />
                      <Stack.Screen name="paywall" options={fade} />
                      <Stack.Screen
                        name="reader"
                        options={{
                          animation: "none",
                          presentation: "transparentModal",
                          gestureEnabled: false,
                          contentStyle: { backgroundColor: "transparent" },
                        }}
                      />
                      <Stack.Screen name="assistant" />
                      <Stack.Screen name="settings/[category]" options={slide} />
                      <Stack.Screen name="recap" />
                      <Stack.Screen name="scan" options={slide} />
                      <Stack.Screen name="import-web" options={slide} />
                      <Stack.Screen name="pronunciations" options={slide} />
                      <Stack.Screen name="voices" options={slide} />
                      <Stack.Screen name="handle-share" options={fade} />
                      <Stack.Screen name="statistics" options={slide} />
                      <Stack.Screen name="ai-usage" options={slide} />
                      <Stack.Screen name="home-screen-widgets" options={slide} />
                      <Stack.Screen name="widgets-tip" options={slide} />
                      {/* Taps on a home-screen widget arrive here and are sent on to the right screen. */}
                      <Stack.Screen name="widget" options={{ animation: "none" }} />
                    </Stack.Protected>
                    <Stack.Protected guard={signedIn}>
                      <Stack.Screen name="support" options={slide} />
                      <Stack.Screen name="subscription" options={slide} />
                      <Stack.Screen name="account" options={slide} />
                      <Stack.Screen name="library-backup" options={slide} />
                      <Stack.Screen name="recently-deleted" options={slide} />
                      <Stack.Screen name="note-drafts" options={slide} />
                      <Stack.Screen name="feedback/index" options={slide} />
                      <Stack.Screen name="feedback/feature" options={slide} />
                      <Stack.Screen name="feedback/bug" options={slide} />
                    </Stack.Protected>
                  </Stack>
                </WordmarkEntranceProvider>
              </SetupAccent>
            </WalkthroughProvider>
          </DocumentTransitionProvider>
        </OcrReviewProvider>
      </MotionFeedbackProvider>
    </DocumentLibraryProvider>
  );
}

export default function RootLayout() {
  const fonts = useAppFonts();
  return (
    <AppFontsProvider loaded={fonts.loaded}>
      <OnboardingProvider>
        <ThemeProvider>
          <AccessibilityProvider>
            <PurposeProvider>
              <AuthProvider>
                <SubscriptionProvider>
                  <IntroProvider>
                    <AccountSetupProvider>
                      <AiConsentProvider>
                        <AccountDataProvider>
                          <ActivityProvider>
                            <ThemedStack fontsReady={fonts.ready} />
                            <UpdateNotice />
                          </ActivityProvider>
                        </AccountDataProvider>
                      </AiConsentProvider>
                    </AccountSetupProvider>
                  </IntroProvider>
                </SubscriptionProvider>
              </AuthProvider>
            </PurposeProvider>
          </AccessibilityProvider>
        </ThemeProvider>
      </OnboardingProvider>
    </AppFontsProvider>
  );
}

const s = StyleSheet.create({
  loading: { flex: 1, alignItems: "center", justifyContent: "center" },
});
