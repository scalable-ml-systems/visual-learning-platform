const path = require("node:path");
const knowledge = require("./knowledge.cjs");

const operation = process.argv[2];
const curriculumId = process.argv[3];

function run() {
  if (!curriculumId)
    throw Error("Usage: curriculum:claims|review -- matter-and-energy");
  if (curriculumId !== knowledge.CURRICULUM_ID)
    throw Error(
      `This review workflow currently supports ${knowledge.CURRICULUM_ID}`,
    );
  if (!["claims", "review"].includes(operation))
    throw Error("Choose the claims or review operation");

  const {
    knowledge: data,
    baseline,
    reviewFile,
  } = knowledge.syncKnowledgeBase();
  const report = knowledge.makeReviewReport(data, reviewFile, baseline);
  knowledge.writeReviewReport(report);
  if (operation === "claims") {
    console.log(
      `CLAIMS ${curriculumId}: ${report.claims.totalOccurrences} occurrences; ${report.claims.uniqueScientificClaims} unique scientific claims; ${report.claims.duplicateOccurrences} duplicate occurrences.`,
    );
    console.log(
      `Unique claims by type: ${JSON.stringify(report.claims.byType)}`,
    );
  } else {
    console.log(`REVIEW ${curriculumId}`);
    console.log(
      `Manifest: ${report.manifestReconciliation.rendered} rendered, ${report.manifestReconciliation.authored} authored, ${report.manifestReconciliation.pending} pending, ${report.manifestReconciliation.needsReview} needs-review.`,
    );
    console.log(
      `Claims: ${report.claims.uniqueScientificClaims} unique; ${report.claims.statuses.APPROVED} approved, ${report.claims.statuses.PENDING} pending, ${report.claims.statuses.REJECTED} rejected, ${report.claims.statuses.STALE} stale.`,
    );
    console.log(
      `Lessons eligible for approval: ${report.lessonsEligibleForApproval.length}; blocked: ${report.lessonsBlockedFromApproval.length}.`,
    );
    for (const lesson of report.lessonReadiness)
      console.log(
        `${lesson.lessonId}\t${lesson.productionStatus}\t${lesson.eligibleForApproval ? "eligible" : `blocked: ${lesson.blockedReasons.join("; ")}`}${lesson.previewUrl ? `\t${lesson.previewUrl}` : ""}`,
      );
  }
  console.log(
    `Review report: ${path.join("knowledge/reviews/matter-and-energy.json")}`,
  );
}

if (require.main === module) {
  try {
    run();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { run };
