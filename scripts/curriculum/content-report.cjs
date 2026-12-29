const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const validate = require("../../animations/validate.cjs");
const audit = require("../../animations/curriculum.cjs");
const baseline = require("../../curriculum/.production/content-validation-baseline.json");

const lessonIds = [
  "states-of-matter",
  "kinetic-molecular-theory",
  "changes-of-state",
  "heating-and-cooling-curves",
  "conduction",
  "convection",
  "radiation",
  "atoms-and-elements",
  "periodic-table",
];
const reviewDirectory = "curriculum/.production/review";
const reportPath = "curriculum/.production/content-validation.json";

function keyFor(item) {
  return [
    item.classification,
    item.category,
    audit.normalizeText(item.claim),
    item.referenceId ?? "",
    item.sourceUrl ?? "",
    item.sourceSection ?? "",
    audit.normalizeText(item.supportingEvidence ?? ""),
    item.sourceApproved === true ? "approved-source" : "unapproved-source",
    item.reason,
  ].join("\u0000");
}

function deduplicate(findings) {
  const grouped = new Map();
  for (const item of findings) {
    const key = keyFor(item);
    const current = grouped.get(key);
    if (!current) {
      grouped.set(key, {
        ...item,
        lessonIds: [item.lessonId],
        lessonAssociations: [
          { lessonId: item.lessonId, claimPath: item.claimPath },
        ],
      });
      continue;
    }
    if (!current.lessonIds.includes(item.lessonId))
      current.lessonIds.push(item.lessonId);
    if (
      !current.lessonAssociations.some(
        (association) =>
          association.lessonId === item.lessonId &&
          association.claimPath === item.claimPath,
      )
    )
      current.lessonAssociations.push({
        lessonId: item.lessonId,
        claimPath: item.claimPath,
      });
  }
  return [...grouped.values()].map(({ lessonId: _lessonId, ...item }) => item);
}

