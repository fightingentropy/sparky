import { describe, expect, it } from "vitest";
import { onRequestGet as getMe } from "../auth/me";
import { onRequestGet as getMaterial } from "../materials/[id]";
import { onRequestPost as startSession } from "../materials/session";
import type { Env } from "./auth";
import { createJWT } from "./crypto";
import { LIBRARY_COOKIE, LIBRARY_MATERIALS, isAdminEmail } from "./materials";

const ADMIN = { id: "admin-1", email: "erlin.hx@gmail.com" };
const READER = { id: "user-2", email: "reader@example.com" };
const BOOK = "<!doctype html><title>Book</title><section id=\"page-21\">Page 21</section>";

// Minimal stand-ins: a users table holding both accounts and a bucket with one book.
function fakeEnv(options: { withBucket?: boolean; withBook?: boolean } = {}) {
  const { withBucket = true, withBook = true } = options;
  const users = [ADMIN, READER];
  const DB = {
    prepare(sql: string) {
      return {
        bind(...args: unknown[]) {
          return {
            first: async () => {
              const user = users.find((entry) => entry.id === args[0]);
              if (!user) return null;
              if (sql.startsWith("SELECT id FROM users")) return args[1] === user.email ? { id: user.id } : null;
              return { email: user.email, nickname: null, avatar: null };
            },
          };
        },
      };
    },
  };
  const requestedKeys: string[] = [];
  const LIBRARY = {
    get: async (key: string) => {
      requestedKeys.push(key);
      if (!withBook || key !== "books/guidance-note-3.html") return null;
      return { body: BOOK, size: BOOK.length };
    },
  };
  const env = { DB, JWT_SECRET: "test", ...(withBucket ? { LIBRARY } : {}) } as unknown as Env;
  return { env, requestedKeys };
}

function bearer(user: { id: string; email: string }, env: Env) {
  return createJWT({ sub: user.id, email: user.email, exp: Math.floor(Date.now() / 1000) + 60 }, env.JWT_SECRET);
}

type Handler<T> = T extends (context: infer C) => unknown ? C : never;

async function me(env: Env, user: { id: string; email: string }) {
  const request = new Request("https://sparky.test/api/auth/me", { headers: { Authorization: `Bearer ${await bearer(user, env)}` } });
  const res = await getMe({ request, env } as unknown as Handler<typeof getMe>);
  return (await res.json()) as { user: { materials: unknown[] } };
}

async function openSession(env: Env, user: { id: string; email: string }) {
  const headers: Record<string, string> = { Authorization: `Bearer ${await bearer(user, env)}` };
  const request = new Request("https://sparky.test/api/materials/session", { method: "POST", headers });
  return startSession({ request, env } as unknown as Handler<typeof startSession>);
}

function readMaterial(env: Env, id: string, headers: Record<string, string> = {}) {
  const request = new Request(`https://sparky.test/api/materials/${id}`, { headers });
  return getMaterial({ request, env, params: { id } } as unknown as Handler<typeof getMaterial>);
}

function cookieValue(response: Response): string {
  return (response.headers.get("Set-Cookie") ?? "").split(";")[0];
}

