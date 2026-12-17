import { describe, expect, it } from "vitest";
import { account_email, account_initial, account_label } from "./accountDisplay";

describe("account display", () => {
  it("shows the real email", () => {
    expect(account_label({ email: "sam@votic.app", displayName: "Sam" }, true)).toBe("sam@votic.app");
    expect(account_initial({ email: "sam@votic.app", displayName: null })).toBe("S");
  });

  it("never shows a form placeholder as the account email", () => {
    expect(account_email({ email: "you@example.com" })).toBeNull();
    expect(account_label({ email: "you@example.com", displayName: null }, true)).toBe("Signed in to Votic");
    expect(account_label({ email: null, displayName: "Robin Lee" }, true)).toBe("Robin Lee");
    expect(account_initial({ email: null, displayName: "robin" })).toBe("R");
  });

  it("describes sessions without an email plainly", () => {
    expect(account_label({ email: null, displayName: null }, false)).toBe("Exploring without an account");
    expect(account_label(null, true)).toBe("Not signed in");
    expect(account_initial({ email: null, displayName: null })).toBeNull();
  });
});
