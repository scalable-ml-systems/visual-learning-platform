const { isDeepStrictEqual: equal } = require("node:util");
const { addFractions } = require("../lib/math/fractions.ts");
const { curriculumSchema } = require("../lib/visualLessonSchema.ts");

function audit(lesson, input, source) {
  const curriculum = curriculumSchema.parse(input);
  for (const key of [
    "id",
    "subject",
    "gradeLevel",
    "curriculumStandard",
    "learningObjective",
    "vocabulary",
    "wordProblem",
    "units",
  ]) {
    if (!equal(lesson[key], curriculum[key]))
      throw Error(`Curriculum mismatch in ${key}`);
  }
  if (lesson.title !== curriculum.topic) throw Error("Topic mismatch");
  if (
    ![3, 4].includes(lesson.reviewQuestions?.length) ||
    lesson.expectedAnswers?.length !== lesson.reviewQuestions?.length
  )
    throw Error("Supply three or four matched questions and answers");
  const refs = new Map(curriculum.references.map((r) => [r.id, r.text]));
  if (refs.size !== curriculum.references.length)
    throw Error("Duplicate reference ID");
  const issues = [];
  if (lesson.subject !== "Math")
    issues.push(
      "Check each scientific claim, condition and unit against the original material. Exact wording alone cannot establish accuracy.",
    );
  if (lesson.id === "adding-fractions") {
    const base = require("../lessons/adding-fractions.json");
    if (
      !equal(base.morning, curriculum.fractionAddition?.left) ||
      !equal(base.afternoon, curriculum.fractionAddition?.right) ||
      curriculum.fractionAddition.unit !== "liter" ||
      !equal(base.definitions, lesson.vocabulary) ||
      !equal(base.labels, lesson.animation.labels)
    )
      throw Error(
        "Water quantities, units, labels or definitions differ from the existing lesson",
      );
    const factSet = new Set([...base.steps, base.rule, base.why]);
    for (const ref of curriculum.references)
      if (
        ref.source !== "lessons/adding-fractions.json" ||
        !factSet.has(ref.text)
      )
        throw Error("Unrecognized water lesson reference");
  }
  const op = curriculum.fractionAddition;
  const calc = lesson.calculation;
  if (op || calc) {
    if (
      !op ||
      !calc ||
      !equal(calc.left, op.left) ||
      !equal(calc.right, op.right) ||
      calc.unit !== op.unit ||
      !curriculum.units.includes(op.unit)
    )
      throw Error("Check operands and units");
    const { left, right, sum } = addFractions(op.left, op.right);
    if (
      !equal(calc.convertedLeft, left) ||
      !equal(calc.convertedRight, right) ||
      !equal(calc.sum, sum)
    )
      throw Error("Incorrect fraction addition");
  } else if (lesson.subject === "Math")
    issues.push(
      "No deterministic calculation check for this topic. Verify all mathematics.",
    );
  if (calc) {
    const allowed = new Set(
      [
        calc.left,
        calc.right,
        calc.convertedLeft,
        calc.convertedRight,
        calc.sum,
      ].map((f) => `${f.numerator}/${f.denominator}`),
    );
    const prose = JSON.stringify([
      lesson.wordProblem,
      lesson.importantInformation,
      lesson.concept,
      lesson.expectedAnswers,
      lesson.reviewQuestions,
      lesson.scenes,
    ]);
    for (const [literal] of prose.matchAll(/\b\d+\/\d+\b/g))
      if (!allowed.has(literal)) throw Error(`Unexpected fraction ${literal}`);
    if (
      lesson.id === "adding-fractions" &&
      !lesson.expectedAnswers[2].includes(
        `${calc.sum.numerator}/${calc.sum.denominator} ${calc.unit}`,
      )
    )
      throw Error("Review answer must match the computed water total");
  }
  const words = [];
  for (const scene of lesson.scenes) {
    if (scene.storyboard?.length !== scene.lines.length)
      throw Error("Each narration line needs one storyboard action");
    for (const [i, beat] of scene.storyboard.entries()) {
      if (!source.includes(`def beat_${beat.action}(self):`))
        throw Error(`Missing animation action ${beat.action}`);
      const citation = refs.get(beat.reference);
      if (!citation) throw Error(`Unknown reference ${beat.reference}`);
      const line = scene.lines[i];
      const count = line.split(/\s+/).length;
      words.push(count);
      if (count > 18) issues.push(`Long sentence (${count} words): ${line}`);
      if (citation !== line)
        issues.push(`Check against ${beat.reference}: ${line}`);
    }
  }
  const claims = [
    lesson.concept.meaning,
    lesson.concept.explanation,
    ...lesson.importantInformation.map((p) =>
      p.map((t) => (typeof t === "string" ? t : t.strong)).join(""),
    ),
    ...lesson.expectedAnswers,
  ];
  for (const claim of claims)
    if (!curriculum.references.some((r) => r.text === claim))
      issues.push(`Check supporting material: ${claim}`);
  return {
    curriculum,
    issues,
    wordCount: words.reduce((a, b) => a + b, 0),
    longest: Math.max(...words),
  };
}
module.exports = audit;
