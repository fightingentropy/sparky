import type { LibraryMaterial } from "./api";
import {
  bookReferenceLabel,
  bookReferenceUrl,
  findBookReference,
  type BookReferenceFile
} from "./examBookReferences";
import type { ExamQuestion } from "./exams/types";
import guidanceNote3Url from "./exam-book-references/guidance-note-3.json?url";

/*
 * Loads a book's question references on demand, as its own asset: only an
 * account that has the book in its library ever downloads the file.
 */

const REFERENCE_FILE_URLS: Record<string, string> = {
  "guidance-note-3": guidanceNote3Url
};

const cache = new Map<string, Promise<BookReferenceFile>>();

function loadReferenceFile(materialId: string): Promise<BookReferenceFile> {
  const cached = cache.get(materialId);
  if (cached) return cached;
  const request = fetch(REFERENCE_FILE_URLS[materialId]).then(async (response) => {
    if (!response.ok) throw new Error(`Failed to load book references for ${materialId}: ${response.status}`);
    const file = (await response.json()) as BookReferenceFile;
    if (file.materialId !== materialId || typeof file.references !== "object" || file.references === null) {
      throw new Error(`Book references for ${materialId} are malformed`);
    }
    return file;
  });
  // A failed load must not stay cached, or it could never be retried.
  request.catch(() => {
    if (cache.get(materialId) === request) cache.delete(materialId);
  });
  cache.set(materialId, request);
  return request;
}

export type QuestionBookLink = { url: string; label: string };
export type QuestionBookLinker = (question: Pick<ExamQuestion, "prompt" | "options">) => QuestionBookLink | null;

/**
 * Builds the "read about this" lookup for the books in `library` that have
 * question references. Resolves to null when there are none.
 */
export async function loadQuestionBookLinker(library: readonly LibraryMaterial[]): Promise<QuestionBookLinker | null> {
  const books = library.filter((material) => material.id in REFERENCE_FILE_URLS);
  if (books.length === 0) return null;
  const files = await Promise.all(books.map((book) => loadReferenceFile(book.id)));

  return (question) => {
    for (const [index, file] of files.entries()) {
      const reference = findBookReference(file, question);
      if (!reference) continue;
      const url = bookReferenceUrl(books[index].url, reference);
      if (url) return { url, label: bookReferenceLabel(file.shortTitle, reference) };
    }
    return null;
  };
}