function writeReport() {
  fs.mkdirSync(reviewDirectory, { recursive: true });
  const allFindings = [];
  const lessons = [];
  const generatedReviewPaths = [];

  for (const lessonId of lessonIds) {
    const lesson = validate(lessonId);
    const source = fs.readFileSync(
      path.join("animations", lesson.animation.source),
      "utf8",
    );
    const result = validate.auditLesson(lesson, source);
    const findings = result.findings.map((item) => ({ ...item }));
    allFindings.push(...findings);
    const counts = audit.summarizeFindings(findings);
    const previousPath = path.join(reviewDirectory, `${lessonId}.json`);
    const previous = fs.existsSync(previousPath)
      ? JSON.parse(fs.readFileSync(previousPath, "utf8"))
      : {};
    const reviewReport = {
      ...previous,
      lessonId,
      status: counts.ERROR ? "blocked-by-error" : "human-review-pending",
      legacyBaselineWarnings: baseline.findings.filter(
        (item) => item.lessonId === lessonId,
      ).length,
      rendered: false,
      approved: false,
      validationLayers: {
        structural: "passed",
        deterministic: counts.ERROR ? "failed" : "passed",
        sourceTraceability: "reported",
        humanReview: counts.REVIEW
          ? "pending"
          : "not-required-for-current-findings",
      },
      summary: counts,
      findings,
    };
    delete reviewReport.automatedAudit;
    fs.writeFileSync(
      previousPath,
      `${JSON.stringify(reviewReport, null, 2)}\n`,
    );
    generatedReviewPaths.push(previousPath);
    lessons.push({ lessonId, summary: counts });
  }

  const counts = audit.summarizeFindings(allFindings);
  const warningCount = counts.ERROR + counts.REVIEW;
  const uniqueFindings = deduplicate(allFindings);
  const uniqueWarnings = uniqueFindings.filter(
    (item) =>
      item.classification === "ERROR" || item.classification === "REVIEW",
  );
  const comparableFindings = allFindings.filter(
    (item) => !item.claimPath.startsWith("vocabulary."),
  );
  const comparableCounts = audit.summarizeFindings(comparableFindings);
  const legacyNonFactual = baseline.categoryCounts["non-factual-instruction"];
  const legacyGenericCaveat = baseline.categoryCounts["generic-caveat"];
  const legacyFactualWarnings =
    baseline.warningCount - legacyNonFactual - legacyGenericCaveat;
  const newVocabularyWarnings = allFindings.filter(
    (item) =>
      item.claimPath.startsWith("vocabulary.") &&
      (item.classification === "ERROR" || item.classification === "REVIEW"),
  ).length;
  const report = {
    schemaVersion: 1,
    curriculumId: "matter-and-energy",
    generatedAt: new Date().toISOString(),
    approved: false,
    rendered: false,
    baseline: {
      source:
        "content-validation-baseline.json, captured before checker refinement",
      lessonCount: baseline.lessonCount,
      rawLegacyWarnings: baseline.warningCount,
      uniqueLegacyWarnings: baseline.uniqueFindingKeys,
      duplicateOccurrences: baseline.duplicateOccurrences,
      categoryCounts: baseline.categoryCounts,
      analysis: {
        exactWholeExcerptTextMismatches: 157,
        unverifiedNarrationParaphraseOrUnsupported:
          baseline.categoryCounts["source-text-mismatch"],
        unmappedClaimExactMatchFailures:
          baseline.categoryCounts["missing-exact-claim-reference"],
        confirmedLegitimateParaphrases: 0,
        confirmedUnsupportedScientificClaims: 0,
        missingStoryboardReferenceIds: 0,
        numericalInconsistenciesDetected: 0,
        numericalChecksPreviouslyRun: false,
        nonFactualInstructionFindings:
          baseline.categoryCounts["non-factual-instruction"],
        genericCaveats: legacyGenericCaveat,
        duplicateOccurrences: baseline.duplicateOccurrences,
        note: "The legacy checker did not have enough evidence or metadata to determine which unmatched claims were legitimate paraphrases and which were unsupported. No paraphrase was retrospectively marked legitimate.",
      },
      categoryInterpretation: {
        "generic-caveat":
          "One blanket science caveat per lesson. It did not identify any claim.",
        "non-factual-instruction":
          "Questions and processing prompts were incorrectly counted as source mismatches.",
        "source-text-mismatch":
          "Narration text did not equal the entire cited excerpt. The old checker could not distinguish an accurate paraphrase from an unsupported claim.",
        "missing-exact-claim-reference":
          "A concept, information fragment, or expected answer had no exact excerpt match. This did not prove the claim unsupported.",
      },
      findings: baseline.findings,
    },
    current: {
      lessonCount: lessonIds.length,
      rawFindings: counts.total,
      warningCount,
      uniqueFindings: uniqueFindings.length,
      uniqueWarnings: uniqueWarnings.length,
      duplicateOccurrences: allFindings.length - uniqueFindings.length,
      classifications: counts,
      comparableScope: {
        description:
          "Current findings excluding vocabulary definitions, which the legacy checker did not inspect.",
        legacyWarnings: legacyFactualWarnings,
        currentWarnings: comparableCounts.ERROR + comparableCounts.REVIEW,
        currentInfo: comparableCounts.INFO,
      },
      expandedVocabularyWarnings: newVocabularyWarnings,
      analysis: {
        unreviewedParaphrasesOrUnsupportedClaims: allFindings.filter(
          (item) => item.category === "unreviewed-paraphrase-or-unsupported",
        ).length,
        exactClaimsOnUnapprovedSources: allFindings.filter(
          (item) =>
            item.category === "exact-source-match" &&
            item.classification === "REVIEW",
        ).length,
        missingReferenceIds: allFindings.filter(
          (item) => item.category === "missing-reference",
        ).length,
        claimsWithoutEvidenceAssociation: allFindings.filter(
          (item) => item.category === "missing-evidence",
        ).length,
        scientificContradictions: allFindings.filter(
          (item) => item.classification === "ERROR",
        ).length,
        numericValueOrUnitContradictions: allFindings.filter((item) =>
          item.category.startsWith("measurement-"),
        ).length,
        phaseDirectionContradictions: allFindings.filter(
          (item) => item.category === "phase-change-direction",
        ).length,
        explicitlyReviewedParaphrases: allFindings.filter(
          (item) => item.category === "explicitly-reviewed-paraphrase",
        ).length,
      },
      reconciliation: {
        reviewTotal: counts.REVIEW,
        reviewCategories: {
          unreviewedParaphraseOrUnsupported: allFindings.filter(
            (item) =>
              item.classification === "REVIEW" &&
              item.category === "unreviewed-paraphrase-or-unsupported",
          ).length,
          exactButUnapprovedSource: allFindings.filter(
            (item) =>
              item.classification === "REVIEW" &&
              item.category === "exact-source-match",
          ).length,
        },
        infoTotal: counts.INFO,
        errorTotal: counts.ERROR,
        rawFindingTotal: counts.total,
        uniqueFindingTotal: uniqueFindings.length,
        uniqueWarningTotal: uniqueWarnings.length,
        duplicateOccurrences: allFindings.length - uniqueFindings.length,
        duplicateOccurrencesByCategory: {
          unreviewedParaphraseOrUnsupported:
            allFindings.filter(
              (item) =>
                item.category === "unreviewed-paraphrase-or-unsupported",
            ).length -
            uniqueFindings.filter(
              (item) =>
                item.category === "unreviewed-paraphrase-or-unsupported",
            ).length,
          exactButUnapprovedSource:
            allFindings.filter((item) => item.category === "exact-source-match")
              .length -
            uniqueFindings.filter(
              (item) => item.category === "exact-source-match",
            ).length,
          nonFactualInstruction: 0,
        },
        overlapNote:
          "Each raw finding has one primary ERROR, REVIEW, or INFO classification and one primary category. Duplicate occurrences overlap those category totals and are not added as a separate classification. Deduplication retains every lesson and claim-path association.",
      },
      lessons,
      findings: uniqueFindings,
    },
    validationLayers: {
      structural: "Zod and M4.4 schema/storyboard/source-action checks passed.",
      deterministic:
        "Phase-change direction, thermal-energy direction, numeric measurement values and units, and existing fraction arithmetic are checked without semantic similarity.",
      sourceTraceability:
        "Narration uses its storyboard reference. Other claims require an exact normalized excerpt match or an explicit reviewedParaphrases record.",
      humanReview:
        "Unapproved sources, unreviewed paraphrases, and claims without evidence remain REVIEW. No lesson is approved by this report.",
    },
  };
  fs.writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
  const formatted = spawnSync(
    path.resolve("node_modules/.bin/biome"),
    ["format", "--write", reportPath, ...generatedReviewPaths],
    { encoding: "utf8" },
  );
  if (formatted.status !== 0)
    throw Error(`Could not format content reports: ${formatted.stderr}`);
  console.log(
    `Content report: ${report.current.rawFindings} findings (${counts.ERROR} ERROR, ${counts.REVIEW} REVIEW, ${counts.INFO} INFO), ${report.current.uniqueFindings} unique.`,
  );
  console.log(`Wrote ${reportPath}`);
  return report;
}

if (require.main === module) writeReport();
module.exports = { writeReport, deduplicate, lessonIds };
