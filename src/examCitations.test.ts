import { describe, expect, it } from "vitest";
import eighteenthEditionExam from "./exam-data/18th-edition.json";
import { questionCitations } from "./examCitations";
import { applyExamContentSource } from "./examContentSource";
import type { Exam } from "./exams/types";

const rawExam = eighteenthEditionExam as unknown as Exam;

function allQuestions(exam: Exam) {
  return exam.sections.flatMap((section) =>
    section.variants.flatMap((variant) => variant.questions)
  );
}

describe("exam citations", () => {
  it("records locators without building a table of keyed answers", () => {
    const delivered = applyExamContentSource(rawExam);
    const referenced = allQuestions(delivered).filter((question) =>
      question.sourceIds?.some((id) => id.startsWith("focused-"))
    );
    expect(referenced).toHaveLength(73);
    for (const question of referenced) {
      expect(question).not.toHaveProperty("solutionTables");
    }
  });

  it("retains a source reference without reading the selected answer into it", () => {
    const question = allQuestions(rawExam).find((entry) =>
      entry.prompt.includes("maximum Zs value for TN-S, 400V AC")
    )!;
    const citations = questionCitations(rawExam, question);
    expect(citations).toEqual([expect.objectContaining({
      publication: "BS 7671",
      locator: "Table 41.4",
      status: "source-citation",
      url: expect.stringContaining("ensure-you-are-up-to-date")
    })]);
    expect(JSON.stringify(citations)).not.toContain(question.options[question.answer]);
  });
});
