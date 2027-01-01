"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type {
  ClaimReviewStatus,
  CurriculumReviewDashboard as DashboardData,
  KnowledgeClaim,
} from "../lib/curriculumReviewTypes";

type Props = { dashboard?: DashboardData };
type ClaimAction = "APPROVED" | "PENDING" | "REJECTED";
type LessonGroup = {
  subject: string;
  unit: string;
  lessons: DashboardData["report"]["lessonReadiness"];
};

type CandidateGroup = {
  subject: string;
  unit: string;
  lessons: DashboardData["report"]["productionCandidates"];
};

function groupLessons(
  lessons: DashboardData["report"]["lessonReadiness"],
): LessonGroup[] {
  const groups = new Map<string, LessonGroup>();
  for (const lesson of lessons) {
    const key = `${lesson.subject}\u0000${lesson.curriculumUnit}`;
    const group = groups.get(key) ?? {
      subject: lesson.subject,
      unit: lesson.curriculumUnit,
      lessons: [],
    };
    group.lessons.push(lesson);
    groups.set(key, group);
  }
  return [...groups.values()];
}

function groupCandidates(
  lessons: DashboardData["report"]["productionCandidates"],
): CandidateGroup[] {
  const groups = new Map<string, CandidateGroup>();
  for (const lesson of lessons) {
    const key = `${lesson.subject}\u0000${lesson.curriculumUnit}`;
    const group = groups.get(key) ?? {
      subject: lesson.subject,
      unit: lesson.curriculumUnit,
      lessons: [],
    };
    group.lessons.push(lesson);
    groups.set(key, group);
  }
  return [...groups.values()];
}

const statusStyles: Record<ClaimReviewStatus, string> = {
  APPROVED: "bg-emerald-100 text-emerald-900",
  PENDING: "bg-amber-100 text-amber-950",
  REJECTED: "bg-rose-100 text-rose-900",
  STALE: "bg-orange-100 text-orange-950",
};

