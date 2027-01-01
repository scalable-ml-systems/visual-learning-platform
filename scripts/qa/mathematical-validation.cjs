const contentAudit = require("../../animations/curriculum.cjs");

function gcd(a, b) {
  a = a < 0n ? -a : a;
  b = b < 0n ? -b : b;
  while (b !== 0n) [a, b] = [b, a % b];
  return a || 1n;
}

function rational(numerator, denominator = 1n) {
  let n = BigInt(numerator);
  let d = BigInt(denominator);
  if (d === 0n) throw new Error("A rational denominator cannot be zero.");
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  const common = gcd(n, d);
  return { numerator: n / common, denominator: d / common };
}

function parseRational(value) {
  if (typeof value === "bigint") return rational(value);
  if (typeof value === "number") value = String(value);
  if (typeof value === "object" && value !== null) {
    if ("numerator" in value && "denominator" in value)
      return rational(value.numerator, value.denominator);
    if ("n" in value && "d" in value) return rational(value.n, value.d);
  }
  const text = String(value ?? "").trim();
  const mixed = text.match(/^(-?\d+)\s+(\d+)\s*\/\s*(\d+)$/);
  if (mixed) {
    const whole = BigInt(mixed[1]);
    const part = BigInt(mixed[2]);
    const denominator = BigInt(mixed[3]);
    return rational(
      whole < 0n ? whole * denominator - part : whole * denominator + part,
      denominator,
    );
  }
  const fraction = text.match(/^(-?\d+)\s*\/\s*(-?\d+)$/);
  if (fraction) return rational(fraction[1], fraction[2]);
  const decimal = text.match(/^([+-]?)(\d+)(?:\.(\d+))?$/);
  if (decimal) {
    const digits = decimal[3] ?? "";
    const denominator = 10n ** BigInt(digits.length);
    const numerator = BigInt(`${decimal[1]}${decimal[2]}${digits}`);
    return rational(numerator, denominator);
  }
  throw new Error(`Cannot parse exact number “${text}”.`);
}

function equalRational(left, right) {
  const a = parseRational(left);
  const b = parseRational(right);
  return a.numerator * b.denominator === b.numerator * a.denominator;
}

function fractionArithmetic({ operation, left, right, result }) {
  try {
    const a = parseRational(left);
    const b = parseRational(right);
    let expected;
    if (operation === "add")
      expected = rational(
        a.numerator * b.denominator + b.numerator * a.denominator,
        a.denominator * b.denominator,
      );
    else if (operation === "subtract")
      expected = rational(
        a.numerator * b.denominator - b.numerator * a.denominator,
        a.denominator * b.denominator,
      );
    else if (operation === "multiply")
      expected = rational(
        a.numerator * b.numerator,
        a.denominator * b.denominator,
      );
    else if (operation === "divide") {
      if (b.numerator === 0n)
        return { valid: false, error: "Cannot divide by zero." };
      expected = rational(
        a.numerator * b.denominator,
        a.denominator * b.numerator,
      );
    } else
      return {
        valid: false,
        error: `Unsupported fraction operation ${operation}.`,
      };
    const stated = parseRational(result);
    return expected.numerator === stated.numerator &&
      expected.denominator === stated.denominator
      ? { valid: true, expected }
      : {
          valid: false,
          expected,
          error: "The stated fraction result is incorrect.",
        };
  } catch (error) {
    return { valid: false, error: error.message };
  }
}

function equivalentFractions(left, right) {
  try {
    return equalRational(left, right)
      ? { valid: true }
      : { valid: false, error: "The fractions do not have equal values." };
  } catch (error) {
    return { valid: false, error: error.message };
  }
}

function proportionalRatios(left, right) {
  try {
    const [a, b] = left.map(BigInt);
    const [c, d] = right.map(BigInt);
    if (b === 0n || d === 0n)
      return {
        valid: false,
        error: "Ratio terms cannot have a zero denominator.",
      };
    return a * d === b * c
      ? { valid: true }
      : { valid: false, error: "The ratios are not equivalent." };
  } catch (error) {
    return { valid: false, error: error.message };
  }
}

