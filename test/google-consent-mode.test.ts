import { afterEach, describe, expect, it } from "bun:test";
import { CookieConsent, googleConsentSignals } from "../src/index";
import type { Category, GoogleConsentModeConfig } from "../src/index";

const cats: Category[] = [
  { id: "necessary", label: "Necessary", required: true },
  { id: "analytics", label: "Analytics" },
  { id: "marketing", label: "Marketing", default: true },
];

const gcm: GoogleConsentModeConfig = {
  types: {
    security_storage: "necessary",
    analytics_storage: "analytics",
    ad_storage: "marketing",
    ad_user_data: "marketing",
    ad_personalization: "marketing",
  },
};

const scope = window as unknown as Record<string, unknown[] | undefined>;

/** The layer's entries as plain arrays, so they compare with toEqual. */
const commands = (name = "dataLayer") =>
  (scope[name] ?? []).map((entry) => Array.from(entry as ArrayLike<unknown>));

const save = (cats: Record<string, boolean>) => {
  document.cookie = `cc_consent=${encodeURIComponent(
    JSON.stringify({ v: 1, ts: Date.now(), cats }),
  )}; Path=/`;
};

const denied = {
  security_storage: "granted",
  analytics_storage: "denied",
  ad_storage: "denied",
  ad_user_data: "denied",
  ad_personalization: "denied",
};

afterEach(() => {
  CookieConsent.current()?.destroy();
  document.cookie = "cc_consent=; Max-Age=0; Path=/";
  document.body.innerHTML = "";
  delete scope.dataLayer;
  delete scope.customLayer;
});

describe("googleConsentSignals", () => {
  it("grants a type only when its category is granted, and sends only mapped types", () => {
    expect(
      googleConsentSignals(
        { analytics_storage: "analytics", ad_storage: "marketing" },
        { analytics: true, marketing: false, necessary: true },
      ),
    ).toEqual({ analytics_storage: "granted", ad_storage: "denied" });
  });
});

describe("googleConsentMode", () => {
  it("does nothing to the data layer when not configured", () => {
    CookieConsent.init({ categories: cats });
    expect(scope.dataLayer).toBeUndefined();
  });

  it("pushes denied defaults on a first visit, ignoring pre-ticked categories", () => {
    CookieConsent.init({ categories: cats, googleConsentMode: gcm });
    expect(commands()).toEqual([["consent", "default", denied]]);
  });

  it("pushes Arguments objects, which is what gtag.js reads", () => {
    CookieConsent.init({ categories: cats, googleConsentMode: gcm });
    expect(Array.isArray(scope.dataLayer?.[0])).toBe(false);
    expect(Object.prototype.toString.call(scope.dataLayer?.[0])).toBe(
      "[object Arguments]",
    );
  });

  it("follows the defaults with the saved choice for a returning visitor", () => {
    save({ necessary: true, analytics: true, marketing: false });
    CookieConsent.init({ categories: cats, googleConsentMode: gcm });
    expect(commands()).toEqual([
      ["consent", "default", denied],
      ["consent", "update", { ...denied, analytics_storage: "granted" }],
    ]);
  });

  it("adds wait_for_update to the defaults only", () => {
    save({ necessary: true, analytics: false, marketing: false });
    CookieConsent.init({
      categories: cats,
      googleConsentMode: { ...gcm, waitForUpdate: 500 },
    });
    const [first, second] = commands();
    expect(first[2]).toEqual({ ...denied, wait_for_update: 500 });
    expect(second[2]).toEqual(denied);
  });

  it("pushes an update on save, before the consent events fire", () => {
    const consent = CookieConsent.init({ categories: cats, googleConsentMode: gcm });
    let seenAtEvent = 0;
    const listener = () => {
      seenAtEvent = commands().length;
    };
    document.addEventListener("cc:consent-granted", listener, { once: true });
    consent.acceptAll();
    document.removeEventListener("cc:consent-granted", listener);
    expect(seenAtEvent).toBe(2);
    expect(commands()[1]).toEqual([
      "consent",
      "update",
      {
        security_storage: "granted",
        analytics_storage: "granted",
        ad_storage: "granted",
        ad_user_data: "granted",
        ad_personalization: "granted",
      },
    ]);
  });

  it("denies everything but required categories on reject and on reset", () => {
    const consent = CookieConsent.init({ categories: cats, googleConsentMode: gcm });
    consent.acceptAll();
    consent.rejectAll();
    expect(commands()[2]).toEqual(["consent", "update", denied]);
    consent.acceptAll();
    consent.reset();
    expect(commands().at(-1)).toEqual(["consent", "update", denied]);
  });

  it("writes to a custom data layer name", () => {
    CookieConsent.init({
      categories: cats,
      googleConsentMode: { ...gcm, dataLayerName: "customLayer" },
    });
    expect(scope.dataLayer).toBeUndefined();
    expect(commands("customLayer")).toHaveLength(1);
  });

  it("refuses a mapping to a category that doesn't exist", () => {
    expect(() =>
      CookieConsent.init({
        categories: cats,
        googleConsentMode: { types: { ad_storage: "ads" } },
      }),
    ).toThrow('unknown category "ads"');
  });
});
