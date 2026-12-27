const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  generateExplanation,
} = require("../.next/tests/lib/ai/generateExplanation");
const { lessonContext } = require("../.next/tests/lib/ai/lessonContext");
const { POST } = require("../.next/tests/app/api/explain/route");

const mass = { lessonId: "forces", variable: "mass", value: 3 };
const force = { lessonId: "forces", variable: "netForce", value: 0 };
const correct = {
  mode: "result",
  relationship: "inverse",
  terms: ["mass", "netForce", "speed", "acceleration"],
  factReferences: [
    "mass",
    "netForce",
    "acceleration",
    "gainPerSecond",
    "time",
    "speed",
  ],
  template:
    "The robot has a mass of {mass} kg.\nA net force of {netForce} N pushes it forward. Its acceleration is {acceleration} m/s². This means its speed increases by {gainPerSecond} m/s every second. After {time} seconds, its speed is {speed} m/s.",
};
test("approved context and deterministic SI facts are independent of provider", async () => {
  const context = lessonContext(mass);
  assert.equal(context.standard.code, "8.MS-PS2-2");
  assert.match(context.learningObjective, /net force and mass/);
  assert.match(context.definitions.netForce, /combined effect/);
  assert.deepEqual(context.facts.distance, { value: 4, unit: "m" });
  assert.deepEqual(context.facts.acceleration, { value: 2, unit: "m/s²" });
  const result = await generateExplanation(mass, async (ctx) => {
    ctx.facts.speed.value = 100;
    return correct;
  });
  assert.equal(result.validation, "passed");
  assert.equal(result.source, "generated");
  assert.match(result.explanation, /3 kg\.\nA net force of 6 N/);
  assert.match(result.explanation, /2 m\/s².*2 m\/s every second.*4 m\/s\./);
});

const replace = (a, b) => ({
  ...correct,
  template: correct.template.replace(a, b),
});
for (const [name, bad] of Object.entries({
  calculation: replace("{speed}", "99"),
  units: replace("m/s²", "m/s"),
  reversed: { ...correct, relationship: "direct" },
  unsupported: replace(
    "forward.",
    "forward. More mass increases acceleration.",
  ),
  invented: replace("{speed}", "{energy}"),
  swapped: replace("{mass}", "{netForce}"),
  missing: replace("{time} seconds", "some time"),
  extraFact: {
    ...correct,
    factReferences: [...correct.factReferences, "distance"],
  },
  missingFact: { ...correct, factReferences: correct.factReferences.slice(1) },
  duplicate: { ...correct, terms: ["mass", "mass", "netForce", "speed"] },
  unknownTerm: { ...correct, terms: ["energy", "mass", "netForce", "speed"] },
  wrongMode: { ...correct, mode: "comparison" },
  extraField: { ...correct, speed: 100 },
  oversized: { ...correct, template: "x".repeat(481) },
  malformed: null,
  text: "not JSON",
  failure: new Error("private provider details"),
})) {
  test(`rejects ${name} and returns only the approved fallback`, async (t) => {
    const log = t.mock.method(console, "warn", () => {});
    const result = await generateExplanation(mass, async () => {
      if (bad instanceof Error) throw bad;
      return bad;
    });
    assert.deepEqual(result, {
      ...(await generateExplanation(mass)),
      validation: "failed",
    });
    assert.equal(log.mock.callCount(), 1);
    assert.doesNotMatch(
      JSON.stringify(log.mock.calls[0].arguments),
      /private provider/,
    );
  });
}

test("zero force has no push or speed gain", async () => {
  const result = await generateExplanation(force, async ({ template }) => ({
    ...correct,
    template,
    relationship: "atRest",
    factReferences: correct.factReferences.filter((k) => k !== "gainPerSecond"),
  }));
  assert.equal(result.source, "generated");
  assert.match(result.explanation, /0 N.*0 m\/s².*stays at rest.*0 m\/s/);
  assert.doesNotMatch(result.explanation, /pushes|increases/);
});

test("comparison checks direction, previous facts and fractional values", async (t) => {
  const input = { ...mass, previousValue: 3, value: 5 };
  const provider = async ({ template }) => ({
    ...correct,
    template,
    mode: "comparison",
    factReferences: [
      "mass",
      "netForce",
      "oldMass",
      "acceleration",
      "oldAcceleration",
      "gainPerSecond",
      "speed",
      "oldSpeed",
    ],
  });
  const result = await generateExplanation(input, provider);
  assert.equal(result.source, "generated");
  assert.match(
    result.explanation,
    /decreased from 2 m\/s² to 1.2 m\/s².*2.4 m\/s this time and 4 m\/s/,
  );
  t.mock.method(console, "warn", () => {});
  const reversed = await generateExplanation(input, async (ctx) => ({
    ...(await provider(ctx)),
    template: ctx.template.replace(
      "Acceleration decreased",
      "Acceleration increased",
    ),
  }));
  assert.equal(reversed.source, "fallback");
  assert.equal(reversed.explanation, result.explanation);
});

test("all settings and previous settings render complete approved explanations", async () => {
  for (const experiment of [mass, force]) {
    const { minimum, maximum } = lessonContext(experiment).config;
    for (let value = minimum; value <= maximum; value++) {
      for (let old = minimum - 1; old <= maximum; old++) {
        const input = {
          ...experiment,
          value,
          previousValue: old < minimum ? undefined : old,
        };
        const result = await generateExplanation(input);
        assert.equal(result.validation, "not_requested");
        assert.doesNotMatch(result.explanation, /[{}]|undefined|NaN/);
        assert.ok(result.explanation.length <= 480);
      }
    }
  }
});

function post(body) {
  return POST(
    new Request("http://localhost/api/explain", { method: "POST", body }),
  );
}
test("POST uses no live provider and exposes no diagnostics", async () => {
  const response = await post(JSON.stringify(mass));
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(body, {
    source: "fallback",
    validation: "not_requested",
    explanation:
      "The robot has a mass of 3 kg. A net force of 6 N pushes it forward. Its acceleration is 2 m/s². This means its speed increases by 2 m/s every second. After 2 seconds, its speed is 4 m/s.",
  });
});
test("invalid requests cannot supply identity, results, fixed settings or templates", async () => {
  for (const change of [
    { name: "private" },
    { lessonId: "unknown" },
    { value: "3" },
    { value: 0 },
    { value: 7 },
    { previousValue: 1.5 },
    { previousValue: 9 },
    { netForce: 7 },
    { duration: 4 },
    { template: "private" },
    { speed: 20 },
    { variable: "netForce", value: 11 },
    { variable: "netForce", value: -1 },
  ]) {
    const input = { ...mass, ...change };
    let called = false;
    await generateExplanation(input, async () => {
      called = true;
    });
    assert.equal(called, false);
    const response = await post(JSON.stringify(input));
    assert.equal(response.status, 400);
    const body = await response.json();
    assert.equal(body.validation, "invalid_input");
    assert.equal(body.source, "fallback");
    assert.doesNotMatch(body.explanation, /private/);
  }
  assert.equal((await post("{")).status, 400);
});
