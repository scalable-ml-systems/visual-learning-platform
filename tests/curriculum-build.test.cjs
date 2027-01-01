const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  MAX_RETRIES,
  parseArgs,
  planLessons,
  digestFiles,
  assertPlayableProbe,
  runBatch,
} = require("../scripts/curriculum/build.cjs");
const register = require("../animations/register.cjs");

const lesson = {
  id: "sample-lesson",
  sequence: 1,
  title: "Sample",
  prerequisites: [],
  durationSeconds: 240,
  video: "/videos/sample.mp4",
  poster: "/videos/sample.webp",
  captions: "/videos/sample.vtt",
  animation: { source: "sample.py" },
};
const unit = { lessons: [lesson] };
const details = {
  [lesson.id]: {
    lesson,
    inputHash: "hash-a",
    summary: { ERROR: 0, REVIEW: 2, INFO: 1 },
    report: { findings: [{ classification: "REVIEW", claim: "sample" }] },
    media: { valid: false, reason: "not rendered" },
  },
};
const baseOptions = {
  curriculumId: "sample-unit",
  dryRun: false,
  lessonId: lesson.id,
  resume: false,
  retryFailed: false,
  limit: Infinity,
};

test("batch options parse dry-run, lesson, resume, retry, and limit", () => {
  assert.deepEqual(
    parseArgs([
      "sample-unit",
      "--dry-run",
      "--lesson",
      "sample-lesson",
      "--limit",
      "1",
    ]),
    {
      ...baseOptions,
      dryRun: true,
      limit: 1,
    },
  );
  assert.throws(
    () => parseArgs(["sample-unit", "--resume", "--retry-failed"]),
    /Choose/,
  );
});

test("dry-run plans an eligible draft without mutating manifest or rendering", () => {
  const manifest = { version: 1, lessons: {} };
  let rendered = false;
  let saved = false;
  const result = runBatch(
    { ...baseOptions, dryRun: true },
    {
      unit,
      manifest,
      details,
      render: () => {
        rendered = true;
        return { status: 0 };
      },
      writeManifest: () => {
        saved = true;
      },
      acquireLock: () => () => {},
    },
  );
  assert.equal(result.rows[0].action, "render");
  assert.equal(result.rows[0].validation.REVIEW, 2);
  assert.equal(rendered, false);
  assert.equal(saved, false);
  assert.deepEqual(manifest.lessons, {});
});

test("valid unchanged draft output is skipped and reported without rerendering", () => {
  const manifest = {
    version: 1,
    lessons: {
      [lesson.id]: {
        lessonId: lesson.id,
        status: "needs-review",
        inputHash: "old-curriculum-hash",
        renderInputHash: "hash-a",
        outputPaths: { preview: "/review/visual/sample-lesson" },
      },
    },
  };
  let renderCount = 0;
  let writeCount = 0;
  const result = runBatch(baseOptions, {
    unit,
    manifest,
    details: {
      [lesson.id]: {
        ...details[lesson.id],
        media: {
          valid: true,
          media: { durationSeconds: 240, fileSizeBytes: 10 },
        },
      },
    },
    acquireLock: () => () => {},
    render: () => {
      renderCount++;
      return { status: 0 };
    },
    writeManifest: () => {
      writeCount++;
    },
    writeReport: () => {},
  });
  assert.equal(result.report.items[0].status, "skipped");
  assert.equal(result.report.items[0].productionStatus, "needs-review");
  assert.equal(
    result.report.items[0].draftPreviewUrl,
    "/review/visual/sample-lesson",
  );
  assert.equal(result.report.items[0].finalVideoDurationSeconds, 240);
  assert.equal(renderCount, 0);
  assert.equal(writeCount, 1);
});

test("resume recovers only an interrupted lesson with a valid matching output", () => {
  const manifest = {
    version: 1,
    lessons: { [lesson.id]: { status: "rendering", inputHash: "hash-a" } },
  };
  const resumable = planLessons(
    unit,
    manifest,
    { ...baseOptions, resume: true },
    {
      [lesson.id]: { ...details[lesson.id], media: { valid: true } },
    },
  );
  assert.equal(resumable[0].action, "recover");
  const ordinary = planLessons(unit, manifest, baseOptions, {
    [lesson.id]: { ...details[lesson.id], media: { valid: true } },
  });
  assert.equal(ordinary[0].action, "skip");
});

test("retry-failed is bounded and selects only failed lessons", () => {
  const rows = planLessons(
    unit,
    {
      version: 1,
      lessons: {
        [lesson.id]: {
          status: "failed",
          inputHash: "hash-a",
          retryCount: MAX_RETRIES - 1,
        },
      },
    },
    { ...baseOptions, retryFailed: true },
    details,
  );
  assert.equal(rows[0].action, "render");
  const exhausted = planLessons(
    unit,
    {
      version: 1,
      lessons: {
        [lesson.id]: {
          status: "failed",
          inputHash: "hash-a",
          retryCount: MAX_RETRIES,
        },
      },
    },
    { ...baseOptions, retryFailed: true },
    details,
  );
  assert.equal(exhausted[0].action, "skip");
  assert.match(exhausted[0].reason, /Retry limit/);
});

