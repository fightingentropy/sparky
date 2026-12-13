import { describe, expect, it } from "vitest";
import { CHEAT_SHEET_SECTIONS } from "./cheatSheetSections";

describe("Revision notes", () => {
  it("keeps the shared web and iOS notes free of reference tables", () => {
    const ids = new Set(CHEAT_SHEET_SECTIONS.map((note) => note.id));
    expect(ids.size).toBe(CHEAT_SHEET_SECTIONS.length);
    for (const note of CHEAT_SHEET_SECTIONS) {
      expect(note, note.id).not.toHaveProperty("tables");
      expect(note.items.length + (note.legend?.length ?? 0), note.id).toBeGreaterThan(0);
    }
  });

  it.each([
    ["earthing-bonding-sizing", "CPC"],
    ["zs-tables", "Ze"],
    ["correction-factors", "grouping"],
    ["cable-resistance", "milliohms"],
    ["volt-drop", "mV/A/m"],
    ["final-circuit-specs", "ring final circuit"],
    ["rcd-trip-times", "IΔn"]
  ])("preserves bookmarks and study guidance for %s", (id, concept) => {
    const note = CHEAT_SHEET_SECTIONS.find((section) => section.id === "cheat-course-" + id);
    expect(note).toBeDefined();
    expect(note!.items.length).toBeGreaterThanOrEqual(3);
    expect(note!.items.join(" ")).toContain(concept);
  });
});
