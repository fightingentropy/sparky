import type { ExamId } from "./examRegistry";
import {
  LEARN_OUTLINE,
  type LearnNodeKind,
  type LearnOutlineBranch,
  type LearnOutlineTopic,
  type LearnSide
} from "./learnOutline";
import { LEARN_COPY } from "./learnRoadmapCopy";

// The roadmap the Learn page reads: the structure from learnOutline.ts with the
// reading copy for every node from learnRoadmapCopy.ts. The copy is large, so
// only the Learn page should import this module.

export type { LearnNodeKind, LearnSide };
export type LearnStatus = "learning" | "done";

export type LearnCopy = {
  summary: string;
  points: string[];
  watchFor?: string[];
};

export type LearnNode = {
  id: string;
  kind: LearnNodeKind;
  title: string;
  summary: string;
  points: string[];
  watchFor: string[];
  noteIds: string[];
  examIds: ExamId[];
};

export type LearnBranch = LearnNode & { kind: "subtopic" | "exam"; side: LearnSide };

export type LearnTopic = LearnNode & { kind: "topic"; branches: LearnBranch[] };

export type LearnStage = {
  id: string;
  title: string;
  summary: string;
  topics: LearnTopic[];
};

export type LearnRoadmap = {
  title: string;
  summary: string;
  stages: LearnStage[];
};

function copyFor(id: string): LearnCopy {
  return LEARN_COPY[id] ?? { summary: "", points: [] };
}

function withCopy({ id, kind, side, title, noteIds, examIds }: LearnOutlineBranch): LearnBranch {
  const { summary, points, watchFor = [] } = copyFor(id);
  return { id, kind, side, title, summary, points, watchFor, noteIds, examIds };
}

function topicWithCopy({ id, kind, title, noteIds, examIds, branches }: LearnOutlineTopic): LearnTopic {
  const { summary, points, watchFor = [] } = copyFor(id);
  return { id, kind, title, summary, points, watchFor, noteIds, examIds, branches: branches.map(withCopy) };
}

export const LEARN_ROADMAP: LearnRoadmap = {
  title: LEARN_OUTLINE.title,
  summary: copyFor("roadmap").summary,
  stages: LEARN_OUTLINE.stages.map(({ id, title, topics }) => ({
    id,
    title,
    summary: copyFor(id).summary,
    topics: topics.map(topicWithCopy)
  }))
};

export const LEARN_TOPICS: LearnTopic[] = LEARN_ROADMAP.stages.flatMap((item) => item.topics);

/** Every node a learner can mark: topics and subtopics. Exam nodes just open an exam. */
export const LEARN_TRACKABLE_NODES: LearnNode[] = LEARN_TOPICS.flatMap((item) => [
  item,
  ...item.branches.filter((branch) => branch.kind !== "exam")
]);

const NODE_INDEX = new Map<string, { node: LearnNode; stage: LearnStage; topic: LearnTopic }>(
  LEARN_ROADMAP.stages.flatMap((stageItem) =>
    stageItem.topics.flatMap((topicItem) => [
      [topicItem.id, { node: topicItem as LearnNode, stage: stageItem, topic: topicItem }] as const,
      ...topicItem.branches.map(
        (branch) => [branch.id, { node: branch as LearnNode, stage: stageItem, topic: topicItem }] as const
      )
    ])
  )
);

export function findLearnNode(id: string) {
  return NODE_INDEX.get(id);
}

export function isLearnStatus(value: unknown): value is LearnStatus {
  return value === "learning" || value === "done";
}

export function isLearnProgress(value: unknown): value is Record<string, LearnStatus> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.values(value as Record<string, unknown>).every(isLearnStatus)
  );
}