test("curriculum metadata validation cannot invalidate a matching rendered asset cache", () => {
  const manifest = {
    version: 1,
    lessons: {
      [lesson.id]: {
        status: "needs-review",
        inputHash: "curriculum-yaml-hash",
        renderInputHash: "hash-a",
      },
    },
  };
  const unchanged = planLessons(unit, manifest, baseOptions, {
    [lesson.id]: { ...details[lesson.id], media: { valid: true } },
  });
  assert.equal(unchanged[0].action, "skip");
  const changed = planLessons(unit, manifest, baseOptions, {
    [lesson.id]: {
      ...details[lesson.id],
      inputHash: "hash-b",
      media: { valid: true },
    },
  });
  assert.equal(changed[0].action, "render");
});

test("changed inputs invalidate the deterministic cache digest", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "curriculum-cache-"));
  const file = path.join(directory, "asset.txt");
  try {
    fs.writeFileSync(file, "version one");
    const first = digestFiles([file]);
    fs.writeFileSync(file, "version two");
    assert.notEqual(digestFiles([file]), first);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("render failure is recorded and the batch report retains validation findings", () => {
  const manifest = { version: 1, lessons: {} };
  let saved = 0;
  let writtenReport;
  const result = runBatch(baseOptions, {
    unit,
    manifest,
    details,
    acquireLock: () => () => {},
    freeSpaceBytes: () => 2 ** 40,
    render: () => ({
      status: 1,
      stderr: "simulated Manim failure",
      stdout: "",
    }),
    writeManifest: () => {
      saved++;
    },
    writeReport: (report) => {
      writtenReport = report;
    },
  });
  assert.equal(result.report.items[0].status, "failed");
  assert.equal(manifest.lessons[lesson.id].status, "failed");
  assert.match(
    manifest.lessons[lesson.id].failureReason,
    /simulated Manim failure/,
  );
  assert.equal(writtenReport.items[0].validationFindings[0].claim, "sample");
  assert.ok(saved >= 2);
});

test("a failed prerequisite blocks dependent lessons but leaves independent work eligible", () => {
  const first = { ...lesson, id: "first", sequence: 1 };
  const dependent = {
    ...lesson,
    id: "dependent",
    sequence: 2,
    prerequisites: ["first"],
    video: "/videos/dependent.mp4",
    poster: "/videos/dependent.jpg",
    captions: "/videos/dependent.vtt",
    animation: { source: "dependent.py" },
  };
  const independent = {
    ...lesson,
    id: "independent",
    sequence: 3,
    video: "/videos/independent.mp4",
    poster: "/videos/independent.jpg",
    captions: "/videos/independent.vtt",
    animation: { source: "independent.py" },
  };
  const batchUnit = { lessons: [first, dependent, independent] };
  const batchDetails = Object.fromEntries(
    [first, dependent, independent].map((item) => [
      item.id,
      {
        lesson: item,
        inputHash: "same-hash",
        summary: { ERROR: 0, REVIEW: 0, INFO: 0 },
        report: { findings: [] },
        media: { valid: false },
      },
    ]),
  );
  const manifest = { version: 1, lessons: {} };
  const renderedIds = [];
  const result = runBatch(
    { ...baseOptions, lessonId: null },
    {
      unit: batchUnit,
      manifest,
      details: batchDetails,
      acquireLock: () => () => {},
      freeSpaceBytes: () => 2 ** 40,
      render: (id) => {
        renderedIds.push(id);
        return { status: 1, stderr: `failed ${id}`, stdout: "" };
      },
      writeManifest: () => {},
      writeReport: () => {},
    },
  );
  assert.deepEqual(renderedIds, ["first", "independent"]);
  assert.equal(manifest.lessons.dependent.status, "failed");
  assert.equal(result.report.items[1].status, "blocked");
  assert.equal(manifest.lessons.independent.status, "failed");
});

test("corrupt or incomplete outputs fail ffprobe verification", () => {
  assert.throws(
    () =>
      assertPlayableProbe({ streams: [], format: { duration: "240" } }, 240),
    /both video and audio/,
  );
  assert.throws(
    () =>
      assertPlayableProbe(
        {
          streams: [
            { codec_type: "video", codec_name: "h264" },
            { codec_type: "audio", codec_name: "aac" },
          ],
          format: { duration: "0", size: "0" },
        },
        240,
      ),
    /finite positive duration/,
  );
});

test("ffprobe accepts frame-quantized MP4 end time within two renderer frames", () => {
  const probe = {
    streams: [
      { codec_type: "video", codec_name: "h264", duration: "120.750" },
      { codec_type: "audio", codec_name: "aac", duration: "120.625" },
    ],
    format: { duration: "120.750", size: "1000" },
  };
  assert.equal(assertPlayableProbe(probe, 120.625).durationSeconds, 120.75);
});

test("batch rendering cannot automatically approve a matching lesson revision", () => {
  assert.deepEqual(
    register.registrationFor(
      { revision: "r", reviewer: "Parent", confirmed: true },
      "r",
      true,
    ),
    {
      status: "draft",
      reviewer: null,
    },
  );
  assert.deepEqual(
    register.registrationFor(
      { revision: "r", reviewer: "Parent", confirmed: true },
      "r",
      false,
    ),
    {
      status: "approved",
      reviewer: "Parent",
    },
  );
});
