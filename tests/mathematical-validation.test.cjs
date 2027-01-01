const test = require("node:test");
const assert = require("node:assert/strict");
const qa = require("../scripts/qa/mathematical-validation.cjs");

test("exact fraction arithmetic validates results and catches a wrong sum", () => {
  assert.equal(
    qa.fractionArithmetic({
      operation: "add",
      left: "1/2",
      right: "1/4",
      result: "3/4",
    }).valid,
    true,
  );
  assert.equal(
    qa.fractionArithmetic({
      operation: "add",
      left: "1/2",
      right: "1/4",
      result: "2/6",
    }).valid,
    false,
  );
  assert.equal(qa.equivalentFractions("2/4", "1/2").valid, true);
  assert.equal(qa.equivalentFractions("2/4", "3/4").valid, false);
  assert.equal(
    qa.fractionArithmetic({
      operation: "divide",
      left: "3/2",
      right: "1/4",
      result: "6",
    }).valid,
    true,
  );
  assert.equal(
    qa.fractionArithmetic({ operation: "divide", left: "1/2", right: "0" })
      .valid,
    false,
  );
});

test("ratio and proportion validators check scaling exactly", () => {
  assert.equal(qa.proportionalRatios([2, 5], [6, 15]).valid, true);
  assert.equal(qa.proportionalRatios([2, 5], [6, 10]).valid, false);
  assert.equal(qa.proportionalRatios([0, 5], [0, 10]).valid, true);
});

test("percentage and discount checks handle exact decimal amounts", () => {
  assert.equal(qa.percentOf(100, 20, 20).valid, true);
  assert.equal(qa.percentOf(100, 20, 25).valid, false);
  assert.equal(qa.discountPrice("19.99", 25, "14.9925").valid, true);
  assert.equal(qa.discountPrice(100, 120, -20).valid, false);
});

test("linear equations, functions, and graph coordinates are checked", () => {
  assert.equal(qa.solveLinearEquation("2x + 3 = 11", 4).valid, true);
  assert.equal(qa.solveLinearEquation("2x + 3 = 11", 5).valid, false);
  assert.equal(qa.solveLinearEquation("2x + 3 = x + 8", 5).valid, true);
  assert.equal(
    qa.validateLinearFunction({
      slope: 2,
      intercept: 3,
      points: [{ x: 4, y: 11 }],
    }).valid,
    true,
  );
  assert.equal(
    qa.validateLinearFunction({
      slope: 2,
      intercept: 3,
      points: [{ x: 4, y: 10 }],
    }).valid,
    false,
  );
  assert.equal(
    qa.validateGraphCoordinates({
      xUnitsPerGrid: 2,
      yUnitsPerGrid: 5,
      points: [{ gridX: 3, gridY: 2, x: 6, y: 10 }],
    }).valid,
    true,
  );
  assert.equal(
    qa.validateGraphCoordinates({
      xUnitsPerGrid: 2,
      yUnitsPerGrid: 5,
      points: [{ gridX: 3, gridY: 2, x: 6, y: 9 }],
    }).valid,
    false,
  );
  const lessonResult = qa.validateLessonMath(
    {
      id: "linear-fixture",
      scenes: [],
      linearFunction: { slope: 2, intercept: 3, points: [{ x: 4, y: 10 }] },
    },
    null,
  );
  assert.equal(
    lessonResult.checks.find((item) => item.id === "linear-functions").status,
    "failed",
  );
  assert.equal(
    lessonResult.findings.some(
      (item) => item.ruleId === "linear-function-coordinates",
    ),
    true,
  );
});

