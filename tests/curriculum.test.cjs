const test = require("node:test");
const assert = require("node:assert/strict");
const {
  unitSchema,
  analyzeUnit,
  outputs,
  upsertLessonRecord,
} = require("../scripts/curriculum/commands.cjs");
const input = {
  curriculumId: "matter-and-energy-grade8",
  subject: "Physical Science",
  grade: 8,
  unit: "Matter and Energy",
  learningObjectives: ["Explain particle motion."],
  standards: [{ id: "8.MS-PS1-4", lessons: ["ice", "water"] }],
  references: [
    {
      id: "ma-framework",
      source: "https://www.doe.mass.edu/frameworks/scitech/2016-04.pdf",
      title: "MA Science Framework",
      approved: true,
    },
  ],
  instructionalStyle: "Concise and visual.",
  lessons: [
    {
      id: "ice",
      sequence: 1,
      title: "Ice",
      standard: "8.MS-PS1-4",
      prerequisites: [],
      durationSeconds: 240,
      vocabulary: ["matter"],
      assessmentQuestions: 4,
    },
    {
      id: "water",
      sequence: 2,
      title: "Water",
      standard: "8.MS-PS1-4",
      prerequisites: ["ice"],
      durationSeconds: 240,
      vocabulary: ["liquid"],
      assessmentQuestions: 4,
    },
  ],
};
test("valid unit passes schema and standard mapping checks", () => {
  const result = analyzeUnit(input);
  assert.deepEqual(result.errors, []);
  assert.equal(result.unit.lessons.length, 2);
});
test("rejects missing required fields and duplicate lesson IDs", () => {
  const missing = { ...input };
  delete missing.references;
  assert.equal(unitSchema.safeParse(missing).success, false);
  const duplicate = structuredClone(input);
  duplicate.lessons[1].id = duplicate.lessons[0].id;
  assert.ok(
    analyzeUnit(duplicate).errors.some((e) =>
      e.includes("Duplicate lesson ID"),
    ),
  );
});
test("rejects invalid reference metadata and inconsistent standards", () => {
  const badReference = structuredClone(input);
  badReference.references[0].source = "not-a-url";
  assert.equal(unitSchema.safeParse(badReference).success, false);
  const badStandard = structuredClone(input);
  badStandard.lessons[1].standard = "8.MS-PS1-1";
  assert.ok(
    analyzeUnit(badStandard).errors.some((error) =>
      error.includes("standard mapping is inconsistent"),
    ),
  );
});
test("detects missing, forward and circular prerequisites", () => {
  const cycle = structuredClone(input);
  cycle.lessons[0].prerequisites = ["water"];
  const missing = structuredClone(input);
  missing.lessons[1].prerequisites = ["unknown"];
  assert.ok(
    analyzeUnit(cycle).errors.some((e) => e.includes("Circular prerequisite")),
  );
  assert.ok(
    analyzeUnit(missing).errors.some((e) => e.includes("missing prerequisite")),
  );
});
test("detects existing lesson assets without changing them", () => {
  const states = outputs("three-states-of-matter");
  assert.ok(states.specification);
  assert.ok(states.video);
  const produced = outputs("changes-of-state");
  assert.ok(produced.specification);
  assert.equal(produced.video, "/videos/changes-of-state.mp4");
  assert.equal(
    require("../scripts/curriculum/commands.cjs").readManifest().lessons[
      "changes-of-state"
    ].status,
    "needs-review",
  );
});
test("manifest updates preserve completed state and bump versions only for changed input", () => {
  const manifest = {
    version: 1,
    lessons: {
      a: {
        lessonId: "a",
        status: "rendered",
        version: 2,
        inputHash: "x",
        renderInputHash: "render-x",
        narrationDurationSeconds: 240,
        outputPaths: { video: "/a.mp4", preview: "/review/visual/a" },
        validationErrors: [],
        lastUpdated: "then",
      },
    },
  };
  const preserved = upsertLessonRecord(manifest, {
    id: "a",
    inputHash: "x",
    outputPaths: { video: "/a.mp4" },
    now: "later",
  });
  assert.equal(preserved.status, "rendered");
  assert.equal(preserved.renderInputHash, "render-x");
  assert.equal(preserved.outputPaths.preview, "/review/visual/a");
  assert.equal(preserved.narrationDurationSeconds, 240);
  assert.equal(preserved.version, 2);
  assert.equal(preserved.lastUpdated, "later");
  const changed = upsertLessonRecord(manifest, {
    id: "a",
    inputHash: "z",
    outputPaths: {},
    now: "after",
  });
  assert.equal(changed.status, "rendered");
  assert.equal(changed.version, 3);
  assert.deepEqual(changed.validationErrors, []);
  const added = upsertLessonRecord(manifest, {
    id: "b",
    inputHash: "y",
    outputPaths: {},
    now: "now",
  });
  assert.equal(added.status, "planned");
  assert.equal(added.version, 1);
  assert.equal(manifest.lessons.a.status, "rendered");
  const discovered = upsertLessonRecord(manifest, {
    id: "b",
    inputHash: "y",
    outputPaths: { specification: "/b.json" },
    now: "later",
  });
  assert.equal(discovered.status, "authored");
});
