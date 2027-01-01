const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const qa = require("../scripts/qa/pacing-quality.cjs");
const instructional = require("../scripts/qa/instructional-quality.cjs");

const lesson = {
  id: "fixture",
  scenes: [
    { lines: ["What do we notice?", "Two fourths equals one half."] },
    { lines: ["A molecule keeps moving."] },
  ],
};
const timeline = [
  {
    start: 0,
    end: 6,
    timing: [
      [0, 2],
      [2.4, 4],
    ],
    pausesAfter: [],
  },
  { start: 6, end: 7.5, timing: [[6, 7]], pausesAfter: [] },
];
const policy = { frameRate: 16 };
const source = qa.sourceAudit(lesson, timeline, policy);
assert.equal(source.wordCount, 13);
assert.equal(
  source.checks.some((item) => item.ruleId === "timeline-structure"),
  true,
);
const fixedAnimationWait = qa.sourceAudit(
  lesson,
  timeline,
  {
    ...policy,
    pauseRangesSeconds: { sceneTransition: { maximum: 1.5 } },
  },
  "self.until(self.cue(4, 1, 1) + 2)\nself.wait(0.4)",
);
assert.equal(
  fixedAnimationWait.checks.some(
    (item) =>
      item.ruleId === "fixed-animation-wait" && item.status === "REVIEW",
  ),
  true,
);
const repeated = {
  id: "repeat-fixture",
  scenes: [
    { lines: ["This same narration repeats.", "This same narration repeats."] },
    { lines: ["A different ending explains it."] },
  ],
};
const duplicateResults = [];
instructional.duplicateFindings(
  repeated,
  instructional.getTextRecords(repeated),
  [],
  duplicateResults,
  "fixture-video.json",
  instructional.loadYaml(
    path.join(__dirname, "../config/instructional-quality.yaml"),
  ),
);
assert.equal(
  duplicateResults.some((item) => item.ruleId === "duplicate-sentence"),
  true,
);

const padded = {
  id: "padding-fixture",
  durationSeconds: 240,
  scenes: [
    { durationSeconds: 120, lines: ["Short narration."] },
    { durationSeconds: 120, lines: ["Another short line."] },
  ],
};
assert.equal(
  qa
    .sourceAudit(padded, null, policy)
    .checks.some((item) => item.ruleId === "legacy-fixed-scene-duration"),
  true,
);
const gap = qa.sourceAudit(
  { id: "gap", scenes: [{ lines: ["A line."] }] },
  [{ start: 0, end: 11, timing: [[0, 1]], pausesAfter: [] }],
  policy,
);
assert.equal(
  gap.checks.some(
    (item) =>
      item.ruleId === "scene-narration-dead-gap" && item.status === "ERROR",
  ),
  true,
);

const questionPause = qa.sourceAudit(
  { id: "question", scenes: [{ lines: ["Think about this."] }] },
  [
    {
      start: 0,
      end: 2.5,
      timing: [[0, 1]],
      pausesAfter: [
        {
          type: "question",
          durationSeconds: 1.5,
          reason: "intentional question pause",
        },
      ],
    },
  ],
  policy,
);
assert.equal(
  questionPause.checks.some(
    (item) => item.ruleId === "scene-narration-dead-gap",
  ),
  false,
);

