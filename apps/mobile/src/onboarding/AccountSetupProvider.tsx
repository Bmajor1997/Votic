import { track_settings_save } from "../storage/settingsSaves";
import { PropsWithChildren, createContext, useCallback, useContext, useEffect, useState } from "react";
import { Platform } from "react-native";
import {
  AccountHighlightPreferences,
  useAccessibilityPreferences,
} from "../accessibility/AccessibilityProvider";
import { useAuth } from "../auth/AuthProvider";
import { AccountPurposePreferences, useVoticPurpose } from "../personalization/PurposeProvider";
import { normalize_playback_rate } from "../playback/rates";
import {
  AccountPreferences,
  DEFAULT_ACCOUNT_PREFERENCES,
  load_account_preferences,
  save_account_preferences,
} from "./accountPreferences";
import {
  highlight_mode_for,
  LISTENING_FOR,
  new_onboarding_state,
  OnboardingState,
  PersonalizationAnswers,
  QUESTIONS,
} from "./onboardingModel";
import { useIntro } from "./IntroProvider";
import { intro_answers_for } from "./introModel";
import { load_account_setup, save_account_setup } from "./onboardingStorage";
import { useOnboarding } from "./OnboardingProvider";

type AccountSetupValue = {
  /** This account's setup, or null while it loads (or when signed out). */
  setup: OnboardingState | null;
  loading: boolean;
  /** The five questions have been answered or skipped. */
  personalized: boolean;
  /** "Votic is ready for you" has been seen; the paywall is next unless access is confirmed. */
  handedOff: boolean;
  /**
   * The Home Screen widgets screen has been seen (or doesn't apply: on the web, which has no widgets, and
   * for accounts that finished setup before it existed).
   */
  widgetsIntroduced: boolean;
  /** The widgets screen is still to come, after this account's first document rather than during setup. */
  widgetsLater: boolean;
  /** Saved as answers change, so leaving mid-question loses nothing. */
  set_answers: (answers: PersonalizationAnswers) => void;
  set_step: (step: number) => void;
  /** Ends the questions (answered or skipped) and applies what can take effect now. */
  finish_personalization: (options: { skipped: boolean }) => void;
  /** Saves answers edited later from Settings and applies them. */
  save_personalization: (answers: PersonalizationAnswers) => void;
  /** After the ready recap: setup is complete; Home still requires confirmed subscription access. */
  complete_handoff: () => void;
  /** After the Home Screen widgets screen: setup moves on to "Votic is ready for you". */
  complete_widgets_intro: () => void;
  /** Test builds only: this account starts setup over from the first question, as if it were new. */
  restart_setup: () => void;
};

const AccountSetupContext = createContext<AccountSetupValue | null>(null);

/**
 * Where the signed-in account is in setup. Separate from signing in (Firebase) and from paying
 * (RevenueCat): finishing setup never grants access by itself.
 */
