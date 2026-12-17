import type { CategoryId, ConsentMap } from "./types";

/** The consent types Google's tags read (Consent Mode v2). */
export type GoogleConsentType =
  | "ad_storage"
  | "ad_user_data"
  | "ad_personalization"
  | "analytics_storage"
  | "functionality_storage"
  | "personalization_storage"
  | "security_storage";

export type GoogleConsentValue = "granted" | "denied";

export interface GoogleConsentModeConfig {
  /**
   * Which of your categories grants each Google consent type. A type left
   * out is never sent, so Google keeps its own default for it.
   */
  types: Partial<Record<GoogleConsentType, CategoryId>>;
  /** Milliseconds Google's tags wait for an update before using the defaults. */
  waitForUpdate?: number;
  /** The global array Google's tags read. Default: `dataLayer`. */
  dataLayerName?: string;
}

/** Each mapped consent type, granted when its category is. */
export function googleConsentSignals(
  types: GoogleConsentModeConfig["types"],
  state: ConsentMap,
): Partial<Record<GoogleConsentType, GoogleConsentValue>> {
  const out: Partial<Record<GoogleConsentType, GoogleConsentValue>> = {};
  for (const [type, category] of Object.entries(types)) {
    if (!category) continue;
    out[type as GoogleConsentType] = state[category] === true ? "granted" : "denied";
  }
  return out;
}

/**
 * A `gtag()` that pushes onto the named data layer. gtag.js reads an
 * Arguments object off the layer, not an array, so this is a function
 * expression pushing its own `arguments`; an arrow function's rest array
 * would be silently ignored.
 */
export function gtagFor(dataLayerName: string): (...args: unknown[]) => void {
  return function gtag() {
    if (typeof window === "undefined") return;
    const scope = window as unknown as Record<string, unknown[] | undefined>;
    const layer = (scope[dataLayerName] ??= []);
    layer.push(arguments);
  };
}
