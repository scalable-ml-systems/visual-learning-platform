const test = require("node:test");
const assert = require("node:assert/strict");
const report =
  require("../curriculum/.production/content-validation.json").current;
const contentReport = require("../scripts/curriculum/content-report.cjs");
const engine = require("../scripts/curriculum/knowledge.cjs");
const register = require("../animations/register.cjs");

function approvedVersion(entry) {
  return {
    ...entry,
    reviewStatus: "APPROVED",
    reviewer: "Parent Reviewer",
    reviewDate: "2026-12-29T12:00:00.000Z",
  };
}

test("duplicate claims merge while preserving every lesson and claim path", () => {
  const initial = report.findings.find(
    (finding) => finding.classification === "REVIEW",
  );
  const duplicate = {
    ...initial,
    lessonId: "second-lesson",
    claimPath: "concept.explanation",
  };
  const merged = contentReport.deduplicate([initial, duplicate]);
  assert.equal(merged.length, 1);
  assert.deepEqual(
    new Set(merged[0].lessonIds),
    new Set([initial.lessonId, "second-lesson"]),
  );
  assert.equal(merged[0].lessonAssociations.length, 2);
});

test("extracted claims remain pending until an explicit named approval", () => {
  const finding = report.findings.find(
    (item) => item.classification === "REVIEW",
  );
  const entry = engine.claimFromFinding(finding, [], new Map()).entry;
  assert.equal(entry.reviewStatus, "PENDING");
  assert.equal(entry.reviewer, null);
  const knowledge = {
    schemaVersion: 1,
    curriculumId: "matter-and-energy",
    generatedAt: "2026-12-29T12:00:00.000Z",
    entries: [entry],
    instructionalStatements: [],
  };
  const reviewFile = {
    schemaVersion: 1,
    curriculumId: "matter-and-energy",
    history: [],
  };
  assert.throws(
    () =>
      engine.applyClaimDecision(knowledge, reviewFile, {
        claimId: entry.claimId,
        status: "APPROVED",
        reviewer: "",
      }),
    /reviewer/,
  );
  const decision = engine.applyClaimDecision(
    knowledge,
    reviewFile,
    {
      claimId: entry.claimId,
      status: "APPROVED",
      reviewer: "A Parent",
      notes: "Verified wording, source section, and conditions.",
    },
    "2026-12-29T13:00:00.000Z",
  );
  assert.equal(decision.entry.reviewStatus, "APPROVED");
  assert.equal(decision.entry.reviewer, "A Parent");
  assert.equal(decision.reviewFile.history.length, 1);
  assert.equal(knowledge.entries[0].reviewStatus, "PENDING");
  assert.equal(reviewFile.history.length, 0);
  const rejection = engine.applyClaimDecision(
    decision.knowledge,
    decision.reviewFile,
    {
      claimId: entry.claimId,
      status: "REJECTED",
      reviewer: "A Parent",
      notes: "The source does not support the sentence.",
    },
    "2026-12-29T14:00:00.000Z",
  );
  assert.equal(rejection.reviewFile.history.length, 2);
  assert.equal(rejection.reviewFile.history[1].previousStatus, "APPROVED");
  assert.equal(rejection.reviewFile.history[1].newStatus, "REJECTED");
});

test("approved claims reuse only an identical content, context, and evidence hash", () => {
  const finding = report.findings.find(
    (item) => item.classification === "REVIEW",
  );
  const first = engine.claimFromFinding(finding, [], new Map()).entry;
  const approved = approvedVersion(first);
  const reused = engine.claimFromFinding(finding, [approved], new Map()).entry;
  assert.equal(reused.reviewStatus, "APPROVED");
  assert.equal(reused.contentHash, approved.contentHash);
  assert.equal(reused.version, approved.version);
});

test("changed scientific meaning, numeric values, and negation stale an inherited approval", () => {
  const finding = report.findings.find(
    (item) => item.classification === "REVIEW",
  );
  const approved = approvedVersion(
    engine.claimFromFinding(finding, [], new Map()).entry,
  );
  for (const changedClaim of [
    `It is false that ${finding.claim}`,
    `${finding.claim} The measured value is 50°C.`,
    `The opposite is true: ${finding.claim}`,
  ]) {
    const changed = engine.claimFromFinding(
      { ...finding, claim: changedClaim },
      [approved],
      new Map(),
    );
    assert.equal(changed.entry.claimId, approved.claimId);
    assert.equal(changed.entry.reviewStatus, "STALE");
    assert.ok(changed.staleEvent);
  }
});

test("context or supporting evidence changes invalidate an otherwise matching claim", () => {
  const finding = report.findings.find(
    (item) => item.classification === "REVIEW",
  );
  const approved = approvedVersion(
    engine.claimFromFinding(finding, [], new Map()).entry,
  );
  const changedContext = engine.claimFromFinding(
    {
      ...finding,
      supportingEvidence: `${finding.supportingEvidence} At a different pressure.`,
    },
    [approved],
    new Map(),
  );
  assert.equal(changedContext.entry.reviewStatus, "STALE");
  assert.notEqual(changedContext.entry.contentHash, approved.contentHash);
});

