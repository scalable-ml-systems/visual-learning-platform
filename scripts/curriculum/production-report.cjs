const fs = require("node:fs");
const path = require("node:path");
const ROOT = process.cwd();
const REGISTRY = path.join(ROOT, "curriculum/.production/regeneration-4b.json");
const INVENTORY = path.join(ROOT, "reports/m4.6.4b/pre-run-inventory.json");
const JSON_PATH = path.join(ROOT, "reports/m4.6.4b/production-report.json");
const MD_PATH = path.join(ROOT, "reports/m4.6.4b/production-report.md");

function count(checks, status) {
  return (checks ?? []).filter((check) => check.status === status).length;
}
function run() {
  if (!fs.existsSync(REGISTRY))
    throw Error("No M4.6.4b production registry exists yet.");
  const registry = JSON.parse(fs.readFileSync(REGISTRY, "utf8"));
  const inventory = fs.existsSync(INVENTORY)
    ? JSON.parse(fs.readFileSync(INVENTORY, "utf8"))
    : { lessons: [] };
  const baseline = new Map(inventory.media.map((item) => [item.id, item]));
  const lessons = Object.entries(registry.lessons)
    .map(([id, entry]) => {
      const qa = entry.qa ?? {};
      const old = entry.original ?? {};
      const pacing = qa.pacing ?? {};
      const captionFindings = pacing.captionFindings ?? [];
      const captionSyncErrors = captionFindings.filter(
        (item) => item.status === "ERROR",
      ).length;
      const captionSyncReviews = captionFindings.filter(
        (item) =>
          item.status === "REVIEW" && item.ruleId !== "caption-reading-rate",
      ).length;
      const captionReadingReviews = captionFindings.filter(
        (item) =>
          item.status === "REVIEW" && item.ruleId === "caption-reading-rate",
      ).length;
      const caption = captionSyncErrors
        ? `ERROR (${captionSyncErrors} sync)`
        : captionSyncReviews
          ? `REVIEW (${captionSyncReviews} sync)`
          : `PASS sync${captionReadingReviews ? `; ${captionReadingReviews} reading-rate review` : ""}`;
      const mathScience =
        qa.scientific?.ERROR ||
        qa.mathematical?.findings?.some((item) => item.severity === "ERROR")
          ? "ERROR"
          : qa.scientific
            ? "checked with review items"
            : "unchecked";
      const visualChecks = qa.visual?.checks ?? [];
      return {
        lessonId: id,
        title: entry.title,
        subject: entry.subject,
        originalDurationSeconds:
          old.videoDurationSeconds ?? baseline.get(id)?.durationSeconds ?? null,
        candidateDurationSeconds:
          pacing.videoDurationSeconds ?? qa.media?.durationSeconds ?? null,
        originalEffectiveWpm: old.wordsPerMinute ?? null,
        candidateEffectiveWpm: pacing.wordsPerMinute ?? null,
        originalSilencePercent: old.totalSilencePercent ?? null,
        candidateSilencePercent: pacing.totalSilencePercent ?? null,
        longestUnexplainedPauseSeconds:
          pacing.longestUnexplainedPauseSeconds ?? null,
        pausesOverTwoSeconds: pacing.pausesOverTwoSeconds ?? null,
        pausesOverFourSeconds: pacing.pausesOverFourSeconds ?? null,
        captionValidation: caption,
        captionReadingRateReviews: captionReadingReviews,
        instructionalQa: qa.instructional ?? entry.instructional ?? null,
        mathOrScienceQa: mathScience,
        visualQa: {
          errors: count(visualChecks, "ERROR"),
          review: count(visualChecks, "REVIEW"),
          unchecked: count(visualChecks, "UNCHECKED"),
        },
        browserQa: qa.browser
          ? {
              passed: count(qa.browser, "PASSED"),
              errors: count(qa.browser, "ERROR"),
              unchecked: count(qa.browser, "UNCHECKED"),
            }
          : { passed: 0, errors: 0, unchecked: 1 },
        remainingUncheckedValidations:
          (pacing.checks ?? []).filter((item) => item.status === "UNCHECKED")
            .length +
          count(visualChecks, "UNCHECKED") +
          count(qa.browser, "UNCHECKED"),
        renderingSeconds:
          entry.renderingSeconds === undefined
            ? null
            : entry.renderingSeconds + (entry.correctionRenderSeconds ?? 0),
        fileSizeBytes: entry.fileSizeBytes ?? qa.media?.fileSizeBytes ?? null,
        previewUrl: entry.reviewUrl
          ? `http://localhost:3000${entry.reviewUrl}`
          : null,
        status: entry.status ?? "BLOCKED",
        productionErrors: (qa.pacing?.checks ?? [])
          .filter((item) => item.status === "ERROR")
          .map((item) => `${item.ruleId}: ${item.reason}`),
      };
    })
    .sort((a, b) => a.lessonId.localeCompare(b.lessonId));
  const states = Object.fromEntries(
    [
      "QUEUED",
      "RENDERING",
      "RENDERED",
      "QA_FAILED",
      "NEEDS_REVIEW",
      "BLOCKED",
    ].map((status) => [
      status,
      lessons.filter((lesson) => lesson.status === status).length,
    ]),
  );
  const originalDuration = lessons.reduce(
    (sum, item) => sum + (item.originalDurationSeconds ?? 0),
    0,
  );
  const candidateDuration = lessons.reduce(
    (sum, item) => sum + (item.candidateDurationSeconds ?? 0),
    0,
  );
  const originalDetectedSilence = lessons.reduce(
    (sum, item) =>
      sum +
      ((item.originalDurationSeconds ?? 0) *
        (item.originalSilencePercent ?? 0)) /
        100,
    0,
  );
  const candidateDetectedSilence = lessons.reduce(
    (sum, item) =>
      sum +
      ((item.candidateDurationSeconds ?? 0) *
        (item.candidateSilencePercent ?? 0)) /
        100,
    0,
  );
  const removedDeadTime = lessons.reduce((sum, item) => {
    const original =
      registry.lessons[item.lessonId]?.original
        ?.estimatedRemovableDeadTimeSeconds ?? 0;
    const candidate =
      registry.lessons[item.lessonId]?.qa?.pacing
        ?.estimatedRemovableDeadTimeSeconds ?? 0;
    return sum + Math.max(0, original - candidate);
  }, 0);
  const totals = {
    lessonsDiscovered: inventory.lessonsDiscovered ?? lessons.length,
    pilotCandidatesReused: lessons.filter(
      (item) => registry.lessons[item.lessonId]?.reused,
    ).length,
    lessonsRegenerated: lessons.filter(
      (item) =>
        !registry.lessons[item.lessonId]?.reused &&
        item.candidateDurationSeconds !== null,
    ).length,
    lessonsFailed: lessons.filter((item) =>
      ["QA_FAILED", "BLOCKED"].includes(item.status),
    ).length,
    lessonsAwaitingHumanReview: lessons.filter(
      (item) => item.status === "NEEDS_REVIEW",
    ).length,
    originalTotalDurationSeconds: originalDuration,
    candidateTotalDurationSeconds: candidateDuration,
    originalDetectedSilenceSeconds: originalDetectedSilence,
    candidateDetectedSilenceSeconds: candidateDetectedSilence,
    detectedSilentAudioReductionSeconds:
      originalDetectedSilence - candidateDetectedSilence,
    estimatedRemovedDeadTimeSeconds: removedDeadTime,
    remainingTechnicalErrors: lessons.reduce(
      (sum, item) => sum + item.productionErrors.length,
      0,
    ),
    remainingInstructionalReviews: lessons.reduce(
      (sum, item) =>
        sum +
        (registry.lessons[item.lessonId]?.qa?.instructional?.reviews ?? 0),
      0,
    ),
    processingSeconds: Object.values(registry.lessons).reduce(
      (sum, item) =>
        sum +
        (item.renderingSeconds ?? 0) +
        (item.correctionRenderSeconds ?? 0),
      0,
    ),
    statusCounts: states,
  };
  const report = {
    generatedAt: new Date().toISOString(),
    measurementMethod:
      "Original and candidate media are measured with the same M4.6.4 pacing analyzer; effective WPM uses cue duration, articulation rate is reported separately in per-lesson candidate QA.",
    totals,
    lessons,
  };
  fs.mkdirSync(path.dirname(JSON_PATH), { recursive: true });
  fs.writeFileSync(JSON_PATH, `${JSON.stringify(report, null, 2)}\n`);
  const lines = [
    "# M4.6.4b Catalog Regeneration Report",
    "",
    `Discovered ${totals.lessonsDiscovered} lessons; reused ${totals.pilotCandidatesReused} pilot candidates; regenerated ${totals.lessonsRegenerated}; failed ${totals.lessonsFailed}; awaiting human review ${totals.lessonsAwaitingHumanReview}.`,
    "",
    `Original duration total: ${(originalDuration / 60).toFixed(1)} min · candidate duration total: ${(candidateDuration / 60).toFixed(1)} min · detected silent audio decreased by ${(originalDetectedSilence - candidateDetectedSilence).toFixed(1)} s (includes intentional processing pauses) · estimated removable dead time eliminated: ${removedDeadTime.toFixed(1)} s · processing ${totals.processingSeconds.toFixed(1)} s.`,
    "",
    "| Lesson | Status | Original → candidate | Effective WPM | Silence | Longest unexplained | >2s / >4s | Captions | Instructional | Math/science | Visual | Browser | Unchecked | Render | Size | Preview |",
    "|---|---|---:|---:|---:|---:|---:|---|---|---|---|---|---:|---:|---:|---|",
  ];
  for (const item of lessons) {
    const duration = (value) => (value === null ? "—" : `${value.toFixed(1)}s`);
    const rate = (value) => (value === null ? "—" : value.toFixed(1));
    const silence = (value) => (value === null ? "—" : `${value.toFixed(1)}%`);
    lines.push(
      `| ${item.lessonId} | ${item.status} | ${duration(item.originalDurationSeconds)} → ${duration(item.candidateDurationSeconds)} | ${rate(item.originalEffectiveWpm)} → ${rate(item.candidateEffectiveWpm)} | ${silence(item.originalSilencePercent)} → ${silence(item.candidateSilencePercent)} | ${duration(item.longestUnexplainedPauseSeconds)} | ${item.pausesOverTwoSeconds ?? "—"} / ${item.pausesOverFourSeconds ?? "—"} | ${item.captionValidation} | ${JSON.stringify(item.instructionalQa)} | ${item.mathOrScienceQa} | E${item.visualQa.errors}/R${item.visualQa.review}/U${item.visualQa.unchecked} | P${item.browserQa.passed}/E${item.browserQa.errors}/U${item.browserQa.unchecked} | ${item.remainingUncheckedValidations} | ${item.renderingSeconds === null ? "—" : `${item.renderingSeconds.toFixed(1)}s`} | ${item.fileSizeBytes === null ? "—" : `${(item.fileSizeBytes / 1024 / 1024).toFixed(2)}MiB`} | ${item.previewUrl ? `[review](${item.previewUrl})` : "—"} |`,
    );
  }
  lines.push(
    "",
    "## Legacy media findings",
    "",
    "The original learner-facing media remains unchanged. Its pacing and visual findings are recorded in the baseline fields and existing QA reports. Candidate status and QA are kept separate from legacy findings and from human approval.",
    "",
    "## Outcome totals",
    "",
    "```json",
    JSON.stringify(totals, null, 2),
    "```",
    "",
  );
  fs.writeFileSync(MD_PATH, lines.join("\n"));
  console.log(`Production report: ${JSON_PATH}`);
  console.log(
    `Lessons ${totals.lessonsDiscovered} · pilots reused ${totals.pilotCandidatesReused} · regenerated ${totals.lessonsRegenerated} · failed ${totals.lessonsFailed} · needs review ${totals.lessonsAwaitingHumanReview}`,
  );
  return report;
}
if (require.main === module) {
  try {
    run();
  } catch (error) {
    console.error(error.stack ?? error.message);
    process.exitCode = 1;
  }
}
module.exports = { run };
