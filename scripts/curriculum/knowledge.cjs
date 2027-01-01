const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { z } = require("zod");
const audit = require("../../animations/curriculum.cjs");
const validateLesson = require("../../animations/validate.cjs");
const { readManifest, writeManifest, outputs } = require("./commands.cjs");

const ROOT = process.cwd();
const CURRICULUM_ID = "matter-and-energy";
const KNOWLEDGE_PATH = "knowledge/science/matter-and-energy.json";
const REVIEW_PATH = "knowledge/reviews/matter-and-energy.json";
const CONTENT_REPORT_PATH = "curriculum/.production/content-validation.json";
const REVIEW_SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;
const REVIEW_SESSION_COOKIE = "curriculum_review_session";
const STATUSES = ["APPROVED", "PENDING", "REJECTED", "STALE"];
const CLAIM_TYPES = [
  "definition",
  "relationship",
  "physical-law",
  "numerical-fact",
  "phase-change-relationship",
];

const associationSchema = z
  .object({
    lessonId: z.string().min(1),
    claimPath: z.string().min(1),
  })
  .strict();
const lessonContextSchema = z
  .object({
    lessonId: z.string().min(1),
    topic: z.string().min(1),
    gradeLevel: z.number().int().positive(),
    curriculumStandard: z.string().min(1),
  })
  .strict();
const evidenceSchema = z
  .object({
    referenceId: z.string().nullable(),
    sourceUrl: z.string().url().nullable(),
    sourceSection: z.string().nullable(),
    supportingEvidence: z.string().nullable(),
    sourceApproved: z.boolean(),
  })
  .strict();
const knowledgeEntrySchema = z
  .object({
    claimId: z.string().regex(/^claim-[a-f0-9]{20}$/),
    subject: z.string().min(1),
    topic: z.string().min(1),
    gradeRange: z.string().min(1),
    claimType: z.enum(CLAIM_TYPES),
    sourceFindingClassification: z.enum(["ERROR", "REVIEW"]).default("REVIEW"),
    sourceFindingCategory: z
      .string()
      .min(1)
      .default("unclassified-source-finding"),
    sourceFindingReason: z
      .string()
      .min(1)
      .default("This finding requires human review."),
    canonicalStatement: z.string().min(1),
    approvedSimplifiedWording: z.string().min(1),
    conditionsAndLimitations: z.array(z.string().min(1)),
    lessonContexts: z.array(lessonContextSchema).default([]),
    evidence: evidenceSchema,
    lessonAssociations: z.array(associationSchema).min(1),
    reviewStatus: z.enum(STATUSES),
    reviewer: z.string().min(1).nullable(),
    reviewDate: z.string().datetime().nullable(),
    version: z.number().int().positive(),
    contentHash: z.string().regex(/^[a-f0-9]{64}$/),
    reviewNotes: z.string(),
  })
  .strict()
  .superRefine((entry, ctx) => {
    if (["APPROVED", "REJECTED"].includes(entry.reviewStatus)) {
      if (!entry.reviewer)
        ctx.addIssue({
          code: "custom",
          message: "Reviewed claims require a reviewer",
        });
      if (!entry.reviewDate)
        ctx.addIssue({
          code: "custom",
          message: "Reviewed claims require a review date",
        });
    }
  });
const knowledgeFileSchema = z
  .object({
    schemaVersion: z.literal(1),
    curriculumId: z.literal(CURRICULUM_ID),
    generatedAt: z.string().datetime(),
    entries: z.array(knowledgeEntrySchema),
    instructionalStatements: z.array(
      z.object({
        statement: z.string().min(1),
        lessonAssociations: z.array(associationSchema).min(1),
      }),
    ),
  })
  .strict()
  .superRefine((file, ctx) => {
    const ids = new Set(file.entries.map((entry) => entry.claimId));
    if (ids.size !== file.entries.length)
      ctx.addIssue({
        code: "custom",
        message: "Knowledge claim IDs must be unique",
      });
  });
const reviewFileSchema = z
  .object({
    schemaVersion: z.literal(1),
    curriculumId: z.literal(CURRICULUM_ID),
    latestReport: z.unknown().optional(),
    history: z.array(
      z.object({
        event: z.enum([
          "claim-review",
          "claim-stale",
          "lesson-visual-review",
          "lesson-approved",
        ]),
        claimId: z.string().nullable(),
        lessonId: z.string().nullable(),
        previousStatus: z.enum(STATUSES).nullable(),
        newStatus: z.enum(STATUSES).nullable(),
        reviewer: z.string().min(1),
        timestamp: z.string().datetime(),
        contentVersion: z.number().int().positive().nullable(),
        contentHash: z
          .string()
          .regex(/^[a-f0-9]{64}$/)
          .nullable(),
        revision: z
          .string()
          .regex(/^[a-f0-9]{64}$/)
          .nullable(),
        notes: z.string(),
      }),
    ),
  })
  .strict();

