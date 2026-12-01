import { type Env } from "../_lib/auth";
import { findStoredMaterial, getLibraryReader } from "../_lib/materials";

function notice(status: number, title: string, message: string): Response {
  const body = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title><body style="margin:0;display:grid;place-items:center;min-height:100vh;background:#100e0c;color:#f0eeeb;font:16px/1.5 system-ui,sans-serif"><main style="max-width:26rem;padding:24px;text-align:center"><h1 style="font-size:1.3rem;margin:0 0 .5rem">${title}</h1><p style="margin:0;color:#9b9893">${message}</p></main></body></html>`;
  return new Response(body, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
    },
  });
}

// Serves one private library file to the admin, straight from the LIBRARY bucket.
export const onRequestGet: PagesFunction<Env> = async ({ request, env, params }) => {
  const reader = await getLibraryReader(request, env);
  // Everyone who is not the signed-in admin gets the same answer, whether or
  // not the material exists.
  if (!reader) {
    return notice(404, "Open this from Sparky", "This page is only available from inside Sparky. Open it from the Learn tab and try again.");
  }

  const material = findStoredMaterial(typeof params.id === "string" ? params.id : "");
  if (!material) return notice(404, "Not found", "There is nothing in the library at this address.");
  if (!env.LIBRARY) return notice(503, "Library unavailable", "The library storage is not connected.");

  const object = await env.LIBRARY.get(material.objectKey);
  if (!object) return notice(404, "Not uploaded yet", "This book has not been added to the library storage.");

  return new Response(object.body, {
    headers: {
      "Content-Type": material.contentType,
      "Content-Length": String(object.size),
      "Content-Disposition": "inline",
      // The file is private to one account: never stored by shared caches.
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      // The book is a self-contained HTML file with its own scripts. The
      // sandbox gives it an opaque origin, so it can run them but can never
      // read Sparky's storage or call its API as the signed-in user.
      "Content-Security-Policy":
        "sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox allow-modals; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    },
  });
};
