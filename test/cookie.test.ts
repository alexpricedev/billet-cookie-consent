import { afterEach, describe, expect, it } from "bun:test";
import {
  deleteCookie,
  parseCookieHeader,
  readCookie,
  writeCookie,
} from "../src/cookie";

afterEach(() => {
  document.cookie = "x=; Max-Age=0; Path=/";
});

describe("parseCookieHeader", () => {
  it("returns empty object for null/empty input", () => {
    expect(parseCookieHeader(null)).toEqual({});
    expect(parseCookieHeader("")).toEqual({});
    expect(parseCookieHeader(undefined)).toEqual({});
  });

  it("parses single cookie", () => {
    expect(parseCookieHeader("a=1")).toEqual({ a: "1" });
  });

  it("parses multiple cookies and trims whitespace", () => {
    expect(parseCookieHeader("a=1; b=2;c=3")).toEqual({ a: "1", b: "2", c: "3" });
  });

  it("URL-decodes values", () => {
    expect(parseCookieHeader("x=%7B%22a%22%3A1%7D")).toEqual({ x: '{"a":1}' });
  });

  it("skips malformed pairs without an equals sign", () => {
    expect(parseCookieHeader("a=1; nope; b=2")).toEqual({ a: "1", b: "2" });
  });

  it("falls back to raw value when decoding fails", () => {
    expect(parseCookieHeader("x=%E0%A4%A")).toEqual({ x: "%E0%A4%A" });
  });
});

describe("writeCookie / readCookie", () => {
  it("writes and reads a value round-trip", () => {
    writeCookie({ name: "test", value: "hello world" });
    expect(readCookie("test")).toBe("hello world");
  });

  it("URL-encodes complex values", () => {
    const value = JSON.stringify({ a: 1, b: "two" });
    writeCookie({ name: "json", value });
    expect(readCookie("json")).toBe(value);
  });

  it("returns null when cookie is absent", () => {
    expect(readCookie("missing")).toBeNull();
  });

  it("composes Max-Age, SameSite, Secure flags", () => {
    const serialized = writeCookie({
      name: "flags",
      value: "1",
      maxAgeDays: 365,
      sameSite: "Strict",
      secure: true,
    });
    expect(serialized).toContain("Max-Age=31536000");
    expect(serialized).toContain("SameSite=Strict");
    expect(serialized).toContain("Secure");
  });

  it("includes Domain when given", () => {
    const serialized = writeCookie({
      name: "dom",
      value: "1",
      domain: "example.test",
    });
    expect(serialized).toContain("Domain=example.test");
  });

  it("defaults Path to / and SameSite to Lax", () => {
    const serialized = writeCookie({ name: "defaults", value: "1" });
    expect(serialized).toContain("Path=/");
    expect(serialized).toContain("SameSite=Lax");
  });
});

describe("deleteCookie", () => {
  it("clears a cookie by setting Max-Age=0", () => {
    writeCookie({ name: "kill", value: "yes" });
    expect(readCookie("kill")).toBe("yes");
    deleteCookie("kill");
    expect(readCookie("kill")).toBeNull();
  });
});
