import { Banner, DEFAULT_TEXTS } from "./banner";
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
} from "./consent";
import { googleConsentSignals, gtagFor } from "./google-consent-mode";
import type {
  CategoryId,
  ConsentMap,
  ConsentRecord,
  CookieConsentConfig,
  Texts,
} from "./types";

export type {
  GoogleConsentModeConfig,
  GoogleConsentType,
  GoogleConsentValue,
} from "./google-consent-mode";
export { googleConsentSignals } from "./google-consent-mode";
export type {
  Category,
  CategoryId,
  ConsentMap,
  ConsentRecord,
  CookieConsentConfig,
  Position,
  SameSite,
  Texts,
} from "./types";

export interface ConsentController {
  has(category: CategoryId): boolean;
  get(): ConsentMap;
  record(): ConsentRecord | null;
  acceptAll(): void;
  rejectAll(): void;
  save(state: ConsentMap): void;
  show(): void;
  reset(): void;
  destroy(): void;
}

let activeInstance: ConsentController | null = null;

function makeController(config: CookieConsentConfig): ConsentController {
  const cfg = normalizeConfig(config);
  const texts: Texts = { ...DEFAULT_TEXTS, ...(config.texts ?? {}) };
  const position = config.position ?? "bottom";

  let state: ConsentMap;
  let storedRecord = readStoredRecord(cfg.cookieName);
  let needsPrompt: boolean;
  if (storedRecord && !isStale(storedRecord, cfg.categories)) {
    state = { ...storedRecord.cats };
    needsPrompt = false;
  } else {
    state = defaultState(cfg.categories);
    storedRecord = null;
    needsPrompt = true;
  }

  const gcm = config.googleConsentMode;
  const gtag = gtagFor(gcm?.dataLayerName ?? "dataLayer");
  function tellGoogle(mode: "default" | "update", next: ConsentMap): void {
    if (!gcm) return;
    const signals: Record<string, unknown> = googleConsentSignals(gcm.types, next);
    if (mode === "default" && gcm.waitForUpdate !== undefined) {
      signals.wait_for_update = gcm.waitForUpdate;
    }
    gtag("consent", mode, signals);
  }
  // Defaults first, before any tag can load: everything denied but what is
  // required. A saved choice follows straight away. A first visit's
  // pre-ticked (`default`) categories are not consent until saved, so they
  // send nothing.
  tellGoogle("default", allRejected(cfg.categories));
  if (storedRecord) tellGoogle("update", state);

  const banner = new Banner({
    categories: cfg.categories,
    texts,
    position,
    policyUrl: config.policyUrl,
    current: state,
    handlers: {
      onAcceptAll: () => commit(allAccepted(cfg.categories), true),
      onRejectAll: () => commit(allRejected(cfg.categories), true),
      onSavePreferences: (next) => commit(next, true),
      onOpenPreferences: () => banner.showPreferences(state),
      onClosePreferences: () => banner.hidePreferences(),
    },
  });

  function emit<T>(name: string, detail: T): void {
    if (typeof document === "undefined") return;
    document.dispatchEvent(new CustomEvent(name, { detail }));
  }

  function commit(next: ConsentMap, closeUi: boolean): void {
    const prev = state;
    const record = persistRecord(cfg, next);
    state = { ...record.cats };
    storedRecord = record;
    // Before the events, so a listener that loads a tag finds consent set.
    tellGoogle("update", state);
    const { granted, revoked } = diff(prev, state);
    for (const c of granted) emit("cc:consent-granted", { category: c });
    for (const c of revoked) emit("cc:consent-revoked", { category: c });
    emit("cc:consent-changed", { state, record });
    config.onChange?.(state, record);
    if (closeUi) {
      banner.hideBanner();
      banner.hidePreferences();
    }
  }

  const autoShow = config.autoShow !== false;
  if (autoShow && needsPrompt && typeof document !== "undefined") {
    banner.showBanner();
  }

  return {
    has: (category) => state[category] === true,
    get: () => ({ ...state }),
    record: () => (storedRecord ? { ...storedRecord, cats: { ...storedRecord.cats } } : null),
    acceptAll: () => commit(allAccepted(cfg.categories), true),
    rejectAll: () => commit(allRejected(cfg.categories), true),
    save: (next) => commit(next, true),
    show: () => banner.showPreferences(state),
    reset: () => {
      clearStoredRecord(cfg);
      tellGoogle("update", allRejected(cfg.categories));
      state = defaultState(cfg.categories);
      storedRecord = null;
      banner.showBanner();
    },
    destroy: () => {
      banner.unmount();
      if (activeInstance === controller) activeInstance = null;
    },
  } satisfies ConsentController;
}

let controller: ConsentController | null = null;

export const CookieConsent = {
  init(config: CookieConsentConfig): ConsentController {
    if (activeInstance) {
      throw new Error(
        "CookieConsent.init() called twice. Call destroy() on the previous instance first.",
      );
    }
    controller = makeController(config);
    activeInstance = controller;
    return controller;
  },
  current(): ConsentController | null {
    return activeInstance;
  },
};
