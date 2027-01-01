const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const qa = require("../scripts/qa/instructional-quality.cjs");
const { planLessons } = require("../scripts/curriculum/build.cjs");

function findDuplicates({ records, domNodes = [], lesson = {} }) {
  const findings = [];
  qa.duplicateFindings(
    { id: "qa-fixture", scenes: [], ...lesson },
    records,
    domNodes,
    findings,
    "fixture.json",
    qa.loadYaml("config/instructional-quality.yaml"),
  );
  return findings;
}

test("detects exact and punctuation-normalized duplicate sentences", () => {
  for (const [left, right] of [
    [
      "The recipe uses two cups of water.",
      "The recipe uses two cups of water.",
    ],
    ["The recipe uses 2 cups of water.", "The recipe uses two cups of water!"],
  ]) {
    const findings = findDuplicates({
      records: [
        {
          location: "importantInformation.0",
          section: "important-information",
          text: left,
        },
        {
          location: "importantInformation.1",
          section: "important-information",
          text: right,
        },
      ],
      domNodes: [{ text: left }, { text: right }],
    });
    assert.equal(
      findings.some((item) => item.severity === "ERROR"),
      true,
    );
    assert.equal(findings[0].ruleId, "duplicate-sentence");
  }
});

test("classifies a final-scene repeat as intentional reinforcement", () => {
  const sentence = "The molecules keep moving in every state of matter.";
  const findings = findDuplicates({
    lesson: { scenes: [{}, {}] },
    records: [
      { location: "scenes.0.lines.0", section: "narration", text: sentence },
      { location: "scenes.1.lines.0", section: "narration", text: sentence },
    ],
  });
  assert.deepEqual(
    findings.map((item) => [item.severity, item.ruleId]),
    [["INFO", "intentional-instructional-reinforcement"]],
  );
});

test("keeps necessary technical vocabulary when a matching definition exists", () => {
  const config = qa.loadYaml("config/instructional-quality.yaml");
  assert.equal(
    qa.isDefinedTerm("kinetic energy", new Set(["kinetic energy"]), config),
    true,
  );
  assert.equal(
    qa.isDefinedTerm(
      "equivalent ratio",
      new Set(["equivalent ratios"]),
      config,
    ),
    true,
  );
  assert.notEqual(
    qa.normalize("Water vapor condenses into liquid."),
    qa.normalize("Water vapor does not condense into liquid."),
  );
});

test("uses existing Zod structures and reports invalid lesson shape", () => {
  const lesson = JSON.parse(
    fs.readFileSync("lessons/states-of-matter-video.json", "utf8"),
  );
  lesson.vocabulary = [];
  const report = qa.inspectLesson(lesson.id, { lesson });
  assert.equal(report.metrics.hasRenderedLearnDom, false);
  assert.equal(report.findings[0].ruleId, "schema-validation");
  assert.equal(report.findings[0].severity, "ERROR");
});

test("checks spoken fraction equivalence with exact rational arithmetic and catches negation", () => {
  const lesson = JSON.parse(
    fs.readFileSync("lessons/equivalent-fractions-video.json", "utf8"),
  );
  assert.equal(qa.validatesSpokenFractionEquivalence(lesson), true);
  lesson.scenes[5].lines[0] =
    "Two fourths and four eighths are not equivalent fractions.";
  assert.equal(qa.validatesSpokenFractionEquivalence(lesson), "contradiction");
});

test("flags long and clause-heavy explanatory sentences for review", () => {
  const lesson = JSON.parse(
    fs.readFileSync("lessons/equivalent-ratios-video.json", "utf8"),
  );
  lesson.concept.meaning =
    "Use a ratio table and double number line to scale a recipe while keeping the relationship between concentrate and water equivalent.";
  const report = qa.inspectLesson(lesson.id, { lesson });
  assert.equal(
    report.findings.some((item) => item.ruleId === "complex-sentence"),
    true,
  );
  assert.equal(
    report.findings.some(
      (item) => item.severity === "ERROR" && item.ruleId === "complex-sentence",
    ),
    false,
  );
});