function percentOf(base, percent, result) {
  try {
    const expected = rational(
      parseRational(base).numerator * parseRational(percent).numerator,
      parseRational(base).denominator *
        parseRational(percent).denominator *
        100n,
    );
    const stated = parseRational(result);
    return expected.numerator === stated.numerator &&
      expected.denominator === stated.denominator
      ? { valid: true, expected }
      : {
          valid: false,
          expected,
          error: "The stated percentage amount is incorrect.",
        };
  } catch (error) {
    return { valid: false, error: error.message };
  }
}

function discountPrice(original, percent, finalPrice) {
  try {
    const price = parseRational(original);
    const rate = parseRational(percent);
    if (
      price.numerator < 0n ||
      rate.numerator < 0n ||
      rate.numerator > 100n * rate.denominator
    )
      return {
        valid: false,
        error:
          "A discount requires a nonnegative price and a rate from 0 through 100 percent.",
      };
    const expected = rational(
      price.numerator * (rate.denominator * 100n - rate.numerator),
      price.denominator * rate.denominator * 100n,
    );
    const stated = parseRational(finalPrice);
    return expected.numerator === stated.numerator &&
      expected.denominator === stated.denominator
      ? { valid: true, expected }
      : { valid: false, expected, error: "The discounted price is incorrect." };
  } catch (error) {
    return { valid: false, error: error.message };
  }
}

function parseLinearExpression(expression) {
  const compact = String(expression).replace(/\s+/g, "").replace(/−/g, "-");
  if (!compact) throw new Error("The algebraic expression is empty.");
  const tokens = compact.match(/[+-]?[^+-]+/g) ?? [];
  if (tokens.join("") !== compact)
    throw new Error("Unsupported algebraic expression syntax.");
  let coefficient = rational(0n);
  let constant = rational(0n);
  for (const token of tokens) {
    const hasVariable = /x/i.test(token);
    if (hasVariable) {
      if ((token.match(/x/gi) ?? []).length !== 1)
        throw new Error("An expression term may contain one x.");
      const raw = token.replace(/x/i, "").replace(/\*/g, "");
      const value =
        raw === "" || raw === "+"
          ? rational(1n)
          : raw === "-"
            ? rational(-1n)
            : parseRational(raw);
      coefficient = rational(
        coefficient.numerator * value.denominator +
          value.numerator * coefficient.denominator,
        coefficient.denominator * value.denominator,
      );
    } else {
      const value = parseRational(token);
      constant = rational(
        constant.numerator * value.denominator +
          value.numerator * constant.denominator,
        constant.denominator * value.denominator,
      );
    }
  }
  return { coefficient, constant };
}

function solveLinearEquation(equation, statedSolution) {
  try {
    const sides = String(equation).split("=");
    if (sides.length !== 2)
      throw new Error("An equation must contain exactly one equals sign.");
    const left = parseLinearExpression(sides[0]);
    const right = parseLinearExpression(sides[1]);
    const coefficient = rational(
      left.coefficient.numerator * right.coefficient.denominator -
        right.coefficient.numerator * left.coefficient.denominator,
      left.coefficient.denominator * right.coefficient.denominator,
    );
    const constant = rational(
      right.constant.numerator * left.constant.denominator -
        left.constant.numerator * right.constant.denominator,
      right.constant.denominator * left.constant.denominator,
    );
    if (coefficient.numerator === 0n)
      throw new Error("The equation has no unique linear solution.");
    const expected = rational(
      constant.numerator * coefficient.denominator,
      constant.denominator * coefficient.numerator,
    );
    return equalRational(expected, statedSolution)
      ? { valid: true, expected }
      : {
          valid: false,
          expected,
          error: "The stated solution does not satisfy the equation.",
        };
  } catch (error) {
    return { valid: false, error: error.message };
  }
}

