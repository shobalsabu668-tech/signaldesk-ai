import { afterEach, describe, expect, it, vi } from "vitest";
import { hasValidWriteOrigin } from "./origin";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("write-origin guard", () => {
  it("allows non-browser clients that omit the Origin header", () => {
    expect(hasValidWriteOrigin(new Request("https://app.example/api/write"))).toBe(true);
  });

  it("allows same-origin browser writes", () => {
    expect(hasValidWriteOrigin(new Request("https://app.example/api/write", {
      method: "POST",
      headers: { Origin: "https://app.example" },
    }))).toBe(true);
  });

  it("allows the explicitly configured public origin behind a proxy", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://signaldesk.example/");
    expect(hasValidWriteOrigin(new Request("http://internal:3000/api/write", {
      method: "POST",
      headers: { Origin: "https://signaldesk.example" },
    }))).toBe(true);
  });

  it("rejects foreign and malformed origins", () => {
    expect(hasValidWriteOrigin(new Request("https://app.example/api/write", {
      method: "POST",
      headers: { Origin: "https://attacker.example" },
    }))).toBe(false);
    expect(hasValidWriteOrigin(new Request("https://app.example/api/write", {
      method: "POST",
      headers: { Origin: "null" },
    }))).toBe(false);
  });

  it("fails closed if the configured origin is malformed", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "not a URL");
    expect(hasValidWriteOrigin(new Request("https://app.example/api/write", {
      method: "POST",
      headers: { Origin: "https://app.example" },
    }))).toBe(false);
  });
});