const cues = [
  { start: 0, end: 2, text: "What do we notice?" },
  { start: 2.4, end: 4, text: "Two fourths equals one half." },
  { start: 6, end: 7, text: "A molecule keeps moving." },
];
assert.equal(
  qa
    .captionAudit(lesson, cues, timeline, 7.5, {
      minimumCaptionSeconds: 0.8,
      maxCaptionWordsPerSecond: 3.5,
      maxCaptionDriftSeconds: 0.2,
    })
    .some((item) => item.status === "ERROR"),
  false,
);
assert.equal(
  qa
    .captionAudit(
      lesson,
      [{ start: 0, end: 10, text: "What do we notice?" }, ...cues.slice(1)],
      timeline,
      7.5,
      {
        minimumCaptionSeconds: 0.8,
        maxCaptionWordsPerSecond: 3.5,
        maxCaptionDriftSeconds: 0.2,
      },
    )
    .some((item) => item.ruleId === "caption-bounds"),
  true,
);
assert.equal(
  qa
    .captionAudit(
      lesson,
      [{ ...cues[0], start: 0.5 }, cues[1], cues[2]],
      timeline,
      7.5,
      {
        minimumCaptionSeconds: 0.8,
        maxCaptionWordsPerSecond: 3.5,
        maxCaptionDriftSeconds: 0.2,
      },
    )
    .some((item) => item.ruleId === "caption-timeline-drift"),
  true,
);
assert.equal(
  qa
    .captionAudit(
      lesson,
      [{ ...cues[0], end: 2.4 }, { ...cues[1], start: 2 }, cues[2]],
      timeline,
      7.5,
      {
        minimumCaptionSeconds: 0.8,
        maxCaptionWordsPerSecond: 3.5,
        maxCaptionDriftSeconds: 0.2,
      },
    )
    .some((item) => item.ruleId === "caption-overlap"),
  true,
);

const spoken = spawnSync(
  "python3",
  [
    path.join(__dirname, "../animations/spoken_forms.py"),
    JSON.stringify([
      "2/4",
      "3/8",
      "2:5",
      "25%",
      "y = 2x + 3",
      "6 N",
      "4 m/s",
      "2 m/s²",
      "50°C",
      "H₂O",
    ]),
  ],
  { encoding: "utf8" },
);
assert.equal(spoken.status, 0, spoken.stderr);
assert.deepEqual(JSON.parse(spoken.stdout), [
  "two fourths",
  "three eighths",
  "two to five",
  "twenty-five percent",
  "y equals two x plus three",
  "six newtons",
  "four meters per second",
  "two meters per second squared",
  "fifty degrees Celsius",
  "H two O",
]);
assert.match(
  qa.normalizationAudit(lesson, [
    "What do we notice?",
    "two fourths equals one half.",
    "A molecule keeps moving.",
  ]).pronunciationEvidence,
  /UNCHECKED/,
);

assert.equal(
  qa.classifySpeechRate(130, {
    narrationWordsPerMinute: {
      minimum: 120,
      maximum: 145,
      severeMinimum: 90,
      severeMaximum: 180,
    },
  }),
  "PASSED",
);
assert.equal(
  qa.classifySpeechRate(200, {
    narrationWordsPerMinute: {
      minimum: 120,
      maximum: 145,
      severeMinimum: 90,
      severeMaximum: 180,
    },
  }),
  "ERROR",
);
assert.equal(qa.durationSync(0, 5).status, "ERROR");

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "pacing-cache-test-"));
const asset = path.join(tempDir, "audio.wav");
fs.writeFileSync(asset, "audio-v1");
const key1 = qa.cacheKey([asset], { version: 2 });
fs.writeFileSync(asset, "audio-v2");
const key2 = qa.cacheKey([asset], { version: 2 });
assert.notEqual(key1, key2, "content edits must invalidate cached pacing QA");
fs.rmSync(tempDir, { recursive: true, force: true });

const summary = qa.summarize(
  [
    {
      lessonId: "natural",
      checks: [{ lessonId: "natural", status: "PASSED", ruleId: "audio" }],
      pausesOverFourSeconds: 0,
      estimatedRemovableDeadTimeSeconds: 0,
      totalSilencePercent: 15,
    },
    {
      lessonId: "forced-padding",
      checks: [
        {
          lessonId: "forced-padding",
          status: "ERROR",
          ruleId: "unexplained-silence",
        },
      ],
      pausesOverFourSeconds: 15,
      estimatedRemovableDeadTimeSeconds: 170,
      totalSilencePercent: 85,
    },
  ],
  "fixture",
);
assert.equal(summary.worstFive[0].lessonId, "forced-padding");

console.log(
  "Pacing QA unit tests passed (padding, dead gaps, intentional pauses, captions, spoken notation, rate, missing audio, and stale cache).",
);
