import { describe, expect, it } from "vitest";
import {
  client_headers,
  INSECURE_API_URL_MESSAGE,
  MISSING_API_URL_MESSAGE,
  TUNNEL_API_URL_MESSAGE,
  resolve_api_url,
} from "./apiConfig";

describe("Votic API address", () => {
  it("uses the configured HTTPS server in release builds", () => {
    expect(
      resolve_api_url({
        isDevelopment: false,
        configuredUrl: "https://api.votic.app/",
        developmentHostUri: "192.168.1.5:8081",
      }),
    ).toBe("https://api.votic.app");
  });
  it("never falls back to a development host in release builds", () => {
    expect(() => resolve_api_url({ isDevelopment: false, developmentHostUri: "192.168.1.5:8081" })).toThrow(
      MISSING_API_URL_MESSAGE,
    );
    expect(() => resolve_api_url({ isDevelopment: false, configuredUrl: "  " })).toThrow(
      MISSING_API_URL_MESSAGE,
    );
  });
  it("refuses plain HTTP in release builds", () => {
    expect(() => resolve_api_url({ isDevelopment: false, configuredUrl: "http://api.votic.app" })).toThrow(
      INSECURE_API_URL_MESSAGE,
    );
  });
  it("allows a configured HTTP server during development", () => {
    expect(resolve_api_url({ isDevelopment: true, configuredUrl: "http://10.0.0.4:4173" })).toBe(
      "http://10.0.0.4:4173",
    );
  });
  it("does not mistake an Expo tunnel for the Votic backend", () => {
    expect(() =>
      resolve_api_url({ isDevelopment: true, developmentHostUri: "preview-8081.exp.direct" }),
    ).toThrow(TUNNEL_API_URL_MESSAGE);
    expect(
      resolve_api_url({
        isDevelopment: true,
        developmentHostUri: "preview-8081.exp.direct",
        configuredUrl: "https://api.example.com",
      }),
    ).toBe("https://api.example.com");
  });
  it("reaches the computer running Expo during development", () => {
    expect(resolve_api_url({ isDevelopment: true, developmentHostUri: "192.168.1.5:8081" })).toBe(
      "http://192.168.1.5:4173",
    );
    expect(resolve_api_url({ isDevelopment: true })).toBe("http://localhost:4173");
  });
});

describe("Votic client key", () => {
  it("sends the key only when configured", () => {
    expect(client_headers("  abc-key  ")).toEqual({ "X-Votic-Client-Key": "abc-key" });
    expect(client_headers(undefined)).toEqual({});
    expect(client_headers(" ")).toEqual({});
  });
});

it("rejects malformed, local, credentialed and preview backend addresses in releases", () => {
  for (const configuredUrl of [
    "https://",
    "https://localhost",
    "https://127.1",
    "https://10.0.2.2",
    "https://192.168.1.2",
    "https://[::1]",
    "https://user:pass@api.example.com",
    "https://demo.exp.direct",
    "https://demo.ngrok-free.app",
  ]) {
    expect(() => resolve_api_url({ isDevelopment: false, configuredUrl })).toThrow(INSECURE_API_URL_MESSAGE);
  }
});
