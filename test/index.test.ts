import { afterEach, describe, expect, it } from "bun:test";
import { CookieConsent } from "../src/index";
import { readStoredRecord } from "../src/consent";
import type { Category } from "../src/types";

const cats: Category[] = [
  { id: "necessary", label: "Necessary", required: true },
  { id: "analytics", label: "Analytics" },
  { id: "marketing", label: "Marketing" },
];

function cleanup() {
  CookieConsent.current()?.destroy();
  document.cookie = "cc_consent=; Max-Age=0; Path=/";
  document.body.innerHTML = "";
}

afterEach(cleanup);

describe("CookieConsent.init", () => {
  it("renders banner when no cookie is present", () => {
    CookieConsent.init({ categories: cats });
    const root = document.querySelector("[data-cc-root]");
    expect(root).not.toBeNull();
    expect(root?.querySelector(".cc-banner")).not.toBeNull();
  });

  it("does not render banner when valid cookie is present", () => {
    document.cookie = `cc_consent=${encodeURIComponent(
      JSON.stringify({
        v: 1,
        ts: Date.now(),
        cats: { necessary: true, analytics: true, marketing: false },
      }),
    )}; Path=/`;
    CookieConsent.init({ categories: cats });
    expect(document.querySelector(".cc-banner")).toBeNull();
  });

  it("re-prompts when stored category set is stale", () => {
    document.cookie = `cc_consent=${encodeURIComponent(
      JSON.stringify({ v: 1, ts: Date.now(), cats: { necessary: true } }),
    )}; Path=/`;
    CookieConsent.init({ categories: cats });
    expect(document.querySelector(".cc-banner")).not.toBeNull();
  });

  it("throws if called twice without destroy", () => {
    CookieConsent.init({ categories: cats });
    expect(() => CookieConsent.init({ categories: cats })).toThrow();
  });

  it("respects autoShow=false", () => {
    CookieConsent.init({ categories: cats, autoShow: false });
    expect(document.querySelector(".cc-banner")).toBeNull();
  });
});

describe("controller actions", () => {
  it("acceptAll persists every category and emits events", () => {
    const granted: string[] = [];
    document.addEventListener("cc:consent-granted", (e) => {
      granted.push(e.detail.category);
    });
    const c = CookieConsent.init({ categories: cats });
    c.acceptAll();
    const r = readStoredRecord("cc_consent");
    expect(r?.cats.analytics).toBe(true);
    expect(r?.cats.marketing).toBe(true);
    expect(granted).toContain("analytics");
    expect(granted).toContain("marketing");
    expect(document.querySelector(".cc-banner")).toBeNull();
  });

  it("rejectAll keeps required on, others off", () => {
    const c = CookieConsent.init({ categories: cats });
    c.acceptAll();
    c.rejectAll();
    const r = readStoredRecord("cc_consent");
    expect(r?.cats.necessary).toBe(true);
    expect(r?.cats.analytics).toBe(false);
    expect(r?.cats.marketing).toBe(false);
  });

  it("save() persists partial state", () => {
    const c = CookieConsent.init({ categories: cats });
    c.save({ necessary: true, analytics: true, marketing: false });
    expect(c.has("analytics")).toBe(true);
    expect(c.has("marketing")).toBe(false);
  });

  it("show() opens the preferences modal", () => {
    const c = CookieConsent.init({ categories: cats });
    c.show();
    expect(document.querySelector(".cc-modal")).not.toBeNull();
  });

  it("reset() clears cookie and re-shows banner", () => {
    const c = CookieConsent.init({ categories: cats });
    c.acceptAll();
    expect(document.cookie).toContain("cc_consent");
    c.reset();
    expect(readStoredRecord("cc_consent")).toBeNull();
    expect(document.querySelector(".cc-banner")).not.toBeNull();
  });

  it("calls onChange hook", () => {
    let calls = 0;
    const c = CookieConsent.init({
      categories: cats,
      onChange: () => {
        calls += 1;
      },
    });
    c.acceptAll();
    c.rejectAll();
    expect(calls).toBe(2);
  });

  it("get() returns an independent copy", () => {
    const c = CookieConsent.init({ categories: cats });
    c.acceptAll();
    const a = c.get();
    a.analytics = false;
    expect(c.has("analytics")).toBe(true);
  });
});

