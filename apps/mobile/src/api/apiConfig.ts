function private_ipv4(host: string) {
  const [a, b] = host.split(".").map(Number);
  return (
    [0, 10, 127].includes(a) ||
    a >= 224 ||
    (a === 192 && b === 168) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 100 && b >= 64 && b <= 127)
  );
}
const DEVELOPMENT_PORT = 4173;
export const MISSING_API_URL_MESSAGE = "This version of Votic isn't connected to a Votic server yet.";
export const TUNNEL_API_URL_MESSAGE =
  "This Expo preview is not connected to a Votic server. Configure a reachable Votic server address before importing webpages or scanning text.";
export const INSECURE_API_URL_MESSAGE = "This version of Votic is set up with an insecure server address.";

type ApiUrlInput = { isDevelopment: boolean; configuredUrl?: string; developmentHostUri?: string };

/**
 * Release builds only talk to the configured HTTPS server. Development builds may fall back to the
 * computer running Expo, so a phone on the same network reaches the local Votic server.
 */
export function resolve_api_url({ isDevelopment, configuredUrl, developmentHostUri }: ApiUrlInput) {
  const configured = configuredUrl?.trim().replace(/\/+$/, "");
  if (configured) {
    if (!isDevelopment && !public_backend_url(configured)) throw new Error(INSECURE_API_URL_MESSAGE);
    return configured;
  }
  if (!isDevelopment) throw new Error(MISSING_API_URL_MESSAGE);
  const host = developmentHostUri?.replace(/^https?:\/\//, "").split(":")[0];
  if (host && /(?:^|\.)(?:exp\.direct|expo\.direct)$/i.test(host)) throw new Error(TUNNEL_API_URL_MESSAGE);
  return `http://${host || "localhost"}:${DEVELOPMENT_PORT}`;
}

/** Headers identifying this app to the server. The key is not a secret; it filters casual abuse. */
export function client_headers(clientKey?: string): Record<string, string> {
  const key = clientKey?.trim();
  return key ? { "X-Votic-Client-Key": key } : {};
}

/** Release URLs must identify a public HTTPS backend, with no embedded credentials or preview tunnel. */
export function public_backend_url(value: string) {
  try {
    const url = new URL(value);
    const host = url.hostname
      .toLowerCase()
      .replace(/^\[|\]$/g, "")
      .replace(/\.$/, "");
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      (!host.includes(".") && !host.includes(":")) ||
      /(^|\.)(localhost|local|internal|test|invalid|exp.direct|expo.direct|ngrok.io|ngrok-free.app)$/.test(
        host,
      )
    )
      return false;
    if (host.includes(":")) return /^[23][0-9a-f]{3}:/.test(host);
    if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
      if (private_ipv4(host)) return false;
    }
    return true;
  } catch {
    return false;
  }
}
