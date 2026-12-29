import { readFileSync, statSync } from "node:fs";

const APPLE_ID = /^[1-9][0-9]{5,11}$/;
/** One platform's settings, or null when they are missing, malformed or ask for a build that isn't out yet. */
function platform_policy(platform, row) {
  if (!row) return null;
  const { minimum, recommended, confirmed_public, apple_id } = row;
  if (![minimum, recommended, confirmed_public].every((n) => Number.isSafeInteger(n) && n >= 0)) return null;
  if (minimum > recommended || recommended > confirmed_public) return null;
  if (platform === "ios" && !(typeof apple_id === "string" && APPLE_ID.test(apple_id))) return null;
  const store = platform === "ios" ? "https://apps.apple.com/app/id" + apple_id : "https://play.google.com/store/apps/details?id=com.votic.app";
  return { minimum, recommended, confirmed_public, store };
}

// Public, non-personal response. The file and its parent are controlled by the operator.
export function build_policy(file) {
  try {
    if (!file || !file.startsWith("/")) return {};
    const info = statSync(file);
    if (!info.isFile() || info.size > 4096 || (info.mode & 0o022)) return {};
    const config = JSON.parse(readFileSync(file, "utf8"));
    const result = {};
    for (const platform of ["android", "ios"]) {
      const policy = platform_policy(platform, config?.[platform]);
      if (policy) result[platform] = policy;
    }
    return result;
  } catch {
    return {};
  }
}
