const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const validate = require("../animations/validate.cjs");
const { visualLessonSchema } = require("../lib/visualLessonSchema.ts");
const pizza = require("../lessons/equivalent-fractions-video.json");

test("migrated visual lesson has matching local media and timed narration", () => {
  assert.deepEqual(validate(pizza.id, true), pizza);
  assert.equal(pizza.durationSeconds, 90);
});

test("lesson duration follows measured narration instead of a fixed range", () => {
  const science = {
    ...pizza,
    id: "motion",
    subject: "Science",
    durationSeconds: 180,
    wordProblem: undefined,
    reviewQuestions: undefined,
    video: "/videos/motion.mp4",
    captions: "/videos/motion.vtt",
    poster: "/videos/motion.jpg",
  };
  for (const durationSeconds of [75.25, 90, 180, 300, 301])
    visualLessonSchema.parse({ ...science, durationSeconds });
  for (const durationSeconds of [0, -1])
    assert.equal(
      visualLessonSchema.safeParse({ ...science, durationSeconds }).success,
      false,
    );
});

test("shared pacing values support short pauses and line-level classifications", () => {
  const pacing = require("../animations/pacing.json");
  assert.deepEqual(pacing.pausesSeconds, {
    sentence: 0.4,
    concept: 0.6,
    definition: 1,
    question: 1,
    sceneTransition: 0.5,
    finalSummary: 1,
  });
  const periodic = require("../lessons/periodic-table-video.json");
  assert.ok(
    periodic.scenes.every(
      (scene) => scene.pauseTypes?.length === scene.lines.length,
    ),
  );
  assert.equal(periodic.durationSeconds, 75.25);
  assert.equal(periodic.narration.speed, 0.8);
});

test("rejects empty content, unsafe paths, wrong assets and invalid narration", () => {
  for (const change of [
    { vocabulary: [] },
    { scenes: [] },
    { scenes: [{ title: "A", lines: [" "] }] },
    { gradeLevel: 13 },
    { narration: { voice: "af_heart", speed: 0 } },
    { video: "https://example.com/file.mp4" },
    { poster: "/videos/wrong.jpg" },
    { animation: { source: "../scene.py", scene: "Scene" } },
  ]) {
    assert.equal(
      visualLessonSchema.safeParse({ ...pizza, ...change }).success,
      false,
    );
  }
  assert.throws(() => validate("../equivalent-fractions"));
});

test("detects missing files and corrupt media before release", (t) => {
  const read = fs.readFileSync;
  let badFile;
  let missing;
  t.mock.method(fs, "readFileSync", (path, ...args) => {
    if (path !== badFile) return read(path, ...args);
    if (missing) throw Error("Missing asset");
    return args.length ? "invalid" : Buffer.from("invalid");
  });
  for (const name of [
    `animations/${pizza.animation.source}`,
    ...["video", "captions", "poster"].map((key) => `public${pizza[key]}`),
  ]) {
    badFile = name;
    missing = true;
    assert.throws(() => validate(pizza.id, true), /Missing asset/);
    missing = false;
    assert.throws(() => validate(pizza.id, true), /Invalid|Missing Manim/);
  }
});

test("science and math share accessible native controls and start paused", () => {
  const { createElement } = require("react");
  const { renderToStaticMarkup } = require("react-dom/server");
  const Player =
    require("../.next/tests/components/VisualLessonPlayer.js").default;
  for (const lesson of [
    pizza,
    {
      ...pizza,
      subject: "Science",
      title: "Motion",
      wordProblem: undefined,
      reviewQuestions: undefined,
      durationSeconds: 180,
    },
  ]) {
    const markup = renderToStaticMarkup(
      createElement(Player, { lesson: visualLessonSchema.parse(lesson) }),
    );
    assert.ok(markup.includes(`aria-label="${lesson.title}"`));
    assert.ok(markup.includes('kind="captions"'));
    assert.match(markup, /<video [^>]*controls/);
    assert.doesNotMatch(markup, /autoplay/i);
    assert.equal(
      markup.includes("Who ate more pizza?"),
      Boolean(lesson.wordProblem),
    );
  }
});