function sha(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function atomicJson(relativePath, value) {
  const file = path.join(ROOT, relativePath);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`);
  fs.renameSync(temporary, file);
}

function emptyReviewFile() {
  return { schemaVersion: 1, curriculumId: CURRICULUM_ID, history: [] };
}

function readKnowledge() {
  const file = path.join(ROOT, KNOWLEDGE_PATH);
  if (!fs.existsSync(file))
    return {
      schemaVersion: 1,
      curriculumId: CURRICULUM_ID,
      generatedAt: new Date().toISOString(),
      entries: [],
      instructionalStatements: [],
    };
  return knowledgeFileSchema.parse(JSON.parse(fs.readFileSync(file, "utf8")));
}

function readReviewFile() {
  const file = path.join(ROOT, REVIEW_PATH);
  if (!fs.existsSync(file)) return emptyReviewFile();
  return reviewFileSchema.parse(JSON.parse(fs.readFileSync(file, "utf8")));
}

function classifyClaim(finding, supportingEvidence) {
  const text = `${finding.claim} ${supportingEvidence ?? ""}`;
  if (audit.parseMeasurements(text).length) return "numerical-fact";
  if (
    /\b(?:melting|melt|freezing|freeze|vaporization|vaporize|evaporation|condensation|condense)\b/i.test(
      text,
    )
  )
    return "phase-change-relationship";
  if (/\b(?:law of|conservation of|first law|second law)\b/i.test(text))
    return "physical-law";
  if (
    /^(?:the term\s+)?[\w -]+\s+(?:is|means|refers to|describes)\b/i.test(
      finding.claim,
    ) ||
    /\.meaning$/.test(finding.claimPath)
  )
    return "definition";
  return "relationship";
}

function lessonContent(lessonId, cache = new Map()) {
  if (cache.has(lessonId)) return cache.get(lessonId);
  const lesson = validateLesson(lessonId);
  const inputPath = path.join(ROOT, "curriculum", `${lessonId}.json`);
  const input = JSON.parse(fs.readFileSync(inputPath, "utf8"));
  const refs = new Map(
    input.references.map((reference) => [reference.id, reference]),
  );
  const result = { lesson, input, refs };
  cache.set(lessonId, result);
  return result;
}

function claimFromFinding(finding, oldEntries, contextCache) {
  const associations = (finding.lessonAssociations ?? [])
    .map((item) => ({ lessonId: item.lessonId, claimPath: item.claimPath }))
    .sort((a, b) =>
      `${a.lessonId}:${a.claimPath}`.localeCompare(
        `${b.lessonId}:${b.claimPath}`,
      ),
    );
  if (!associations.length) return null;

  const primary = lessonContent(associations[0].lessonId, contextCache);
  const reference = primary.refs.get(finding.referenceId);
  const sourceUrl = reference?.source?.match(/https?:\/\/[^\s]+/)?.[0] ?? null;
  const sourceSection = reference?.section ?? finding.sourceSection ?? null;
  const supportingEvidence =
    finding.supportingEvidence ?? reference?.text ?? null;
  const lessonContexts = [
    ...new Map(
      associations.map((item) => {
        const context = lessonContent(item.lessonId, contextCache).lesson;
        return [
          context.id,
          {
            lessonId: context.id,
            topic: context.title,
            gradeLevel: context.gradeLevel,
            curriculumStandard: context.curriculumStandard,
          },
        ];
      }),
    ).values(),
  ];
  const topicNames = [...new Set(lessonContexts.map((item) => item.topic))];
  const conditionsAndLimitations = [
    `Use in the context of ${topicNames.join("; ")}.`,
    ...lessonContexts.map(
      (context) =>
        `${context.topic}: Grade ${context.gradeLevel}; standard ${context.curriculumStandard}.`,
    ),
    ...(supportingEvidence ? [`Source context: ${supportingEvidence}`] : []),
  ];
  const evidence = {
    referenceId: finding.referenceId ?? null,
    sourceUrl,
    sourceSection,
    supportingEvidence,
    sourceApproved: reference?.approved === true,
  };
  const anchor = associations[0];
  const claimId = `claim-${sha(`${anchor.lessonId}\n${anchor.claimPath}`).slice(0, 20)}`;
  const content = {
    subject: primary.lesson.subject,
    topic: topicNames.join("; "),
    gradeRange: `Grade ${primary.lesson.gradeLevel}`,
    claimType: classifyClaim(finding, supportingEvidence),
    sourceFindingClassification: finding.classification,
    sourceFindingCategory: finding.category,
    sourceFindingReason: finding.reason,
    canonicalStatement: finding.claim,
    approvedSimplifiedWording: finding.claim,
    conditionsAndLimitations,
    lessonContexts,
    evidence,
    lessonAssociations: associations,
  };
  const contentHash = sha(JSON.stringify(content));
  const previous = oldEntries.find((item) => item.claimId === claimId);
  let reviewStatus = "PENDING";
  let reviewer = null;
  let reviewDate = null;
  let reviewNotes = "";
  let version = previous ? previous.version : 1;
  let staleEvent = null;

  if (previous?.contentHash === contentHash) {
    reviewStatus = previous.reviewStatus;
    reviewer = previous.reviewer;
    reviewDate = previous.reviewDate;
    reviewNotes = previous.reviewNotes;
  } else if (previous) {
    version = previous.version + 1;
    if (previous.reviewStatus === "APPROVED") {
      reviewStatus = "STALE";
      reviewer = previous.reviewer;
      reviewDate = previous.reviewDate;
      reviewNotes =
        "Content, context, or evidence changed after approval; review again.";
      staleEvent = {
        claimId,
        previousStatus: "APPROVED",
        newStatus: "STALE",
        reviewer: "system:content-sync",
        contentVersion: version,
        contentHash,
        notes:
          "The content hash changed, so the inherited approval was invalidated.",
      };
    } else if (previous.reviewStatus === "REJECTED") {
      reviewNotes = "Updated content is new and requires a fresh human review.";
    }
  }

  return {
    entry: {
      claimId,
      ...content,
      reviewStatus,
      reviewer,
      reviewDate,
      version,
      contentHash,
      reviewNotes,
    },
    staleEvent,
  };
}

function findingsFromContentReport() {
  const file = path.join(ROOT, CONTENT_REPORT_PATH);
  if (!fs.existsSync(file)) throw Error("Run curriculum:content-report first.");
  const report = JSON.parse(fs.readFileSync(file, "utf8"));
  if (report.curriculumId !== CURRICULUM_ID)
    throw Error(`Expected content report for ${CURRICULUM_ID}`);
  return report.current;
}

function syncKnowledgeBase(options = {}) {
  if (options.refreshContent !== false)
    require("./content-report.cjs").writeReport();
  const current = findingsFromContentReport();
  const oldKnowledge = readKnowledge();
  const reviewFile = readReviewFile();
  const scientificFindings = current.findings.filter(
    (finding) =>
      finding.classification === "ERROR" || finding.classification === "REVIEW",
  );
  const instructionalFindings = current.findings.filter(
    (finding) =>
      finding.classification === "INFO" &&
      finding.category === "non-factual-instruction",
  );
  const entries = [];
  const staleEvents = [];
  const contextCache = new Map();
  for (const finding of scientificFindings) {
    const result = claimFromFinding(
      finding,
      oldKnowledge.entries,
      contextCache,
    );
    if (!result) continue;
    entries.push(knowledgeEntrySchema.parse(result.entry));
    if (result.staleEvent) staleEvents.push(result.staleEvent);
  }
  const instructionalStatements = instructionalFindings.map((finding) => ({
    statement: finding.claim,
    lessonAssociations: (finding.lessonAssociations ?? []).map((item) => ({
      lessonId: item.lessonId,
      claimPath: item.claimPath,
    })),
  }));
  const knowledge = knowledgeFileSchema.parse({
    schemaVersion: 1,
    curriculumId: CURRICULUM_ID,
    generatedAt: new Date().toISOString(),
    entries,
    instructionalStatements,
  });
  if (staleEvents.length) {
    const now = new Date().toISOString();
    const alreadyRecorded = new Set(
      reviewFile.history
        .filter((item) => item.event === "claim-stale")
        .map((item) => `${item.claimId}:${item.contentHash}`),
    );
    reviewFile.history.push(
      ...staleEvents
        .filter(
          (item) => !alreadyRecorded.has(`${item.claimId}:${item.contentHash}`),
        )
        .map((item) => ({
          event: "claim-stale",
          lessonId: null,
          previousStatus: item.previousStatus,
          newStatus: item.newStatus,
          timestamp: now,
          revision: null,
          ...item,
        })),
    );
    atomicJson(REVIEW_PATH, reviewFileSchema.parse(reviewFile));
  }
  atomicJson(KNOWLEDGE_PATH, knowledge);
  return { knowledge, baseline: current, reviewFile };
}

function loadUnitAndMappings() {
  const units = [];
  const root = path.join(ROOT, "curriculum");
  for (const subject of fs.readdirSync(root, { withFileTypes: true })) {
    if (!subject.isDirectory()) continue;
    const subjectPath = path.join(root, subject.name);
    for (const grade of fs.readdirSync(subjectPath, { withFileTypes: true })) {
      if (!grade.isDirectory() || !/^grade\d+$/.test(grade.name)) continue;
      const gradePath = path.join(subjectPath, grade.name);
      for (const file of fs
        .readdirSync(gradePath)
        .filter((name) => name.endsWith(".yaml"))) {
        const id = path.basename(file, ".yaml");
        units.push(require("./build.cjs").loadUnit(id));
      }
    }
  }
  return units.flatMap((unit) =>
    unit.lessons.map((unitLesson) => {
      const found = outputs(unitLesson.id);
      const lesson = found.specification
        ? JSON.parse(fs.readFileSync(found.specification, "utf8"))
        : {
            id: unitLesson.id,
            title: unitLesson.title,
            subject: unit.subject,
            gradeLevel: unit.grade,
            curriculumStandard: unitLesson.standard,
          };
      return {
        unit,
        unitLesson,
        lesson,
        manifestId: unitLesson.id,
        assets: found,
      };
    }),
  );
}

function getCatalog() {
  const file = path.join(ROOT, "lessons/visual-catalog.json");
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function getLessonReadiness(
  knowledge = readKnowledge(),
  reviewFile = readReviewFile(),
) {
  const manifest = readManifest();
  const catalog = getCatalog();
  const mappings = loadUnitAndMappings();
  return mappings.map(({ unit, lesson, manifestId, assets }) => {
    const record = manifest.lessons[manifestId];
    const associated = knowledge.entries.filter((entry) =>
      entry.lessonAssociations.some(
        (association) => association.lessonId === lesson.id,
      ),
    );
    const currentFindings = associated.map((entry) => ({
      claimId: entry.claimId,
      claim: entry.canonicalStatement,
      status: entry.reviewStatus,
    }));
    const contentReport = findingsFromContentReport();
    const errors = contentReport.findings.filter(
      (finding) =>
        finding.classification === "ERROR" &&
        (finding.lessonIds ?? [finding.lessonId]).includes(lesson.id),
    );
    const catalogEntry = catalog.find((item) => item.lesson?.id === lesson.id);
    const videoPath = record?.outputPaths?.video ?? assets.video;
    const mediaPath = videoPath
      ? path.join(ROOT, "public", videoPath.replace(/^\//, ""))
      : null;
    let mediaValid = false;
    if (mediaPath && fs.existsSync(mediaPath)) {
      try {
        mediaValid = require("./build.cjs").inspectPublished(lesson).valid;
      } catch {
        mediaValid = false;
      }
    }
    const visualReview = reviewFile.history.findLast(
      (item) =>
        item.event === "lesson-visual-review" &&
        item.lessonId === lesson.id &&
        item.revision === catalogEntry?.revision,
    );
    const visualQaPath = path.join(
      ROOT,
      "reports/visual-qa/visual-quality.json",
    );
    let visualQa = null;
    if (fs.existsSync(visualQaPath)) {
      try {
        const visualReport = JSON.parse(fs.readFileSync(visualQaPath, "utf8"));
        visualQa =
          visualReport.lessons?.find((entry) => entry.lessonId === lesson.id) ??
          null;
      } catch {
        visualQa = null;
      }
    }
    const visualQaErrors =
      visualQa?.checks?.filter((check) => check.status === "ERROR") ?? [];
    const pacingQaPath = path.join(
      ROOT,
      "reports/pacing-qa/pacing-quality.json",
    );
    let pacingQa = null;
    if (fs.existsSync(pacingQaPath)) {
      try {
        const pacingReport = JSON.parse(fs.readFileSync(pacingQaPath, "utf8"));
        pacingQa =
          pacingReport.lessons?.find((entry) => entry.lessonId === lesson.id) ??
          null;
      } catch {
        pacingQa = null;
      }
    }
    const pacingQaErrors =
      pacingQa?.checks?.filter((check) => check.status === "ERROR") ?? [];
    const pendingClaims = currentFindings.filter(
      (item) => item.status === "PENDING",
    );
    const rejectedClaims = currentFindings.filter(
      (item) => item.status === "REJECTED",
    );
    const staleClaims = currentFindings.filter(
      (item) => item.status === "STALE",
    );
    const claimApproved =
      currentFindings.length > 0 &&
      currentFindings.every((item) => item.status === "APPROVED");
    const reasons = [];
    if (errors.length)
      reasons.push(`${errors.length} unresolved ERROR finding(s)`);
    if (pendingClaims.length)
      reasons.push(`${pendingClaims.length} claim(s) pending review`);
    if (rejectedClaims.length)
      reasons.push(`${rejectedClaims.length} rejected claim(s)`);
    if (staleClaims.length)
      reasons.push(`${staleClaims.length} stale approval(s)`);
    if (!currentFindings.length)
      reasons.push(
        "Factual claims have not been recorded in the human review queue",
      );
    if (!mediaValid)
      reasons.push(
        "rendered video, audio, or caption validation is missing or failing",
      );
    if (!visualReview)
      reasons.push(
        "human visual review has not been recorded for the current revision",
      );
    if (!visualQa)
      reasons.push("automated visual QA has not been recorded for this lesson");
    else if (visualQaErrors.length)
      reasons.push(
        `${visualQaErrors.length} automated visual QA error(s) remain`,
      );
    if (!pacingQa || pacingQa.error)
      reasons.push("automated narration and pacing QA is unavailable");
    else if (pacingQaErrors.length)
      reasons.push(
        `${pacingQaErrors.length} automated narration and pacing QA error(s) remain`,
      );
    return {
      lessonId: lesson.id,
      curriculumLessonId: manifestId,
      title: lesson.title,
      subject: unit.subject,
      curriculumUnit: unit.unit,
      gradeLevel: lesson.gradeLevel,
      curriculumStandard: lesson.curriculumStandard,
      productionStatus: record?.status ?? "planned",
      catalogStatus: catalogEntry?.status ?? null,
      revision: catalogEntry?.revision ?? null,
      previewUrl: mediaValid ? `/review/visual/${lesson.id}` : null,
      mediaValid,
      validationErrors: errors.length,
      claimCount: currentFindings.length,
      approvedClaims: currentFindings.filter(
        (item) => item.status === "APPROVED",
      ).length,
      pendingClaims: pendingClaims.length,
      rejectedClaims: rejectedClaims.length,
      staleClaims: staleClaims.length,
      claimApproved,
      visualReviewed: Boolean(visualReview),
      pacingQa:
        pacingQa && !pacingQa.error
          ? {
              errorCount: pacingQaErrors.length,
              reviewCount: pacingQa.checks.filter(
                (check) => check.status === "REVIEW",
              ).length,
              uncheckedCount: pacingQa.checks.filter(
                (check) => check.status === "UNCHECKED",
              ).length,
              cache: pacingQa.cache,
            }
          : null,
      visualQa: visualQa
        ? {
            errorCount: visualQaErrors.length,
            reviewCount: visualQa.checks.filter(
              (check) => check.status === "REVIEW",
            ).length,
            uncheckedCount: visualQa.checks.filter(
              (check) => check.status === "UNCHECKED",
            ).length,
            contactSheet: visualQa.contactSheet,
            cache: visualQa.cache,
          }
        : null,
      visualReview: visualReview
        ? {
            reviewer: visualReview.reviewer,
            timestamp: visualReview.timestamp,
            notes: visualReview.notes,
          }
        : null,
      eligibleForApproval: reasons.length === 0,
      blockedReasons: reasons,
      claims: currentFindings,
    };
  });
}

function makeReviewReport(
  knowledge = readKnowledge(),
  reviewFile = readReviewFile(),
  baseline = findingsFromContentReport(),
) {
  const lessonReadiness = getLessonReadiness(knowledge, reviewFile);
  const productionCandidates = getProductionCandidates();
  const entries = knowledge.entries;
  const occurrences =
    entries.reduce((total, item) => total + item.lessonAssociations.length, 0) +
    knowledge.instructionalStatements.reduce(
      (total, item) => total + item.lessonAssociations.length,
      0,
    );
  const duplicateOccurrences =
    entries.reduce(
      (total, item) => total + Math.max(0, item.lessonAssociations.length - 1),
      0,
    ) +
    knowledge.instructionalStatements.reduce(
      (total, item) => total + Math.max(0, item.lessonAssociations.length - 1),
      0,
    );
  const approved = entries.filter((item) => item.reviewStatus === "APPROVED");
  const counts = Object.fromEntries(
    STATUSES.map((status) => [
      status,
      entries.filter((item) => item.reviewStatus === status).length,
    ]),
  );
  return {
    schemaVersion: 1,
    curriculumId: CURRICULUM_ID,
    generatedAt: new Date().toISOString(),
    manifestReconciliation: {
      rendered: lessonReadiness.filter(
        (item) => item.productionStatus === "rendered",
      ).length,
      authored: lessonReadiness.filter(
        (item) => item.productionStatus === "authored",
      ).length,
      pending: lessonReadiness.filter(
        (item) => item.productionStatus === "planned",
      ).length,
      needsReview: lessonReadiness.filter(
        (item) => item.productionStatus === "needs-review",
      ).length,
      approved: lessonReadiness.filter(
        (item) => item.productionStatus === "approved",
      ).length,
    },
    sourceFindings: {
      reviewOccurrences: baseline.reconciliation.reviewTotal,
      infoOccurrences: baseline.reconciliation.infoTotal,
      errors: baseline.reconciliation.errorTotal,
      duplicateReviewOccurrences:
        baseline.reconciliation.duplicateOccurrencesByCategory
          .unreviewedParaphraseOrUnsupported +
        baseline.reconciliation.duplicateOccurrencesByCategory
          .exactButUnapprovedSource,
    },
    claims: {
      totalOccurrences: occurrences,
      uniqueScientificClaims: entries.length,
      duplicateOccurrences,
      instructionalStatements: knowledge.instructionalStatements.length,
      reusedApprovals: approved.filter(
        (item) => item.lessonAssociations.length > 1,
      ).length,
      claimsWithoutUrl: entries.filter((item) => !item.evidence.sourceUrl)
        .length,
      claimsWithoutSupportingEvidence: entries.filter(
        (item) => !item.evidence.supportingEvidence,
      ).length,
      reusedApprovalOccurrences: approved.reduce(
        (sum, item) => sum + Math.max(0, item.lessonAssociations.length - 1),
        0,
      ),
      statuses: counts,
      pendingHumanReviews: counts.PENDING + counts.STALE,
      potentialReductionInRepeatedReviews: duplicateOccurrences,
      byType: Object.fromEntries(
        CLAIM_TYPES.map((type) => [
          type,
          entries.filter((item) => item.claimType === type).length,
        ]),
      ),
    },
    lessonReadiness,
    productionCandidates,
    lessonsEligibleForApproval: lessonReadiness
      .filter((item) => item.eligibleForApproval)
      .map((item) => item.lessonId),
    lessonsBlockedFromApproval: lessonReadiness
      .filter((item) => !item.eligibleForApproval)
      .map((item) => ({
        lessonId: item.lessonId,
        reasons: item.blockedReasons,
      })),
    unresolvedClaims: entries.filter(
      (item) => item.reviewStatus !== "APPROVED",
    ),
    historyCount: reviewFile.history.length,
  };
}

function getProductionCandidates() {
  const registryPath = path.join(
    ROOT,
    "curriculum/.production/regeneration-4b.json",
  );
  if (!fs.existsSync(registryPath)) return [];
  let registry;
  try {
    registry = JSON.parse(fs.readFileSync(registryPath, "utf8"));
  } catch {
    return [];
  }
  const fractions = new Set([
    "adding-fractions",
    "equivalent-fractions",
    "subtracting-fractions",
    "multiplying-fractions",
    "dividing-fractions",
    "comparing-fractions",
  ]);
  const ratios = new Set([
    "ratio-language",
    "equivalent-ratios",
    "unit-rates",
    "comparing-unit-prices",
  ]);
  return Object.entries(registry.lessons ?? {})
    .flatMap(([id, record]) => {
      if (!record.publicPaths?.video) return [];
      const lessonPath = path.join(ROOT, "lessons", `${id}-video.json`);
      if (!fs.existsSync(lessonPath)) return [];
      const lesson = JSON.parse(fs.readFileSync(lessonPath, "utf8"));
      const unit =
        lesson.subject === "Physical Science"
          ? "Matter and Energy"
          : fractions.has(id)
            ? "Fractions"
            : ratios.has(id)
              ? "Ratios and Unit Rates"
              : "Mathematics";
      return [
        {
          lessonId: id,
          title: lesson.title,
          subject: lesson.subject,
          curriculumUnit: unit,
          gradeLevel: lesson.gradeLevel,
          curriculumStandard: lesson.curriculumStandard,
          productionStatus: record.status,
          previewUrl: `/review/visual/${id}`,
          durationSeconds: record.qa?.media?.durationSeconds ?? null,
          technicalErrors: record.qa?.summary?.ERROR ?? 0,
          reviewFindings: record.qa?.summary?.REVIEW ?? 0,
          uncheckedFindings: record.qa?.summary?.UNCHECKED ?? 0,
        },
      ];
    })
    .sort(
      (a, b) =>
        a.subject.localeCompare(b.subject) ||
        a.curriculumUnit.localeCompare(b.curriculumUnit) ||
        a.title.localeCompare(b.title),
    );
}

function writeReviewReport(report = makeReviewReport()) {
  atomicJson(REVIEW_PATH, {
    ...readReviewFile(),
    latestReport: report,
  });
  return report;
}

function recordClaimDecision({ claimId, status, reviewer, notes = "" }) {
  if (!["APPROVED", "PENDING", "REJECTED"].includes(status))
    throw Error("Claim review status must be APPROVED, PENDING, or REJECTED");
  reviewer = String(reviewer ?? "").trim();
  notes = String(notes ?? "").trim();
  if (reviewer.length < 2) throw Error("Enter the human reviewer's name");
  if (notes.length > 2000)
    throw Error("Review notes must be at most 2000 characters");
  const knowledge = readKnowledge();
  const entry = knowledge.entries.find((item) => item.claimId === claimId);
  if (!entry) throw Error(`Unknown claim ${claimId}`);
  if (status === "APPROVED") {
    const current = findingsFromContentReport();
    const hasError = current.findings.some(
      (finding) =>
        finding.classification === "ERROR" &&
        (finding.lessonAssociations ?? []).some((association) =>
          entry.lessonAssociations.some(
            (claimAssociation) =>
              claimAssociation.lessonId === association.lessonId &&
              claimAssociation.claimPath === association.claimPath,
          ),
        ),
    );
    if (hasError)
      throw Error("An unresolved deterministic ERROR blocks claim approval");
  }
  const result = applyClaimDecision(knowledge, readReviewFile(), {
    claimId,
    status,
    reviewer,
    notes,
  });
  const { reviewFile, entry: updated } = result;
  atomicJson(KNOWLEDGE_PATH, knowledgeFileSchema.parse(knowledge));
  atomicJson(REVIEW_PATH, reviewFileSchema.parse(reviewFile));
  return { entry: updated, report: makeReviewReport(knowledge, reviewFile) };
}

function applyClaimDecision(
  knowledge,
  reviewFile,
  { claimId, status, reviewer, notes = "" },
  now = new Date().toISOString(),
) {
  if (!["APPROVED", "PENDING", "REJECTED"].includes(status))
    throw Error("Claim review status must be APPROVED, PENDING, or REJECTED");
  reviewer = String(reviewer ?? "").trim();
  notes = String(notes ?? "").trim();
  if (reviewer.length < 2) throw Error("Enter the human reviewer's name");
  if (notes.length > 2000)
    throw Error("Review notes must be at most 2000 characters");
  const nextKnowledge = structuredClone(knowledge);
  const nextReviewFile = structuredClone(reviewFile);
  const entryIndex = nextKnowledge.entries.findIndex(
    (entry) => entry.claimId === claimId,
  );
  if (entryIndex < 0) throw Error(`Unknown claim ${claimId}`);
  const entry = nextKnowledge.entries[entryIndex];
  const previousStatus = entry.reviewStatus;
  const updated = knowledgeEntrySchema.parse({
    ...entry,
    reviewStatus: status,
    reviewer,
    reviewDate: now,
    reviewNotes: notes,
  });
  nextKnowledge.entries[entryIndex] = updated;
  nextReviewFile.history.push({
    event: "claim-review",
    claimId,
    lessonId: null,
    previousStatus,
    newStatus: status,
    reviewer,
    timestamp: now,
    contentVersion: entry.version,
    contentHash: entry.contentHash,
    revision: null,
    notes,
  });
  return {
    knowledge: nextKnowledge,
    reviewFile: nextReviewFile,
    entry: updated,
  };
}

function requireRenderedLesson(lessonId) {
  const readiness = getLessonReadiness();
  const item = readiness.find((lesson) => lesson.lessonId === lessonId);
  if (!item) throw Error(`Unknown lesson ${lessonId}`);
  if (!item.mediaValid)
    throw Error("Lesson must have valid rendered video, audio, and captions");
  if (item.validationErrors)
    throw Error("Unresolved ERROR findings block lesson review");
  const entry = getCatalog().find(
    (candidate) => candidate.lesson?.id === lessonId,
  );
  if (!entry) throw Error("Lesson does not have a visual catalog entry");
  return { item, entry };
}

function recordVisualReview({ lessonId, reviewer, notes }) {
  reviewer = String(reviewer ?? "").trim();
  notes = String(notes ?? "").trim();
  if (reviewer.length < 2) throw Error("Enter the human reviewer's name");
  if (notes.length < 8)
    throw Error("Describe the visual, audio, and caption review");
  const { item, entry } = requireRenderedLesson(lessonId);
  const reviewFile = readReviewFile();
  const timestamp = new Date().toISOString();
  reviewFile.history.push({
    event: "lesson-visual-review",
    claimId: null,
    lessonId,
    previousStatus: null,
    newStatus: null,
    reviewer,
    timestamp,
    contentVersion: null,
    contentHash: null,
    revision: entry.revision,
    notes,
  });
  atomicJson(REVIEW_PATH, reviewFileSchema.parse(reviewFile));
  return {
    lesson: item,
    review: reviewFile.history.at(-1),
    report: makeReviewReport(readKnowledge(), reviewFile),
  };
}

function updateApprovalsFile(lessonId, revision, reviewer) {
  const file = path.join(ROOT, "curriculum/approvals.json");
  const original = fs.readFileSync(file, "utf8");
  const approvals = JSON.parse(original);
  const previous = approvals[lessonId];
  approvals[lessonId] = { revision, reviewer, confirmed: true };
  atomicJson("curriculum/approvals.json", approvals);
  const previousDraftOnly = process.env.VISUAL_DRAFT_ONLY;
  try {
    delete process.env.VISUAL_DRAFT_ONLY;
    require("../../animations/register.cjs").register(lessonId);
  } catch (error) {
    if (previous) approvals[lessonId] = previous;
    else delete approvals[lessonId];
    atomicJson("curriculum/approvals.json", approvals);
    throw error;
  } finally {
    if (previousDraftOnly !== undefined)
      process.env.VISUAL_DRAFT_ONLY = previousDraftOnly;
  }
}

function approveLesson({ lessonId, reviewer, notes }) {
  reviewer = String(reviewer ?? "").trim();
  notes = String(notes ?? "").trim();
  if (reviewer.length < 2) throw Error("Enter the human reviewer's name");
  if (notes.length < 8) throw Error("Record the final lesson approval notes");
  const { item, entry } = requireRenderedLesson(lessonId);
  const knowledge = readKnowledge();
  const requiredClaims = knowledge.entries.filter((claim) =>
    claim.lessonAssociations.some(
      (association) => association.lessonId === lessonId,
    ),
  );
  if (
    !requiredClaims.length ||
    requiredClaims.some((claim) => claim.reviewStatus !== "APPROVED")
  )
    throw Error(
      "Every factual claim used by this lesson must be explicitly approved first",
    );
  if (!item.visualReviewed)
    throw Error(
      "Record human visual review for the current video revision first",
    );
  if (!item.eligibleForApproval)
    throw Error(`Lesson is blocked: ${item.blockedReasons.join("; ")}`);

  updateApprovalsFile(lessonId, entry.revision, reviewer);
  const manifest = readManifest();
  const record = manifest.lessons[item.curriculumLessonId];
  if (!record) throw Error("Production manifest record is missing");
  record.status = "approved";
  record.reviewer = reviewer;
  record.approvalRevision = entry.revision;
  record.approvedAt = new Date().toISOString();
  writeManifest(manifest);

  const reviewFile = readReviewFile();
  reviewFile.history.push({
    event: "lesson-approved",
    claimId: null,
    lessonId,
    previousStatus: item.productionStatus,
    newStatus: "APPROVED",
    reviewer,
    timestamp: new Date().toISOString(),
    contentVersion: null,
    contentHash: null,
    revision: entry.revision,
    notes,
  });
  atomicJson(REVIEW_PATH, reviewFileSchema.parse(reviewFile));
  return {
    lesson: getLessonReadiness(readKnowledge(), reviewFile).find(
      (candidate) => candidate.lessonId === lessonId,
    ),
  };
}

function issueReviewSession(
  configuredToken = process.env.CURRICULUM_REVIEW_TOKEN,
  now = Date.now(),
) {
  if (!configuredToken || configuredToken.length < 24)
    throw Error("Review token is not configured");
  const issuedAt = String(now);
  const signature = crypto
    .createHmac("sha256", configuredToken)
    .update(`curriculum-review-session:v1:${issuedAt}`)
    .digest("hex");
  return `${issuedAt}.${signature}`;
}

function validateReviewSession(
  session,
  configuredToken = process.env.CURRICULUM_REVIEW_TOKEN,
  now = Date.now(),
) {
  if (!configuredToken || configuredToken.length < 24) return false;
  const match = /^(\d{13})\.([a-f0-9]{64})$/.exec(session ?? "");
  if (!match) return false;
  const issuedAt = Number(match[1]);
  const age = now - issuedAt;
  if (age < 0 || age > REVIEW_SESSION_MAX_AGE_SECONDS * 1000) return false;
  const expected = Buffer.from(
    crypto
      .createHmac("sha256", configuredToken)
      .update(`curriculum-review-session:v1:${match[1]}`)
      .digest("hex"),
  );
  const supplied = Buffer.from(match[2]);
  return (
    supplied.length === expected.length &&
    crypto.timingSafeEqual(supplied, expected)
  );
}

function isLocalReviewOrigin(origin, host) {
  if (!origin || !host) return false;
  let parsedOrigin;
  let parsedHost;
  try {
    parsedOrigin = new URL(origin);
    parsedHost = new URL(`http://${host}`);
  } catch {
    return false;
  }
  const loopback = new Set(["localhost", "127.0.0.1", "[::1]"]);
  return (
    parsedOrigin.host === parsedHost.host &&
    loopback.has(parsedOrigin.hostname) &&
    ["http:", "https:"].includes(parsedOrigin.protocol)
  );
}

