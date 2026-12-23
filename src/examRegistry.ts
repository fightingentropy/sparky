import type { Exam } from "./exams/types";
import { PRIMARY_EXAM_TITLES } from "./examTaxonomy";
// Finished exams, written by scripts/exam-assets.ts when the app is built.
import examAssetUrls from "virtual:exam-assets";

type ExamRegistryEntry = {
  id: string;
  title: string;
  load: () => Promise<Exam>;
};

const examCache = new Map<string, Promise<Exam>>();

function loadExamAsset(id: string): Promise<Exam> {
  const cached = examCache.get(id);
  if (cached) return cached;

  // A failed load (offline, 5xx) must not stay cached, or every retry would
  // reuse the rejected promise until a full reload.
  const request: Promise<Exam> = fetch(examAssetUrls[id]).then(async (response) => {
    if (!response.ok) {
      throw new Error(`Failed to load exam ${id}: ${response.status}`);
    }

    const exam = (await response.json()) as Exam;
    if (exam.id !== id) {
      throw new Error(`Loaded exam id ${exam.id} did not match requested exam ${id}`);
    }
    return exam;
  });
  request.catch(() => {
    if (examCache.get(id) === request) examCache.delete(id);
  });

  examCache.set(id, request);
  return request;
}

function makeExamEntry<T extends string>(id: T, title: string): ExamRegistryEntry & { id: T } {
  return {
    id,
    title,
    load: () => loadExamAsset(id)
  };
}

export const EXAM_REGISTRY = [
  makeExamEntry("building-regulations", PRIMARY_EXAM_TITLES["building-regulations"]),
  makeExamEntry("18th-edition", PRIMARY_EXAM_TITLES["18th-edition"]),
  makeExamEntry("fundamental-inspection-testing", PRIMARY_EXAM_TITLES["fundamental-inspection-testing"]),
  makeExamEntry("pat-testing", PRIMARY_EXAM_TITLES["pat-testing"]),
  makeExamEntry("periodic-inspection", PRIMARY_EXAM_TITLES["periodic-inspection"]),
  makeExamEntry("initial-verification", PRIMARY_EXAM_TITLES["initial-verification"]),
  makeExamEntry("ecs-health-safety", "ECS Health & Safety"),
  makeExamEntry("level-2-electrical-installation", "Level 2 Electrical Installation"),
  makeExamEntry("level-3-electrical-installation", "Level 3 Electrical Installation"),
  makeExamEntry("special-locations", "Special Locations"),
  makeExamEntry("inspection-design-2396", "Inspection & Design 2396"),
  makeExamEntry("am2-installation-assessment", "AM2 / AM2E — Installation Electrician EPA")
] as const satisfies readonly ExamRegistryEntry[];

export const DEFAULT_EXAM_ID = EXAM_REGISTRY[0].id;

export type ExamId = (typeof EXAM_REGISTRY)[number]["id"];

export const DEFAULT_HIDDEN_EXAM_IDS = [
  "ecs-health-safety",
  "level-2-electrical-installation",
  "level-3-electrical-installation",
  "special-locations",
  "inspection-design-2396",
  "am2-installation-assessment"
] as const satisfies readonly ExamId[];

export function isKnownExamId(value: unknown): value is ExamId {
  return typeof value === "string" && EXAM_REGISTRY.some((exam) => exam.id === value);
}

export function isExamIdArray(value: unknown): value is ExamId[] {
  return (
    Array.isArray(value) &&
    new Set(value).size === value.length &&
    value.every(isKnownExamId)
  );
}

export function getExamEntry(id: string): ExamRegistryEntry {
  return EXAM_REGISTRY.find((exam) => exam.id === id) ?? EXAM_REGISTRY[0];
}

export function getValidExamIds(): string[] {
  return EXAM_REGISTRY.map((exam) => exam.id);
}
