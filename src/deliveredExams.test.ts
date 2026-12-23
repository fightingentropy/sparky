import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { deliverExams } from "./deliveredExams";
import { applyExamContentSource } from "./examContentSource";
import { applyExamExplanationEnhancements } from "./examExplanationEnhancements";
import { buildOptionFeedback as buildAppFeedback } from "./examOptionFeedback";
import { buildOptionFeedback as buildBankFeedback } from "./examOptionExplanations";
import { EXAM_REGISTRY } from "./examRegistry";
import { applyExamSolutionTables } from "./examSolutionTables";
import { getSectionQuestionsForVariant, getVariantCount } from "./examUtils";
import type { Exam } from "./exams/types";
import { buildFundamentalInspectionExam } from "./fundamentalInspectionExam";
import { buildInitialVerificationExam } from "./initialVerificationExam";

const dataDir = resolve(import.meta.dirname, "exam-data");
const sourceExams = readdirSync(dataDir)
  .filter((name) => name.endsWith(".json"))
  .map((name) => JSON.parse(readFileSync(resolve(dataDir, name), "utf8")) as Exam);
const enhanced = new Map(
  sourceExams.map((exam) => [
    exam.id,
    applyExamContentSource(applyExamSolutionTables(applyExamExplanationEnhancements(exam)))
  ])
);
// What the app receives: the built exam after a trip through its JSON file.
const delivered = new Map(
  (JSON.parse(JSON.stringify(deliverExams(sourceExams))) as Exam[]).map((exam) => [exam.id, exam])
);

function examFromBank(id: string): Exam {
  const initialVerification = enhanced.get("initial-verification")!;
  if (id === "initial-verification") {
    return applyExamContentSource(buildInitialVerificationExam(initialVerification));
  }
  if (id === "fundamental-inspection-testing") {
    return applyExamContentSource(buildFundamentalInspectionExam(initialVerification));
  }
  return enhanced.get(id)!;
}

describe("exams finished at build time", () => {
  it("covers every exam in the registry", () => {
    expect([...delivered.keys()].sort()).toEqual(EXAM_REGISTRY.map((exam) => exam.id).sort());
  });

  it.each(EXAM_REGISTRY.map((exam) => exam.id))("serves the same %s tests and feedback as the bank", (id) => {
    const expected = examFromBank(id);
    const actual = delivered.get(id)!;
    const { sections: _expectedSections, ...expectedDetails } = expected;
    const { sections: _actualSections, ...actualDetails } = actual;
    expect(actualDetails).toEqual(expectedDetails);
    expect(getVariantCount(actual)).toBe(getVariantCount(expected));

    let reviewed = 0;
    for (let index = 0; index < getVariantCount(expected); index += 1) {
      const expectedGroups = getSectionQuestionsForVariant(expected, index);
      const actualGroups = getSectionQuestionsForVariant(actual, index);
      expect(actualGroups.map(({ section }) => [section.id, section.title])).toEqual(
        expectedGroups.map(({ section }) => [section.id, section.title])
      );
      for (const [group, { questions }] of expectedGroups.entries()) {
        const withoutRationales = actualGroups[group].questions.map(
          ({ optionRationales: _optionRationales, ...question }) => question
        );
        expect(withoutRationales).toEqual(questions);
        const feedback = actualGroups[group].questions.map((question) => buildAppFeedback(question));
        expect(feedback).toEqual(questions.map((question) => buildBankFeedback(question)));
        reviewed += feedback.flatMap((entry) => Object.values(entry)).filter(({ kind }) => kind === "reviewed").length;
      }
    }
    expect(reviewed).toBeGreaterThan(0);
  });
});
