const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  evaluate,
  initialValue,
  generateTable,
  generatePoints,
  rateOfChange,
} = require("../.next/tests/lib/math/linearFunction");
const { loadLesson } = require("../.next/tests/lib/loadLesson");
const { lessonSchema } = require("../.next/tests/lib/lessonSchema");
const model = { slope: 2, intercept: 3 };

test("positive, negative and zero slopes recover the initial value from a nonzero input", () => {
  for (const slope of [2, -3, 0, 0.5]) {
    const line = { slope, intercept: -4 };
    const [a, b] = generatePoints(line, [-2, 4]);
    assert.equal(evaluate(line, 0), -4);
    assert.equal(rateOfChange(a, b), slope);
    assert.equal(initialValue(b, slope), -4);
  }
});
test("table and coordinates agree with the rental equation", () => {
  assert.deepEqual(generateTable(model, [0, 1, 2]), [
    { input: 0, output: 3 },
    { input: 1, output: 5 },
    { input: 2, output: 7 },
  ]);
  assert.deepEqual(generatePoints(model, [0, 1, 2]), [
    { x: 0, y: 3 },
    { x: 1, y: 5 },
    { x: 2, y: 7 },
  ]);
  assert.equal(rateOfChange({ x: 2, y: 7 }, { x: 0, y: 3 }), 2);
  assert.equal(evaluate(model, 4), 11);
});
test("invalid numbers, overflow and vertical lines are rejected", () => {
  for (const bad of [NaN, Infinity, -Infinity, "3", null, undefined]) {
    assert.throws(() => evaluate(model, bad));
    assert.throws(() => evaluate({ ...model, slope: bad }, 2));
    assert.throws(() => generateTable(model, [0, bad]));
    assert.throws(() => initialValue({ x: 1, y: bad }, 2));
  }
  assert.throws(() => evaluate(model, Number.MAX_VALUE));
  assert.throws(() => generatePoints(model, []));
  assert.throws(() => rateOfChange({ x: 1, y: 2 }, { x: 1, y: 3 }));
});
test("rental snapshot follows the selected hour at every step", () => {
  const { rentalSnapshot } = require("../.next/tests/lib/math/linearFunction");
  const { rental } = loadLesson("linear-functions");
  for (const [hours, total] of [3, 5, 7, 9, 11, 13, 15].entries()) {
    const data = rentalSnapshot(rental, hours);
    assert.equal(data.total, total);
    assert.equal(data.extra, total - 3);
    assert.deepEqual(data.points[hours], { x: hours, y: total });
    assert.equal(
      data.charges.reduce((a, b) => a + b),
      total,
    );
    assert.equal(data.capacity, 15);
  }
  for (const invalid of [-1, 1.5, 7, NaN])
    assert.throws(() => rentalSnapshot(rental, invalid));
});
test("math workspace validates the question and slider range", () => {
  const lesson = loadLesson("linear-functions");
  assert.equal(lesson.standard.code, "8.F.B.4");
  assert.equal(lesson.levels, undefined);
  for (const invalid of [
    { maximum: 3 },
    { maximum: 6.5 },
    { slope: NaN },
    { hours: 0 },
    { intercept: -1 },
  ]) {
    assert.equal(
      lessonSchema.safeParse({
        ...lesson,
        rental: { ...lesson.rental, ...invalid },
      }).success,
      false,
    );
  }
  assert.equal(
    lessonSchema.safeParse({ ...lesson, rental: undefined }).success,
    false,
  );
  assert.equal(
    lessonSchema.safeParse({ ...lesson, subject: "Science" }).success,
    false,
  );
});
test("science lessons remain available without rental parameters", () => {
  for (const id of ["forces", "forces-and-motion"]) {
    const lesson = loadLesson(id);
    assert.equal(lesson.subject, "Science");
    assert.equal(lesson.rental, undefined);
    assert.equal(lesson.levels.length, 3);
  }
});

