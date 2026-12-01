import { getUserFromRequest, type Env, type SessionUser } from "./auth";
import { createJWT, verifyJWT } from "./crypto";

/*
 * The admin's private study library (Learn > Materials, and the "read about
 * this" link on exam questions). The files live in the private LIBRARY R2
 * bucket, never in the repository, the site's static assets or the app bundle,
 * and are served only by functions/api/materials/[id].ts to the admin account.
 * Every other account gets an empty list and never sees the shelf.
 */

// Lower-case. Mirrors ADMIN_EMAILS in src/userAccess.ts (userAccess.test.ts
// checks the two stay in step).
const ADMIN_EMAILS = new Set(["erlin.hx@gmail.com"]);

export function isAdminEmail(email: string): boolean {
  return ADMIN_EMAILS.has(email.trim().toLowerCase());
}

export type LibraryMaterial = {
  id: string;
  kind: "book";
  /** Shelf heading the material sits under, e.g. "Books". */
  group: string;
  title: string;
  /** Series line above the title on the cover, e.g. "Guidance Note 3". */
  series: string | null;
  publisher: string | null;
  edition: string | null;
  /** Same-origin path the material is read at, under /api/materials/. */
  url: string;
  /** Colours for the drawn cover: the board and the band across its foot. */
  cover: { background: string; band: string };
};

type StoredMaterial = LibraryMaterial & {
  /** Object key in the LIBRARY bucket. */
  objectKey: string;
  contentType: string;
};

const STORED_MATERIALS: readonly StoredMaterial[] = [
  {
    id: "guidance-note-3",
    kind: "book",
    group: "Books",
    title: "Inspection & Testing",
    series: "Guidance Note 3",
    publisher: "The Institution of Engineering and Technology",
    edition: "BS 7671:2018+A2:2022",
    url: "/api/materials/guidance-note-3",
    cover: { background: "#f4a81d", band: "#b5533c" },
    objectKey: "books/guidance-note-3.html",
    contentType: "text/html; charset=utf-8"
  }
];

export const LIBRARY_MATERIALS: readonly LibraryMaterial[] = STORED_MATERIALS.map(
  ({ objectKey: _objectKey, contentType: _contentType, ...material }) => material
);

export function findStoredMaterial(id: string): StoredMaterial | null {
  return STORED_MATERIALS.find((material) => material.id === id) ?? null;
}

/** The shelf sent with a signed-in user: the whole library for the admin, nothing otherwise. */
export function materialsForEmail(email: string): readonly LibraryMaterial[] {
  return isAdminEmail(email) ? LIBRARY_MATERIALS : [];
}

// ── Reading session ────────────────────────────────────────────────────────
// A book opens in its own tab, and a plain navigation cannot carry the app's
// bearer token. The signed-in admin therefore swaps the token for a short
// HttpOnly cookie scoped to /api/materials. It is a separate kind of token
// (aud "library"), which getUserFromRequest refuses as an account session.

export const LIBRARY_COOKIE = "sparky_library";
export const LIBRARY_AUDIENCE = "library";
const LIBRARY_TTL_SECONDS = 12 * 3600;

function cookieAttributes(request: Request): string {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `; Path=/api/materials; HttpOnly; SameSite=Strict${secure}`;
}

export async function librarySessionCookie(request: Request, env: Env, user: SessionUser): Promise<string> {
  const token = await createJWT(
    { sub: user.id, email: user.email, aud: LIBRARY_AUDIENCE, exp: Math.floor(Date.now() / 1000) + LIBRARY_TTL_SECONDS },
    env.JWT_SECRET
  );
  return `${LIBRARY_COOKIE}=${token}; Max-Age=${LIBRARY_TTL_SECONDS}${cookieAttributes(request)}`;
}

export function clearedLibrarySessionCookie(request: Request): string {
  return `${LIBRARY_COOKIE}=; Max-Age=0${cookieAttributes(request)}`;
}

function readCookie(request: Request, name: string): string | null {
  for (const part of (request.headers.get("Cookie") ?? "").split(";")) {
    const separator = part.indexOf("=");
    if (separator > 0 && part.slice(0, separator).trim() === name) return part.slice(separator + 1).trim();
  }
  return null;
}

/**
 * The admin making this request, or null. Accepts the app's bearer token (the
 * iOS app sends it directly) or the reading-session cookie (a browser tab), and
 * in both cases re-checks that the account still exists and is the admin.
 */
export async function getLibraryReader(request: Request, env: Env): Promise<SessionUser | null> {
  const bearer = await getUserFromRequest(request, env);
  if (bearer) return isAdminEmail(bearer.email) ? bearer : null;

  const token = readCookie(request, LIBRARY_COOKIE);
  if (!token) return null;
  const payload = await verifyJWT(token, env.JWT_SECRET);
  if (!payload || payload.aud !== LIBRARY_AUDIENCE) return null;
  if (typeof payload.sub !== "string" || typeof payload.email !== "string") return null;
  if (!isAdminEmail(payload.email)) return null;
  const account = await env.DB.prepare("SELECT id FROM users WHERE id = ? AND email = ?")
    .bind(payload.sub, payload.email)
    .first();
  return account ? { id: payload.sub, email: payload.email } : null;
}