describe("default flag", () => {
  const withDefault: Category[] = [
    { id: "necessary", label: "Necessary", required: true },
    { id: "analytics", label: "Analytics", default: true },
    { id: "marketing", label: "Marketing" },
  ];

  it("grants a default category on fresh init before any interaction", () => {
    const c = CookieConsent.init({ categories: withDefault });
    expect(c.has("analytics")).toBe(true);
    expect(c.has("marketing")).toBe(false);
  });

  it("renders the default toggle pre-ticked but editable", () => {
    const c = CookieConsent.init({ categories: withDefault });
    c.show();
    const input = document.querySelector<HTMLInputElement>(
      'input[data-cc-cat="analytics"]',
    );
    expect(input?.checked).toBe(true);
    expect(input?.disabled).toBe(false);
  });

  it("rejectAll overrides a default category", () => {
    const c = CookieConsent.init({ categories: withDefault });
    c.rejectAll();
    expect(c.has("analytics")).toBe(false);
  });

  it("never overrides a returning user's saved choice", () => {
    document.cookie = `cc_consent=${encodeURIComponent(
      JSON.stringify({
        v: 1,
        ts: Date.now(),
        cats: { necessary: true, analytics: false, marketing: false },
      }),
    )}; Path=/`;
    const c = CookieConsent.init({ categories: withDefault });
    expect(c.has("analytics")).toBe(false);
  });
});

describe("banner interactions", () => {
  it("clicking Accept all dismisses banner", () => {
    CookieConsent.init({ categories: cats });
    const btn = document.querySelector<HTMLButtonElement>(
      ".cc-banner .cc-button--primary",
    );
    expect(btn).not.toBeNull();
    btn?.click();
    expect(document.querySelector(".cc-banner")).toBeNull();
  });

  it("clicking Preferences opens modal", () => {
    CookieConsent.init({ categories: cats });
    const buttons = document.querySelectorAll<HTMLButtonElement>(".cc-banner .cc-button");
    // Order: Reject, Preferences, Accept
    buttons[1]?.click();
    expect(document.querySelector(".cc-modal")).not.toBeNull();
  });
});

describe("preferences modal", () => {
  it("required toggle is disabled and checked", () => {
    const c = CookieConsent.init({ categories: cats });
    c.show();
    const reqInput = document.querySelector<HTMLInputElement>(
      'input[data-cc-cat="necessary"]',
    );
    expect(reqInput?.disabled).toBe(true);
    expect(reqInput?.checked).toBe(true);
  });

  it("Save persists toggle state", () => {
    const c = CookieConsent.init({ categories: cats });
    c.show();
    const analytics = document.querySelector<HTMLInputElement>(
      'input[data-cc-cat="analytics"]',
    );
    if (!analytics) throw new Error("missing input");
    analytics.checked = true;
    const save = document.querySelectorAll<HTMLButtonElement>(".cc-modal .cc-button--primary")[0];
    save?.click();
    expect(c.has("analytics")).toBe(true);
    expect(document.querySelector(".cc-modal")).toBeNull();
  });

  it("Escape key closes modal", () => {
    const c = CookieConsent.init({ categories: cats });
    c.show();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(document.querySelector(".cc-modal")).toBeNull();
  });

  it("close button closes modal", () => {
    const c = CookieConsent.init({ categories: cats });
    c.show();
    document.querySelector<HTMLButtonElement>(".cc-modal__close")?.click();
    expect(document.querySelector(".cc-modal")).toBeNull();
  });
});
