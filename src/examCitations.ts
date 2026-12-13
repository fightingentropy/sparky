import type { Exam, ExamQuestion, ExamSolutionTable } from "./exams/types";

const BS_7671_EDITION_CHECKER_URL =
  "https://electrical.theiet.org/bs-7671-18th-edition-wiring-regulations/ensure-you-are-up-to-date-with-bs-7671/";
const IET_GUIDANCE_URL =
  "https://electrical.theiet.org/bs-7671-18th-edition-wiring-regulations/digital-subscriptions-to-bs-7671-and-iet-guidance/whats-new/";

type SourceDetails = Pick<
  ExamSolutionTable["source"],
  "publication" | "edition" | "url" | "licence" | "status"
>;

function extractLocator(question: ExamQuestion): string | null {
  const text = `${question.prompt} ${question.explanation}`;
  const appendixAndTable = text.match(
    /\bAppendix\s+\d+(?:\s*,\s*Table\s+[0-9A-Z]+(?:\.[0-9A-Z]+)?)?/i
  );
  if (appendixAndTable) return appendixAndTable[0];

  const table = text.match(/\bTable\s+[0-9][0-9A-Z]*(?:\.[0-9A-Z]+)?\b/i);
  return table?.[0] ?? null;
}

function sourceDetails(exam: Exam, question: ExamQuestion): SourceDetails | null {
  const text = `${question.prompt} ${question.explanation}`;

  if (/\b(?:On[ -]?Site Guide|OSG)\b/i.test(text)) {
    return {
      publication: "IET On-Site Guide",
      edition: "Edition not recorded in the source question",
      url: IET_GUIDANCE_URL,
      licence: "Reference only — proprietary publication not reproduced",
      status: "source-citation"
    };
  }

  if (/\b(?:Guidance Note 3|GN3)\b/i.test(text)) {
    return {
      publication: "IET Guidance Note 3",
      edition: "Edition not recorded in the source question",
      url: IET_GUIDANCE_URL,
      licence: "Reference only — proprietary publication not reproduced",
      status: "source-citation"
    };
  }

  if (
    exam.id === "18th-edition" ||
    /\bBS\s*7671\b/i.test(text) ||
    /\bTable\s+(?:4[A-Z]|41|42|43|52|54|61|64|537)/i.test(text)
  ) {
    return {
      publication: "BS 7671",
      edition: "Edition not recorded in the source question",
      url: BS_7671_EDITION_CHECKER_URL,
      licence: "Reference only — full BSI/IET table not reproduced",
      status: "source-citation"
    };
  }

  return null;
}

/** Retain only the publication and locator. Never reproduce the keyed answer as a lookup. */
export function questionCitations(exam: Exam, question: ExamQuestion): ExamSolutionTable["source"][] {
  if (question.solutionTables?.length) return question.solutionTables.map((table) => table.source);
  const locator = extractLocator(question);
  if (!locator) return [];
  const source = sourceDetails(exam, question);
  return source ? [{ ...source, locator }] : [];
}
