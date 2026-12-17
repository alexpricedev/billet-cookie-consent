import type {
  Category,
  CategoryId,
  ConsentMap,
  ConsentRecord,
  CookieConsentConfig,
} from "./types";
import { deleteCookie, readCookie, writeCookie } from "./cookie";

export const SCHEMA_VERSION = 1 as const;

export interface NormalizedConfig {
  categories: Category[];
  cookieName: string;
  cookieDomain: string | undefined;
  cookieMaxAgeDays: number;
  cookieSameSite: NonNullable<CookieConsentConfig["cookieSameSite"]>;
  cookieSecure: boolean;
  cookiePath: string;
}

export function normalizeConfig(config: CookieConsentConfig): NormalizedConfig {
  if (!config.categories || config.categories.length === 0) {
    throw new Error("CookieConsent: `categories` must contain at least one entry");
  }
  const ids = new Set<string>();
  for (const c of config.categories) {
    if (!c.id) throw new Error("CookieConsent: every category needs an `id`");
    if (ids.has(c.id)) throw new Error(`CookieConsent: duplicate category id "${c.id}"`);
    ids.add(c.id);
  }
  for (const [type, id] of Object.entries(config.googleConsentMode?.types ?? {})) {
    if (id && !ids.has(id)) {
      throw new Error(
        `CookieConsent: googleConsentMode maps "${type}" to unknown category "${id}"`,
      );
    }
  }
  const secureDefault =
    typeof location !== "undefined" ? location.protocol === "https:" : false;
  return {
    categories: config.categories,
    cookieName: config.cookieName ?? "cc_consent",
    cookieDomain: config.cookieDomain,
    cookieMaxAgeDays: config.cookieMaxAgeDays ?? 365,
    cookieSameSite: config.cookieSameSite ?? "Lax",
    cookieSecure: config.cookieSecure ?? secureDefault,
    cookiePath: config.cookiePath ?? "/",
  };
}

export function defaultState(categories: Category[]): ConsentMap {
  const out: ConsentMap = {};
  for (const c of categories) out[c.id] = c.required === true || c.default === true;
  return out;
}

export function allAccepted(categories: Category[]): ConsentMap {
  const out: ConsentMap = {};
  for (const c of categories) out[c.id] = true;
  return out;
}

export function allRejected(categories: Category[]): ConsentMap {
  // Reject everything that isn't `required`. Deliberately ignores `default`
  // (a pre-ticked category must still be rejectable), so this must NOT
  // delegate to defaultState().
  const out: ConsentMap = {};
  for (const c of categories) out[c.id] = c.required === true;
  return out;
}

export function readStoredRecord(
  cookieName: string,
  raw?: string,
): ConsentRecord | null {
  const value = readCookie(cookieName, raw);
  if (!value) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== "object") return null;
    const obj = parsed as Partial<ConsentRecord>;
    if (obj.v !== SCHEMA_VERSION) return null;
    if (typeof obj.ts !== "number") return null;
    if (!obj.cats || typeof obj.cats !== "object") return null;
    const cats: ConsentMap = {};
    for (const [k, v] of Object.entries(obj.cats)) {
      cats[k] = v === true;
    }
    return { v: SCHEMA_VERSION, ts: obj.ts, cats };
  } catch {
    return null;
  }
}

export function isStale(record: ConsentRecord, categories: Category[]): boolean {
  const ids = new Set(categories.map((c) => c.id));
  const stored = new Set(Object.keys(record.cats));
  if (ids.size !== stored.size) return true;
  for (const id of ids) if (!stored.has(id)) return true;
  return false;
}

export function persistRecord(
  cfg: NormalizedConfig,
  cats: ConsentMap,
): ConsentRecord {
  // Force required categories on regardless of input.
  const merged: ConsentMap = { ...cats };
  for (const c of cfg.categories) if (c.required) merged[c.id] = true;
  const record: ConsentRecord = {
    v: SCHEMA_VERSION,
    ts: Date.now(),
    cats: merged,
  };
  writeCookie({
    name: cfg.cookieName,
    value: JSON.stringify(record),
    maxAgeDays: cfg.cookieMaxAgeDays,
    domain: cfg.cookieDomain,
    path: cfg.cookiePath,
    sameSite: cfg.cookieSameSite,
    secure: cfg.cookieSecure,
  });
  return record;
}

export function clearStoredRecord(cfg: NormalizedConfig): void {
  deleteCookie(cfg.cookieName, cfg.cookiePath, cfg.cookieDomain);
}

export function diff(prev: ConsentMap, next: ConsentMap): {
  granted: CategoryId[];
  revoked: CategoryId[];
} {
  const granted: CategoryId[] = [];
  const revoked: CategoryId[] = [];
  const keys = new Set([...Object.keys(prev), ...Object.keys(next)]);
  for (const k of keys) {
    const p = prev[k] === true;
    const n = next[k] === true;
    if (!p && n) granted.push(k);
    else if (p && !n) revoked.push(k);
  }
  return { granted, revoked };
}
