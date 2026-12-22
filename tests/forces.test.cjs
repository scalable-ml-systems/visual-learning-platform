const assert = require("node:assert/strict");
const { test } = require("node:test");
const { motionFromRest } = require("../.next/tests/lib/motionScience");
const { loadLesson } = require("../.next/tests/lib/loadLesson");
const { lessonSchema } = require("../.next/tests/lib/lessonSchema");

test("constant net force produces acceleration and speed from rest", () => {
  for (const [mass, netForce, time, acceleration, finalSpeed] of [
    [2, 2, 2, 1, 2],
    [2, 4, 2, 2, 4],
    [4, 4, 2, 1, 2],
    [4, 2, 2, 0.5, 1],
    [3, 0, 4, 0, 0],
    [2, 3, 3, 1.5, 4.5],
  ]) {
    assert.deepEqual(motionFromRest({ mass, netForce }, time), {
      acceleration,
      finalSpeed,
      distance: (finalSpeed * time) / 2,
    });
  }
});

test("both registered lessons load and prediction inputs match the evidence", () => {
  assert.equal(
    loadLesson("forces-and-motion").levels[0].steps[0].visual.scene,
    "car",
  );
  const lesson = loadLesson("forces");
  assert.equal(lesson.standard.code, "8.MS-PS2-2");
  const expected = [
    ["discover", "robots", [2, 4]],
    ["understand", "robots", [2, 4]],
    ["apply", "carts", [2, 1]],
  ];
  lesson.levels.forEach(({ id, steps }, index) => {
    const [level, scene, speeds] = expected[index];
    assert.equal(id, level);
    assert.equal(steps.length, [3, 3, 7][index]);
    const [question, answer] = steps
      .filter((s) => s.visual.phase)
      .map((s) => s.visual);
    assert.equal(question.scene, scene);
    assert.equal(question.phase, "predict");
    assert.equal(question.duration, 2);
    assert.deepEqual(answer, {
      ...question,
      setup: answer.setup,
      phase: "reveal",
    });
    assert.deepEqual(
      answer.objects.map((o) => motionFromRest(o, answer.duration).finalSpeed),
      speeds,
    );
  });
});

test("validation rejects invalid scenes, phases, durations, pairs and physical inputs", () => {
  const lesson = loadLesson("forces");
  const visual = lesson.levels[0].steps[1].visual;
  const [a, b] = visual.objects;
  for (const change of [
    { scene: "unknown" },
    { scene: "car" },
    { phase: "skip" },
    { duration: 0 },
    { duration: -1 },
    { objects: [a] },
    { objects: [a, b, b] },
    { objects: [{ ...a, mass: 0 }, b] },
    { objects: [a, { ...b, netForce: -1 }] },
  ]) {
    const invalid = structuredClone(lesson);
    invalid.levels[0].steps[1].visual = { ...visual, ...change };
    assert.equal(lessonSchema.safeParse(invalid).success, false);
  }
});

test("experiment limits, zero force and quadratic distance from rest", () => {
  for (const [mass, netForce, acceleration, finalSpeed, distance] of [
    [2, 0, 0, 0, 0],
    [2, 10, 5, 10, 10],
    [1, 6, 6, 12, 12],
    [6, 6, 1, 2, 2],
    [5, 6, 1.2, 2.4, 2.4],
  ]) {
    const input = { mass, netForce };
    assert.deepEqual(motionFromRest(input, 2), {
      acceleration,
      finalSpeed,
      distance,
    });
    assert.equal(motionFromRest(input, 1).distance, distance / 4);
    assert.equal(motionFromRest(input, 0).distance, 0);
  }
});

test("experiment validation rejects out-of-range settings and changed controls", () => {
  for (const [index, changes] of [
    [5, [{ initial: -1 }, { initial: 11 }, { mass: 3 }, { duration: 1 }]],
    [6, [{ initial: 0 }, { initial: 7 }, { netForce: 0 }, { minimum: 0 }]],
  ]) {
    for (const change of changes) {
      const lesson = loadLesson("forces");
      Object.assign(lesson.levels[2].steps[index].visual, change);
      assert.equal(lessonSchema.safeParse(lesson).success, false);
    }
  }
});