describe("private library shelf", () => {
  it("is sent to the admin account only", async () => {
    const { env } = fakeEnv();
    expect((await me(env, ADMIN)).user.materials).toEqual(LIBRARY_MATERIALS);
    expect((await me(env, READER)).user.materials).toEqual([]);
  });

  it("treats the admin email case-insensitively and nobody else as admin", () => {
    expect(isAdminEmail(" Erlin.HX@gmail.com ")).toBe(true);
    expect(isAdminEmail(READER.email)).toBe(false);
    expect(isAdminEmail("")).toBe(false);
  });

  it("lists materials as same-origin reading paths, without storage details", () => {
    for (const material of LIBRARY_MATERIALS) {
      expect(material.url).toBe(`/api/materials/${material.id}`);
      expect(material.cover.background).toMatch(/^#[0-9a-f]{6}$/);
      expect(material.cover.band).toMatch(/^#[0-9a-f]{6}$/);
      expect(material).not.toHaveProperty("objectKey");
    }
    expect(new Set(LIBRARY_MATERIALS.map((material) => material.id)).size).toBe(LIBRARY_MATERIALS.length);
  });
});

describe("reading a library book", () => {
  it("serves the book to the admin's bearer token, sandboxed and uncached", async () => {
    const { env, requestedKeys } = fakeEnv();
    const res = await readMaterial(env, "guidance-note-3", { Authorization: `Bearer ${await bearer(ADMIN, env)}` });

    expect(res.status).toBe(200);
    expect(await res.text()).toBe(BOOK);
    expect(requestedKeys).toEqual(["books/guidance-note-3.html"]);
    expect(res.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    expect(res.headers.get("X-Robots-Tag")).toContain("noindex");
    const csp = res.headers.get("Content-Security-Policy") ?? "";
    expect(csp).toContain("sandbox allow-scripts");
    expect(csp).not.toContain("allow-same-origin");
    expect(csp).toContain("frame-ancestors 'none'");
  });

  it("refuses everyone else without touching storage", async () => {
    const { env, requestedKeys } = fakeEnv();
    const anonymous = await readMaterial(env, "guidance-note-3");
    const otherUser = await readMaterial(env, "guidance-note-3", { Authorization: `Bearer ${await bearer(READER, env)}` });
    const forged = await readMaterial(env, "guidance-note-3", { Cookie: `${LIBRARY_COOKIE}=not-a-token` });

    for (const res of [anonymous, otherUser, forged]) {
      expect(res.status).toBe(404);
      expect(await res.text()).not.toContain("Page 21");
      expect(res.headers.get("Cache-Control")).toBe("no-store");
    }
    expect(requestedKeys).toEqual([]);
  });

  it("opens in a browser tab through the admin's reading-session cookie", async () => {
    const { env } = fakeEnv();
    const session = await openSession(env, ADMIN);
    expect(session.status).toBe(200);
    const setCookie = session.headers.get("Set-Cookie") ?? "";
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("Secure");
    expect(setCookie).toContain("SameSite=Strict");
    expect(setCookie).toContain("Path=/api/materials");

    const res = await readMaterial(env, "guidance-note-3", { Cookie: `theme=dark; ${cookieValue(session)}` });
    expect(res.status).toBe(200);
    expect(await res.text()).toBe(BOOK);
  });

  it("never starts a reading session without the admin's bearer token", async () => {
    const { env } = fakeEnv();
    const otherUser = await openSession(env, READER);
    expect(otherUser.status).toBe(404);
    expect(otherUser.headers.get("Set-Cookie")).toBeNull();

    const request = new Request("https://sparky.test/api/materials/session", { method: "POST" });
    const anonymous = await startSession({ request, env } as unknown as Handler<typeof startSession>);
    expect(anonymous.status).toBe(401);
    expect(anonymous.headers.get("Set-Cookie")).toBeNull();
  });

  it("does not accept the reading cookie as an account session", async () => {
    const { env } = fakeEnv();
    const token = cookieValue(await openSession(env, ADMIN)).slice(`${LIBRARY_COOKIE}=`.length);
    const request = new Request("https://sparky.test/api/auth/me", { headers: { Authorization: `Bearer ${token}` } });
    const res = await getMe({ request, env } as unknown as Handler<typeof getMe>);
    expect(res.status).toBe(401);
  });

  it("explains a missing book or bucket instead of failing", async () => {
    const admin = async (env: Env, id: string) =>
      readMaterial(env, id, { Authorization: `Bearer ${await bearer(ADMIN, env)}` });

    expect((await admin(fakeEnv().env, "no-such-book")).status).toBe(404);
    expect((await admin(fakeEnv({ withBook: false }).env, "guidance-note-3")).status).toBe(404);
    expect((await admin(fakeEnv({ withBucket: false }).env, "guidance-note-3")).status).toBe(503);
  });
});
