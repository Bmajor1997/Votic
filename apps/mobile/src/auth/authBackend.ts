import AsyncStorage from "@react-native-async-storage/async-storage";
import { FirebaseApp, getApp, getApps, initializeApp } from "@firebase/app";
import * as FirebaseAuth from "@firebase/auth";
import {
  Auth,
  GoogleAuthProvider,
  OAuthProvider,
  Persistence,
  User,
  createUserWithEmailAndPassword,
  deleteUser,
  getAuth,
  onIdTokenChanged,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
} from "@firebase/auth";
import { LogBox, Platform } from "react-native";
import { SignInCancelled, password_problem } from "./authErrors";
import { create_google_sign_in } from "./googleSignIn";
import { account_deletion_request } from "../api/voticApi";

export type VoticUser = {
  uid: string;
  email: string | null;
  displayName: string | null;
  /** True when this account was created by the sign-in that produced it (not an existing account signing in). */
  isNewAccount?: boolean;
  /** True when the account can sign in with an email and password (not only Google or Apple). */
  passwordSignIn?: boolean;
};

/** Everything the app needs from an identity provider. Tests replace this module with an in-memory fake. */
export type AuthBackend = {
  /** False when this build has no Firebase settings, so nobody can sign in. */
  configured: boolean;
  googleAvailable: boolean;
  apple_available: () => Promise<boolean>;
  subscribe: (listener: (user: VoticUser | null) => void) => () => void;
  create_account: (email: string, password: string) => Promise<void>;
  sign_in: (email: string, password: string) => Promise<void>;
  send_password_reset: (email: string) => Promise<void>;
  sign_in_with_apple: () => Promise<void>;
  sign_in_with_google: () => Promise<void>;
  sign_out: () => Promise<void>;
  delete_account: (expectedUid?: string) => Promise<void>;
  prepare_delete_account: (expectedUid?: string) => Promise<void>;
  idToken: () => Promise<string | null>;
};

// EXPO_PUBLIC_ values are inlined at build time, so each must be read by its full name.
const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};
/**
 * A stand-in for Firebase's sign-in service, for the journeys run on an emulator (security/device_server.mjs). Only
 * development builds read it, so no released build can be pointed at one. The real server refuses its accounts.
 */
const testAuthUrl = __DEV__ ? process.env.EXPO_PUBLIC_TEST_AUTH_URL : undefined;
const googleWebClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
const googleIosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;

function unavailable(message: string) {
  const error = new Error(message);
  error.name = "VoticAuthUnavailable";
  return error;
}

function to_votic_user(user: User | null): VoticUser | null {
  if (!user) return null;
  // Firebase sets both times on the sign-in that creates an account; any later sign-in moves lastSignInTime.
  const { creationTime, lastSignInTime } = user.metadata;
  return {
    uid: user.uid,
    // Google and Apple sign-ins can leave the top-level email empty while the provider still has it.
    email: user.email ?? user.providerData.find((provider) => provider.email)?.email ?? null,
    displayName: user.displayName,
    isNewAccount: Boolean(creationTime) && creationTime === lastSignInTime,
    passwordSignIn: user.providerData.some((provider) => provider.providerId === "password"),
  };
}

let cachedAuth: Auth | null = null;
function firebase_auth(): Auth {
  if (cachedAuth) return cachedAuth;
  const app: FirebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);
  // The React Native build of @firebase/auth exports getReactNativePersistence, but its public typings omit it.
  const { getReactNativePersistence } = FirebaseAuth as typeof FirebaseAuth & {
    getReactNativePersistence?: (storage: typeof AsyncStorage) => Persistence;
  };
  try {
    cachedAuth = getReactNativePersistence
      ? FirebaseAuth.initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) })
      : getAuth(app);
  } catch {
    // initializeAuth throws if Auth already exists for this app (for example after a fast refresh).
    cachedAuth = getAuth(app);
  }
  if (testAuthUrl) {
    FirebaseAuth.connectAuthEmulator(cachedAuth, testAuthUrl, { disableWarnings: true });
    // A development build shows warnings over the lower buttons, which no released build has.
    LogBox.ignoreAllLogs();
  }
  return cachedAuth;
}

/** Native modules are loaded on use, so Expo Go and tests (which lack them) still start. */
function load_apple_module() {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require("expo-apple-authentication") as typeof import("expo-apple-authentication");
  } catch {
    return null;
  }
}
function load_google_module() {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require("@react-native-google-signin/google-signin") as typeof import("@react-native-google-signin/google-signin");
  } catch {
    return null;
  }
}

