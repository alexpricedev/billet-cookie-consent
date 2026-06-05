import { afterEach, describe, expect, it } from "bun:test";
import type { Category } from "../src/types";
import {
  allAccepted,
  allRejected,
  clearStoredRecord,
  defaultState,
  diff,
  isStale,
  normalizeConfig,
  persistRecord,
  readStoredRecord,
} from "../src/consent";

const cats: Category[] = [
  { id: "necessary", label: "Necessary", required: true },
  { id: "analytics", label: "Analytics" },
  { id: "marketing", label: "Marketing" },
];

afterEach(() => {
  document.cookie = "cc_consent=; Max-Age=0; Path=/";
});

describe("normalizeConfig", () => {
  it("throws on empty categories", () => {
    expect(() => normalizeConfig({ categories: [] })).toThrow();
  });

  it("throws on duplicate ids", () => {
    expect(() =>
      normalizeConfig({
        categories: [
          { id: "a", label: "A" },
          { id: "a", label: "A2" },
        ],
      }),
    ).toThrow(/duplicate/);
  });

  it("throws on missing id", () => {
    expect(() =>
      normalizeConfig({ categories: [{ id: "", label: "X" }] }),
    ).toThrow();
  });

  it("fills defaults", () => {
    const cfg = normalizeConfig({ categories: cats });
    expect(cfg.cookieName).toBe("cc_consent");
    expect(cfg.cookieMaxAgeDays).toBe(365);
    expect(cfg.cookieSameSite).toBe("Lax");
    expect(cfg.cookiePath).toBe("/");
  });

  it("honors overrides", () => {
    const cfg = normalizeConfig({
      categories: cats,
      cookieName: "x",
      cookieMaxAgeDays: 30,
      cookieSameSite: "Strict",
      cookieSecure: true,
    });
    expect(cfg.cookieName).toBe("x");
    expect(cfg.cookieMaxAgeDays).toBe(30);
    expect(cfg.cookieSameSite).toBe("Strict");
    expect(cfg.cookieSecure).toBe(true);
  });
});

describe("defaultState / allAccepted / allRejected", () => {
  it("default = only required categories on", () => {
    expect(defaultState(cats)).toEqual({
      necessary: true,
      analytics: false,
      marketing: false,
    });
  });

  it("allAccepted = every category on", () => {
    expect(allAccepted(cats)).toEqual({
      necessary: true,
      analytics: true,
      marketing: true,
    });
  });

  it("allRejected keeps only required categories on", () => {
    expect(allRejected(cats)).toEqual({
      necessary: true,
      analytics: false,
      marketing: false,
    });
  });
});

describe("default flag", () => {
  const withDefault: Category[] = [
    { id: "necessary", label: "Necessary", required: true },
    { id: "analytics", label: "Analytics", default: true },
    { id: "marketing", label: "Marketing" },
  ];

  it("defaultState pre-ticks a non-required default category", () => {
    expect(defaultState(withDefault)).toEqual({
      necessary: true,
      analytics: true,
      marketing: false,
    });
  });

  it("defaultState leaves a non-required category without default off", () => {
    expect(defaultState(withDefault).marketing).toBe(false);
  });

  it("defaultState: required wins even without default", () => {
    expect(defaultState(withDefault).necessary).toBe(true);
  });

  it("defaultState: required wins over default: false", () => {
    const cats2: Category[] = [{ id: "x", label: "X", required: true, default: false }];
    expect(defaultState(cats2).x).toBe(true);
  });

  it("allRejected ignores default (regression guard)", () => {
    expect(allRejected(withDefault).analytics).toBe(false);
  });

  it("allRejected still keeps required categories on", () => {
    expect(allRejected(withDefault).necessary).toBe(true);
  });

  it("allAccepted is unaffected by default", () => {
    expect(allAccepted(withDefault)).toEqual({
      necessary: true,
      analytics: true,
      marketing: true,
    });
  });
});

describe("persistRecord + readStoredRecord", () => {
  it("round-trips state through cookie", () => {
    const cfg = normalizeConfig({ categories: cats });
    persistRecord(cfg, { necessary: true, analytics: true, marketing: false });
    const r = readStoredRecord(cfg.cookieName);
    expect(r?.cats.analytics).toBe(true);
    expect(r?.cats.marketing).toBe(false);
  });

  it("forces required categories on", () => {
    const cfg = normalizeConfig({ categories: cats });
    persistRecord(cfg, { necessary: false, analytics: false, marketing: false });
    const r = readStoredRecord(cfg.cookieName);
    expect(r?.cats.necessary).toBe(true);
  });

  it("returns null for malformed JSON", () => {
    document.cookie = "cc_consent=not-json; Path=/";
    expect(readStoredRecord("cc_consent")).toBeNull();
  });

  it("returns null for wrong schema version", () => {
    document.cookie = `cc_consent=${encodeURIComponent(
      JSON.stringify({ v: 99, ts: 1, cats: {} }),
    )}; Path=/`;
    expect(readStoredRecord("cc_consent")).toBeNull();
  });

  it("returns null when no cookie", () => {
    expect(readStoredRecord("cc_consent")).toBeNull();
  });
});

describe("isStale", () => {
  it("false when category set matches", () => {
    const r = { v: 1 as const, ts: 0, cats: { necessary: true, analytics: false, marketing: false } };
    expect(isStale(r, cats)).toBe(false);
  });

  it("true when a category was added", () => {
    const r = { v: 1 as const, ts: 0, cats: { necessary: true, analytics: false } };
    expect(isStale(r, cats)).toBe(true);
  });

  it("true when a category was removed", () => {
    const r = {
      v: 1 as const,
      ts: 0,
      cats: { necessary: true, analytics: false, marketing: false, extra: true },
    };
    expect(isStale(r, cats)).toBe(true);
  });
});

describe("diff", () => {
  it("identifies granted and revoked", () => {
    const { granted, revoked } = diff(
      { a: false, b: true, c: true },
      { a: true, b: true, c: false },
    );
    expect(granted).toEqual(["a"]);
    expect(revoked).toEqual(["c"]);
  });
});

describe("clearStoredRecord", () => {
  it("removes the cookie", () => {
    const cfg = normalizeConfig({ categories: cats });
    persistRecord(cfg, { necessary: true, analytics: true, marketing: true });
    expect(readStoredRecord(cfg.cookieName)).not.toBeNull();
    clearStoredRecord(cfg);
    expect(readStoredRecord(cfg.cookieName)).toBeNull();
  });
});
