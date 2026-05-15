import { parseCookieHeader } from "./cookie";
import type { ConsentMap, ConsentRecord } from "./types";
import { SCHEMA_VERSION } from "./consent";

export interface ParseConsentOptions {
  cookieName?: string;
}

export interface ParsedConsent {
  state: ConsentMap;
  record: ConsentRecord;
}

/**
 * Parse a consent cookie out of an HTTP Cookie header (or pre-parsed jar).
 * Returns null if the cookie is absent, malformed, or written by a different
 * schema version. Pure function — safe in any runtime.
 */
export function parseConsent(
  source: string | null | undefined | Record<string, string>,
  opts: ParseConsentOptions = {},
): ParsedConsent | null {
  const name = opts.cookieName ?? "cc_consent";
  const raw =
    typeof source === "string" || source == null
      ? parseCookieHeader(source)[name]
      : source[name];
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const obj = parsed as Partial<ConsentRecord>;
  if (obj.v !== SCHEMA_VERSION) return null;
  if (typeof obj.ts !== "number") return null;
  if (!obj.cats || typeof obj.cats !== "object") return null;
  const cats: ConsentMap = {};
  for (const [k, v] of Object.entries(obj.cats)) cats[k] = v === true;
  const record: ConsentRecord = { v: SCHEMA_VERSION, ts: obj.ts, cats };
  return { state: { ...cats }, record };
}

/**
 * Convenience: return true if the named category is granted in the cookie.
 */
export function hasConsent(
  source: string | null | undefined | Record<string, string>,
  category: string,
  opts?: ParseConsentOptions,
): boolean {
  const parsed = parseConsent(source, opts);
  return parsed?.state[category] === true;
}
