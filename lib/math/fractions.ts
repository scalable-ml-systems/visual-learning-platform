export type Fraction = { numerator: number; denominator: number };

export function gcd(a: number, b: number) {
  if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b))
    throw new RangeError("Expected safe integers.");
  a = Math.abs(a);
  b = Math.abs(b);
  while (b !== 0) [a, b] = [b, a % b];
  return a;
}

export function lcm(a: number, b: number) {
  const divisor = gcd(a, b);
  if (a === 0 || b === 0) return 0;
  const result = Math.abs((a / divisor) * b);
  if (!Number.isSafeInteger(result))
    throw new RangeError("Common denominator out of range.");
  return result;
}

export function simplify({ numerator, denominator }: Fraction): Fraction {
  if (
    !Number.isSafeInteger(numerator) ||
    numerator < 0 ||
    !Number.isSafeInteger(denominator) ||
    denominator <= 0
  )
    throw new RangeError(
      "Expected a nonnegative numerator and a positive denominator.",
    );
  const divisor = gcd(numerator, denominator);
  return { numerator: numerator / divisor, denominator: denominator / divisor };
}

export function addFractions(a: Fraction, b: Fraction) {
  const denominator = lcm(a.denominator, b.denominator);
  const left = repartition(a, denominator);
  const right = repartition(b, denominator);
  const sum = { numerator: left.numerator + right.numerator, denominator };
  return { left, right, sum, simplified: simplify(sum) };
}

export function equivalent(a: Fraction, b: Fraction) {
  const left = simplify(a),
    right = simplify(b);
  return (
    left.numerator === right.numerator && left.denominator === right.denominator
  );
}

export function repartition(value: Fraction, denominator: number): Fraction {
  const reduced = simplify(value);
  if (
    !Number.isSafeInteger(denominator) ||
    denominator <= 0 ||
    denominator % reduced.denominator !== 0
  )
    throw new RangeError(
      "These divisions cannot represent the fraction exactly.",
    );
  const numerator = reduced.numerator * (denominator / reduced.denominator);
  if (!Number.isSafeInteger(numerator))
    throw new RangeError("Numerator out of range.");
  return { numerator, denominator };
}

// Round only at the SVG boundary so different JS engines serialize the same
// coordinates. Converting back to a number also removes trailing and negative zeros.
export function svgCoordinate(value: number) {
  return Number(value.toFixed(4));
}

// Start at 12 o'clock and sweep clockwise in the SVG coordinate system.
export function pizzaSlices(fraction: Fraction, radius: number) {
  const { numerator, denominator } = fraction;
  simplify(fraction);
  if (
    denominator < 2 ||
    denominator > 360 ||
    numerator > denominator ||
    !Number.isFinite(radius) ||
    radius <= 0
  )
    throw new RangeError("Invalid pizza dimensions or slice counts.");
  const arcRadius = svgCoordinate(radius);
  const angle = (2 * Math.PI) / denominator;
  function point(index: number) {
    const theta = (index % denominator) * angle;
    return `${svgCoordinate(radius * Math.sin(theta))} ${svgCoordinate(-radius * Math.cos(theta))}`;
  }
  return Array.from({ length: denominator }, (_, index) => ({
    index,
    angle,
    eaten: index < numerator,
    cut: `M0 0 L${point(index)}`,
    path: `M0 0 L${point(index)} A${arcRadius} ${arcRadius} 0 0 1 ${point(index + 1)} Z`,
  }));
}
