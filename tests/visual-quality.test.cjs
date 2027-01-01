const assert = require("node:assert/strict");
const test = require("node:test");
const geometry = require("../scripts/qa/visual-geometry.cjs");
const visual = require("../scripts/qa/visual-quality.cjs");

test("equivalent-ratios validates equal cup dimensions and the 2:5 to 6:15 scale", () => {
  const lesson = require("../lessons/equivalent-ratios-video.json");
  const source = require("node:fs").readFileSync(
    "animations/equivalent_ratios.py",
    "utf8",
  );
  const results = geometry.validateGeometry(lesson, source);
  assert.equal(
    results.find((item) => item.ruleId === "equal-unit-size").status,
    "PASSED",
  );
  assert.equal(
    results.find((item) => item.ruleId === "ratio-scale").status,
    "PASSED",
  );
  const defective = structuredClone(lesson);
  defective.visualGeometry[0].dimensions = [0.48, 0.37];
  const defectResults = geometry.validateGeometry(defective, source);
  assert.equal(
    defectResults.find((item) => item.ruleId === "equal-unit-size").status,
    "ERROR",
  );
});

test("fraction, graph, fill, particles, arrows, and atomic identity use structured checks", () => {
  const cases = [
    [
      {
        kind: "fraction-model",
        id: "bad-pizza",
        partitionCount: 8,
        equalUnitCount: 7,
        shadedCount: 4,
        expectedFraction: "1/2",
        sourceEvidence: "fraction evidence",
      },
      "fraction evidence",
      "ERROR",
    ],
    [
      {
        kind: "graph",
        id: "bad-point",
        xUnitsPerGrid: 2,
        yUnitsPerGrid: 5,
        points: [{ gridX: 3, gridY: 2, x: 6, y: 9 }],
        sourceEvidence: "graph evidence",
      },
      "graph evidence",
      "ERROR",
    ],
    [
      {
        kind: "container-fill",
        id: "fill",
        amount: "1/4",
        capacity: "1/2",
        fillFraction: "1/2",
        unit: "liter",
        sourceEvidence: "fill evidence",
      },
      "fill evidence",
      "PASSED",
    ],
    [
      {
        kind: "particle-model",
        id: "particles",
        illustrativeModelNote: "simplified model",
        particles: [
          { state: "solid", identity: "water molecule", count: 8, size: 0.1 },
          { state: "liquid", identity: "water molecule", count: 7, size: 0.1 },
        ],
        sourceEvidence: "particle evidence",
      },
      "particle evidence",
      "ERROR",
    ],
    [
      {
        kind: "energy-arrow",
        id: "arrow",
        expectedDirection: "warm-to-cool",
        observedDirection: "cool-to-warm",
        sourceEvidence: "arrow evidence",
      },
      "arrow evidence",
      "ERROR",
    ],
    [
      {
        kind: "atomic-identity",
        id: "oxygen",
        element: "oxygen",
        symbol: "O",
        atomicNumber: 6,
        sourceEvidence: "atom evidence",
      },
      "atom evidence",
      "ERROR",
    ],
  ];
  for (const [item, source, expected] of cases) {
    const result = geometry.validateGeometry(
      { visualGeometry: [item] },
      source,
    )[0];
    assert.equal(result.status, expected, item.id);
  }
});

test("correct equal partitions, equivalent fractions, ratio counts, and graph coordinates pass", () => {
  const cases = [
    [
      {
        kind: "fraction-model",
        id: "half",
        partitionCount: 8,
        equalUnitCount: 8,
        shadedCount: 4,
        expectedFraction: "1/2",
        sourceEvidence: "fraction evidence",
      },
      "fraction evidence",
    ],
    [
      {
        kind: "ratio-scale",
        id: "scaled-ratio",
        before: [2, 5],
        after: [6, 15],
        scaleFactor: 3,
        sourceEvidence: "ratio evidence",
      },
      "ratio evidence",
    ],
    [
      {
        kind: "graph",
        id: "correct-point",
        xUnitsPerGrid: 2,
        yUnitsPerGrid: 5,
        points: [{ gridX: 3, gridY: 2, x: 6, y: 10 }],
        sourceEvidence: "graph evidence",
      },
      "graph evidence",
    ],
  ];
  for (const [item, source] of cases)
    assert.equal(
      geometry.validateGeometry({ visualGeometry: [item] }, source)[0].status,
      "PASSED",
      item.id,
    );
});