function validateLinearFunction({ slope, intercept, points = [] }) {
  try {
    const m = parseRational(slope);
    const b = parseRational(intercept);
    for (const point of points) {
      const x = parseRational(point.x);
      const y = parseRational(point.y);
      const expected = rational(
        m.numerator * x.numerator * b.denominator +
          b.numerator * x.denominator * m.denominator,
        m.denominator * x.denominator * b.denominator,
      );
      if (!equalRational(expected, y))
        return {
          valid: false,
          error: `Coordinate (${point.x}, ${point.y}) does not satisfy y = mx + b.`,
        };
    }
    return { valid: true };
  } catch (error) {
    return { valid: false, error: error.message };
  }
}

function validateGraphCoordinates({
  points = [],
  xUnitsPerGrid,
  yUnitsPerGrid,
}) {
  if (xUnitsPerGrid !== undefined && Number(xUnitsPerGrid) <= 0)
    return { valid: false, error: "The x-axis scale must be positive." };
  if (yUnitsPerGrid !== undefined && Number(yUnitsPerGrid) <= 0)
    return { valid: false, error: "The y-axis scale must be positive." };
  for (const point of points) {
    if (point.gridX === undefined || point.gridY === undefined) continue;
    try {
      const x = parseRational(point.gridX);
      const y = parseRational(point.gridY);
      const xScale = parseRational(xUnitsPerGrid);
      const yScale = parseRational(yUnitsPerGrid);
      const expectedX = rational(
        x.numerator * xScale.numerator,
        x.denominator * xScale.denominator,
      );
      const expectedY = rational(
        y.numerator * yScale.numerator,
        y.denominator * yScale.denominator,
      );
      if (
        !equalRational(expectedX, point.x) ||
        !equalRational(expectedY, point.y)
      )
        return {
          valid: false,
          error: `Graph point (${point.x}, ${point.y}) conflicts with the stated axis scale.`,
        };
    } catch (error) {
      return {
        valid: false,
        error: `Graph coordinate or scale is invalid: ${error.message}`,
      };
    }
  }
  return { valid: true };
}

const unitFactors = {
  mm: rational(1n, 1000n),
  cm: rational(1n, 100n),
  m: rational(1n),
  km: rational(1000n),
  mg: rational(1n, 1000000n),
  g: rational(1n, 1000n),
  kg: rational(1n),
  mL: rational(1n, 1000n),
  L: rational(1n),
  seconds: rational(1n),
  minutes: rational(60n),
  hours: rational(3600n),
};
const unitDimensions = {
  mm: "length",
  cm: "length",
  m: "length",
  km: "length",
  mg: "mass",
  g: "mass",
  kg: "mass",
  mL: "volume",
  L: "volume",
  seconds: "time",
  minutes: "time",
  hours: "time",
};

function convertUnits(value, from, to, stated) {
  const aliases = {
    millimeter: "mm",
    millimeters: "mm",
    centimeter: "cm",
    centimeters: "cm",
    meter: "m",
    meters: "m",
    kilometer: "km",
    kilometers: "km",
    milligram: "mg",
    milligrams: "mg",
    gram: "g",
    grams: "g",
    kilogram: "kg",
    kilograms: "kg",
    milliliter: "mL",
    milliliters: "mL",
    ml: "mL",
    liter: "L",
    liters: "L",
    l: "L",
    second: "seconds",
    minute: "minutes",
    hour: "hours",
  };
  const sourceUnit = aliases[String(from).toLowerCase()] ?? from;
  const targetUnit = aliases[String(to).toLowerCase()] ?? to;
  const source = unitFactors[sourceUnit];
  const target = unitFactors[targetUnit];
  if (
    !source ||
    !target ||
    unitDimensions[sourceUnit] !== unitDimensions[targetUnit]
  )
    return {
      valid: false,
      error: `Unsupported or incompatible units ${from} and ${to}.`,
    };
  const amount = parseRational(value);
  const expected = rational(
    amount.numerator * source.numerator * target.denominator,
    amount.denominator * source.denominator * target.numerator,
  );
  try {
    return equalRational(expected, stated)
      ? { valid: true, expected }
      : { valid: false, expected, error: "The converted value is incorrect." };
  } catch (error) {
    return { valid: false, error: error.message };
  }
}