test("rejected unchanged claims remain rejected and do not become lesson-ready", () => {
  const finding = report.findings.find(
    (item) => item.classification === "REVIEW",
  );
  const pending = engine.claimFromFinding(finding, [], new Map()).entry;
  const rejected = {
    ...pending,
    reviewStatus: "REJECTED",
    reviewer: "Parent Reviewer",
    reviewDate: "2026-12-29T12:00:00.000Z",
  };
  const rebuilt = engine.claimFromFinding(finding, [rejected], new Map()).entry;
  assert.equal(rebuilt.reviewStatus, "REJECTED");
});

test("unauthorized, bad-origin, and non-loopback review requests are rejected", () => {
  const token = "review-token-that-is-long-enough-for-local-use-123456";
  const valid = {
    authorization: `Bearer ${token}`,
    origin: "http://localhost:3000",
    host: "localhost:3000",
  };
  assert.equal(engine.authorizeReviewRequest(valid, token).ok, true);
  assert.equal(
    engine.authorizeReviewRequest({ ...valid, authorization: null }, token).ok,
    false,
  );
  assert.equal(
    engine.authorizeReviewRequest(
      { ...valid, authorization: "Bearer wrong" },
      token,
    ).ok,
    false,
  );
  assert.equal(
    engine.authorizeReviewRequest(
      { ...valid, origin: "http://192.168.1.2:3000", host: "192.168.1.2:3000" },
      token,
    ).ok,
    false,
  );
  assert.equal(engine.authorizeReviewRequest(valid, undefined).ok, false);
});

test("signed review sessions are valid for 30 days and bind to the configured token", () => {
  const token = "review-token-that-is-long-enough-for-local-use-123456";
  const issuedAt = Date.parse("2026-12-29T12:00:00.000Z");
  const session = engine.issueReviewSession(token, issuedAt);
  assert.equal(
    engine.validateReviewSession(session, token, issuedAt + 29 * 86400000),
    true,
  );
  assert.equal(
    engine.validateReviewSession(session, token, issuedAt + 30 * 86400000),
    true,
  );
  assert.equal(
    engine.validateReviewSession(session, token, issuedAt + 30 * 86400000 + 1),
    false,
  );
  assert.equal(
    engine.validateReviewSession(session, `${token}-different`, issuedAt),
    false,
  );
  const currentSession = engine.issueReviewSession(token);
  assert.equal(
    engine.authorizeReviewRequest(
      {
        authorization: null,
        sessionCookie: currentSession,
        origin: "http://localhost:3000",
        host: "localhost:3000",
      },
      token,
    ).ok,
    true,
  );
  assert.equal(
    engine.authorizeReviewRequest(
      {
        authorization: null,
        sessionCookie: session,
        origin: "https://example.com",
        host: "example.com",
      },
      token,
    ).ok,
    false,
  );
});

test("draft entries stay out of the approved learner catalog until exact approval", () => {
  const approval = {
    revision: "a".repeat(64),
    reviewer: "Parent Reviewer",
    confirmed: true,
  };
  assert.deepEqual(
    register.registrationFor(approval, approval.revision, true),
    { status: "draft", reviewer: null },
  );
  assert.deepEqual(register.registrationFor(approval, "b".repeat(64), false), {
    status: "draft",
    reviewer: null,
  });
  assert.deepEqual(
    register.registrationFor(approval, approval.revision, false),
    { status: "approved", reviewer: "Parent Reviewer" },
  );
});

test("current nine lesson extraction preserves the 269 finding baseline", () => {
  assert.equal(report.reconciliation.reviewTotal, 269);
  assert.equal(report.reconciliation.uniqueWarningTotal, 260);
  assert.equal(report.reconciliation.duplicateOccurrences, 9);
});

test("parent review dashboard lists mathematics lessons by subject and unit", () => {
  const dashboard = engine.dashboard();
  const lessons = dashboard.report.lessonReadiness;
  const count = (subject, unit) =>
    lessons.filter(
      (lesson) => lesson.subject === subject && lesson.curriculumUnit === unit,
    ).length;
  assert.equal(count("Mathematics", "Fractions"), 6);
  assert.equal(count("Mathematics", "Ratios and Unit Rates"), 4);
  assert.equal(count("Mathematics", "Proportional Relationships"), 4);
  assert.equal(count("Mathematics", "Percentages"), 4);
  assert.equal(count("Mathematics", "Algebra and Equations"), 6);
  assert.equal(count("Mathematics", "Linear Functions"), 5);
  const fractions = lessons.filter(
    (lesson) =>
      lesson.subject === "Mathematics" && lesson.curriculumUnit === "Fractions",
  );
  assert.ok(fractions.every((lesson) => lesson.previewUrl));
  assert.ok(
    fractions.every((lesson) => lesson.productionStatus !== "approved"),
  );
});