test("unit conversion, rounding, and word-problem units are validated", () => {
  assert.equal(qa.convertUnits(150, "cm", "m", "1.5").valid, true);
  assert.equal(
    qa.convertUnits(150, "centimeters", "meters", "1.5").valid,
    true,
  );
  assert.equal(qa.convertUnits(150, "cm", "m", "15").valid, false);
  assert.equal(qa.convertUnits(1, "kg", "L", 1).valid, false);
  assert.equal(
    qa.validateRounding({ value: "1/8", decimalPlaces: 2, result: "0.13" })
      .valid,
    true,
  );
  assert.equal(
    qa.validateRounding({ value: "1/8", decimalPlaces: 2, result: "0.12" })
      .valid,
    false,
  );
  assert.equal(
    qa.validateWordProblemAnswer({
      expected: "3/4",
      answer: "0.75",
      unit: "liter",
      answerUnit: "liter",
    }).valid,
    true,
  );
  assert.equal(
    qa.validateWordProblemAnswer({
      expected: "3/4",
      answer: "0.75",
      unit: "liter",
      answerUnit: "L",
    }).valid,
    true,
  );
  assert.equal(
    qa.validateWordProblemAnswer({
      expected: "3/4",
      answer: "0.75",
      unit: "liter",
      answerUnit: "milliliter",
    }).valid,
    false,
  );
});

test("equation text catches deliberately incorrect cross-representation values", () => {
  const errors = qa.validateEquationText(
    "1/2 + 1/4 = 2/6; 2:5 = 6:10; 20% of 100 = 25",
  );
  assert.deepEqual(errors.map((item) => item.kind).sort(), [
    "arithmetic-equation",
    "percent-equation",
    "ratio-equation",
  ]);
  assert.deepEqual(
    qa.validateEquationText("1/2 + 1/4 = 3/4; 2:5 = 6:15; 20% of 100 = 20"),
    [],
  );
});

test("scientific negative fixtures detect required contradictions and keep correct cases", () => {
  const audit = require("../animations/curriculum.cjs");
  const incorrect = [
    "Melting releases thermal energy.",
    "Water molecules stop moving when cold.",
    "Oxygen has atomic number 6.",
  ];
  assert.equal(
    incorrect.every((claim) =>
      audit
        .deterministicChecks(claim)
        .some((finding) => finding.classification === "ERROR"),
    ),
    true,
  );
  const correct = [
    "Melting absorbs thermal energy.",
    "Water molecules continue moving when cold.",
    "Oxygen has atomic number 8.",
  ];
  assert.equal(
    correct.every((claim) => audit.deterministicChecks(claim).length === 0),
    true,
  );
});

test("visual geometry is unchecked when absent and errors when partitions conflict", () => {
  const validLesson = { id: "fixture", scenes: [], subject: "Mathematics" };
  const unchecked = qa
    .validateLessonMath(validLesson, null)
    .checks.find((item) => item.id === "visual-mathematical-accuracy");
  assert.equal(unchecked.status, "unchecked");
  validLesson.visualGeometry = [
    { partitionCount: 4, equalUnitCount: 3, shadedCount: 2 },
  ];
  const checked = qa.validateLessonMath(validLesson, null);
  assert.equal(
    checked.checks.find((item) => item.id === "visual-mathematical-accuracy")
      .status,
    "failed",
  );
});

test("visual fraction proportions, fill levels, and scaled ratios are exact", () => {
  assert.equal(
    qa.validateVisualFractionModel({
      partitionCount: 8,
      equalUnitCount: 8,
      shadedCount: 4,
      expectedShadedFraction: "1/2",
    }).valid,
    true,
  );
  assert.equal(
    qa.validateVisualFractionModel({
      partitionCount: 8,
      equalUnitCount: 8,
      shadedCount: 3,
      expectedShadedFraction: "1/2",
    }).valid,
    false,
  );
  assert.equal(
    qa.validateMeasurementFill({
      capacity: "1/2",
      amount: "1/4",
      fillFraction: "1/2",
    }).valid,
    true,
  );
  assert.equal(
    qa.validateMeasurementFill({
      capacity: 1,
      amount: "3/4",
      fillFraction: "1/2",
    }).valid,
    false,
  );
  assert.equal(qa.validateVisualRatioScale([2, 5], [6, 15]).valid, true);
  assert.equal(qa.validateVisualRatioScale([2, 5], [6, 10]).valid, false);
});
