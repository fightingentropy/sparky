import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isAdminUser } from "./userAccess";

function adminEmailsIn(file: string): string[] {
  const source = readFileSync(new URL(file, import.meta.url), "utf8");
  const listed = /ADMIN_EMAILS = new Set\(\[([^\]]*)\]\)/.exec(source)?.[1] ?? "";
  return [...listed.matchAll(/"([^"]+)"/g)].map((match) => match[1]).sort();
}

describe("admin access", () => {
  it("recognises the configured admin email without depending on casing or whitespace", () => {
    expect(isAdminUser({ email: "erlin.hx@gmail.com" })).toBe(true);
    expect(isAdminUser({ email: "  ERLIN.HX@GMAIL.COM  " })).toBe(true);
  });

  it("does not treat other or signed-out users as admins", () => {
    expect(isAdminUser({ email: "student@example.com" })).toBe(false);
    expect(isAdminUser(null)).toBe(false);
    expect(isAdminUser(undefined)).toBe(false);
  });

  it("matches the admin list the API uses for the private library", () => {
    const web = adminEmailsIn("./userAccess.ts");
    expect(web.length).toBeGreaterThan(0);
    expect(adminEmailsIn("../functions/api/_lib/materials.ts")).toEqual(web);
  });
});
