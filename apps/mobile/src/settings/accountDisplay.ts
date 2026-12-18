import type { VoticUser } from "../auth/authBackend";

/** Addresses forms show as examples. They are never a real account's email, so they are never shown as one. */
const PLACEHOLDER_EMAILS = new Set(["you@example.com", "name@example.com", "email@example.com"]);

/** The signed-in person's email, or null if there isn't a real one to show. */
export function account_email(user: Pick<VoticUser, "email"> | null | undefined) {
  const email = user?.email?.trim();
  if (!email || PLACEHOLDER_EMAILS.has(email.toLowerCase())) return null;
  return email;
}

/**
 * How the account is named in Settings: the email, else the name, else a plain description. Never a placeholder.
 */
export function account_label(
  user: Pick<VoticUser, "email" | "displayName"> | null | undefined,
  configured: boolean,
) {
  if (!user) return "Not signed in";
  return (
    account_email(user) ??
    user.displayName?.trim() ??
    (configured ? "Signed in to Votic" : "Exploring without an account")
  );
}

/** The letter in the profile circle, or null to show a person icon instead. */
export function account_initial(user: Pick<VoticUser, "email" | "displayName"> | null | undefined) {
  const source = user?.displayName?.trim() || account_email(user);
  const letter = source ? Array.from(source)[0] : "";
  return letter && /\p{L}|\p{N}/u.test(letter) ? letter.toLocaleUpperCase() : null;
}
