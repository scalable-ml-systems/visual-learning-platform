export type LinearFunction = { slope: number; intercept: number };
export type Point = { x: number; y: number };

function finite(value: number) {
  if (!Number.isFinite(value)) throw new RangeError("Expected a finite number");
  return value;
}

export function evaluate({ slope, intercept }: LinearFunction, x: number) {
  return finite(finite(slope) * finite(x) + finite(intercept));
}

export function generatePoints(
  model: LinearFunction,
  inputs: readonly number[],
): Point[] {
  if (!Array.isArray(inputs) || !inputs.length)
    throw new RangeError("Provide at least one input");
  return Array.from(inputs, (x) => ({ x, y: evaluate(model, x) }));
}

export function generateTable(
  model: LinearFunction,
  inputs: readonly number[],
) {
  return generatePoints(model, inputs).map(({ x, y }) => ({
    input: x,
    output: y,
  }));
}

export function rateOfChange(a: Point, b: Point) {
  const run = finite(finite(b.x) - finite(a.x));
  if (run === 0) throw new RangeError("The points need different x values");
  return finite((finite(b.y) - finite(a.y)) / run);
}

export function initialValue(point: Point, slope: number) {
  return finite(finite(point.y) - finite(slope) * finite(point.x));
}

export function rentalSnapshot(
  model: LinearFunction & { maximum: number },
  hours: number,
) {
  if (
    !Number.isSafeInteger(model.maximum) ||
    model.maximum < 1 ||
    model.maximum > 12 ||
    !Number.isInteger(hours) ||
    hours < 0 ||
    hours > model.maximum
  )
    throw new RangeError("Invalid rental hours");
  const points = generatePoints(
    model,
    Array.from({ length: model.maximum + 1 }, (_, i) => i),
  );
  const start = points[0].y;
  const total = points[hours].y;
  const capacity = points[model.maximum].y;
  return {
    hours,
    start,
    rate: model.slope,
    total,
    extra: total - start,
    capacity,
    points,
    charges: [start, ...Array.from({ length: hours }, () => model.slope)],
  };
}
