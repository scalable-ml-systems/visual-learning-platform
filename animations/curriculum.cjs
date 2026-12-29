const { isDeepStrictEqual: equal } = require("node:util");
const { addFractions } = require("../lib/math/fractions.ts");
const { curriculumSchema } = require("../lib/visualLessonSchema.ts");

const PHASES = new Set(["solid", "liquid", "gas"]);
const PHASE_TRANSITIONS = [
  {
    name: "melting",
    verbs: /\bmelting|melt(?:s|ed)?\b/i,
    from: "solid",
    to: "liquid",
  },
  {
    name: "freezing",
    verbs: /\bfreezing|freezes|freeze\b/i,
    from: "liquid",
    to: "solid",
  },
  {
    name: "vaporization",
    verbs:
      /\bvaporization|vaporize|vaporizes|evaporation|evaporates|evaporate\b/i,
    from: "liquid",
    to: "gas",
  },
  {
    name: "condensation",
    verbs: /\bcondensation|condense|condenses|condensed\b/i,
    from: "gas",
    to: "liquid",
  },
];

function normalizeText(value) {
  return String(value)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[‐‑‒–—]/g, "-")
    .replace(/(?:→|->)/g, " to ")
    .replace(/[.,;:!?()[\]{}]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function visibleText(value) {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(visibleText).join("");
  if (value && typeof value === "object")
    return Object.values(value).map(visibleText).join("");
  return "";
}

function isInstructional(text) {
  return (
    text.trim().endsWith("?") ||
    /^(?:watch|look|let['’]s|count|trace|pause|notice|imagine|listen|consider)\b/i.test(
      text.trim(),
    )
  );
}

function finding({
  lessonId,
  claim,
  claimPath,
  classification,
  reason,
  reference,
  reviewStatus,
  category,
}) {
  return {
    lessonId,
    claim,
    claimPath,
    supportingEvidence: reference?.text ?? null,
    referenceId: reference?.id ?? null,
    sourceUrl: reference?.source ?? null,
    sourceSection: reference?.section ?? null,
    sourceApproved: reference?.approved === true,
    classification,
    category,
    reason,
    reviewStatus,
  };
}

function parseMeasurements(text) {
  const matches = [];
  const pattern =
    /(-?\d+(?:\.\d+)?)\s*(°\s*[cCfF]|[cCfF](?=\b)|K(?=\b)|mL\b|ml\b|L\b|liters?\b|cm\b|mm\b|meters?\b|kg\b|g\b)/g;
  for (const match of text.matchAll(pattern)) {
    const unit = match[2].replace(/\s/g, "").toLowerCase();
    const family =
      unit === "°c" || unit === "c"
        ? "celsius"
        : unit === "°f" || unit === "f"
          ? "fahrenheit"
          : unit === "k"
            ? "kelvin"
            : ["ml", "l", "liter", "liters"].includes(unit)
              ? "volume"
              : ["cm", "mm", "meter", "meters"].includes(unit)
                ? "length"
                : ["g", "kg"].includes(unit)
                  ? "mass"
                  : unit;
    matches.push({ value: Number(match[1]), unit, family, text: match[0] });
  }
  return matches;
}

function isNegated(text) {
  return /\b(?:not|never|cannot|can't|doesn't|does not|isn't|is not|no longer)\b/i.test(
    text,
  );
}

function deterministicChecks(claim, { lessonId, claimPath, reference } = {}) {
  const results = [];
  const normalized = normalizeText(claim);
  for (const rule of PHASE_TRANSITIONS) {
    const verb = rule.verbs.exec(claim);
    if (!verb) continue;
    const clause = claim.slice(verb.index).split(/[.!?;]/, 1)[0];
    const normalizedClause = normalizeText(clause);
    const transition = normalizedClause.match(
      /\b(?:a\s+|an\s+|the\s+)?(solid|liquid|gas)\s*(?:→|->|\bto\b|\binto\b|\bbecomes?\b)\s*(?:a\s+|an\s+|the\s+)?(solid|liquid|gas)\b/,
    );
    if (!transition || !PHASES.has(transition[1]) || !PHASES.has(transition[2]))
      continue;
    const expected = transition[1] === rule.from && transition[2] === rule.to;
    const asserted = !isNegated(clause);
    if (expected !== asserted) {
      results.push(
        finding({
          lessonId,
          claim,
          claimPath,
          reference,
          classification: "ERROR",
          category: "phase-change-direction",
          reason: `${rule.name} must describe ${rule.from} to ${rule.to}; the stated direction or negation contradicts that relationship.`,
          reviewStatus: "deterministic-contradiction",
        }),
      );
    }
  }

  const direction = normalized.match(
    /\bthermal energy\b.{0,30}?\b(?:moves?|flows?|transfers?)\b.{0,30}?\bfrom\s+(?:the\s+)?(warmer|hotter|cooler|colder)\b.{0,50}?\bto\s+(?:the\s+)?(warmer|hotter|cooler|colder)\b/,
  );
  if (direction) {
    const fromWarm = ["warmer", "hotter"].includes(direction[1]);
    const toCool = ["cooler", "colder"].includes(direction[2]);
    const relationshipIsCorrect = fromWarm && toCool;
    if (relationshipIsCorrect === isNegated(claim)) {
      results.push(
        finding({
          lessonId,
          claim,
          claimPath,
          reference,
          classification: "ERROR",
          category: "energy-transfer-direction",
          reason:
            "Thermal energy transfers from the warmer region or object toward the cooler one; the stated direction or negation contradicts that relationship.",
          reviewStatus: "deterministic-contradiction",
        }),
      );
    }
  }

  const claimMeasurements = parseMeasurements(claim);
  if (claimMeasurements.length && reference) {
    const evidenceMeasurements = parseMeasurements(reference.text);
    if (!evidenceMeasurements.length) {
      results.push(
        finding({
          lessonId,
          claim,
          claimPath,
          reference,
          classification: "REVIEW",
          category: "unsupported-measurement",
          reason:
            "The claim gives a numeric measurement, but its cited excerpt contains no measurement to support it.",
          reviewStatus: "needs-human-review",
        }),
      );
    } else {
      for (const measure of claimMeasurements) {
        const sameFamily = evidenceMeasurements.filter(
          (candidate) => candidate.family === measure.family,
        );
        const temperatureUnitMismatch =
          ["celsius", "fahrenheit", "kelvin"].includes(measure.family) &&
          evidenceMeasurements.some((candidate) =>
            ["celsius", "fahrenheit", "kelvin"].includes(candidate.family),
          ) &&
          !evidenceMeasurements.some(
            (candidate) => candidate.unit === measure.unit,
          );
        if (
          temperatureUnitMismatch ||
          (sameFamily.length &&
            !sameFamily.some(
              (candidate) =>
                candidate.value === measure.value &&
                candidate.unit === measure.unit,
            ))
        ) {
          results.push(
            finding({
              lessonId,
              claim,
              claimPath,
              reference,
              classification: "ERROR",
              category:
                temperatureUnitMismatch ||
                sameFamily.some(
                  (candidate) => candidate.value === measure.value,
                )
                  ? "measurement-unit-mismatch"
                  : "measurement-value-mismatch",
              reason: `The cited excerpt gives ${sameFamily.map((x) => x.text).join(" and ")}; the claim gives ${measure.text}.`,
              reviewStatus: "deterministic-contradiction",
            }),
          );
        }
      }
    }
  }
  return results;
}

function reviewedParaphrase(claim, references) {
  const normalized = normalizeText(claim);
  for (const reference of references) {
    const reviewed = reference.reviewedParaphrases?.find(
      (entry) => normalizeText(entry.text) === normalized,
    );
    if (reviewed) return { reference, reviewed };
  }
  return null;
}

function traceClaim(claim, options) {
  const { lessonId, claimPath, references, preferredReferenceId } = options;
  const preferred = references.find((ref) => ref.id === preferredReferenceId);
  if (preferredReferenceId && !preferred) {
    return {
      reference: null,
      finding: finding({
        lessonId,
        claim,
        claimPath,
        classification: "REVIEW",
        category: "missing-reference",
        reason: `Storyboard reference ${preferredReferenceId} is not present in curriculum reference metadata.`,
        reviewStatus: "needs-human-review",
      }),
    };
  }
  const candidates = preferred ? [preferred] : references;
  const reviewed = reviewedParaphrase(claim, candidates);
  if (reviewed) {
    return {
      reference: reviewed.reference,
      finding: finding({
        lessonId,
        claim,
        claimPath,
        reference: reviewed.reference,
        classification: "INFO",
        category: "explicitly-reviewed-paraphrase",
        reason: `A reviewer recorded this exact paraphrase: ${reviewed.reviewed.rationale}`,
        reviewStatus: `explicitly-reviewed by ${reviewed.reviewed.reviewer} on ${reviewed.reviewed.reviewedAt}`,
      }),
    };
  }

  const normalizedClaim = normalizeText(claim);
  const exact = candidates.find((ref) => {
    const evidence = normalizeText(ref.text);
    return evidence === normalizedClaim || evidence.includes(normalizedClaim);
  });
  if (exact) {
    const approved = exact.approved === true;
    return {
      reference: exact,
      finding: finding({
        lessonId,
        claim,
        claimPath,
        reference: exact,
        classification: approved ? "INFO" : "REVIEW",
        category: "exact-source-match",
        reason: approved
          ? "The normalized claim occurs in the cited source excerpt. This establishes traceability, not independent scientific verification."
          : "The normalized claim occurs in this excerpt, but the reference is not marked approved for this curriculum.",
        reviewStatus: approved
          ? "traceable; no independent verification implied"
          : "source-approval-review-required",
      }),
    };
  }

  const reference = preferred ?? null;
  return {
    reference,
    finding: finding({
      lessonId,
      claim,
      claimPath,
      reference,
      classification: "REVIEW",
      category: reference
        ? "unreviewed-paraphrase-or-unsupported"
        : "missing-evidence",
      reason: reference
        ? "The claim is linked to a source section, but it is not an exact excerpt match and has no explicitly reviewed paraphrase record. Do not infer support from keyword similarity."
        : "No source section is associated with this factual claim.",
      reviewStatus: "needs-human-review",
    }),
  };
}

function lessonClaims(lesson) {
  const claims = [];
  const add = (claimPath, value, preferredReferenceId) => {
    const text = visibleText(value).trim();
    if (text) claims.push({ claimPath, text, preferredReferenceId });
  };

  add("concept.meaning", lesson.concept.meaning);
  add("concept.explanation", lesson.concept.explanation);
  lesson.importantInformation.forEach((paragraph, index) => {
    add(`importantInformation.${index}`, paragraph);
  });
  lesson.vocabulary.forEach((definition, index) => {
    add(`vocabulary.${index}.meaning`, definition.meaning);
  });
  lesson.expectedAnswers?.forEach((answer, index) => {
    add(`expectedAnswers.${index}`, answer);
  });
  lesson.scenes.forEach((scene, sceneIndex) => {
    scene.lines.forEach((line, lineIndex) => {
      const beat = scene.storyboard?.[lineIndex];
      add(`scenes.${sceneIndex}.lines.${lineIndex}`, line, beat?.reference);
    });
  });
  return claims;
}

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
  const refs = new Map(curriculum.references.map((r) => [r.id, r]));
  if (refs.size !== curriculum.references.length)
    throw Error("Duplicate reference ID");

  const findings = [];
  const words = [];
  for (const [sceneIndex, scene] of lesson.scenes.entries()) {
    if (scene.storyboard?.length !== scene.lines.length)
      throw Error("Each narration line needs one storyboard action");
    for (const [lineIndex, beat] of scene.storyboard.entries()) {
      if (!source.includes(`def beat_${beat.action}(self):`))
        throw Error(`Missing animation action ${beat.action}`);
      const line = scene.lines[lineIndex];
      words.push(line.split(/\s+/).length);
      if (isInstructional(line)) {
        findings.push(
          finding({
            lessonId: lesson.id,
            claim: line,
            claimPath: `scenes.${sceneIndex}.lines.${lineIndex}`,
            reference: refs.get(beat.reference),
            classification: "INFO",
            category: "non-factual-instruction",
            reason:
              "This is a question or processing prompt, not an asserted scientific fact.",
            reviewStatus: "not-applicable",
          }),
        );
      }
    }
  }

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
    const allowed = new Set(
      [
        calc.left,
        calc.right,
        calc.convertedLeft,
        calc.convertedRight,
        calc.sum,
      ].map((fraction) => `${fraction.numerator}/${fraction.denominator}`),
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

  const claims = lessonClaims(lesson);
  const claimPaths = new Set(claims.map((item) => item.claimPath));
  for (const evidence of curriculum.claimEvidence ?? [])
    if (!claimPaths.has(evidence.claimPath))
      throw Error(
        `Evidence map references unknown claim path ${evidence.claimPath}`,
      );
  for (const item of claims) {
    if (isInstructional(item.text)) continue;
    const mappedReference = curriculum.claimEvidence?.find(
      (entry) => entry.claimPath === item.claimPath,
    )?.reference;
    const trace = traceClaim(item.text, {
      lessonId: lesson.id,
      claimPath: item.claimPath,
      references: curriculum.references,
      preferredReferenceId: item.preferredReferenceId ?? mappedReference,
    });
    const deterministic = deterministicChecks(item.text, {
      lessonId: lesson.id,
      claimPath: item.claimPath,
      reference: trace.reference,
    });
    if (deterministic.some((item) => item.classification === "ERROR"))
      findings.push(...deterministic);
    else {
      findings.push(trace.finding);
      findings.push(...deterministic);
    }
  }

  const issueFindings = findings.filter(
    (item) =>
      item.classification === "ERROR" || item.classification === "REVIEW",
  );
  return {
    curriculum,
    findings,
    issues: issueFindings.map(
      (item) => `${item.classification} ${item.category}: ${item.claim}`,
    ),
    wordCount: words.reduce((sum, count) => sum + count, 0),
    longest: Math.max(...words),
    summary: summarizeFindings(findings),
  };
}

function summarizeFindings(findings) {
  const result = { ERROR: 0, REVIEW: 0, INFO: 0, total: findings.length };
  for (const item of findings) result[item.classification]++;
  return result;
}

module.exports = audit;
module.exports.normalizeText = normalizeText;
module.exports.parseMeasurements = parseMeasurements;
module.exports.deterministicChecks = deterministicChecks;
module.exports.traceClaim = traceClaim;
module.exports.lessonClaims = lessonClaims;
module.exports.summarizeFindings = summarizeFindings;
