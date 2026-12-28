const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const audit = require("../animations/curriculum.cjs");
const approval = require("../animations/register.cjs");
const validate = require("../animations/validate.cjs");
const brief = require("../animations/brief.cjs");
const input = require("../curriculum/adding-fractions.json");
const draft = require("../lessons/adding-fractions-video.json");
const source = fs.readFileSync("animations/adding_fractions.py", "utf8");
const catalog = require("../lessons/visual-catalog.json");
test("water draft uses the structured brief, calculated sum and measured cues", () => {
  const lesson = validate(draft.id, true);
  const entry = catalog.find((e) => e.lesson.id === lesson.id);
  assert.deepEqual(entry.lesson, lesson);
  assert.deepEqual(entry.report, audit(lesson, input, source));
  assert.ok(brief(lesson.id).includes("convertedLeft"));
  assert.equal(
    entry.timing.flat().length,
    lesson.scenes.flatMap((s) => s.lines).length,
  );
  assert.equal(lesson.expectedAnswers.length, 3);
  assert.equal(lesson.durationSeconds, 180);
});
test("reject incorrect math, stale standards, units, definitions and broken storyboards", () => {
  for (const change of [
    (l) => {
      l.calculation.sum.numerator = 2;
    },
    (l) => {
      l.calculation.convertedLeft.numerator = 1;
    },
    (l) => {
      l.units = ["gallons"];
    },
    (l) => {
      l.vocabulary[0].meaning = "different";
    },
    (l) => {
      l.curriculumStandard = "other";
    },
    (l) => {
      l.scenes[0].lines.pop();
    },
    (l) => {
      l.scenes[0].storyboard[0].action = "missing";
    },
    (l) => {
      l.scenes[0].storyboard[0].reference = "missing";
    },
    (l) => {
      l.expectedAnswers[2] = "1/4 liter";
    },
  ]) {
    const lesson = structuredClone(draft);
    change(lesson);
    assert.throws(() => audit(lesson, input, source));
  }
});
test("unsupported science claims go to human review", () => {
  const lesson = structuredClone(draft);
  const science = structuredClone(input);
  science.id = lesson.id = "motion";
  science.subject = lesson.subject = "Science";
  delete science.fractionAddition;
  delete lesson.calculation;
  lesson.scenes[0].lines[0] = "Unsubstantiated statement.";
  const report = audit(lesson, science, source);
  assert.ok(report.issues.some((s) => s.includes("Unsubstantiated")));
});
test("approval requires a named person confirming the exact revision", () => {
  const record = { reviewer: "Test reviewer", revision: "a", confirmed: true };
  assert.equal(approval(undefined, "a").status, "draft");
  assert.equal(approval({ ...record, reviewer: " " }, "a").status, "draft");
  assert.equal(approval({ ...record, confirmed: false }, "a").status, "draft");
  assert.equal(approval(record, "a").status, "approved");
  assert.equal(approval(record, "b").status, "draft");
});
