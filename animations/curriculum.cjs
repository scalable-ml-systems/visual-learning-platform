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
  const addContradiction = (category, reason) =>
    results.push(
      finding({
        lessonId,
        claim,
        claimPath,
        reference,
        classification: "ERROR",
        category,
        reason,
        reviewStatus: "deterministic-contradiction",
      }),
    );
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

  const phaseEnergy = [
    {
      verbs: /\b(?:melting|melt(?:s|ed)?)\b/i,
      absorbs:
        /\b(?:absorbs?|takes? in|gains?)\b.{0,30}\b(?:thermal energy|heat)\b/i,
      releases:
        /\b(?:releases?|gives? off|loses?)\b.{0,30}\b(?:thermal energy|heat)\b/i,
      process: "melting",
      expected: "absorbs thermal energy",
    },
    {
      verbs:
        /\b(?:vaporization|vaporize|vaporizes|evaporation|evaporate|evaporates)\b/i,
      absorbs:
        /\b(?:absorbs?|takes? in|gains?)\b.{0,30}\b(?:thermal energy|heat)\b/i,
      releases:
        /\b(?:releases?|gives? off|loses?)\b.{0,30}\b(?:thermal energy|heat)\b/i,
      process: "vaporization",
      expected: "absorbs thermal energy",
    },
    {
      verbs: /\b(?:freezing|freeze|freezes|condensation|condense|condenses)\b/i,
      absorbs:
        /\b(?:absorbs?|takes? in|gains?)\b.{0,30}\b(?:thermal energy|heat)\b/i,
      releases:
        /\b(?:releases?|gives? off|loses?)\b.{0,30}\b(?:thermal energy|heat)\b/i,
      process: "freezing or condensation",
      expected: "releases thermal energy",
    },
  ];
  for (const rule of phaseEnergy) {
    if (!rule.verbs.test(claim)) continue;
    const saysAbsorbs = rule.absorbs.test(claim);
    const saysReleases = rule.releases.test(claim);
    if (!saysAbsorbs && !saysReleases) continue;
    const expectedAbsorption =
      rule.process === "melting" || rule.process === "vaporization";
    const correctDirection = expectedAbsorption ? saysAbsorbs : saysReleases;
    if (correctDirection === isNegated(claim))
      addContradiction(
        "phase-change-energy-direction",
        `${rule.process} ${rule.expected} under the stated ordinary phase-change conditions; the stated direction or negation contradicts that relationship.`,
      );
  }

  if (
    /\btemperature\b/i.test(claim) &&
    /\b(?:during|while)\s+(?:melting|freezing|boiling|vaporization)\b/i.test(
      claim,
    ) &&
    /\b(?:at\s+)?constant\s+pressure\b/i.test(claim) &&
    /\b(?:rises?|increases?|keeps? (?:increasing|rising)|continues? to (?:rise|increase))\b/i.test(
      claim,
    ) &&
    !isNegated(claim)
  )
    addContradiction(
      "phase-plateau-temperature",
      "At constant pressure, temperature stays constant during a pure phase change; the claim says it keeps rising during the change.",
    );

  const stoppedMotion =
    /\b(?:molecules?|particles?)\b.{0,100}\b(?:stop(?:s|ped)?|cease(?:s|d)?|become motionless|are motionless|remain still)\b.{0,80}\b(?:moving|motion)\b/i.test(
      claim,
    );
  if (stoppedMotion && !isNegated(claim))
    addContradiction(
      "particle-motion-stops",
      "Cooling can reduce average particle motion, but particles in matter do not stop moving at ordinary temperatures.",
    );

  const higherTemperature =
    /\b(?:higher|increased?|warmer|hotter)\s+temperature\b/i.test(claim);
  const lowerTemperature =
    /\b(?:lower|decreased?|cooler|colder)\s+temperature\b/i.test(claim);
  const higherKinetic =
    /\b(?:higher|greater|increased?|faster)\s+(?:average\s+)?kinetic energy\b/i.test(
      claim,
    );
  const lowerKinetic =
    /\b(?:lower|less|decreased?|slower)\s+(?:average\s+)?kinetic energy\b/i.test(
      claim,
    );
  if (
    (higherTemperature && lowerKinetic) ||
    (lowerTemperature && higherKinetic)
  )
    addContradiction(
      "temperature-kinetic-energy-direction",
      "For the same substance and phase under comparable conditions, temperature tracks average particle kinetic energy; the stated direction is reversed.",
    );

  if (
    /\bconduction\b/i.test(claim) &&
    /\b(?:vacuum|without direct contact|without contact)\b/i.test(claim) &&
    !isNegated(claim)
  )
    addContradiction(
      "heat-transfer-mechanism",
      "Conduction transfers energy through interacting particles in contact; transfer across a vacuum is not conduction.",
    );
  if (
    /\bconvection\b/i.test(claim) &&
    /\b(?:solid|vacuum)\b/i.test(claim) &&
    !isNegated(claim)
  )
    addContradiction(
      "heat-transfer-mechanism",
      "Convection is heat transfer by bulk movement of a fluid, such as a liquid or gas; the claim assigns it to a solid or vacuum.",
    );
  if (
    /\bradiation\b/i.test(claim) &&
    /\b(?:requires?|needs?)\s+(?:a\s+)?(?:material\s+)?medium\b/i.test(claim) &&
    !isNegated(claim)
  )
    addContradiction(
      "heat-transfer-mechanism",
      "Radiation can transfer energy through a vacuum and does not require a material medium.",
    );

  const elementAtomicNumbers = {
    hydrogen: 1,
    helium: 2,
    lithium: 3,
    beryllium: 4,
    boron: 5,
    carbon: 6,
    nitrogen: 7,
    oxygen: 8,
    fluorine: 9,
    neon: 10,
    sodium: 11,
    magnesium: 12,
    aluminum: 13,
    silicon: 14,
    phosphorus: 15,
    sulfur: 16,
    chlorine: 17,
    argon: 18,
    potassium: 19,
    calcium: 20,
  };
  const elementSymbols = {
    hydrogen: "H",
    helium: "He",
    lithium: "Li",
    beryllium: "Be",
    boron: "B",
    carbon: "C",
    nitrogen: "N",
    oxygen: "O",
    fluorine: "F",
    neon: "Ne",
    sodium: "Na",
    magnesium: "Mg",
    aluminum: "Al",
    silicon: "Si",
    phosphorus: "P",
    sulfur: "S",
    chlorine: "Cl",
    argon: "Ar",
    potassium: "K",
    calcium: "Ca",
  };
  for (const [element, atomicNumber] of Object.entries(elementAtomicNumbers)) {
    const escaped = element.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const direct = claim.match(
      new RegExp(
        `\\b${escaped}\\b.{0,50}\\batomic number\\b.{0,24}\\b(\\d+)\\b`,
        "i",
      ),
    );
    const reverse = claim.match(
      new RegExp(
        `\\batomic number\\b.{0,24}\\b(\\d+)\\b.{0,50}\\b${escaped}\\b`,
        "i",
      ),
    );
    const stated = Number(direct?.[1] ?? reverse?.[1]);
    if ((direct || reverse) && stated !== atomicNumber)
      addContradiction(
        "atomic-number-mismatch",
        `${element[0].toUpperCase()}${element.slice(1)} has atomic number ${atomicNumber}, not ${stated}.`,
      );
    const symbolDirect = claim.match(
      new RegExp(
        `\\b${escaped}\\b.{0,35}\\bsymbol\\s+(?:is\\s+)?([A-Z][a-z]?)\\b`,
        "i",
      ),
    );
    const symbolReverse = claim.match(
      new RegExp(
        `\\bsymbol\\s+(?:for\\s+)?${escaped}\\s+(?:is\\s+)?([A-Z][a-z]?)\\b`,
        "i",
      ),
    );
    const symbol = symbolDirect?.[1] ?? symbolReverse?.[1];
    if (symbol && symbol !== elementSymbols[element])
      addContradiction(
        "element-symbol-mismatch",
        `${element[0].toUpperCase()}${element.slice(1)} is represented by the symbol ${elementSymbols[element]}, not ${symbol}.`,
      );
  }

  if (
    /\bclosed system\b/i.test(claim) &&
    /\bmatter\b/i.test(claim) &&
    /\b(?:is destroyed|disappears|is created|is not conserved|isn't conserved)\b/i.test(
      claim,
    )
  )
    addContradiction(
      "matter-conservation",
      "In a closed system during ordinary physical or chemical changes, matter is conserved; the claim says matter is created, destroyed, or not conserved.",
    );

  if (/\b(?:same|constant|fixed)\s+(?:net\s+)?force\b/i.test(claim)) {
    const massIncrease =
      /\b(?:increasing|greater|larger|more)\s+mass\b|\bmass\s+(?:increases?|is increasing|is greater|is larger)\b/i.test(
        claim,
      );
    const massDecrease =
      /\b(?:decreasing|smaller|less)\s+mass\b|\bmass\s+(?:decreases?|is decreasing|is smaller)\b(?!\s+acceleration)/i.test(
        claim,
      );
    const accelerationIncrease =
      /\b(?:increasing|greater|larger|more)\s+acceleration\b|\bacceleration\s+(?:increases?|is increasing|is greater|is larger)\b|\bincreas(?:e|es|ing)\s+acceleration\b/i.test(
        claim,
      );
    const accelerationDecrease =
      /\b(?:decreasing|smaller|less)\s+acceleration\b|\bacceleration\s+(?:decreases?|is decreasing|is smaller)\b|\bdecreas(?:e|es|ing)\s+acceleration\b/i.test(
        claim,
      );
    if (
      (massIncrease && accelerationIncrease) ||
      (massDecrease && accelerationDecrease)
    )
      addContradiction(
        "force-mass-acceleration",
        "With net force held constant, mass and acceleration change in opposite directions according to F = ma; the claim gives them the same direction.",
      );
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
    "fractionCalculation",
    "fractionReviewCalculations",
    "ratioCalculations",
    "ratioReviewCalculations",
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

  for (const [index, calculation] of (
    curriculum.ratioCalculations ?? []
  ).entries()) {
    const error = validateRatioCalculation(calculation);
    if (error)
      throw Error(`${lesson.id} ratio calculation ${index + 1}: ${error}`);
  }
  for (const [index, calculation] of (
    curriculum.ratioReviewCalculations ?? []
  ).entries()) {
    const error = validateRatioCalculation(calculation);
    if (error)
      throw Error(`${lesson.id} review calculation ${index + 1}: ${error}`);
    const answer = lesson.expectedAnswers?.[index + 3] ?? "";
    if (calculation.kind === "unit-rate") {
      const quotient =
        BigInt(calculation.resultNumerator) /
        BigInt(calculation.resultDenominator);
      const value = quotient.toString();
      const normalizedAnswer = answer.toLowerCase().replace(/s\b/g, "");
      if (
        !answer.includes(value) ||
        !normalizedAnswer.includes(
          calculation.amountUnit.toLowerCase().replace(/s\b/g, ""),
        ) ||
        !normalizedAnswer.includes(
          calculation.countUnit.toLowerCase().replace(/s\b/g, ""),
        )
      )
        throw Error(
          `${lesson.id} verbal application answer ${index + 4} does not match its checked unit rate`,
        );
    } else if (
      calculation.kind === "scaled-ratio" &&
      !answer.includes(String(calculation.resultSecond))
    ) {
      throw Error(
        `${lesson.id} verbal application answer ${index + 4} does not match its checked scaled ratio`,
      );
    }
  }

  for (const [index, calculation] of [
    ...(curriculum.fractionCalculation ? [curriculum.fractionCalculation] : []),
    ...(curriculum.fractionReviewCalculations ?? []),
  ].entries()) {
    const error = validateFractionCalculation(calculation);
    if (error)
      throw Error(`${lesson.id} fraction calculation ${index + 1}: ${error}`);
  }
  if (curriculum.fractionCalculation) {
    const { result, resultUnit } = curriculum.fractionCalculation;
    const answer = `${result.numerator}/${result.denominator}`;
    const whole = result.denominator === 1 ? String(result.numerator) : answer;
    const lessonText = JSON.stringify([
      lesson.importantInformation,
      lesson.expectedAnswers,
      lesson.scenes,
    ]);
    if (!lessonText.includes(whole) || !lessonText.includes(resultUnit))
      throw Error("The visual lesson must show the checked result and unit");
  }
  for (const [index, calculation] of (
    curriculum.fractionReviewCalculations ?? []
  ).entries()) {
    const result = calculation.result;
    const value =
      result.denominator === 1
        ? String(result.numerator)
        : `${result.numerator}/${result.denominator}`;
    if (
      !lesson.expectedAnswers?.[index + 3]?.includes(value) ||
      !lesson.expectedAnswers[index + 3].includes(calculation.resultUnit)
    )
      throw Error(
        `Verbal application answer ${index + 4} does not match its checked result`,
      );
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

function gcdBigInt(a, b) {
  a = a < 0n ? -a : a;
  b = b < 0n ? -b : b;
  while (b) [a, b] = [b, a % b];
  return a || 1n;
}

function reducedBigInt(numerator, denominator) {
  if (denominator <= 0n) throw Error("Fraction denominator must be positive");
  const divisor = gcdBigInt(numerator, denominator);
  return { numerator: numerator / divisor, denominator: denominator / divisor };
}

function fractionValue(value) {
  return {
    numerator: BigInt(value.numerator),
    denominator: BigInt(value.denominator),
  };
}

function sameRational(a, b) {
  return (
    BigInt(a.numerator) * BigInt(b.denominator) ===
    BigInt(b.numerator) * BigInt(a.denominator)
  );
}

function calculatedFraction(calculation) {
  const left = fractionValue(calculation.left);
  const right = fractionValue(calculation.right);
  const leftScaled = left.numerator * right.denominator;
  const rightScaled = right.numerator * left.denominator;
  let expected;
  if (calculation.operation === "subtract") {
    if (leftScaled < rightScaled) throw Error("Subtraction result is negative");
    expected = reducedBigInt(
      leftScaled - rightScaled,
      left.denominator * right.denominator,
    );
  } else if (calculation.operation === "multiply") {
    expected = reducedBigInt(
      left.numerator * right.numerator,
      left.denominator * right.denominator,
    );
  } else if (calculation.operation === "divide") {
    if (right.numerator === 0n) throw Error("Cannot divide by zero");
    expected = reducedBigInt(
      left.numerator * right.denominator,
      left.denominator * right.numerator,
    );
  } else {
    const difference = leftScaled - rightScaled;
    expected = reducedBigInt(
      difference < 0n ? -difference : difference,
      left.denominator * right.denominator,
    );
  }
  return { expected, left, right, leftScaled, rightScaled };
}

function validateFractionCalculation(calculation) {
  try {
    const { expected, left, right, leftScaled, rightScaled } =
      calculatedFraction(calculation);
    if (
      expected.numerator !== BigInt(calculation.result.numerator) ||
      expected.denominator !== BigInt(calculation.result.denominator)
    )
      return "Incorrect exact fraction result";

    if (calculation.commonDenominator !== undefined) {
      const denominator = BigInt(calculation.commonDenominator);
      if (
        denominator % left.denominator !== 0n ||
        denominator % right.denominator !== 0n ||
        calculation.convertedLeft.denominator !==
          calculation.commonDenominator ||
        calculation.convertedRight.denominator !==
          calculation.commonDenominator ||
        !sameRational(calculation.left, calculation.convertedLeft) ||
        !sameRational(calculation.right, calculation.convertedRight)
      )
        return "Incorrect common-denominator conversion";
      const relation =
        leftScaled === rightScaled
          ? "equal"
          : leftScaled > rightScaled
            ? "left-greater"
            : "right-greater";
      if (
        calculation.operation === "compare" &&
        calculation.comparison !== relation
      )
        return "Incorrect fraction comparison";
    }

    if (calculation.operation === "compare") {
      const relation =
        leftScaled === rightScaled
          ? "equal"
          : leftScaled > rightScaled
            ? "left-greater"
            : "right-greater";
      if (calculation.comparison !== relation)
        return "Incorrect fraction comparison";
      if (calculation.leftUnit !== calculation.rightUnit)
        return "Compared fractions must use matching units";
      if (calculation.resultUnit !== calculation.leftUnit)
        return "Comparison difference must retain the shared unit";
    } else if (calculation.operation === "subtract") {
      if (
        calculation.leftUnit !== calculation.rightUnit ||
        calculation.resultUnit !== calculation.leftUnit
      )
        return "Subtraction must preserve matching units";
    } else if (calculation.operation === "multiply") {
      const productUnit =
        calculation.leftUnit === "unitless"
          ? calculation.rightUnit
          : calculation.rightUnit === "unitless"
            ? calculation.leftUnit
            : `${calculation.leftUnit}·${calculation.rightUnit}`;
      if (calculation.resultUnit !== productUnit)
        return "Multiplication has inconsistent units";
    } else if (
      calculation.operation === "divide" &&
      calculation.rightUnit !==
        `${calculation.leftUnit} per ${calculation.resultUnit}`
    ) {
      return "Division has inconsistent units";
    }
    return null;
  } catch (error) {
    return error.message;
  }
}

function validateRatioCalculation(calculation) {
  try {
    const sameRatio = (a, b, c, d) =>
      BigInt(a) * BigInt(d) === BigInt(b) * BigInt(c);
    if (calculation.kind === "part-to-part") {
      if (
        !sameRatio(
          calculation.first,
          calculation.second,
          calculation.resultFirst,
          calculation.resultSecond,
        ) ||
        calculation.resultFirst !== calculation.first ||
        calculation.resultSecond !== calculation.second
      )
        return "Part-to-part ratio must preserve the supplied quantities";
    } else if (calculation.kind === "scaled-ratio") {
      if (
        !sameRatio(
          calculation.first,
          calculation.second,
          calculation.targetFirst,
          calculation.resultSecond,
        ) ||
        calculation.targetFirst % calculation.first !== 0 ||
        calculation.resultSecond !==
          calculation.second * (calculation.targetFirst / calculation.first)
      )
        return "Scaled ratio has an incorrect corresponding quantity";
    } else if (calculation.kind === "unit-rate") {
      if (
        BigInt(calculation.amount) * BigInt(calculation.resultDenominator) !==
        BigInt(calculation.count) * BigInt(calculation.resultNumerator)
      )
        return "Unit rate does not equal amount divided by count";
    } else if (calculation.kind === "compare-unit-rates") {
      if (
        calculation.firstTotalCents !==
          calculation.firstCount * calculation.firstUnitCents ||
        calculation.secondTotalCents !==
          calculation.secondCount * calculation.secondUnitCents
      )
        return "A unit price does not match its total and item count";
      const expectedLower =
        calculation.firstUnitCents === calculation.secondUnitCents
          ? "equal"
          : calculation.firstUnitCents < calculation.secondUnitCents
            ? "first"
            : "second";
      if (calculation.lower !== expectedLower)
        return "Incorrect lower unit price";
      if (
        calculation.differenceCents !==
        Math.abs(calculation.firstUnitCents - calculation.secondUnitCents)
      )
        return "Incorrect unit-price difference";
    }
    return null;
  } catch (error) {
    return error.message;
  }
}

module.exports = audit;
module.exports.normalizeText = normalizeText;
module.exports.parseMeasurements = parseMeasurements;
module.exports.deterministicChecks = deterministicChecks;
module.exports.traceClaim = traceClaim;
module.exports.lessonClaims = lessonClaims;
module.exports.summarizeFindings = summarizeFindings;
module.exports.validateFractionCalculation = validateFractionCalculation;
module.exports.validateRatioCalculation = validateRatioCalculation;