test("reports empty vocabulary definitions as errors", () => {
  const lesson = JSON.parse(
    fs.readFileSync("lessons/kinetic-molecular-theory-video.json", "utf8"),
  );
  lesson.vocabulary = [{ term: "Temperature", meaning: "  " }];
  const findings = [];
  qa.addStructureFindings(lesson, null, findings, "fixture.json");
  assert.equal(
    findings.some(
      (item) =>
        item.ruleId === "empty-vocabulary-definition" &&
        item.severity === "ERROR",
    ),
    true,
  );
});

test("detects a word problem repeated across rendered lesson components", () => {
  const lesson = JSON.parse(
    fs.readFileSync("lessons/equivalent-ratios-video.json", "utf8"),
  );
  const rendered = qa.renderLearnDom(lesson);
  const normalizedProblem = qa.normalize(
    qa.visible(lesson.wordProblem.context),
  );
  const renderedOccurrences = rendered.nodes.filter(
    (node) => qa.normalize(node.text) === normalizedProblem,
  );
  assert.equal(renderedOccurrences.length, 1);
  const report = qa.inspectLesson(lesson.id, { lesson });
  assert.equal(
    report.findings.some(
      (item) =>
        item.ruleId === "repeated-problem-statement" &&
        item.severity === "ERROR",
    ),
    false,
  );
  assert.equal(
    report.findings.some(
      (item) =>
        item.ruleId === "repeated-problem-statement" &&
        item.severity === "REVIEW",
    ),
    false,
  );
});

test("shows a phenomenon question only once when both word-problem fields match", () => {
  const lesson = JSON.parse(
    fs.readFileSync("lessons/conduction-video.json", "utf8"),
  );
  lesson.wordProblem.question = qa.visible(lesson.wordProblem.context);
  const rendered = qa.renderLearnDom(lesson);
  const normalizedProblem = qa.normalize(
    qa.visible(lesson.wordProblem.context),
  );
  assert.equal(
    rendered.nodes.filter(
      (node) => qa.normalize(node.text) === normalizedProblem,
    ).length,
    1,
  );
});

test("valid mathematics and science lessons can be inspected", () => {
  for (const id of ["equivalent-fractions", "states-of-matter"]) {
    const report = qa.inspectLesson(id);
    assert.equal(report.metrics.hasRenderedLearnDom, true);
    assert.equal(report.metrics.hasNarration, true);
    assert.equal(
      report.findings.some((item) => item.severity === "ERROR"),
      false,
    );
  }
  const ratioReport = qa.inspectLesson("equivalent-ratios");
  assert.equal(
    ratioReport.findings.some(
      (item) =>
        item.severity === "ERROR" && item.ruleId === "visual-fraction-geometry",
    ),
    false,
  );
});

test("deterministic math contradictions enter lesson QA as blocking errors", () => {
  const lesson = JSON.parse(
    fs.readFileSync("lessons/adding-fractions-video.json", "utf8"),
  );
  lesson.calculation.sum = { numerator: 2, denominator: 6 };
  const report = qa.inspectLesson(lesson.id, { lesson });
  assert.equal(
    report.findings.some(
      (item) =>
        item.severity === "ERROR" && item.ruleId === "fraction-calculation",
    ),
    true,
  );
  assert.equal(
    report.validation.mathematicalChecks.find(
      (item) => item.id === "fraction-addition",
    ).status,
    "failed",
  );
});

test("science QA reports evidence traceability separately from knowledge approval", () => {
  const report = qa.inspectLesson("states-of-matter");
  assert.ok(report.validation.sourceClaimsChecked > 0);
  assert.ok(report.validation.knowledgeBase.pendingMatches > 0);
  assert.equal(report.validation.knowledgeBase.approvedMatches, 0);
});

test("production blocks instructional errors but allows review findings", () => {
  const lesson = {
    id: "sample-qa",
    sequence: 1,
    prerequisites: [],
    durationSeconds: 120,
  };
  const options = { curriculumId: "fixture", limit: Infinity };
  const blocked = planLessons({ lessons: [lesson] }, { lessons: {} }, options, {
    [lesson.id]: { summary: { ERROR: 1, REVIEW: 0, INFO: 0 }, inputHash: "x" },
  });
  assert.equal(blocked[0].action, "blocked");
  const reviewOnly = planLessons(
    { lessons: [lesson] },
    { lessons: {} },
    options,
    {
      [lesson.id]: {
        summary: { ERROR: 0, REVIEW: 2, INFO: 0 },
        inputHash: "x",
      },
    },
  );
  assert.equal(reviewOnly[0].action, "render");
});
