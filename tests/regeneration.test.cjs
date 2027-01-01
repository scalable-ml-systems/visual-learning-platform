const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  discover,
  parseArgs,
  chooseStatus,
  candidateFilesValid,
  candidateMatchesInput,
  MAX_RETRIES,
} = require("../scripts/curriculum/regenerate.cjs");

assert.equal(
  discover().length,
  19,
  "catalog plus existing Equivalent Fractions route are discovered",
);
assert.equal(new Set(discover().map((row) => row.lesson.id)).size, 19);
assert.deepEqual(parseArgs(["--all", "--dry-run"]), {
  all: true,
  dryRun: true,
  resume: false,
  failed: false,
});
assert.equal(parseArgs(["--all", "--resume"]).resume, true);
assert.equal(MAX_RETRIES, 2);
assert.throws(() => parseArgs(["--resume", "--failed"]));

assert.equal(
  chooseStatus({ summary: { ERROR: 1, REVIEW: 0, UNCHECKED: 0 } }),
  "QA_FAILED",
);
assert.equal(
  chooseStatus({
    summary: { ERROR: 0, REVIEW: 1, UNCHECKED: 0 },
    instructional: { reviews: 1 },
  }),
  "NEEDS_REVIEW",
);
assert.equal(
  chooseStatus({
    summary: { ERROR: 0, REVIEW: 0, UNCHECKED: 0 },
    instructional: { reviews: 0 },
  }),
  "RENDERED",
);

const temp = fs.mkdtempSync(path.join(os.tmpdir(), "regen-candidate-"));
try {
  const names = [
    "final.mp4",
    "poster.jpg",
    "captions.vtt",
    "voice.wav",
    "timeline.json",
    "candidate-qa.json",
  ];
  for (const name of names) fs.writeFileSync(path.join(temp, name), name);
  assert.equal(candidateFilesValid(temp), true);
  assert.equal(
    candidateMatchesInput(
      { inputHash: "matching", candidateFolder: temp },
      "matching",
      temp,
    ),
    true,
  );
  assert.equal(
    candidateMatchesInput(
      { inputHash: "stale", candidateFolder: temp },
      "matching",
      temp,
    ),
    false,
    "changed inputs invalidate candidate cache",
  );
  fs.rmSync(path.join(temp, "final.mp4"));
  assert.equal(
    candidateFilesValid(temp),
    false,
    "missing candidate video is rejected",
  );
  fs.writeFileSync(path.join(temp, "final.mp4"), "");
  assert.equal(
    candidateFilesValid(temp),
    false,
    "empty/corrupt candidate files are rejected",
  );
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}

const route = fs.readFileSync(
  path.join(__dirname, "../app/review/visual/[id]/page.tsx"),
  "utf8",
);
assert.match(route, /candidateLesson/);
assert.match(route, /CandidateReviewSummary/);
assert.doesNotMatch(
  fs.readFileSync(
    path.join(__dirname, "../scripts/curriculum/regenerate.cjs"),
    "utf8",
  ),
  /approvals\.json.*write|approveLesson/,
);
console.log(
  "Curriculum regeneration: inventory, retries, cache invalidation, candidate integrity and approval isolation passed.",
);