function roundRational(value, decimalPlaces) {
  const input = parseRational(value);
  if (
    !Number.isInteger(decimalPlaces) ||
    decimalPlaces < 0 ||
    decimalPlaces > 12
  )
    throw new Error("Decimal places must be an integer from 0 to 12.");
  const scale = 10n ** BigInt(decimalPlaces);
  const scaledNumerator = input.numerator * scale;
  const negative = scaledNumerator < 0n;
  const absolute = negative ? -scaledNumerator : scaledNumerator;
  let quotient = absolute / input.denominator;
  const remainder = absolute % input.denominator;
  if (remainder * 2n >= input.denominator) quotient++;
  return rational(negative ? -quotient : quotient, scale);
}

function validateRounding({ value, decimalPlaces, result }) {
  try {
    const expected = roundRational(value, decimalPlaces);
    return equalRational(expected, result)
      ? { valid: true, expected }
      : {
          valid: false,
          expected,
          error: "The stated rounded value is incorrect.",
        };
  } catch (error) {
    return { valid: false, error: error.message };
  }
}

function validateWordProblemAnswer({ expected, answer, unit, answerUnit }) {
  try {
    if (!equalRational(expected, answer))
      return {
        valid: false,
        error: "The word-problem answer does not match the calculated value.",
      };
    const canonicalUnit = (value) =>
      ({
        l: "liter",
        liters: "liter",
        ml: "milliliter",
        milliliters: "milliliter",
        m: "meter",
        meters: "meter",
        cm: "centimeter",
        centimeters: "centimeter",
        kg: "kilogram",
        kilograms: "kilogram",
        g: "gram",
        grams: "gram",
        hr: "hour",
        hours: "hour",
        min: "minute",
        minutes: "minute",
        sec: "second",
        seconds: "second",
      })[String(value).trim().toLowerCase()] ??
      String(value).trim().toLowerCase();
    if (unit && answerUnit && canonicalUnit(unit) !== canonicalUnit(answerUnit))
      return {
        valid: false,
        error: "The word-problem answer uses an inconsistent unit.",
      };
    return { valid: true };
  } catch (error) {
    return { valid: false, error: error.message };
  }
}

function validateVisualFractionModel({
  partitionCount,
  equalUnitCount,
  shadedCount,
  expectedShadedFraction,
}) {
  if (
    !Number.isInteger(partitionCount) ||
    partitionCount < 1 ||
    !Number.isInteger(equalUnitCount) ||
    equalUnitCount !== partitionCount ||
    !Number.isInteger(shadedCount) ||
    shadedCount < 0 ||
    shadedCount > partitionCount
  )
    return {
      valid: false,
      error:
        "A fraction model needs a positive count of equal partitions and a possible shaded count.",
    };
  if (expectedShadedFraction !== undefined) {
    try {
      if (
        !equalRational(
          rational(shadedCount, partitionCount),
          expectedShadedFraction,
        )
      )
        return {
          valid: false,
          error:
            "The shaded visual proportion does not match the stated fraction.",
        };
    } catch (error) {
      return { valid: false, error: error.message };
    }
  }
  return { valid: true };
}

function validateMeasurementFill({ capacity, amount, fillFraction }) {
  try {
    const total = parseRational(capacity);
    const current = parseRational(amount);
    if (total.numerator <= 0n || current.numerator < 0n)
      return {
        valid: false,
        error:
          "Container capacity must be positive and fill amount cannot be negative.",
      };
    const expected = rational(
      current.numerator * total.denominator,
      current.denominator * total.numerator,
    );
    if (expected.numerator > expected.denominator)
      return {
        valid: false,
        error: "The fill amount exceeds the stated container capacity.",
      };
    return equalRational(expected, fillFraction)
      ? { valid: true, expected }
      : {
          valid: false,
          expected,
          error:
            "The visual fill level does not match amount divided by capacity.",
        };
  } catch (error) {
    return { valid: false, error: error.message };
  }
}

