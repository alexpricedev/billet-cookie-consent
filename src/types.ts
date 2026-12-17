import type { GoogleConsentModeConfig } from "./google-consent-mode";

export type CategoryId = string;

export interface Category {
  id: CategoryId;
  label: string;
  description?: string;
  required?: boolean;
  /** Pre-tick on first visit; still editable. Ignored once a choice is saved, and ignored by "Reject all". `required` wins over `default`. */
  default?: boolean;
}

export type ConsentMap = Record<CategoryId, boolean>;

export interface ConsentRecord {
  v: 1;
  ts: number;
  cats: ConsentMap;
}

export type Position =
  | "bottom"
  | "top"
  | "bottom-left"
  | "bottom-right";

export type SameSite = "Strict" | "Lax" | "None";

export interface Texts {
  bannerTitle: string;
  bannerBody: string;
  acceptAll: string;
  rejectAll: string;
  preferences: string;
  savePreferences: string;
  closeLabel: string;
  policyLinkLabel: string;
  preferencesTitle: string;
}

export interface CookieConsentConfig {
  categories: Category[];
  cookieName?: string;
  cookieDomain?: string;
  cookieMaxAgeDays?: number;
  cookieSameSite?: SameSite;
  cookieSecure?: boolean;
  cookiePath?: string;
  position?: Position;
  policyUrl?: string;
  texts?: Partial<Texts>;
  onChange?: (state: ConsentMap, record: ConsentRecord) => void;
  /**
   * When true, render and persist immediately on init().
   * When false, init() returns the controller but does not touch the DOM
   * until show() is called. Default: true.
   */
  autoShow?: boolean;
  /**
   * Tell Google's tags (gtag.js, Google Tag Manager) what was granted, in
   * Consent Mode v2. On init the mapped types are pushed as `denied` defaults
   * (granted only for `required` categories), followed by an update when a
   * saved choice exists; every save pushes an update before any event fires.
   * Loading the tags themselves stays yours.
   */
  googleConsentMode?: GoogleConsentModeConfig;
}

export interface ConsentChangedDetail {
  state: ConsentMap;
  record: ConsentRecord;
}

export interface CategoryChangedDetail {
  category: CategoryId;
}

declare global {
  interface DocumentEventMap {
    "cc:consent-changed": CustomEvent<ConsentChangedDetail>;
    "cc:consent-granted": CustomEvent<CategoryChangedDetail>;
    "cc:consent-revoked": CustomEvent<CategoryChangedDetail>;
  }
}