export function AccountSetupProvider({
  children,
  now = Date.now,
}: PropsWithChildren<{ now?: () => number }>) {
  const { user, sessionRestored } = useAuth();
  const legacy = useOnboarding();
  const tour = useIntro();
  const deviceAccessibility = useAccessibilityPreferences();
  const devicePurpose = useVoticPurpose();
  const uid = user?.uid ?? null;
  // Kept with the account it belongs to, so another account's setup never shows while this one loads.
  const [stored, setStored] = useState<{ uid: string; state: OnboardingState } | null>(null);
  const setup = uid && stored?.uid === uid ? stored.state : null;
  const [preferences, setPreferences] = useState<{ uid: string; value: AccountPreferences } | null>(null);
  const effective = uid && preferences?.uid === uid ? preferences.value : DEFAULT_ACCOUNT_PREFERENCES;

  // Facts read once, when this account's setup is first created on this device.
  const isNewAccount = Boolean(user?.isNewAccount);
  const legacyPersonalized = legacy.personalized;
  useEffect(() => {
    if (!uid || !deviceAccessibility.hydrated || !devicePurpose.hydrated || !tour.hydrated) return;
    // A brand-new account made at the end of the first-launch tour takes the tour's answers instead of the questions.
    const fromTour = intro_answers_for(tour.intro, { uid, isNewAccount });
    let current = true;
    void Promise.all([
      load_account_setup(uid).catch(() => null),
      load_account_preferences(uid).catch(() => null),
    ]).then(async ([saved, savedPreferences]) => {
      let state = saved;
      if (!state && fromTour) {
        const time = now();
        state = {
          ...new_onboarding_state(),
          answers: { ...new_onboarding_state().answers, listening: LISTENING_FOR[fromTour.highlightMode] },
          personalizationCompletedAt: time,
          widgetsAfterFirstDocument: true,
        };
        await save_account_setup(uid, state).catch(() => {});
        tour.update({ claimedBy: uid });
        legacy.complete_personalization();
      } else if (!state) {
        // No setup saved here: a new account starts setup. An existing account signing in (another
        // device, a reinstall) already went through it. A session from before per-account setup keeps
        // whatever this device had decided.
        const done = sessionRestored ? legacyPersonalized : !isNewAccount;
        const time = now();
        state = done
          ? {
              ...new_onboarding_state(),
              personalizationCompletedAt: time,
              personalizationSkipped: true,
              completedAt: time,
            }
          : new_onboarding_state();
        await save_account_setup(uid, state).catch(() => {});
      }
      if (!current) return;
      // Migrate legacy device preferences only into the restored account. A different/new account
      // gets defaults plus its own answers, never the account that just signed out's settings.
      const baseline: AccountPreferences = fromTour
        ? { ...DEFAULT_ACCOUNT_PREFERENCES, ...fromTour }
        : sessionRestored
          ? {
              explanationStyle: devicePurpose.explanationStyle,
              highlightMode: deviceAccessibility.highlightMode,
              defaultPlaybackRate: devicePurpose.defaultPlaybackRate,
              purpose: devicePurpose.purpose,
            }
          : DEFAULT_ACCOUNT_PREFERENCES;
      // Preferences saved before the purpose moved here take it from the device on the same terms.
      const value: AccountPreferences = savedPreferences
        ? {
            ...savedPreferences,
            purpose: savedPreferences.purpose === undefined ? baseline.purpose : savedPreferences.purpose,
          }
        : {
            ...baseline,
            explanationStyle: state.answers.explanationStyle ?? baseline.explanationStyle,
            highlightMode: highlight_mode_for(state.answers.listening) ?? baseline.highlightMode,
          };
      if (!savedPreferences || savedPreferences.purpose === undefined)
        void track_settings_save("account_preferences", save_account_preferences(uid, value));
      setPreferences({ uid, value });
      setStored({ uid, state });
    });
    return () => {
      current = false;
    };
    // Only a change of account reloads setup; the facts above are read as they were at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, deviceAccessibility.hydrated, devicePurpose.hydrated, tour.hydrated]);

  function change_preferences(change: Partial<AccountPreferences>) {
    if (!uid) return;
    setPreferences((previous) => {
      if (previous?.uid !== uid) return previous;
      const value = { ...previous.value, ...change };
      void track_settings_save("account_preferences", save_account_preferences(uid, value));
      return { uid, value };
    });
  }

  const update = useCallback(
    (change: (state: OnboardingState) => OnboardingState) => {
      if (!uid) return;
      setStored((previous) => {
        if (previous?.uid !== uid) return previous;
        const next = change(previous.state);
        void save_account_setup(uid, next).catch(() => {});
        return { uid, state: next };
      });
    },
    [uid],
  );

  function apply(answers: PersonalizationAnswers) {
    const highlight = highlight_mode_for(answers.listening);
    change_preferences({
      ...(highlight ? { highlightMode: highlight } : {}),
      ...(answers.explanationStyle ? { explanationStyle: answers.explanationStyle } : {}),
    });
  }

  const value: AccountSetupValue = {
    setup,
    loading: Boolean(uid && (!setup || preferences?.uid !== uid)),
    personalized: Boolean(setup?.personalizationCompletedAt),
    handedOff: Boolean(setup?.completedAt),
    widgetsIntroduced:
      Platform.OS === "web" ||
      Boolean(setup?.widgetsIntroducedAt) ||
      Boolean(setup?.completedAt && !setup.widgetsAfterFirstDocument),
    widgetsLater:
      Platform.OS !== "web" && Boolean(setup?.widgetsAfterFirstDocument && !setup.widgetsIntroducedAt),
    set_answers: (answers) => update((state) => ({ ...state, answers })),
    set_step: (step) =>
      update((state) => ({ ...state, currentStep: Math.min(QUESTIONS.length - 1, Math.max(0, step)) })),
    finish_personalization({ skipped }) {
      if (setup) apply(setup.answers);
      legacy.complete_personalization();
      update((state) => ({
        ...state,
        personalizationCompletedAt: now(),
        personalizationSkipped: skipped,
        widgetsAfterFirstDocument: true,
      }));
    },
    save_personalization(answers) {
      apply(answers);
      update((state) => ({
        ...state,
        answers,
        personalizationCompletedAt: state.personalizationCompletedAt ?? now(),
        personalizationSkipped: false,
      }));
    },
    complete_handoff() {
      update((state) => ({ ...state, completedAt: state.completedAt ?? now() }));
    },
    complete_widgets_intro() {
      update((state) => ({ ...state, widgetsIntroducedAt: state.widgetsIntroducedAt ?? now() }));
    },
    restart_setup() {
      update(() => new_onboarding_state());
    },
  };
  return (
    <AccountSetupContext.Provider value={value}>
      <AccountPurposePreferences
        purpose={effective.purpose}
        set_purpose={(purpose) => change_preferences({ purpose })}
        explanationStyle={effective.explanationStyle}
        set_explanation_style={(explanationStyle) => change_preferences({ explanationStyle })}
        defaultPlaybackRate={effective.defaultPlaybackRate}
        set_default_playback_rate={(rate) =>
          change_preferences({ defaultPlaybackRate: normalize_playback_rate(rate) })
        }
      >
        <AccountHighlightPreferences
          highlightMode={effective.highlightMode}
          set_highlight_mode={(highlightMode) => change_preferences({ highlightMode })}
        >
          {children}
        </AccountHighlightPreferences>
      </AccountPurposePreferences>
    </AccountSetupContext.Provider>
  );
}

export function useAccountSetup() {
  const value = useContext(AccountSetupContext);
  if (!value) throw new Error("useAccountSetup must be used inside AccountSetupProvider");
  return value;
}
