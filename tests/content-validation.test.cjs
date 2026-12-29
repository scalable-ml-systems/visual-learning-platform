const assert = require("node:assert/strict");
const test = require("node:test");
const audit = require("../animations/curriculum.cjs");
const {
  deduplicate,
  lessonIds,
} = require("../scripts/curriculum/content-report.cjs");

function reference(overrides = {}) {
  return {
    id: "source",
    source: "https://example.org/science",
    section: "Thermal energy transfer",
    approved: true,
    text: "Thermal energy transfers from the warmer region to the cooler region.",
    ...overrides,
  };
}

test("an explicitly reviewed accurate paraphrase is traceable without similarity scoring", () => {
  const evidence = reference({
    reviewedParaphrases: [
      {
        text: "Energy moves from the warmer area toward the cooler area.",
        reviewer: "Science reviewer",
        reviewedAt: "2026-12-28T12:00:00Z",
        rationale:
          "Reviewed as equivalent wording for the cited transfer relationship.",
      },
    ],
  });
  const result = audit.traceClaim(
    "Energy moves from the warmer area toward the cooler area.",
    { lessonId: "example", claimPath: "concept", references: [evidence] },
  );
  assert.equal(result.finding.classification, "INFO");
  assert.match(result.finding.reviewStatus, /explicitly-reviewed/);
  assert.equal(result.finding.supportingEvidence, evidence.text);
});

test("an unreviewed paraphrase stays in human review even when plausible", () => {
  const result = audit.traceClaim(
    "Energy moves from the warmer area toward the cooler area.",
    {
      lessonId: "example",
      claimPath: "concept",
      references: [reference()],
      preferredReferenceId: "source",
    },
  );
  assert.equal(result.finding.classification, "REVIEW");
  assert.equal(result.finding.category, "unreviewed-paraphrase-or-unsupported");
  assert.match(
    result.finding.reason,
    /Do not infer support from keyword similarity/,
  );
});

test("a normalized exact source excerpt is traceable and punctuation-insensitive", () => {
  const result = audit.traceClaim(
    "Thermal energy transfers from the warmer region to the cooler region!",
    {
      lessonId: "example",
      claimPath: "concept",
      references: [reference()],
    },
  );
  assert.equal(result.finding.classification, "INFO");
  assert.equal(result.finding.category, "exact-source-match");
});

test("incorrect phase-change direction is a deterministic error", () => {
  const findings = audit.deterministicChecks(
    "Freezing changes a solid to a liquid.",
    { lessonId: "example", claimPath: "answer" },
  );
  assert.equal(findings[0].classification, "ERROR");
  assert.equal(findings[0].category, "phase-change-direction");
  assert.deepEqual(
    audit
      .deterministicChecks("Melting changes a solid to a liquid.")
      .map((item) => item.classification),
    [],
  );
});

test("reversed thermal-energy transfer is an error, including a false negation", () => {
  for (const claim of [
    "Thermal energy transfers from the cooler region to the warmer region.",
    "Thermal energy does not move from the warmer region to the cooler region.",
  ]) {
    assert.equal(
      audit.deterministicChecks(claim)[0]?.category,
      "energy-transfer-direction",
    );
    assert.equal(audit.deterministicChecks(claim)[0]?.classification, "ERROR");
  }
});

test("incorrect units and changed measurement values are errors", () => {
  const evidence = reference({
    text: "The warm water is 50°C and the cold water is 10°C.",
  });
  const wrongUnit = audit.deterministicChecks("The warm water is 50°F.", {
    lessonId: "example",
    claimPath: "scene",
    reference: evidence,
  });
  assert.equal(wrongUnit[0]?.classification, "ERROR");
  assert.equal(wrongUnit[0]?.category, "measurement-unit-mismatch");

  const changedValue = audit.deterministicChecks("The warm water is 55°C.", {
    lessonId: "example",
    claimPath: "scene",
    reference: evidence,
  });
  assert.equal(changedValue[0]?.classification, "ERROR");
  assert.equal(changedValue[0]?.category, "measurement-value-mismatch");
});

test("missing evidence remains a review finding and question wording is INFO", () => {
  const result = audit.traceClaim("Particles move faster when warmer.", {
    lessonId: "example",
    claimPath: "claim",
    references: [],
  });
  assert.equal(result.finding.classification, "REVIEW");
  assert.equal(result.finding.category, "missing-evidence");
  assert.equal(result.finding.sourceUrl, null);
});

test("duplicate findings merge lesson associations without losing paths", () => {
  const duplicate = {
    lessonId: "one",
    claimPath: "concept.meaning",
    claim: "Particles are moving.",
    classification: "REVIEW",
    category: "missing-evidence",
    sourceUrl: null,
    reason: "No evidence.",
  };
  const merged = deduplicate([
    duplicate,
    { ...duplicate, lessonId: "two", claimPath: "importantInformation.0" },
  ]);
  assert.equal(merged.length, 1);
  assert.deepEqual(merged[0].lessonIds, ["one", "two"]);
  assert.equal(merged[0].lessonAssociations.length, 2);
});

test("claims with changed supporting excerpts or source sections are not duplicates", () => {
  const base = {
    lessonId: "one",
    claimPath: "concept.meaning",
    claim: "Particles are in constant motion.",
    classification: "REVIEW",
    category: "unreviewed-paraphrase-or-unsupported",
    referenceId: "source",
    sourceUrl: "https://example.org/science",
    sourceSection: "Motion",
    supportingEvidence: "Molecules move constantly.",
    sourceApproved: true,
    reason: "Needs review.",
  };
  const grouped = deduplicate([
    base,
    { ...base, lessonId: "two", claimPath: "concept.explanation" },
    {
      ...base,
      lessonId: "three",
      supportingEvidence: "Particles move at all times.",
    },
    { ...base, lessonId: "four", sourceSection: "Temperature and motion" },
  ]);
  assert.equal(grouped.length, 3);
  assert.equal(
    grouped.find((item) => item.supportingEvidence === base.supportingEvidence)
      .lessonAssociations.length,
    2,
  );
});

test("the unit reevaluation covers all nine lessons", () => {
  assert.equal(lessonIds.length, 9);
  assert.ok(lessonIds.includes("changes-of-state"));
  assert.ok(lessonIds.includes("periodic-table"));
});

test("claim evidence metadata rejects unknown references", () => {
  const { curriculumSchema } = require("../lib/visualLessonSchema.ts");
  const input = require("../curriculum/conduction.json");
  const bad = structuredClone(input);
  bad.claimEvidence[0].reference = "missing-reference";
  assert.equal(curriculumSchema.safeParse(bad).success, false);
  assert.equal(curriculumSchema.safeParse(input).success, true);
});