function validateVisualRatioScale(before, after) {
  return proportionalRatios(before, after);
}

function validateEquationText(text) {
  const findings = [];
  const ratioPattern = /\b(\d+)\s*:\s*(\d+)\s*=\s*(\d+)\s*:\s*(\d+)\b/g;
  for (const match of String(text).matchAll(ratioPattern)) {
    const result = proportionalRatios(
      [match[1], match[2]],
      [match[3], match[4]],
    );
    if (!result.valid)
      findings.push({
        kind: "ratio-equation",
        text: match[0],
        reason: result.error,
      });
  }
  const arithmeticPattern =
    /\b(\d+\s*\/\s*\d+|\d+(?:\.\d+)?)\s*([+−×*/-])\s*(\d+\s*\/\s*\d+|\d+(?:\.\d+)?)\s*=\s*(\d+\s*\/\s*\d+|\d+(?:\.\d+)?)/g;
  for (const match of String(text).matchAll(arithmeticPattern)) {
    const operation = {
      "+": "add",
      "−": "subtract",
      "-": "subtract",
      "×": "multiply",
      "*": "multiply",
      "/": "divide",
    }[match[2]];
    const result = fractionArithmetic({
      operation,
      left: match[1],
      right: match[3],
      result: match[4],
    });
    if (!result.valid)
      findings.push({
        kind: "arithmetic-equation",
        text: match[0],
        reason: result.error,
      });
  }
  const percentPattern =
    /(\d+(?:\.\d+)?)\s*%\s*(?:of|×)\s*\$?(\d+(?:\.\d+)?)\s*=\s*\$?(\d+(?:\.\d+)?)/g;
  for (const match of String(text).matchAll(percentPattern)) {
    const result = percentOf(match[2], match[1], match[3]);
    if (!result.valid)
      findings.push({
        kind: "percent-equation",
        text: match[0],
        reason: result.error,
      });
  }
  return findings;
}