test("missing visual geometry stays unchecked rather than passing", () => {
  assert.equal(
    geometry.validateGeometry({ id: "no-geometry" })[0].status,
    "UNCHECKED",
  );
});

test("layout fixture detects overlap, clipping, horizontal overflow, small text, and duplicate paragraphs", () => {
  const config = JSON.parse(
    require("node:fs").readFileSync("config/visual-quality.json", "utf8"),
  );
  const result = visual.evaluateLayout(
    "fixture",
    {
      horizontalOverflow: true,
      overlaps: [{ a: "title", b: "caption", area: 20 }],
      clipped: ["a long clipped instruction"],
      tiny: [{ text: "tiny", fontSize: "11px" }],
      duplicates: [{ text: "repeated paragraph", count: 2 }],
      document: { width: 410, height: 900 },
      videoCount: 1,
      lowContrast: [],
    },
    { name: "mobile", width: 390, height: 844 },
    "/math/visual/fixture",
    config,
  );
  const ids = new Set(result.map((item) => item.ruleId));
  assert.ok(ids.has("horizontal-overflow"));
  assert.ok(ids.has("overlapping-elements"));
  assert.ok(ids.has("clipped-text"));
  assert.ok(ids.has("small-font"));
  assert.ok(ids.has("duplicate-visible-text"));
});

test("clean layout fixture passes and the reporting cache version follows its inputs", () => {
  const config = JSON.parse(
    require("node:fs").readFileSync("config/visual-quality.json", "utf8"),
  );
  const result = visual.evaluateLayout(
    "fixture",
    {
      horizontalOverflow: false,
      overlaps: [],
      clipped: [],
      tiny: [],
      lowContrast: [],
      duplicates: [],
      videoObstructions: [],
      document: { width: 1280, height: 720 },
      videoCount: 1,
    },
    { name: "desktop", width: 1280, height: 720 },
    "/math/visual/fixture",
    config,
  );
  assert.deepEqual(
    result.map((item) => item.status),
    ["PASSED"],
  );
  assert.match(visual.visibleLayoutScript(), /lowContrast/);
  assert.match(visual.visibleLayoutScript(), /videoObstructions/);
  assert.doesNotThrow(
    () => new (require("node:vm").Script)(visual.visibleLayoutScript()),
  );
});

test("NOT_APPLICABLE checks are excluded from visual coverage", () => {
  const report = visual.summarize(
    [
      {
        lessonId: "science",
        checks: [
          { status: "NOT_APPLICABLE", ruleId: "fraction-model" },
          { status: "UNCHECKED", ruleId: "science-geometry" },
        ],
      },
    ],
    "fixture",
  );
  assert.equal(report.summary.NOT_APPLICABLE, 1);
  assert.equal(report.summary.applicableChecks, 1);
  assert.equal(report.summary.verificationCoverage, 0);
});

test("sampled black frames are classified without scanning the full video timeline", () => {
  const fs = require("node:fs");
  const os = require("node:os");
  const path = require("node:path");
  const file = path.join(os.tmpdir(), `visual-qa-black-${process.pid}.ppm`);
  try {
    const header = Buffer.from("P6\n2 2\n255\n", "ascii");
    fs.writeFileSync(file, Buffer.concat([header, Buffer.alloc(12)]));
    assert.equal(visual.isMostlyBlackPpm(file), true);
    fs.writeFileSync(
      file,
      Buffer.concat([
        header,
        Buffer.from([
          255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255,
        ]),
      ]),
    );
    assert.equal(visual.isMostlyBlackPpm(file), false);
  } finally {
    fs.rmSync(file, { force: true });
  }
});