function authorizeReviewRequest(
  { authorization, sessionCookie, origin, host },
  configuredToken = process.env.CURRICULUM_REVIEW_TOKEN,
) {
  if (!configuredToken || configuredToken.length < 24)
    return { ok: false, reason: "Review token is not configured" };
  const expected = Buffer.from(configuredToken);
  const supplied = authorization?.startsWith("Bearer ")
    ? Buffer.from(authorization.slice(7))
    : Buffer.alloc(0);
  const bearerMatches =
    supplied.length === expected.length &&
    crypto.timingSafeEqual(supplied, expected);
  if (!bearerMatches && !validateReviewSession(sessionCookie, configuredToken))
    return { ok: false, reason: "Invalid review token" };
  if (!isLocalReviewOrigin(origin, host))
    return {
      ok: false,
      reason: "Review changes are limited to same-origin loopback requests",
    };
  return { ok: true, reason: "authorized" };
}

function dashboard() {
  const knowledge = readKnowledge();
  const reviewFile = readReviewFile();
  return {
    knowledge,
    report: makeReviewReport(knowledge, reviewFile),
    history: reviewFile.history,
  };
}

module.exports = {
  CURRICULUM_ID,
  KNOWLEDGE_PATH,
  REVIEW_PATH,
  CLAIM_TYPES,
  STATUSES,
  REVIEW_SESSION_MAX_AGE_SECONDS,
  REVIEW_SESSION_COOKIE,
  associationSchema,
  knowledgeEntrySchema,
  knowledgeFileSchema,
  reviewFileSchema,
  classifyClaim,
  claimFromFinding,
  applyClaimDecision,
  syncKnowledgeBase,
  makeReviewReport,
  writeReviewReport,
  recordClaimDecision,
  recordVisualReview,
  approveLesson,
  issueReviewSession,
  validateReviewSession,
  isLocalReviewOrigin,
  authorizeReviewRequest,
  dashboard,
};
