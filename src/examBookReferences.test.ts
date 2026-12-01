import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  bookReferenceLabel,
  bookReferenceUrl,
  findBookReference,
  parseBookReference,
  questionReferenceKey,
  type BookReferenceFile
} from "./examBookReferences";
import type { ExamQuestion } from "./exams/types";

const question: Pick<ExamQuestion, "prompt" | "options"> = {
  prompt: "What is the minimum insulation resistance for a 230 V circuit?",
  options: { A: "0.5 MΩ", B: "1 MΩ", C: "2 MΩ", D: "0.25 MΩ" }
};

describe("question fingerprints", () => {
  it("ignore the order of the options, spacing and letter case", () => {
    const shuffled = {
      prompt: "  what is the minimum  insulation resistance for a 230 V circuit? ",
      options: { A: "2 MΩ", B: "0.25 MΩ", C: "0.5 MΩ", D: "1 MΩ" }
    };
    expect(questionReferenceKey(shuffled)).toBe(questionReferenceKey(question));
    expect(questionReferenceKey(question)).toMatch(/^[0-9a-f]{16}$/);
  });

  it("change when the wording or an option changes", () => {
    const base = questionReferenceKey(question);
    expect(questionReferenceKey({ ...question, prompt: `${question.prompt} (SELV)` })).not.toBe(base);
    expect(questionReferenceKey({ ...question, options: { ...question.options, D: "0.3 MΩ" } })).not.toBe(base);
  });
});

describe("stored book references", () => {
  it("read a page with or without its section", () => {
    expect(parseBookReference("68|2.6.7")).toEqual({ page: "68", section: "2.6.7" });
    expect(parseBookReference("11")).toEqual({ page: "11", section: null });
    expect(parseBookReference("172|A1")).toEqual({ page: "172", section: "A1" });
  });

  it("treat anything malformed, and an explicit null, as no reference", () => {
    for (const value of [null, undefined, "", "page-68", "68|", "68|2.6.7|x", "68|<b>", "6800", 68]) {
      expect(parseBookReference(value)).toBeNull();
    }
  });

  it("look a question up by its fingerprint", () => {
    const file = { references: { [questionReferenceKey(question)]: "68|2.6.7", other: null } };
    expect(findBookReference(file, question)).toEqual({ page: "68", section: "2.6.7" });
    expect(findBookReference(file, { ...question, prompt: "Something else?" })).toBeNull();
  });

  it("link to the page anchor of the material's own reading page only", () => {
    const reference = { page: "68", section: "2.6.7" };
    expect(bookReferenceUrl("/api/materials/guidance-note-3", reference)).toBe("/api/materials/guidance-note-3#page-68");
    expect(bookReferenceUrl("https://elsewhere.example/book", reference)).toBeNull();
    expect(bookReferenceUrl("/api/materials/../auth/me", reference)).toBeNull();
    expect(bookReferenceUrl("javascript:alert(1)", reference)).toBeNull();
  });

  it("describe where the link goes", () => {
    expect(bookReferenceLabel("Guidance Note 3", { page: "68", section: "2.6.7" })).toBe(
      "Guidance Note 3, section 2.6.7, page 68"
    );
    expect(bookReferenceLabel("Guidance Note 3", { page: "11", section: null })).toBe("Guidance Note 3, page 11");
  });
});

// The delivered exams, exactly as the native app ships them (and as the web app
// serves them): `bun run check:content` keeps this export in step with the sources.
type DeliveredExam = { id: string; tests: { sections: { questions: (ExamQuestion & { id: string })[] }[] }[] };

function deliveredQuestions(): (ExamQuestion & { id: string })[] {
  const directory = new URL("../ios/Sparky/Resources/Content/exams/", import.meta.url);
  return readdirSync(directory)
    .filter((name) => name.endsWith(".json"))
    .flatMap((name) => {
      const exam = JSON.parse(readFileSync(new URL(name, directory), "utf8")) as DeliveredExam;
      return exam.tests.flatMap((test) => test.sections.flatMap((section) => section.questions));
    });
}

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8")) as T;
}

describe("Guidance Note 3 references", () => {
  const file = readJson<BookReferenceFile>("./exam-book-references/guidance-note-3.json");
  const questions = deliveredQuestions();
  const keys = new Set(questions.map((entry) => questionReferenceKey(entry)));
  // Printed pages of the book that carry text: not the contents, the index or a blank page.
  const BLANK_PAGES = new Set([10, 20, 136, 148, 170, 180, 186, 190]);

  it("belong to the library material they are named after", () => {
    expect(file.materialId).toBe("guidance-note-3");
    expect(file.shortTitle).toBe("Guidance Note 3");
  });

  it("cover every delivered question in every exam: a page, or a recorded 'not in the book'", () => {
    expect(questions.length).toBeGreaterThan(4000);
    const unreviewed = [...keys].filter((key) => !(key in file.references));
    expect(unreviewed).toEqual([]);
  });

  it("carry no entries for questions that no longer exist", () => {
    expect(Object.keys(file.references).filter((key) => !keys.has(key))).toEqual([]);
  });

  it("only point at real content pages", () => {
    for (const [key, value] of Object.entries(file.references)) {
      if (value === null) continue;
      const reference = parseBookReference(value);
      expect(reference, `${key}: ${value}`).not.toBeNull();
      const page = Number(reference?.page);
      expect(page >= 6 && page <= 189 && !BLANK_PAGES.has(page), `${key}: page ${value}`).toBe(true);
    }
  });

  it("reach the native app keyed by delivered question id", () => {
    const exported = readJson<BookReferenceFile[]>("../ios/Sparky/Resources/Content/book-references.json");
    const book = exported.find((entry) => entry.materialId === "guidance-note-3");
    const expected: Record<string, string> = {};
    for (const entry of questions) {
      const value = file.references[questionReferenceKey(entry)];
      if (typeof value === "string") expected[entry.id] = value;
    }
    expect(book?.references).toEqual(expected);
  });
});