export default function CurriculumReviewDashboard({
  dashboard: initialDashboard,
}: Props) {
  const router = useRouter();
  const [dashboard, setDashboard] = useState(initialDashboard ?? null);
  const [token, setToken] = useState("");
  const [authChecked, setAuthChecked] = useState(Boolean(initialDashboard));
  const [reviewer, setReviewer] = useState("");
  const [claimNotes, setClaimNotes] = useState<Record<string, string>>({});
  const [lessonNotes, setLessonNotes] = useState<Record<string, string>>({});
  const [visualConfirmed, setVisualConfirmed] = useState<
    Record<string, boolean>
  >({});
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"ALL" | ClaimReviewStatus>("ALL");
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const result = await fetch("/api/curriculum/review", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "load-dashboard" }),
        });
        const data = (await result.json()) as {
          dashboard?: DashboardData;
        };
        if (active && result.ok && data.dashboard) setDashboard(data.dashboard);
      } catch {
        // Show the token form when no valid local session is available.
      } finally {
        if (active) setAuthChecked(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  async function loadDashboard() {
    setBusy("dashboard");
    setMessage("");
    try {
      const headers = new Headers({ "Content-Type": "application/json" });
      if (token) headers.set("Authorization", `Bearer ${token}`);
      const result = await fetch("/api/curriculum/review", {
        method: "POST",
        credentials: "same-origin",
        headers,
        body: JSON.stringify({
          action: token ? "login" : "load-dashboard",
        }),
      });
      const data = (await result.json()) as {
        error?: string;
        dashboard?: DashboardData;
      };
      if (!result.ok || !data.dashboard)
        throw new Error(data.error ?? "The review queue could not be loaded.");
      setDashboard(data.dashboard);
      setToken("");
      setMessage("Protected review queue loaded.");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "The review queue could not be loaded.",
      );
    } finally {
      setBusy(null);
    }
  }

  const visibleClaims = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return (dashboard?.knowledge.entries ?? []).filter((claim) => {
      const statusMatches = filter === "ALL" || claim.reviewStatus === filter;
      const textMatches =
        !normalized ||
        `${claim.canonicalStatement} ${claim.topic} ${claim.claimId}`
          .toLowerCase()
          .includes(normalized);
      return statusMatches && textMatches;
    });
  }, [dashboard?.knowledge.entries, filter, query]);

  async function submit(payload: Record<string, string>) {
    const requestKey = payload.claimId ?? payload.lessonId ?? "review";
    if (reviewer.trim().length < 2) {
      setMessage("Enter the reviewer's name before recording a decision.");
      return;
    }
    setBusy(requestKey);
    setMessage("");
    try {
      const result = await fetch("/api/curriculum/review", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ...payload, reviewer: reviewer.trim() }),
      });
      const data = (await result.json()) as { error?: string };
      if (!result.ok)
        throw new Error(data.error ?? "The review could not be saved.");
      setMessage("Review decision saved to the local audit history.");
      await loadDashboard();
      router.refresh();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "The review could not be saved.",
      );
    } finally {
      setBusy(null);
    }
  }

  function claimCard(claim: KnowledgeClaim) {
    return (
      <details
        key={claim.claimId}
        className="rounded-xl border border-slate-300 bg-white"
      >
        <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 px-4 py-3">
          <span
            className={`rounded-full px-3 py-1 text-sm font-semibold ${statusStyles[claim.reviewStatus]}`}
          >
            {claim.reviewStatus}
          </span>
          <span className="min-w-0 flex-1 font-semibold">
            {claim.canonicalStatement}
          </span>
          <span className="text-sm text-slate-600">
            {claim.lessonAssociations.length} use(s)
          </span>
        </summary>
        <div className="space-y-4 border-t border-slate-200 px-4 py-4">
          <p className="text-sm text-slate-600">
            {claim.claimId} · {claim.claimType} · {claim.gradeRange} · version{" "}
            {claim.version}
          </p>
          <section>
            <h3 className="font-semibold">Outstanding finding</h3>
            <p>
              {claim.sourceFindingClassification} ·{" "}
              {claim.sourceFindingCategory}
            </p>
            <p>{claim.sourceFindingReason}</p>
          </section>
          <section>
            <h3 className="font-semibold">Wording for the lesson</h3>
            <p>{claim.approvedSimplifiedWording}</p>
          </section>
          <section>
            <h3 className="font-semibold">Conditions and limitations</h3>
            <ul className="list-disc pl-6">
              {claim.conditionsAndLimitations.map((condition) => (
                <li key={condition}>{condition}</li>
              ))}
            </ul>
          </section>
          <section className="space-y-1">
            <h3 className="font-semibold">Supporting evidence</h3>
            <p>
              {claim.evidence.supportingEvidence ??
                "No supporting excerpt is recorded. This claim remains pending."}
            </p>
            <p className="text-sm text-slate-700">
              {claim.evidence.sourceSection ?? "Source section not recorded"}
              {claim.evidence.sourceApproved
                ? " · approved reference"
                : " · reference approval not recorded"}
            </p>
            {claim.evidence.sourceUrl && (
              <a
                className="break-all text-teal-800 underline"
                href={claim.evidence.sourceUrl}
                target="_blank"
                rel="noreferrer"
              >
                {claim.evidence.sourceUrl}
              </a>
            )}
            {!claim.evidence.sourceUrl && (
              <p className="text-amber-900">
                No source URL is recorded. Verify the supplied source metadata
                before approving.
              </p>
            )}
          </section>
          <section>
            <h3 className="font-semibold">Affected lessons</h3>
            <ul className="list-disc pl-6">
              {claim.lessonAssociations.map((association) => {
                const lesson = report.lessonReadiness.find(
                  (item) => item.lessonId === association.lessonId,
                );
                return (
                  <li key={`${association.lessonId}:${association.claimPath}`}>
                    {lesson?.title ?? association.lessonId} ·{" "}
                    <code>{association.claimPath}</code>
                    {lesson?.previewUrl && (
                      <>
                        {" "}
                        ·{" "}
                        <a
                          className="text-teal-800 underline"
                          href={lesson.previewUrl}
                        >
                          draft preview
                        </a>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
          {claim.reviewer && (
            <p className="text-sm text-slate-700">
              Last reviewed by {claim.reviewer}
              {claim.reviewDate
                ? ` · ${new Date(claim.reviewDate).toLocaleString()}`
                : ""}
              {claim.reviewNotes ? ` · ${claim.reviewNotes}` : ""}
            </p>
          )}
          <label
            className="block space-y-1 font-medium"
            htmlFor={`notes-${claim.claimId}`}
          >
            Reviewer notes
            <textarea
              id={`notes-${claim.claimId}`}
              className="min-h-20 w-full rounded-lg border border-slate-400 p-3 font-normal"
              maxLength={2000}
              value={claimNotes[claim.claimId] ?? ""}
              onChange={(event) =>
                setClaimNotes({
                  ...claimNotes,
                  [claim.claimId]: event.target.value,
                })
              }
            />
          </label>
          <div className="flex flex-wrap gap-2">
            {(["APPROVED", "REJECTED", "PENDING"] as ClaimAction[]).map(
              (status) => (
                <button
                  key={status}
                  className="rounded-lg border border-slate-500 px-4 py-2 font-semibold hover:bg-slate-100 disabled:opacity-50"
                  disabled={busy === claim.claimId}
                  onClick={() =>
                    void submit({
                      action: "claim-review",
                      claimId: claim.claimId,
                      status,
                      notes: claimNotes[claim.claimId] ?? "",
                    })
                  }
                  type="button"
                >
                  {status === "APPROVED"
                    ? "Approve claim"
                    : status === "REJECTED"
                      ? "Reject claim"
                      : "Leave pending"}
                </button>
              ),
            )}
          </div>
        </div>
      </details>
    );
  }

  if (!dashboard) {
    return (
      <main className="mx-auto max-w-3xl space-y-8 px-5 py-8 text-slate-950">
        <header className="space-y-3">
          <p className="text-sm font-semibold uppercase tracking-wide text-teal-900">
            Parent review · local workspace
          </p>
          <h1 className="text-3xl font-bold">Matter and Energy review</h1>
          <p>
            Review scientific claims and draft lessons here. Gregory's lesson
            player stays separate from this page.
          </p>
        </header>
        {authChecked ? (
          <>
            <label
              className="block space-y-1 font-semibold"
              htmlFor="review-token"
            >
              Local review token
              <input
                id="review-token"
                className="w-full rounded-lg border border-slate-400 bg-white p-3 font-normal"
                type="password"
                autoComplete="current-password"
                value={token}
                onChange={(event) => setToken(event.target.value)}
              />
            </label>
            <button
              className="rounded-lg bg-teal-800 px-5 py-3 font-semibold text-white disabled:opacity-50"
              disabled={busy === "dashboard"}
              onClick={() => void loadDashboard()}
              type="button"
            >
              {busy === "dashboard" ? "Signing in…" : "Sign in"}
            </button>
          </>
        ) : (
          <p>Checking for an existing sign-in…</p>
        )}
        {message && <p aria-live="polite">{message}</p>}
      </main>
    );
  }
  const { report } = dashboard;
  const lessonGroups = groupLessons(report.lessonReadiness);
  const candidateGroups = groupCandidates(report.productionCandidates ?? []);

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-5 py-8 text-slate-950">
      <header className="space-y-3">
        <p className="text-sm font-semibold uppercase tracking-wide text-teal-900">
          Parent review · local workspace
        </p>
        <h1 className="text-3xl font-bold">Curriculum review</h1>
        <p>
          Review scientific claims and draft lessons here. Gregory's lesson
          player stays separate from this page.
        </p>
      </header>

      <section className="grid gap-3 rounded-2xl border border-slate-300 bg-slate-50 p-5 md:grid-cols-2">
        <label className="space-y-1 font-semibold" htmlFor="reviewer-name">
          Reviewer name
          <input
            id="reviewer-name"
            className="w-full rounded-lg border border-slate-400 bg-white p-3 font-normal"
            value={reviewer}
            onChange={(event) => setReviewer(event.target.value)}
          />
        </label>
        <p className="text-sm text-slate-700 md:col-span-2">
          This browser has a signed local review session that expires after 30
          days.
        </p>
        <button
          className="w-fit rounded-lg border border-slate-500 px-4 py-2 font-semibold"
          onClick={async () => {
            await fetch("/api/curriculum/review", {
              method: "POST",
              credentials: "same-origin",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "logout" }),
            });
            setDashboard(null);
            setReviewer("");
            setAuthChecked(true);
            setMessage("Signed out.");
          }}
          type="button"
        >
          Sign Out
        </button>
        {message && (
          <p aria-live="polite" className="font-semibold md:col-span-2">
            {message}
          </p>
        )}
      </section>

      <section
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
        aria-label="Curriculum and claim totals"
      >
        <Metric
          label="Lessons"
          value={`${report.manifestReconciliation.rendered} rendered · ${report.manifestReconciliation.authored} authored`}
          detail={`${report.manifestReconciliation.pending} pending · ${report.manifestReconciliation.needsReview} needs review`}
        />
        <Metric
          label="Source findings"
          value={`${report.sourceFindings.reviewOccurrences} REVIEW`}
          detail={`${report.sourceFindings.infoOccurrences} INFO · ${report.sourceFindings.errors} ERROR`}
        />
        <Metric
          label="Unique factual claims"
          value={String(report.claims.uniqueScientificClaims)}
          detail={`${report.claims.duplicateOccurrences} repeated occurrences`}
        />
        <Metric
          label="Human claim reviews"
          value={`${report.claims.statuses.APPROVED} approved`}
          detail={`${report.claims.pendingHumanReviews} pending or stale`}
        />
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-2xl font-bold">Regenerated lesson candidates</h2>
          <p>
            Candidate production and approval are separate. Every candidate
            still requires human review.
          </p>
        </div>
        <div className="space-y-6">
          {candidateGroups.map((group) => (
            <section
              key={`candidate:${group.subject}:${group.unit}`}
              aria-label={`Candidate · ${group.subject} · ${group.unit}`}
              className="space-y-3"
            >
              <h3 className="border-b border-slate-300 pb-2 text-xl font-bold">
                {group.subject} · {group.unit}
              </h3>
              {group.lessons.map((lesson) => (
                <article
                  key={`candidate:${lesson.lessonId}`}
                  className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xl font-bold">{lesson.title}</h4>
                    <span className="rounded-full bg-white px-3 py-1 text-sm font-semibold">
                      {lesson.productionStatus}
                    </span>
                  </div>
                  <p className="text-sm">
                    Grade {lesson.gradeLevel} · {lesson.curriculumStandard}
                  </p>
                  <p className="text-sm">
                    Duration{" "}
                    {lesson.durationSeconds === null
                      ? "unavailable"
                      : `${Math.floor(lesson.durationSeconds / 60)}:${String(Math.floor(lesson.durationSeconds % 60)).padStart(2, "0")}`}{" "}
                    · QA {lesson.technicalErrors} errors ·{" "}
                    {lesson.reviewFindings} human-review findings ·{" "}
                    {lesson.uncheckedFindings} unchecked.
                  </p>
                  <a
                    className="font-semibold text-teal-800 underline"
                    href={lesson.previewUrl}
                  >
                    Open regenerated candidate
                  </a>
                </article>
              ))}
            </section>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-2xl font-bold">Lesson readiness</h2>
          <p>
            Lesson approval requires approved factual claims, valid rendered
            media, no ERROR findings, and a visual review of the current
            revision.
          </p>
        </div>
        <div className="space-y-6">
          {lessonGroups.map((group) => (
            <section
              key={`${group.subject}:${group.unit}`}
              aria-label={`${group.subject} · ${group.unit}`}
              className="space-y-3"
            >
              <h3 className="border-b border-slate-300 pb-2 text-xl font-bold">
                {group.subject} · {group.unit}
              </h3>
              {group.lessons.map((lesson) => (
                <article
                  key={lesson.lessonId}
                  className="space-y-3 rounded-xl border border-slate-300 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xl font-bold">{lesson.title}</h3>
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-semibold">
                      {lesson.productionStatus}
                    </span>
                  </div>
                  <p>
                    {lesson.subject} · Grade {lesson.gradeLevel} ·{" "}
                    {lesson.curriculumStandard}
                  </p>
                  <p>
                    {lesson.approvedClaims}/{lesson.claimCount} claims approved
                    · {lesson.pendingClaims} pending · {lesson.rejectedClaims}{" "}
                    rejected · {lesson.staleClaims} stale
                  </p>
                  {lesson.previewUrl && (
                    <p>
                      <a
                        className="font-semibold text-teal-800 underline"
                        href={lesson.previewUrl}
                      >
                        Open draft video preview
                      </a>
                    </p>
                  )}
                  {!lesson.eligibleForApproval && (
                    <p className="text-sm text-slate-700">
                      Blocked: {lesson.blockedReasons.join(" · ")}
                    </p>
                  )}
                  {lesson.productionStatus === "approved" && (
                    <p className="font-semibold text-emerald-900">
                      Approved lesson · learner catalog entry is active.
                    </p>
                  )}
                  {lesson.mediaValid &&
                    lesson.productionStatus !== "approved" && (
                      <div className="space-y-3 border-t border-slate-200 pt-3">
                        {!lesson.visualReviewed ? (
                          <>
                            <label className="flex items-start gap-2">
                              <input
                                type="checkbox"
                                checked={
                                  visualConfirmed[lesson.lessonId] ?? false
                                }
                                onChange={(event) =>
                                  setVisualConfirmed({
                                    ...visualConfirmed,
                                    [lesson.lessonId]: event.target.checked,
                                  })
                                }
                              />
                              <span>
                                I watched the current draft and checked the
                                visuals, narration, captions, and
                                synchronization.
                              </span>
                            </label>
                            <label
                              className="block space-y-1 font-medium"
                              htmlFor={`visual-${lesson.lessonId}`}
                            >
                              Visual review notes
                              <textarea
                                id={`visual-${lesson.lessonId}`}
                                className="min-h-20 w-full rounded-lg border border-slate-400 p-3 font-normal"
                                maxLength={2000}
                                value={lessonNotes[lesson.lessonId] ?? ""}
                                onChange={(event) =>
                                  setLessonNotes({
                                    ...lessonNotes,
                                    [lesson.lessonId]: event.target.value,
                                  })
                                }
                              />
                            </label>
                            <button
                              type="button"
                              disabled={
                                !visualConfirmed[lesson.lessonId] ||
                                busy === lesson.lessonId
                              }
                              onClick={() =>
                                void submit({
                                  action: "lesson-visual-review",
                                  lessonId: lesson.lessonId,
                                  notes: lessonNotes[lesson.lessonId] ?? "",
                                })
                              }
                              className="rounded-lg border border-slate-500 px-4 py-2 font-semibold disabled:opacity-50"
                            >
                              Record human visual review
                            </button>
                          </>
                        ) : (
                          <p className="font-semibold text-emerald-900">
                            Visual review recorded for the current video
                            revision
                            {lesson.visualReview
                              ? ` by ${lesson.visualReview.reviewer}: ${lesson.visualReview.notes}`
                              : "."}
                          </p>
                        )}
                        {lesson.eligibleForApproval && (
                          <button
                            type="button"
                            disabled={busy === lesson.lessonId}
                            onClick={() =>
                              void submit({
                                action: "lesson-approve",
                                lessonId: lesson.lessonId,
                                notes:
                                  lessonNotes[lesson.lessonId] ??
                                  "All factual claims and the current rendered lesson were reviewed.",
                              })
                            }
                            className="rounded-lg bg-emerald-800 px-4 py-2 font-semibold text-white disabled:opacity-50"
                          >
                            Approve lesson for learner catalog
                          </button>
                        )}
                      </div>
                    )}
                </article>
              ))}
            </section>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <div className="space-y-2">
          <h2 className="text-2xl font-bold">Unique scientific claims</h2>
          <p>
            Matching uses the exact claim, associated lesson context, and source
            evidence. A similar phrase alone never inherits approval.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 font-medium" htmlFor="claim-search">
              Search claims
              <input
                id="claim-search"
                className="w-full rounded-lg border border-slate-400 p-3"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            <label className="space-y-1 font-medium" htmlFor="claim-status">
              Review status
              <select
                id="claim-status"
                className="w-full rounded-lg border border-slate-400 bg-white p-3"
                value={filter}
                onChange={(event) =>
                  setFilter(event.target.value as "ALL" | ClaimReviewStatus)
                }
              >
                <option value="ALL">All statuses</option>
                <option value="PENDING">Pending</option>
                <option value="APPROVED">Approved</option>
                <option value="REJECTED">Rejected</option>
                <option value="STALE">Stale</option>
              </select>
            </label>
          </div>
          <p className="text-sm">
            Showing {visibleClaims.length} of{" "}
            {dashboard.knowledge.entries.length} claims.{" "}
            {report.claims.reusedApprovalOccurrences} repeated uses currently
            reuse an approved claim.
          </p>
        </div>
        <div className="space-y-2">{visibleClaims.map(claimCard)}</div>
      </section>

      <details className="rounded-xl border border-slate-300 p-4">
        <summary className="cursor-pointer text-lg font-semibold">
          Instructional prompts (
          {dashboard.knowledge.instructionalStatements.length})
        </summary>
        <ul className="mt-3 list-disc space-y-1 pl-6">
          {dashboard.knowledge.instructionalStatements.map((item, index) => (
            <li key={`${item.statement}:${index}`}>{item.statement}</li>
          ))}
        </ul>
      </details>
    </main>
  );
}

function Metric({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <article className="rounded-xl border border-slate-300 bg-white p-4">
      <h2 className="font-semibold">{label}</h2>
      <p className="mt-1 text-lg font-bold">{value}</p>
      <p className="mt-1 text-sm text-slate-700">{detail}</p>
    </article>
  );
}
