import type { ExamChoice, ExamQuestion } from "./exams/types";

export type ExamOptionFeedbackKind =
  "correct" | "reviewed" | "derived" | "fallback";

export type ExamOptionFeedback = {
  text: string;
  kind: ExamOptionFeedbackKind;
};

export type ExamOptionFeedbackMap = Record<ExamChoice, ExamOptionFeedback>;

export const CHOICES: readonly ExamChoice[] = ["A", "B", "C", "D"];
const ALL_CHOICES_PATTERN =
  /\b(?:all(?:\s+of)?\s+(?:the\s+)?(?:(?:answers|options|statements|choices|measures)\s+)?(?:above|these|listed|shown)|all\s+(?:three|four)|all\s+of\s+them)\b/i;
const NO_CHOICES_PATTERN =
  /\b(?:none(?:\s+of)?\s+(?:the\s+)?(?:(?:answers|options|statements|choices|measures)\s+)?(?:above|these|listed|shown)|none\s+of\s+them)\b/i;
const MINIMUM_QUESTION_PATTERN =
  /\b(?:minimum|smallest|lowest|at\s+least|not\s+less\s+than)\b/i;
const MAXIMUM_QUESTION_PATTERN =
  /\b(?:maximum|largest|highest|at\s+most|not\s+(?:more|greater)\s+than|not\s+exceed(?:s|ed|ing)?)\b/i;

type ComparableNumber = {
  value: number;
  unit: string;
};

function fullRationale(explanation: string): string {
  const source = explanation.replace(/\s+/g, " ").trim();
  return source || "This is the recorded correct answer for this question.";
}

function normalizeUnit(unit: string): string {
  return unit
    .normalize("NFKC")
    .replace(/Ω/g, "Ω")
    .toLowerCase()
    .replace(/\bmilli\s*amperes?\b/g, "ma")
    .replace(/\bohms?\b/g, "ω")
    .replace(/\bvolts?\b/g, "v")
    .replace(/\bamperes?\b|\bamps?\b/g, "a")
    .replace(/\bmilliseconds?\b|\bmsecs?\b/g, "ms")
    .replace(/\bseconds?\b|\bsecs?\b/g, "s")
    .replace(/\bminutes?\b|\bmins?\b/g, "min")
    .replace(/\s+/g, "")
    .replace(/[.,;:]$/g, "");
}

function comparableNumber(option: string): ComparableNumber | null {
  const normalized = option.normalize("NFKC").replace(/,/g, "").trim();
  const match = normalized.match(/^(-?(?:\d+(?:\.\d+)?|\.\d+))\s*(.*?)$/);
  if (!match) return null;

  const value = Number(match[1]);
  const unit = normalizeUnit(match[2]);
  if (!Number.isFinite(value) || /\d/.test(unit)) return null;
  return { value, unit };
}

function withRationale(prefix: string, rationale: string): string {
  return `${prefix.trim()} ${rationale.trim()}`.trim();
}

function numericOptionExplanation(
  question: ExamQuestion,
  choice: ExamChoice,
  rationale: string,
): string | undefined {
  const keyedText = question.options[question.answer].trim();
  const candidateNumber = comparableNumber(question.options[choice]);
  const keyedNumber = comparableNumber(keyedText);

  if (
    !candidateNumber ||
    !keyedNumber ||
    candidateNumber.unit !== keyedNumber.unit ||
    candidateNumber.value === keyedNumber.value
  ) {
    return undefined;
  }

  if (MINIMUM_QUESTION_PATTERN.test(question.prompt)) {
    const prefix =
      candidateNumber.value < keyedNumber.value
        ? `${question.options[choice]} is below the required minimum of ${keyedText}.`
        : `${question.options[choice]} is above the required minimum of ${keyedText}, so it is not the minimum value asked for.`;
    return withRationale(prefix, rationale);
  }

  if (MAXIMUM_QUESTION_PATTERN.test(question.prompt)) {
    const prefix =
      candidateNumber.value > keyedNumber.value
        ? `${question.options[choice]} exceeds the permitted maximum of ${keyedText}.`
        : `${question.options[choice]} is below the permitted maximum of ${keyedText}, so it is not the maximum value asked for.`;
    return withRationale(prefix, rationale);
  }

  return undefined;
}

function structuralOptionExplanation(
  question: ExamQuestion,
  choice: ExamChoice,
  rationale: string,
): string | undefined {
  const keyedText = question.options[question.answer].trim();
  const candidateText = question.options[choice].trim();

  if (
    ALL_CHOICES_PATTERN.test(keyedText) &&
    !ALL_CHOICES_PATTERN.test(candidateText)
  ) {
    return withRationale(
      `“${candidateText}” is incomplete on its own because every listed item is required.`,
      rationale,
    );
  }

  if (
    NO_CHOICES_PATTERN.test(keyedText) &&
    !NO_CHOICES_PATTERN.test(candidateText)
  ) {
    return withRationale(
      `“${candidateText}” is not valid here because none of the listed conditions applies.`,
      rationale,
    );
  }

  return undefined;
}

/**
 * Keeps the source of each explanation explicit so an answer-key rationale is
 * never presented to the learner as though it explains a particular wrong
 * option. Exams reach the web app with their reviewed rationales attached, so
 * this module must not import the rationale sets: they are over a megabyte.
 */
export function buildOptionFeedback(
  question: ExamQuestion,
  reviewedRationales: Partial<Record<ExamChoice, string>> = question.optionRationales ?? {},
): ExamOptionFeedbackMap {
  const rationale = fullRationale(question.explanation);
  const result = {} as ExamOptionFeedbackMap;

  for (const choice of CHOICES) {
    if (choice === question.answer) {
      result[choice] = { text: rationale, kind: "correct" };
      continue;
    }

    const reviewed = reviewedRationales[choice];
    if (reviewed) {
      result[choice] = { text: reviewed, kind: "reviewed" };
      continue;
    }

    const derived =
      numericOptionExplanation(question, choice, rationale) ??
      structuralOptionExplanation(question, choice, rationale);
    if (derived) {
      result[choice] = { text: derived, kind: "derived" };
      continue;
    }

    result[choice] = { text: rationale, kind: "fallback" };
  }

  return result;
}