const {
  simplify,
  equivalent,
  repartition,
  pizzaSlices,
} = require("../.next/tests/lib/math/fractions");
test("all allowed partitions cover a full circle and highlight exactly half", () => {
  const { people, divisions } = loadLesson("equivalent-fractions");
  assert.deepEqual(divisions, [2, 4, 6, 8, 10, 12]);
  for (const count of divisions) {
    const value = repartition(people[1], count);
    assert.equal(value.numerator, count / 2);
    assert.ok(equivalent(people[0], value));
    assert.deepEqual(simplify(value), { numerator: 1, denominator: 2 });
    const slices = pizzaSlices(value, 116);
    assert.equal(slices.length, count);
    assert.equal(new Set(slices.map((s) => s.path)).size, count);
    assert.equal(slices.filter((s) => s.eaten).length, count / 2);
    for (const s of slices) {
      assert.equal(s.angle, (2 * Math.PI) / count);
      const [, x, y] = s.path.match(/L([^ ]+) ([^ ]+) A/);
      // Each coordinate is rounded independently to the nearest 0.0001.
      assert.ok(Math.abs(Math.hypot(x, y) - 116) <= Math.SQRT2 * 0.00005);
      assert.equal(
        Number(x),
        Number((116 * Math.sin(s.index * s.angle)).toFixed(4)) || 0,
      );
      assert.equal(
        Number(y),
        Number((-116 * Math.cos(s.index * s.angle)).toFixed(4)) || 0,
      );
      assert.doesNotMatch(s.path, /\.\d{5}|e-|\b-0 /);
    }
  }
});
test("fraction validation rejects bad counts, invalid geometry and inconsistent stories", () => {
  const lesson = loadLesson("equivalent-fractions");
  const [a, b] = lesson.people;
  for (const denominator of [
    0,
    -2,
    1.5,
    Infinity,
    NaN,
    "2",
    Number.MAX_SAFE_INTEGER + 1,
  ]) {
    assert.throws(() => simplify({ numerator: 1, denominator }));
  }
  for (const numerator of [-1, 1.1, NaN, Infinity])
    assert.throws(() => simplify({ ...a, numerator }));
  assert.throws(() => repartition(b, 3));
  assert.throws(() => pizzaSlices(a, 0));
  assert.throws(() => pizzaSlices({ ...b, numerator: 9 }, 116));
  assert.equal(equivalent(a, { numerator: 1, denominator: 3 }), false);
  assert.equal(
    lessonSchema.safeParse({ ...lesson, people: [a, { ...b, numerator: 3 }] })
      .success,
    false,
  );
  assert.equal(
    lessonSchema.safeParse({ ...lesson, divisions: [2, 4, 6, 7, 10, 12] })
      .success,
    false,
  );
});

test("malformed story counts return Zod issues before equivalence checks", () => {
  const lesson = loadLesson("equivalent-fractions");
  for (const numerator of [-1, 0, 0.5, Number.MAX_VALUE]) {
    const people = [lesson.people[0], { ...lesson.people[1], numerator }];
    assert.equal(lessonSchema.safeParse({ ...lesson, people }).success, false);
  }
});

test("server-rendered pizza coordinates and transforms use at most four decimal places", () => {
  const { createElement } = require("react");
  const { renderToStaticMarkup } = require("react-dom/server");
  const Pizza = require("../.next/tests/components/math/FractionPizza").default;
  const html = renderToStaticMarkup(
    createElement(Pizza, {
      name: "Alex",
      value: { numerator: 4, denominator: 8 },
      divided: true,
      highlight: true,
      reduced: true,
    }),
  );
  const attrs = [...html.matchAll(/ (?:cx|cy|transform|d)="([^"]+)"/g)];
  assert.ok(attrs.length > 300);
  for (const [, value] of attrs)
    assert.doesNotMatch(value, /\.\d{5}|\de[+-]\d/);
});

test("exact fraction addition preserves common parts and simplifies the result", () => {
  const {
    gcd,
    lcm,
    addFractions,
  } = require("../.next/tests/lib/math/fractions");
  assert.equal(gcd(18, 24), 6);
  assert.equal(gcd(0, 4), 4);
  assert.equal(lcm(6, 8), 24);
  assert.equal(lcm(0, 8), 0);
  const { morning, afternoon } = loadLesson("adding-fractions");
  for (const [added, [n, d]] of [
    [1, 2],
    [3, 4],
    [1, 1],
    [5, 4],
    [3, 2],
  ].entries()) {
    const { left, right, sum, simplified } = addFractions(morning, {
      ...afternoon,
      numerator: added,
    });
    assert.deepEqual(left, { numerator: 2, denominator: 4 });
    assert.deepEqual(right, { numerator: added, denominator: 4 });
    assert.deepEqual(sum, { numerator: 2 + added, denominator: 4 });
    assert.deepEqual(simplified, { numerator: n, denominator: d });
  }
  assert.deepEqual(
    addFractions(
      { numerator: 1, denominator: 6 },
      { numerator: 1, denominator: 8 },
    ).sum,
    { numerator: 7, denominator: 24 },
  );
  assert.throws(() => gcd(2.5, 4));
  assert.throws(() => lcm(Number.MAX_SAFE_INTEGER, 2));
  assert.throws(() => addFractions(morning, { numerator: 1, denominator: 0 }));
  assert.throws(() =>
    addFractions(
      { numerator: Number.MAX_SAFE_INTEGER, denominator: 1 },
      { numerator: 1, denominator: 1 },
    ),
  );
});