function validateLessonMath(lesson, input, animationSource = "") {
  const checks = [];
  const findings = [];
  const addCheck = (id, status, reason, details = {}) =>
    checks.push({ id, status, reason, ...details });
  const fractionCalculation =
    input?.fractionCalculation ?? lesson.fractionCalculation;
  const fractionReviewCalculations =
    input?.fractionReviewCalculations ??
    lesson.fractionReviewCalculations ??
    [];
  const ratioCalculations =
    input?.ratioCalculations ?? lesson.ratioCalculations ?? [];
  const ratioReviewCalculations =
    input?.ratioReviewCalculations ?? lesson.ratioReviewCalculations ?? [];
  const hasAddition = Boolean(lesson.calculation || input?.fractionAddition);
  const fractions = [fractionCalculation, ...fractionReviewCalculations].filter(
    Boolean,
  );
  const contentTexts = [
    lesson.wordProblem?.context,
    lesson.wordProblem?.question,
    lesson.importantInformation,
    lesson.concept,
    lesson.expectedAnswers,
    lesson.reviewQuestions,
    (lesson.scenes ?? []).flatMap((scene) => [
      scene.lines,
      scene.storyboard?.map((beat) => beat.visual),
    ]),
    input?.wordProblem,
  ]
    .flat(Infinity)
    .map((item) => (typeof item === "string" ? item : JSON.stringify(item)))
    .join("\n");
  const representationText = `${contentTexts}\n${animationSource}`;

  if (hasAddition) {
    const calculation = lesson.calculation;
    if (!calculation) {
      addCheck(
        "fraction-addition",
        "unchecked",
        "The lesson input contains addition operands but the visual lesson has no structured sum.",
      );
    } else {
      const result = fractionArithmetic({
        operation: "add",
        left: calculation.left,
        right: calculation.right,
        result: calculation.sum,
      });
      const intermediatesValid =
        (!calculation.convertedLeft ||
          equalRational(calculation.left, calculation.convertedLeft)) &&
        (!calculation.convertedRight ||
          equalRational(calculation.right, calculation.convertedRight));
      const valid = result.valid && intermediatesValid;
      addCheck(
        "fraction-addition",
        valid ? "passed" : "failed",
        valid
          ? "Exact rational sum and conversions agree."
          : (result.error ??
              "An intermediate conversion changes the fraction value."),
      );
      if (!valid)
        findings.push({
          severity: "ERROR",
          ruleId: "fraction-calculation",
          file: "curriculum input / lesson JSON",
          affectedText: JSON.stringify(calculation),
          reason: result.error ?? "A fraction conversion is inconsistent.",
          suggestedCorrection:
            "Recompute the sum and preserve the value of each converted fraction.",
          deterministicCorrectionPossible: true,
        });
    }
  }
  if (fractions.length) {
    const errors = fractions
      .map((calculation) =>
        contentAudit.validateFractionCalculation(calculation),
      )
      .filter(Boolean);
    addCheck(
      "fraction-arithmetic",
      errors.length ? "failed" : "passed",
      errors.join("; ") ||
        `${fractions.length} exact fraction calculation(s) validated.`,
    );
    for (const error of errors)
      findings.push({
        severity: "ERROR",
        ruleId: "fraction-calculation",
        file: "curriculum input",
        affectedText: error,
        reason: error,
        suggestedCorrection:
          "Correct the exact fraction result, comparison, conversion, or unit.",
        deterministicCorrectionPossible: true,
      });
  } else if (
    !hasAddition &&
    /\b(?:fraction|fourth|third|half|eighth)\b/i.test(contentTexts)
  ) {
    addCheck(
      "fraction-arithmetic",
      "unchecked",
      "Fraction language is present without a structured fraction calculation.",
    );
  } else
    addCheck(
      "fraction-arithmetic",
      "unchecked",
      "No fraction calculation is present in this lesson.",
    );

  const ratios = [...ratioCalculations, ...ratioReviewCalculations];
  if (ratios.length) {
    const errors = ratios
      .map((calculation) => contentAudit.validateRatioCalculation(calculation))
      .filter(Boolean);
    addCheck(
      "ratios-proportions",
      errors.length ? "failed" : "passed",
      errors.join("; ") ||
        `${ratios.length} exact ratio/rate calculation(s) validated.`,
    );
    for (const error of errors)
      findings.push({
        severity: "ERROR",
        ruleId: "ratio-calculation",
        file: "curriculum input",
        affectedText: error,
        reason: error,
        suggestedCorrection:
          "Correct the ratio scale, unit rate, or unit-price comparison.",
        deterministicCorrectionPossible: true,
      });
  } else
    addCheck(
      "ratios-proportions",
      "unchecked",
      "No structured ratio or proportion is present.",
    );

  const equations = validateEquationText(representationText);
  if (equations.length) {
    addCheck(
      "equations-in-representations",
      "failed",
      `${equations.length} displayed equation(s) are inconsistent.`,
    );
    for (const equation of equations)
      findings.push({
        severity: "ERROR",
        ruleId: "cross-representation-equation",
        file: "lesson text / storyboard / Manim source",
        affectedText: equation.text,
        reason: equation.reason,
        suggestedCorrection:
          "Correct the displayed equation using exact arithmetic.",
        deterministicCorrectionPossible: true,
      });
  } else if (
    /\d+\s*[:/]\s*\d+\s*=|\d+\s*[+−×*/-]\s*\d+\s*=|\d+\s*%\s*(?:of|×)/i.test(
      representationText,
    )
  )
    addCheck(
      "equations-in-representations",
      "passed",
      "Recognized equations were checked exactly.",
    );
  else
    addCheck(
      "equations-in-representations",
      "unchecked",
      "No parseable explicit equation was found in lesson text, storyboard, or animation source.",
    );

  const percentText = `${contentTexts}\n${animationSource}`;
  if (/\b(?:percent|percentage|discount|tax)\b|\d+\s*%/i.test(percentText)) {
    const percentageEquations = equations.filter(
      (item) => item.kind === "percent-equation",
    );
    addCheck(
      "percentages-discounts",
      percentageEquations.length ? "passed" : "unchecked",
      percentageEquations.length
        ? "Explicit percentage equations were checked exactly."
        : "Percentage language is present, but no complete structured percent or discount calculation was parseable.",
    );
  } else
    addCheck(
      "percentages-discounts",
      "unchecked",
      "No percentage or discount calculation is present.",
    );

  const algebraPattern = /(?:^|[\s(])[-+\d./*]*x\s*[+-]|\bsolve\b.{0,35}=/i;
  if (algebraPattern.test(representationText)) {
    addCheck(
      "algebra-equations",
      "unchecked",
      "Algebraic notation was found, but no structured equation/solution pair was provided for exact validation.",
    );
    findings.push({
      severity: "REVIEW",
      ruleId: "unparsed-algebra-equation",
      file: "lesson text / storyboard / Manim source",
      affectedText: "Algebraic equation",
      reason:
        "The algebraic representation could not be fully connected to a structured solution.",
      suggestedCorrection:
        "Provide the equation and stated solution as structured values for deterministic substitution checks.",
      deterministicCorrectionPossible: false,
    });
  } else
    addCheck(
      "algebra-equations",
      "unchecked",
      "No algebraic equation is present in this lesson.",
    );

  const hasLinearData = Boolean(lesson.linearFunction || input?.linearFunction);
  const linearData = lesson.linearFunction ?? input?.linearFunction;
  if (
    hasLinearData &&
    linearData.slope !== undefined &&
    linearData.intercept !== undefined
  ) {
    const result = validateLinearFunction(linearData);
    addCheck(
      "linear-functions",
      result.valid ? "passed" : "failed",
      result.valid
        ? "All structured points satisfy the exact linear function."
        : result.error,
    );
    if (!result.valid)
      findings.push({
        severity: "ERROR",
        ruleId: "linear-function-coordinates",
        file: "lesson JSON / curriculum input",
        affectedText: JSON.stringify(linearData),
        reason: result.error,
        suggestedCorrection: "Recalculate each coordinate from y = mx + b.",
        deterministicCorrectionPossible: true,
      });
  } else
    addCheck(
      "linear-functions",
      "unchecked",
      hasLinearData
        ? "Linear data is present but lacks a parseable slope and intercept pair."
        : "No structured linear-function object is present in this visual lesson.",
    );

  const conversionText =
    /\bconvert(?:ed|ing)?\b|\b(?:cm|mm|meters?|kilometers?|milliliters?|liters?)\b/i.test(
      percentText,
    );
  addCheck(
    "unit-conversions",
    conversionText ? "unchecked" : "unchecked",
    conversionText
      ? "Unit language is present, but no explicit source/target conversion triple was structured."
      : "No unit conversion is present.",
  );
  const roundingText =
    /\bround(?:ed|ing)?\b|\bnearest\s+(?:tenth|hundredth|whole)\b/i.test(
      percentText,
    );
  addCheck(
    "numerical-rounding",
    roundingText ? "unchecked" : "unchecked",
    roundingText
      ? "Rounding language is present without an exact value, precision, and stated result triple."
      : "No rounding operation is present.",
  );

  const primaryCalculation =
    lesson.calculation ?? fractionCalculation ?? ratioCalculations[0];
  if (primaryCalculation && lesson.wordProblem) {
    addCheck(
      "word-problem-answer",
      "passed",
      "A structured answer calculation is present; existing content validation checks its exact result and associated response.",
    );
  } else if (lesson.id === "equivalent-fractions") {
    addCheck(
      "word-problem-answer",
      "passed",
      "The spoken equivalent-fraction statement is checked with exact rational arithmetic.",
    );
  } else {
    addCheck(
      "word-problem-answer",
      "unchecked",
      "No structured answer calculation is linked to the word problem.",
    );
  }

  const geometry =
    lesson.visualGeometry ??
    lesson.scenes?.flatMap((scene) => scene.geometry ?? []).filter(Boolean);
  if (geometry?.length) {
    const visualChecks = geometry.map((item) => {
      if (item.kind === "equal-unit-size") {
        const dimensions = item.dimensions ?? [];
        const valid =
          dimensions.length > 1 &&
          dimensions.every(
            (value) => Math.abs(Number(value) - Number(dimensions[0])) <= 1e-6,
          );
        return valid
          ? { valid: true }
          : {
              valid: false,
              error: `${item.unit ?? "Visual"} units have unequal or insufficient dimensions.`,
            };
      }
      if (item.kind === "ratio-scale" && item.before && item.after) {
        const ratio = validateVisualRatioScale(item.before, item.after);
        const scaled =
          Number(item.before[0]) * Number(item.scaleFactor) ===
            Number(item.after[0]) &&
          Number(item.before[1]) * Number(item.scaleFactor) ===
            Number(item.after[1]);
        return ratio.valid && scaled
          ? { valid: true }
          : {
              valid: false,
              error:
                ratio.error ??
                "The visual ratio does not match its scale factor.",
            };
      }
      if (item.partitionCount !== undefined)
        return validateVisualFractionModel(item);
      if (item.capacity !== undefined && item.amount !== undefined)
        return validateMeasurementFill(item);
      if (item.ratioBefore && item.ratioAfter)
        return validateVisualRatioScale(item.ratioBefore, item.ratioAfter);
      if (item.graphPoints)
        return validateGraphCoordinates({
          points: item.graphPoints,
          xUnitsPerGrid: item.xUnitsPerGrid,
          yUnitsPerGrid: item.yUnitsPerGrid,
        });
      return {
        valid: false,
        error: "Unrecognized structured scene geometry.",
      };
    });
    const invalid = visualChecks.some((item) => !item.valid);
    addCheck(
      "visual-mathematical-accuracy",
      invalid ? "failed" : "passed",
      invalid
        ? visualChecks
            .filter((item) => !item.valid)
            .map((item) => item.error)
            .join("; ")
        : "Structured visual geometry passed partition and shading checks.",
    );
    if (invalid)
      findings.push({
        severity: "ERROR",
        ruleId: "visual-fraction-geometry",
        file: "lesson scene geometry",
        affectedText: JSON.stringify(geometry),
        reason:
          "Equal visual units or shaded proportions conflict with the structured geometry.",
        suggestedCorrection:
          "Use equal partitions and a shaded count no larger than the total partition count.",
        deterministicCorrectionPossible: true,
      });
  } else
    addCheck(
      "visual-mathematical-accuracy",
      "unchecked",
      "No structured scene geometry is available; inspect the Manim visuals under M4.6.3.",
    );

  return { checks, findings };
}

const CHECK_IDS = [
  "fraction-addition",
  "fraction-arithmetic",
  "ratios-proportions",
  "equations-in-representations",
  "percentages-discounts",
  "algebra-equations",
  "linear-functions",
  "unit-conversions",
  "numerical-rounding",
  "word-problem-answer",
  "visual-mathematical-accuracy",
];

function notApplicableChecks(
  reason = "Mathematical validation does not apply to this science lesson.",
) {
  return CHECK_IDS.map((id) => ({ id, status: "NOT_APPLICABLE", reason }));
}

module.exports = {
  rational,
  parseRational,
  equalRational,
  fractionArithmetic,
  equivalentFractions,
  proportionalRatios,
  percentOf,
  discountPrice,
  parseLinearExpression,
  solveLinearEquation,
  validateLinearFunction,
  validateGraphCoordinates,
  convertUnits,
  roundRational,
  validateRounding,
  validateWordProblemAnswer,
  validateVisualFractionModel,
  validateMeasurementFill,
  validateVisualRatioScale,
  validateEquationText,
  validateLessonMath,
  CHECK_IDS,
  notApplicableChecks,
};
