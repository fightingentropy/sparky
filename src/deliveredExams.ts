import { applyExamContentSource } from "./examContentSource";
import { applyExamExplanationEnhancements } from "./examExplanationEnhancements";
import { reviewedOptionRationales } from "./examOptionExplanations";
import { applyExamSolutionTables } from "./examSolutionTables";
import { selectHardestQuestions, wordQuestionForDelivery } from "./examUtils";
import type { Exam } from "./exams/types";
import { buildFundamentalInspectionExam } from "./fundamentalInspectionExam";
import { buildInitialVerificationExam } from "./initialVerificationExam";

/*
 * Runs at build time only (scripts/exam-assets.ts). Corrections, focused papers,
 * sources and reviewed rationales are applied to the question bank once here, so
 * a phone downloads one ready-made file per exam instead of the corrections for
 * all of them. Nothing the app loads at runtime may import this module.
 */

function withServedQuestions(exam: Exam): Exam {
  return {
    ...exam,
    sections: exam.sections.map((section) => ({
      ...section,
      variants: section.variants.map((variant) => ({
        ...variant,
        questions: selectHardestQuestions(exam.id, section.id, variant.questions).map((question) => ({
          ...question,
          // Rationales are matched on the wording learners see, but stored under
          // the bank's option letters, which the app shuffles at delivery.
          optionRationales: reviewedOptionRationales(
            wordQuestionForDelivery(exam.id, section.id, question)
          )
        }))
      }))
    }))
  };
}

/** Every exam the app can open, built from the parsed files in src/exam-data. */
export function deliverExams(sourceExams: readonly Exam[]): Exam[] {
  return sourceExams
    .map((exam) => applyExamContentSource(applyExamSolutionTables(applyExamExplanationEnhancements(exam))))
    .flatMap((exam) =>
      exam.id === "initial-verification"
        ? [
            applyExamContentSource(buildInitialVerificationExam(exam)),
            applyExamContentSource(buildFundamentalInspectionExam(exam))
          ]
        : [exam]
    )
    .map(withServedQuestions);
}
