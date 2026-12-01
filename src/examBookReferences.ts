import { hashProvenanceRecord } from "./contentSchema";
import type { ExamQuestion } from "./exams/types";

/*
 * "Read about this in the book": links from an exam question to the page of a
 * private library book (Learn > Materials) that covers what it tests.
 *
 * Each book has a reference file in src/exam-book-references/, keyed by a
 * fingerprint of the question's wording rather than by its position, so a
 * question keeps its page when exams are reordered and when the same question
 * is served in more than one exam. Only page and section numbers are stored;
 * the book itself never ships with Sparky. Only the admin account has the book
 * in its library; nobody else loads the file or sees the link.
 */

export type BookReference = {
  /** Page label as printed in the book, e.g. "45". */
  page: string;
  /** Section number the page belongs to, e.g. "2.6.5", when it has one. */
  section: string | null;
};

export type BookReferenceFile = {
  /** The library material these references point into. */
  materialId: string;
  /** Book title for labels, e.g. "Guidance Note 3". */
  shortTitle: string;
  /**
   * Fingerprint -> "page" or "page|section"; null records that the book has
   * nothing relevant to that question, so a missing key means "not reviewed".
   */
  references: Record<string, string | null>;
};

function normalise(text: string): string {
  return text.normalize("NFKC").replace(/\s+/g, " ").trim().toLowerCase();
}

/**
 * Fingerprint of what a question asks: its prompt and its four options in a
 * fixed order, so shuffled choices and renumbering do not change it.
 */
export function questionReferenceKey(question: Pick<ExamQuestion, "prompt" | "options">): string {
  const options = Object.values(question.options).map(normalise).sort();
  return hashProvenanceRecord([normalise(question.prompt), ...options]).replace(/^fnv1a64:/, "");
}

const PAGE = /^[0-9]{1,3}$/;
const SECTION = /^(?:[1-9](?:\.[0-9]{1,2}){0,3}|[A-D][0-9]?)$/;

/** Reads one stored reference; anything malformed counts as no reference. */
export function parseBookReference(value: unknown): BookReference | null {
  if (typeof value !== "string") return null;
  const [page, section, ...rest] = value.split("|");
  if (rest.length > 0 || !PAGE.test(page)) return null;
  if (section !== undefined && !SECTION.test(section)) return null;
  return { page, section: section ?? null };
}

export function findBookReference(
  file: Pick<BookReferenceFile, "references">,
  question: Pick<ExamQuestion, "prompt" | "options">
): BookReference | null {
  return parseBookReference(file.references[questionReferenceKey(question)]);
}

/** The book's address for a reference: the page anchor inside the material's reading page. */
export function bookReferenceUrl(materialUrl: string, reference: BookReference): string | null {
  if (!/^\/api\/materials\/[a-z0-9][a-z0-9-]*$/.test(materialUrl)) return null;
  return `${materialUrl}#page-${reference.page}`;
}

export function bookReferenceLabel(shortTitle: string, reference: BookReference): string {
  const place = reference.section ? `section ${reference.section}, page ${reference.page}` : `page ${reference.page}`;
  return `${shortTitle}, ${place}`;
}
