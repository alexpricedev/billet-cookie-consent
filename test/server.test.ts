import { describe, expect, it } from "bun:test";
import { hasConsent, parseConsent } from "../src/server";

const valid = encodeURIComponent(
  JSON.stringify({
    v: 1,
    ts: 1700000000000,
    cats: { necessary: true, analytics: true, marketing: false },
  }),
);

describe("parseConsent", () => {
  it("returns null for missing header", () => {
    expect(parseConsent(null)).toBeNull();
    expect(parseConsent(undefined)).toBeNull();
    expect(parseConsent("")).toBeNull();
  });

  it("returns null when cookie name is absent", () => {
    expect(parseConsent("foo=bar")).toBeNull();
  });

  it("parses a valid record from a Cookie header string", () => {
    const r = parseConsent(`session_id=abc; cc_consent=${valid}`);
    expect(r).not.toBeNull();
    expect(r?.state.analytics).toBe(true);
    expect(r?.state.marketing).toBe(false);
    expect(r?.record.ts).toBe(1700000000000);
  });

  it("accepts a pre-parsed cookie jar", () => {
    const r = parseConsent({ cc_consent: decodeURIComponent(valid) });
    expect(r?.state.analytics).toBe(true);
  });

  it("honors custom cookieName", () => {
    const r = parseConsent(`my_consent=${valid}`, { cookieName: "my_consent" });
    expect(r?.state.analytics).toBe(true);
  });

  it("returns null for malformed JSON", () => {
    expect(parseConsent("cc_consent=garbage")).toBeNull();
  });

  it("returns null for unknown schema version", () => {
    const bad = encodeURIComponent(JSON.stringify({ v: 2, ts: 1, cats: {} }));
    expect(parseConsent(`cc_consent=${bad}`)).toBeNull();
  });

  it("rejects non-object cats", () => {
    const bad = encodeURIComponent(JSON.stringify({ v: 1, ts: 1, cats: null }));
    expect(parseConsent(`cc_consent=${bad}`)).toBeNull();
  });

  it("coerces non-boolean cat values to false", () => {
    const odd = encodeURIComponent(
      JSON.stringify({ v: 1, ts: 1, cats: { necessary: 1, analytics: "yes" } }),
    );
    const r = parseConsent(`cc_consent=${odd}`);
    expect(r?.state.necessary).toBe(false);
    expect(r?.state.analytics).toBe(false);
  });
});

describe("hasConsent", () => {
  it("returns true when category is granted", () => {
    expect(hasConsent(`cc_consent=${valid}`, "analytics")).toBe(true);
  });
  it("returns false when category is denied", () => {
    expect(hasConsent(`cc_consent=${valid}`, "marketing")).toBe(false);
  });
  it("returns false for missing cookie", () => {
    expect(hasConsent(null, "analytics")).toBe(false);
  });
  it("supports custom cookie name", () => {
    expect(hasConsent(`other=${valid}`, "analytics", { cookieName: "other" })).toBe(true);
  });
});
