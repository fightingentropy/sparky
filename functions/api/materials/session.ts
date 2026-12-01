import { getUserFromRequest, json, type Env } from "../_lib/auth";
import { clearedLibrarySessionCookie, isAdminEmail, librarySessionCookie } from "../_lib/materials";

// Starts a reading session for the admin's private library: swaps the app's
// bearer token for the HttpOnly cookie a book tab needs (see _lib/materials.ts).
// The bearer token is the proof here; it lives in the app's storage, not in a
// cookie, so another site cannot make this request on the admin's behalf.
export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const user = await getUserFromRequest(request, env);
  if (!user) return json({ error: "Unauthorized" }, 401);
  // Same answer as an unknown route, so the library is not advertised.
  if (!isAdminEmail(user.email)) return json({ error: "Not found" }, 404);

  return new Response(JSON.stringify({ ok: true }), {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "Set-Cookie": await librarySessionCookie(request, env, user),
    },
  });
};

// Ends the reading session (sign-out).
export const onRequestDelete: PagesFunction<Env> = async ({ request }) =>
  new Response(JSON.stringify({ ok: true }), {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "Set-Cookie": clearedLibrarySessionCookie(request),
    },
  });