function create_firebase_backend(): AuthBackend {
  const google = create_google_sign_in({
    load: load_google_module,
    webClientId: googleWebClientId,
    iosClientId: googleIosClientId,
    platform: Platform.OS,
    dev: typeof __DEV__ !== "undefined" && __DEV__,
    exchange: async (idToken) => {
      await signInWithCredential(firebase_auth(), GoogleAuthProvider.credential(idToken));
    },
  });
  return {
    configured: true,
    googleAvailable: google.available,
    async apple_available() {
      if (Platform.OS !== "ios") return false;
      const apple = load_apple_module();
      return apple ? apple.isAvailableAsync().catch(() => false) : false;
    },
    subscribe(listener) {
      // onIdTokenChanged also fires when a profile name is added after Apple sign-in.
      return onIdTokenChanged(firebase_auth(), (user) => listener(to_votic_user(user)));
    },
    async create_account(email, password) {
      if (password_problem(password)) {
        throw Object.assign(new Error("Password requirements were not met."), { code: "auth/weak-password" });
      }
      await createUserWithEmailAndPassword(firebase_auth(), email.trim(), password);
    },
    async sign_in(email, password) {
      await signInWithEmailAndPassword(firebase_auth(), email.trim(), password);
    },
    async send_password_reset(email) {
      await sendPasswordResetEmail(firebase_auth(), email.trim());
    },
    async sign_in_with_apple() {
      const apple = load_apple_module();
      if (!apple || !(await apple.isAvailableAsync().catch(() => false)))
        throw unavailable("Sign in with Apple isn't available on this device.");
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const Crypto = require("expo-crypto") as typeof import("expo-crypto");
      // Firebase checks that Apple signed the SHA-256 of this nonce, which stops a stolen token from being replayed.
      const rawNonce = Crypto.randomUUID();
      const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
      let result: Awaited<ReturnType<typeof apple.signInAsync>>;
      try {
        result = await apple.signInAsync({
          requestedScopes: [apple.AppleAuthenticationScope.FULL_NAME, apple.AppleAuthenticationScope.EMAIL],
          nonce: hashedNonce,
        });
      } catch (error) {
        if ((error as { code?: string })?.code === "ERR_REQUEST_CANCELED") throw new SignInCancelled();
        throw error;
      }
      if (!result.identityToken) throw unavailable("Apple didn't return a sign-in token. Please try again.");
      const credential = new OAuthProvider("apple.com").credential({
        idToken: result.identityToken,
        rawNonce,
      });
      const signedIn = await signInWithCredential(firebase_auth(), credential);
      // Apple shares the name only on the first sign-in, so keep it when it arrives.
      const name = [result.fullName?.givenName, result.fullName?.familyName].filter(Boolean).join(" ");
      if (name && !signedIn.user.displayName) await updateProfile(signedIn.user, { displayName: name });
    },
    sign_in_with_google: () => google.sign_in(),
    async sign_out() {
      await firebaseSignOut(firebase_auth());
      await google.sign_out();
    },
    async prepare_delete_account(expectedUid) {
      const user = firebase_auth().currentUser;
      if (!user || (expectedUid && user.uid !== expectedUid))
        throw unavailable("The signed-in account changed. Please retry.");
      await account_deletion_request("prepare", await user.getIdToken());
    },
    async delete_account(expectedUid) {
      const user = firebase_auth().currentUser;
      if (!user || (expectedUid && user.uid !== expectedUid))
        throw unavailable("The signed-in account changed. Please retry.");
      await account_deletion_request("complete", await user.getIdToken());
      await deleteUser(user);
      await google.sign_out();
    },
    async idToken() {
      return (await firebase_auth().currentUser?.getIdToken()) ?? null;
    },
  };
}

function create_unconfigured_backend(): AuthBackend {
  const not_set_up = () => Promise.reject(unavailable("Sign-in isn't set up in this build of Votic yet."));
  return {
    configured: false,
    googleAvailable: false,
    apple_available: async () => false,
    subscribe(listener) {
      listener(null);
      return () => {};
    },
    create_account: not_set_up,
    sign_in: not_set_up,
    send_password_reset: not_set_up,
    sign_in_with_apple: not_set_up,
    sign_in_with_google: not_set_up,
    sign_out: async () => {},
    delete_account: async () => {},
    prepare_delete_account: not_set_up,
    idToken: async () => null,
  };
}

export function create_auth_backend(): AuthBackend {
  const configured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);
  return configured ? create_firebase_backend() : create_unconfigured_backend();
}
