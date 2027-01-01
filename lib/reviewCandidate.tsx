import "server-only";

import fs from "node:fs";
import path from "node:path";
import type { VisualLesson } from "./visualLessonSchema";

type CandidateRecord = {
  lessonId: string;
  status:
    | "QUEUED"
    | "RENDERING"
    | "RENDERED"
    | "QA_FAILED"
    | "NEEDS_REVIEW"
    | "BLOCKED";
  publicPaths?: { video?: string; poster?: string; captions?: string };
  qa?: {
    summary?: Record<string, number>;
    media?: { durationSeconds?: number | null };
    findings?: Array<{ status: string; ruleId: string; reason: string }>;
  };
};

export type ReviewCandidate = {
  status: CandidateRecord["status"];
  technicalErrors: number;
  reviewFindings: number;
  uncheckedFindings: number;
  findings: Array<{ status: string; ruleId: string; reason: string }>;
};

export function candidateLesson<T extends VisualLesson>(
  lesson: T,
): {
  lesson: T;
  candidate: ReviewCandidate | null;
} {
  try {
    const file = path.join(
      process.cwd(),
      "curriculum/.production/regeneration-4b.json",
    );
    const registry = JSON.parse(fs.readFileSync(file, "utf8")) as {
      lessons?: Record<string, CandidateRecord>;
    };
    const record = registry.lessons?.[lesson.id];
    if (!record?.publicPaths?.video) return { lesson, candidate: null };
    const duration = record.qa?.media?.durationSeconds;
    const updated = {
      ...lesson,
      video: record.publicPaths.video,
      poster: record.publicPaths.poster ?? lesson.poster,
      captions: record.publicPaths.captions ?? lesson.captions,
      ...(typeof duration === "number" && duration > 0
        ? { durationSeconds: duration }
        : {}),
    } as T;
    const findings = record.qa?.findings ?? [];
    return {
      lesson: updated,
      candidate: {
        status: record.status,
        technicalErrors: record.qa?.summary?.ERROR ?? 0,
        reviewFindings: record.qa?.summary?.REVIEW ?? 0,
        uncheckedFindings: record.qa?.summary?.UNCHECKED ?? 0,
        findings: findings
          .filter((item) => item.status !== "PASSED" && item.status !== "INFO")
          .slice(0, 12),
      },
    };
  } catch {
    return { lesson, candidate: null };
  }
}

export function CandidateReviewSummary({
  candidate,
}: {
  candidate: ReviewCandidate | null;
}) {
  if (!candidate) return null;
  return (
    <section
      aria-label="Candidate production status"
      className="space-y-2 border-b border-amber-300 bg-amber-50 px-6 py-4 text-slate-950"
    >
      <p className="font-semibold">
        Regenerated candidate · {candidate.status} · not approved for learner
        publication
      </p>
      <p className="text-sm">
        Technical QA: {candidate.technicalErrors} errors ·{" "}
        {candidate.reviewFindings} findings for human review ·{" "}
        {candidate.uncheckedFindings} unchecked validations.
      </p>
      {candidate.findings.length > 0 && (
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {candidate.findings.slice(0, 5).map((item, index) => (
            <li key={`${item.ruleId}-${index}`}>
              <strong>
                {item.status} · {item.ruleId}
              </strong>{" "}
              — {item.reason}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
