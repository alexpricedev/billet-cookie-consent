import type { SameSite } from "./types";

export interface WriteCookieOptions {
  name: string;
  value: string;
  maxAgeDays?: number;
  domain?: string;
  path?: string;
  sameSite?: SameSite;
  secure?: boolean;
}

export function writeCookie(opts: WriteCookieOptions): string {
  const parts: string[] = [`${opts.name}=${encodeURIComponent(opts.value)}`];
  parts.push(`Path=${opts.path ?? "/"}`);
  if (opts.maxAgeDays !== undefined) {
    parts.push(`Max-Age=${Math.floor(opts.maxAgeDays * 86400)}`);
  }
  if (opts.domain) parts.push(`Domain=${opts.domain}`);
  parts.push(`SameSite=${opts.sameSite ?? "Lax"}`);
  if (opts.secure) parts.push("Secure");
  const serialized = parts.join("; ");
  if (typeof document !== "undefined") {
    document.cookie = serialized;
  }
  return serialized;
}

export function readCookie(name: string, source?: string): string | null {
  const raw = source ?? (typeof document !== "undefined" ? document.cookie : "");
  if (!raw) return null;
  const prefix = `${name}=`;
  for (const part of raw.split(";")) {
    const trimmed = part.trimStart();
    if (trimmed.startsWith(prefix)) {
      const value = trimmed.slice(prefix.length);
      if (value === "") return null;
      try {
        return decodeURIComponent(value);
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function deleteCookie(name: string, path?: string, domain?: string): void {
  if (typeof document === "undefined") return;
  const parts = [`${name}=`, `Path=${path ?? "/"}`, "Max-Age=0"];
  if (domain) parts.push(`Domain=${domain}`);
  document.cookie = parts.join("; ");
}

export function parseCookieHeader(header: string | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const k = trimmed.slice(0, eq);
    const v = trimmed.slice(eq + 1);
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}
