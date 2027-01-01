const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { isDeepStrictEqual } = require("node:util");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { JSDOM } = require("jsdom");
const swc = require("next/dist/build/swc");
const contentAudit = require("../../animations/curriculum.cjs");
const mathValidation = require("./mathematical-validation.cjs");
const { knowledgeFileSchema } = require("../curriculum/knowledge.cjs");
const {
  curriculumSchema,
  visualLessonSchema,
} = require("../../lib/visualLessonSchema.ts");

const ROOT = process.cwd();
const CONFIG_PATH = path.join(ROOT, "config/instructional-quality.yaml");
const REPORT_DIR = path.join(ROOT, "reports");
const JSON_REPORT = path.join(REPORT_DIR, "instructional-quality.json");
const MARKDOWN_REPORT = path.join(REPORT_DIR, "instructional-quality.md");
const STOP_WORDS = new Set(
  "a an and are as at be because by can do for from has have how if in into is it its of on or that the their them then there these they this to two was we were what when where which with one each per every uses using same such from".split(
    " ",
  ),
);
const NUMBER_WORDS = new Map(
  [
    "zero",
    "one",
    "two",
    "three",
    "four",
    "five",
    "six",
    "seven",
    "eight",
    "nine",
    "ten",
    "eleven",
    "twelve",
    "thirteen",
    "fourteen",
    "fifteen",
    "sixteen",
    "seventeen",
    "eighteen",
    "nineteen",
    "twenty",
  ].map((word, value) => [word, String(value)]),
);

function loadYaml(file) {
  const result = spawnSync(
    "python3",
    [
      "-c",
      "import json,sys,yaml; print(json.dumps(yaml.safe_load(open(sys.argv[1], encoding='utf-8'))))",
      file,
    ],
    { cwd: ROOT, encoding: "utf8" },
  );
  if (result.status !== 0)
    throw Error(result.stderr.trim() || `Could not parse YAML: ${file}`);
  return JSON.parse(result.stdout);
}

function normalize(value, recognizeNumbers = true) {
  let result = String(value ?? "")
    .normalize("NFKC")
    .toLocaleLowerCase("en-US")
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[‐‑‒–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.!?;:,]+$/g, "");
  if (recognizeNumbers)
    for (const [word, digit] of NUMBER_WORDS)
      result = result.replace(new RegExp(`\\b${word}\\b`, "g"), digit);
  return result
    .replace(/[^\p{L}\p{N}:%$./+*=-]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function visible(parts) {
  if (typeof parts === "string") return parts;
  if (Array.isArray(parts)) return parts.map(visible).join("");
  if (parts && typeof parts === "object")
    return Object.values(parts).map(visible).join("");
  return "";
}

function words(text) {
  return (
    String(text ?? "").match(/[\p{L}\p{N}]+(?:[’'/-][\p{L}\p{N}]+)*/gu) ?? []
  );
}

function sentenceSegments(text) {
  return String(text ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .split(/(?<=[.!?])\s+(?=[\p{Lu}\p{N}"“])/u)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

function tokenizeForSimilarity(value) {
  return new Set(
    words(normalize(value))
      .map((word) => word.toLowerCase())
      .filter((word) => word.length > 1 && !STOP_WORDS.has(word)),
  );
}

function jaccard(left, right) {
  const a = tokenizeForSimilarity(left);
  const b = tokenizeForSimilarity(right);
  if (!a.size || !b.size) return 0;
  const intersection = [...a].filter((word) => b.has(word)).length;
  return intersection / new Set([...a, ...b]).size;
}

function numericalFacts(text) {
  return (normalize(text).match(/\b\d+(?:\/\d+)?\b/g) ?? []).sort();
}

function validatesSpokenFractionEquivalence(lesson) {
  const text = (lesson.scenes ?? [])
    .flatMap((scene) => scene.lines ?? [])
    .join(" ")
    .toLowerCase();
  if (!/\b(?:equivalent|same amount|both represent)\b/.test(text)) return false;
  if (
    /\b(?:not equivalent|aren't equivalent|are not equivalent|do not represent the same|are not the same)\b/.test(
      text,
    )
  )
    return "contradiction";
  const denominatorValues = {
    half: 2,
    halves: 2,
    third: 3,
    thirds: 3,
    quarter: 4,
    quarters: 4,
    fourth: 4,
    fourths: 4,
    fifth: 5,
    fifths: 5,
    sixth: 6,
    sixths: 6,
    eighth: 8,
    eighths: 8,
    tenth: 10,
    tenths: 10,
  };
  const values = [];
  for (const match of text.matchAll(
    /\b(\d+|zero|one|two|three|four|five|six|seven|eight|nine|ten)\s+(halves?|thirds?|quarters?|fourths?|fifths?|sixths?|eighths?|tenths?)\b/g,
  )) {
    const numerator = NUMBER_WORDS.get(match[1]) ?? match[1];
    const denominator = denominatorValues[match[2]];
    if (Number(numerator) >= 0 && denominator)
      values.push([BigInt(numerator), BigInt(denominator)]);
  }
  if (values.length < 2) return false;
  return values.length > 1 &&
    values.every(
      ([numerator, denominator]) =>
        numerator * values[0][1] === values[0][0] * denominator,
    )
    ? true
    : "contradiction";
}

let Player;
function visualPlayer() {
  if (Player) return Player;
  const filename = path.join(ROOT, "components/VisualLessonPlayer.tsx");
  const source = fs.readFileSync(filename, "utf8");
  const transformed = swc.transformSync(source, {
    filename,
    jsc: {
      parser: { syntax: "typescript", tsx: true },
      target: "es2022",
      transform: { react: { runtime: "automatic" } },
    },
    module: { type: "commonjs" },
  }).code;
  const loaded = { exports: {} };
  new Function("require", "module", "exports", transformed)(
    require,
    loaded,
    loaded.exports,
  );
  Player = loaded.exports.default;
  return Player;
}

function renderLearnDom(lesson) {
  const html = renderToStaticMarkup(
    React.createElement(visualPlayer(), { lesson }),
  );
  const document = new JSDOM(html).window.document;
  const learn = document.querySelector('[aria-label="Learn"]');
  if (!learn) throw Error("VisualLessonPlayer rendered no Learn region");
  const nodes = [...learn.querySelectorAll("h1, h2, h3, p, dt, dd, li")];
  return {
    document,
    text: learn.textContent ?? "",
    nodes: nodes
      .map((node) => ({
        text: (node.textContent ?? "").replace(/\s+/g, " ").trim(),
        element: node.tagName.toLowerCase(),
        className: node.getAttribute("class") ?? "",
      }))
      .filter((node) => node.text),
  };
}

function makeFinding(
  lessonId,
  severity,
  ruleId,
  file,
  affectedText,
  reason,
  correction,
  deterministicCorrectionPossible = false,
) {
  return {
    lessonId,
    severity,
    ruleId,
    file,
    affectedText: String(affectedText ?? "").slice(0, 700),
    reason,
    suggestedCorrection: correction,
    deterministicCorrectionPossible,
  };
}

function lessonFiles(id) {
  return {
    lesson: path.join(ROOT, "lessons", `${id}-video.json`),
    input: path.join(ROOT, "curriculum", `${id}.json`),
  };
}

function readLesson(id) {
  const files = lessonFiles(id);
  if (!fs.existsSync(files.lesson)) throw Error(`Lesson not found: ${id}`);
  return {
    files,
    lesson: JSON.parse(fs.readFileSync(files.lesson, "utf8")),
    input: fs.existsSync(files.input)
      ? JSON.parse(fs.readFileSync(files.input, "utf8"))
      : null,
  };
}

function addStructureFindings(lesson, input, findings, sourceFile) {
  const id = lesson.id;
  const qualityConfig = loadYaml(CONFIG_PATH);
  const checks = qualityConfig.checks;
  if (
    checks.missingLearningObjectives &&
    !String(lesson.learningObjective ?? "").trim()
  )
    findings.push(
      makeFinding(
        id,
        "ERROR",
        "missing-learning-objective",
        sourceFile,
        "",
        "A measurable learning objective is required.",
        "Add one objective describing the observable skill or understanding.",
        false,
      ),
    );
  const objectiveSentences = sentenceSegments(lesson.learningObjective ?? "");
  if (objectiveSentences.length > 1)
    findings.push(
      makeFinding(
        id,
        "REVIEW",
        "multiple-primary-objectives",
        sourceFile,
        lesson.learningObjective,
        "The objective contains multiple sentences and may describe more than one primary outcome.",
        "Keep one measurable objective; move supporting outcomes into the storyboard.",
        false,
      ),
    );

  const math = lesson.subject === "Math";
  const science =
    lesson.subject === "Science" || lesson.subject === "Physical Science";
  if (math) {
    if (
      checks.missingRealWorldContext &&
      (!lesson.wordProblem || !visible(lesson.wordProblem.context).trim())
    )
      findings.push(
        makeFinding(
          id,
          "ERROR",
          "missing-real-world-context",
          sourceFile,
          "",
          "A mathematics lesson needs one meaningful real-world problem.",
          "Add one familiar context with quantities and a clear question.",
          false,
        ),
      );
    else {
      const contextText = visible(lesson.wordProblem.context);
      if (
        !String(lesson.wordProblem.question ?? "").trim() ||
        !lesson.wordProblem.question.trim().endsWith("?")
      )
        findings.push(
          makeFinding(
            id,
            "ERROR",
            "missing-problem-question",
            sourceFile,
            contextText,
            "The real-world context has no clear question.",
            "Add one concise question stating the quantity to find.",
            false,
          ),
        );
      if ((contextText.match(/\?/g) ?? []).length > 0)
        findings.push(
          makeFinding(
            id,
            "REVIEW",
            "multiple-primary-problems",
            sourceFile,
            contextText,
            "The context includes a question mark in addition to the separate problem question.",
            "Keep one primary question in wordProblem.question.",
            false,
          ),
        );
    }
    const known = [
      lesson.wordProblem?.context,
      lesson.importantInformation,
      ...(lesson.scenes ?? []).map((scene) => scene.lines ?? []),
    ]
      .flat(Infinity)
      .map(visible)
      .join(" ");
    if (
      !/\b(?:known|given|start(?:ing)? with|we have|information)\b/i.test(
        known,
      ) &&
      !/\b\d+(?:\/\d+)?\b|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|half|quarter)\b/i.test(
        known,
      )
    )
      findings.push(
        makeFinding(
          id,
          "ERROR",
          "missing-known-quantities",
          sourceFile,
          lesson.learningObjective,
          "Known quantities are not identified in the instructional text.",
          "Name the supplied quantities in the Learn content or narration.",
          false,
        ),
      );
    const spokenEquivalence = validatesSpokenFractionEquivalence(lesson);
    if (spokenEquivalence === "contradiction")
      findings.push(
        makeFinding(
          id,
          "ERROR",
          "incorrect-spoken-fraction-equivalence",
          sourceFile,
          (lesson.scenes ?? []).flatMap((scene) => scene.lines ?? []).join(" "),
          "The spoken fraction values contradict the stated equivalence relationship.",
          "Check each fraction with exact rational arithmetic and correct the statement.",
          true,
        ),
      );
    if (
      spokenEquivalence !== "contradiction" &&
      !(
        lesson.calculation ||
        lesson.fractionCalculation ||
        lesson.fractionReviewCalculations?.length ||
        lesson.ratioCalculations?.length ||
        lesson.ratioReviewCalculations?.length
      ) &&
      spokenEquivalence !== true
    )
      findings.push(
        makeFinding(
          id,
          "ERROR",
          "missing-mathematical-calculation",
          sourceFile,
          lesson.title,
          "No structured calculation or worked mathematical expression is available for validation.",
          "Add the worked calculation to the lesson's deterministic calculation data.",
          false,
        ),
      );
    const animationPath = lesson.animation?.source
      ? path.join(ROOT, "animations", lesson.animation.source)
      : null;
    const animationSource =
      animationPath && fs.existsSync(animationPath)
        ? fs.readFileSync(animationPath, "utf8")
        : "";
    const hasVisualReasoning =
      (lesson.scenes ?? []).some((scene) => scene.storyboard?.length) ||
      (animationSource.includes("VisualScene") &&
        animationSource.includes("self.at") &&
        animationSource.includes("self.cue"));
    if (!hasVisualReasoning)
      findings.push(
        makeFinding(
          id,
          "ERROR",
          "missing-visual-reasoning",
          sourceFile,
          lesson.title,
          "No visual storyboard is available to demonstrate the mathematical reasoning.",
          "Add a visual storyboard that models the quantities and calculation before showing the result.",
          false,
        ),
      );
    const explanationText = (lesson.scenes ?? [])
      .flatMap((scene) => scene.lines ?? [])
      .join(" ");
    if (
      !/\b(?:because|so|therefore|check|makes sense|means|for each|per)\b/i.test(
        explanationText,
      )
    )
      findings.push(
        makeFinding(
          id,
          "REVIEW",
          "missing-result-interpretation",
          sourceFile,
          explanationText,
          "The narration does not clearly explain or interpret why the result fits the context.",
          "Add a short reasonableness check in the story context and retain the units.",
          false,
        ),
      );
  }

  if (science) {
    const scenes = lesson.scenes ?? [];
    if (
      !scenes.length ||
      !scenes[0]?.lines?.length ||
      !scenes[0]?.storyboard?.length
    )
      findings.push(
        makeFinding(
          id,
          "ERROR",
          "missing-observable-phenomenon",
          sourceFile,
          lesson.title,
          "The lesson has no opening narrated visual phenomenon.",
          "Begin with an observable event or question that leads into the concept.",
          false,
        ),
      );
    const explanation = [
      lesson.concept?.meaning,
      lesson.concept?.explanation,
      ...scenes.flatMap((scene) => scene.lines ?? []),
    ].join(" ");
    if (
      !/\b(?:because|when|as|therefore|causes?|so|leads? to|results? in|allows?)\b/i.test(
        explanation,
      )
    )
      findings.push(
        makeFinding(
          id,
          "REVIEW",
          "missing-cause-and-effect",
          sourceFile,
          explanation,
          "Cause-and-effect reasoning was not detected in the scientific explanation.",
          "State what changes and why, including the relevant condition.",
          false,
        ),
      );
    if (!scenes.some((scene) => scene.storyboard?.length))
      findings.push(
        makeFinding(
          id,
          "ERROR",
          "missing-scientific-model",
          sourceFile,
          lesson.title,
          "No visual model is specified for the scientific explanation.",
          "Add a purposeful particle, physical, or diagram model to the storyboard.",
          false,
        ),
      );
  }

  if (
    checks.missingVocabularyDefinitions &&
    (!Array.isArray(lesson.vocabulary) || !lesson.vocabulary.length)
  )
    findings.push(
      makeFinding(
        id,
        "ERROR",
        "missing-vocabulary-definitions",
        sourceFile,
        "",
        "At least one academic term and definition is required.",
        "Add essential vocabulary with a non-empty grade-appropriate definition.",
        false,
      ),
    );
  else {
    for (const item of lesson.vocabulary) {
      if (!String(item.term ?? "").trim() || !String(item.meaning ?? "").trim())
        findings.push(
          makeFinding(
            id,
            "ERROR",
            "empty-vocabulary-definition",
            sourceFile,
            JSON.stringify(item),
            "Vocabulary terms and definitions cannot be empty.",
            "Provide a concise, accurate definition for the term.",
            false,
          ),
        );
    }
  }
  const vocabularyCount = new Set(
    (lesson.vocabulary ?? []).map((item) => normalize(item.term, false)),
  ).size;
  if (
    vocabularyCount > qualityConfig.readability.maximumDistinctVocabularyTerms
  )
    findings.push(
      makeFinding(
        id,
        "REVIEW",
        "excessive-vocabulary-terms",
        sourceFile,
        `${vocabularyCount} distinct terms`,
        `The lesson has ${vocabularyCount} distinct vocabulary terms; the configured maximum is ${qualityConfig.readability.maximumDistinctVocabularyTerms}.`,
        "Keep only essential vocabulary; preserve necessary academic terminology.",
        false,
      ),
    );
  const questionCount = lesson.reviewQuestions?.length ?? 0;
  const minQuestions = qualityConfig.structure.minimumComprehensionQuestions;
  const preferredQuestions =
    qualityConfig.structure.preferredComprehensionQuestions;
  if (checks.missingComprehensionQuestions && questionCount < minQuestions)
    findings.push(
      makeFinding(
        id,
        "ERROR",
        "missing-comprehension-questions",
        sourceFile,
        `${questionCount} questions`,
        `At least ${minQuestions} optional comprehension questions are required.`,
        "Add optional verbal questions with matching expected answers.",
        false,
      ),
    );
  else if (
    checks.missingComprehensionQuestions &&
    questionCount < preferredQuestions
  )
    findings.push(
      makeFinding(
        id,
        "REVIEW",
        "limited-comprehension-questions",
        sourceFile,
        `${questionCount} questions`,
        `The lesson has fewer than the preferred ${preferredQuestions} optional comprehension questions.`,
        "Consider adding prompts for known information, operation or mechanism, reasoning, and transfer when the lesson is revised.",
        false,
      ),
    );
  if (
    lesson.expectedAnswers &&
    lesson.expectedAnswers.length !== lesson.reviewQuestions?.length
  )
    findings.push(
      makeFinding(
        id,
        "ERROR",
        "unmatched-comprehension-answers",
        sourceFile,
        `${lesson.reviewQuestions?.length ?? 0} questions, ${lesson.expectedAnswers.length} answers`,
        "Each verbal comprehension question needs one expected answer.",
        "Add or remove answers so the counts match.",
        false,
      ),
    );

  if (input) {
    for (const [lessonKey, inputKey] of [
      ["id", "id"],
      ["subject", "subject"],
      ["gradeLevel", "gradeLevel"],
      ["curriculumStandard", "curriculumStandard"],
      ["learningObjective", "learningObjective"],
      ["title", "topic"],
      ["wordProblem", "wordProblem"],
      ["vocabulary", "vocabulary"],
      ["units", "units"],
      ["ratioCalculations", "ratioCalculations"],
      ["ratioReviewCalculations", "ratioReviewCalculations"],
      ["fractionCalculation", "fractionCalculation"],
      ["fractionReviewCalculations", "fractionReviewCalculations"],
    ]) {
      if (
        input[inputKey] !== undefined &&
        !isDeepStrictEqual(lesson[lessonKey], input[inputKey])
      )
        findings.push(
          makeFinding(
            id,
            "ERROR",
            "contradictory-structured-values",
            `${sourceFile} ↔ ${path.relative(ROOT, lessonFiles(id).input)}`,
            `${lessonKey}: lesson and curriculum values differ`,
            `The authoring input and generated lesson disagree on ${lessonKey}.`,
            "Use the same structured value in both files, then revalidate dependent outputs.",
            false,
          ),
        );
    }
  }
}

function getTextRecords(lesson) {
  const records = [];
  const add = (location, value, section) => {
    const text = visible(value).replace(/\s+/g, " ").trim();
    if (text) records.push({ location, section, text });
  };
  if (lesson.wordProblem) {
    add("wordProblem.context", lesson.wordProblem.context, "word-problem");
    add(
      "wordProblem.question",
      lesson.wordProblem.question,
      "word-problem-question",
    );
  }
  (lesson.importantInformation ?? []).forEach((paragraph, index) => {
    add(`importantInformation.${index}`, paragraph, "important-information");
  });
  add("concept.term", lesson.concept?.term, "concept");
  add("concept.meaning", lesson.concept?.meaning, "concept");
  add("concept.explanation", lesson.concept?.explanation, "concept");
  (lesson.vocabulary ?? []).forEach((item, index) => {
    add(`vocabulary.${index}.term`, item.term, "vocabulary");
    add(`vocabulary.${index}.meaning`, item.meaning, "vocabulary");
  });
  (lesson.scenes ?? []).forEach((scene, sceneIndex) => {
    (scene.lines ?? []).forEach((line, lineIndex) => {
      add(`scenes.${sceneIndex}.lines.${lineIndex}`, line, "narration");
    });
  });
  (lesson.reviewQuestions ?? []).forEach((question, index) => {
    add(`reviewQuestions.${index}`, question, "review-question");
  });
  (lesson.expectedAnswers ?? []).forEach((answer, index) => {
    add(`expectedAnswers.${index}`, answer, "review-answer");
  });
  return records;
}

function duplicateFindings(
  lesson,
  records,
  domNodes,
  findings,
  sourceFile,
  config,
) {
  const groups = new Map();
  for (const record of records) {
    const key = normalize(record.text, config.duplicates.recognizeNumberWords);
    if (!key || key.length < 8) continue;
    const group = groups.get(key) ?? [];
    group.push(record);
    groups.set(key, group);
  }
  const domGroups = new Map();
  for (const node of domNodes) {
    const key = normalize(node.text, config.duplicates.recognizeNumberWords);
    if (!key || key.length < 8) continue;
    const group = domGroups.get(key) ?? [];
    group.push(node);
    domGroups.set(key, group);
  }
  const emitted = new Set();
  for (const [key, group] of groups) {
    if (group.length < 2) continue;
    const locations = group.map((item) => item.location);
    const problemPair =
      locations.some((item) => item === "wordProblem.context") &&
      locations.some(
        (item) =>
          item.startsWith("importantInformation.") ||
          item === "wordProblem.question",
      );
    const visibleDuplicate = (domGroups.get(key)?.length ?? 0) > 1;
    const repeatedAcrossNarration = group.every(
      (item) => item.section === "narration",
    );
    const finalReinforcement =
      repeatedAcrossNarration &&
      group.some(
        (item) =>
          Number(item.location.split(".")[1]) ===
          (lesson.scenes?.length ?? 0) - 1,
      );
    const repeatedTermHeading =
      group.every((item) => ["concept", "vocabulary"].includes(item.section)) &&
      group.some((item) => item.location === "concept.term") &&
      group.some((item) => item.location.endsWith(".term"));
    const repeatedDefinition =
      group.some((item) => item.location === "concept.meaning") &&
      group.some(
        (item) =>
          item.location.startsWith("vocabulary.") &&
          item.location.endsWith(".meaning"),
      );
    const expectedAnswerEcho =
      locations.some((item) => item.startsWith("expectedAnswers.")) &&
      locations.some(
        (item) =>
          item.startsWith("vocabulary.") ||
          item.startsWith("scenes.") ||
          item === "wordProblem.context",
      );
    const crossModalEcho =
      group.some((item) => item.section === "narration") &&
      group.some(
        (item) =>
          item.section !== "narration" &&
          !["review-answer"].includes(item.section),
      );
    const repeatedPrompt =
      locations.some((item) => item === "wordProblem.question") &&
      locations.some((item) => item.startsWith("reviewQuestions."));
    if (problemPair && config.checks.repeatedWordProblems === false) continue;
    if (!problemPair && config.checks.duplicateSentences === false) continue;
    const ruleId = problemPair
      ? "repeated-problem-statement"
      : group.some((item) => item.section === "review-question")
        ? "repeated-question"
        : "duplicate-sentence";
    const identity = `${ruleId}:${key}`;
    if (emitted.has(identity)) continue;
    emitted.add(identity);
    if (repeatedTermHeading) {
      findings.push(
        makeFinding(
          lesson.id,
          "INFO",
          "intentional-term-reinforcement",
          sourceFile,
          group.map((item) => item.text).join(" ↔ "),
          "The concept heading repeats the term in its vocabulary definition list. This is a normal label-and-definition pattern.",
          "Keep the heading and definition so learners can connect the term to its meaning.",
          false,
        ),
      );
    } else if (repeatedDefinition) {
      findings.push(
        makeFinding(
          lesson.id,
          "INFO",
          "intentional-definition-reinforcement",
          sourceFile,
          group.map((item) => item.text).join(" ↔ "),
          "A vocabulary definition repeats the concept's concise meaning while naming a related or central academic term.",
          "Keep the definition when it helps connect related terminology to the concept.",
          false,
        ),
      );
    } else if (expectedAnswerEcho) {
      findings.push(
        makeFinding(
          lesson.id,
          "INFO",
          "intentional-answer-definition-match",
          sourceFile,
          group.map((item) => item.text).join(" ↔ "),
          "A verbal review answer repeats a lesson definition or narration so the reviewer can confirm the expected response.",
          "Keep the matching definition and answer when they check the same concept.",
          false,
        ),
      );
    } else if (crossModalEcho) {
      findings.push(
        makeFinding(
          lesson.id,
          "INFO",
          "intentional-cross-modal-reinforcement",
          sourceFile,
          group.map((item) => `${item.location}: ${item.text}`).join("\n"),
          "The same sentence appears in a visual lesson section and narration, aligning spoken explanation with on-screen text.",
          "Keep the wording aligned when it supports synchronized instruction.",
          false,
        ),
      );
    } else if (finalReinforcement) {
      findings.push(
        makeFinding(
          lesson.id,
          "INFO",
          "intentional-instructional-reinforcement",
          sourceFile,
          group.map((item) => item.text).join(" ↔ "),
          "The repeated wording appears in the final scene as a lesson summary.",
          "Keep the short final reinforcement if it helps learners connect the example to the concept.",
          false,
        ),
      );
    } else if (repeatedPrompt && !visibleDuplicate) {
      findings.push(
        makeFinding(
          lesson.id,
          "INFO",
          "intentional-review-prompt",
          sourceFile,
          group.map((item) => item.text).join(" ↔ "),
          "A review question repeats the problem's central question for verbal recall.",
          "Keep the prompt when it supports optional review.",
          false,
        ),
      );
    } else if (problemPair && !visibleDuplicate) {
      findings.push(
        makeFinding(
          lesson.id,
          "REVIEW",
          ruleId,
          sourceFile,
          group.map((item) => `${item.location}: ${item.text}`).join("\n"),
          "The source JSON repeats the problem statement, but the current Learn DOM suppresses the duplicate paragraph.",
          "Remove the redundant source paragraph when the lesson can be revised without invalidating reviewed assets.",
          false,
        ),
      );
    } else {
      findings.push(
        makeFinding(
          lesson.id,
          "ERROR",
          ruleId,
          visibleDuplicate
            ? "components/VisualLessonPlayer.tsx (rendered Learn DOM)"
            : sourceFile,
          group.map((item) => `${item.location}: ${item.text}`).join("\n"),
          visibleDuplicate
            ? "The rendered learner DOM contains the same normalized sentence or question more than once."
            : "The lesson source repeats the same normalized sentence or problem statement across instructional sections.",
          "Keep the statement once; preserve deliberate reinforcement by paraphrasing it at the final summary.",
          true,
        ),
      );
    }
  }

  if (
    config.checks.duplicateParagraphs === false &&
    config.checks.redundantInstructionalSections === false
  )
    return;
  const paragraphs = (lesson.importantInformation ?? [])
    .map((value, index) => ({ index, text: visible(value) }))
    .filter((item) => item.text.trim());
  for (let index = 0; index + 1 < paragraphs.length; index++) {
    const left = paragraphs[index];
    const right = paragraphs[index + 1];
    if (normalize(left.text) === normalize(right.text)) continue;
    const similarity = jaccard(left.text, right.text);
    if (
      config.checks.duplicateParagraphs !== false &&
      similarity >= config.duplicates.adjacentParagraphJaccardReviewThreshold
    )
      findings.push(
        makeFinding(
          lesson.id,
          "REVIEW",
          "similar-adjacent-paragraphs",
          sourceFile,
          `${left.text}\n${right.text}`,
          `Adjacent paragraphs share ${Math.round(similarity * 100)}% of non-common content words.`,
          "Combine the paragraphs or make the distinct instructional purpose clear.",
          false,
        ),
      );
  }
  if (lesson.wordProblem) {
    const problem = visible(lesson.wordProblem.context);
    for (const item of paragraphs) {
      const similarity = jaccard(problem, item.text);
      if (
        config.checks.redundantInstructionalSections !== false &&
        item.index === 0 &&
        similarity >=
          config.duplicates.knownInformationJaccardReviewThreshold &&
        normalize(problem) !== normalize(item.text)
      ) {
        findings.push(
          makeFinding(
            lesson.id,
            "REVIEW",
            "redundant-problem-summary",
            sourceFile,
            item.text,
            "The first important-information paragraph restates most of the word problem.",
            "Keep the quantities as a concise known-information summary, without repeating the full scenario.",
            false,
          ),
        );
      }
      if (
        config.checks.redundantInstructionalSections !== false &&
        item.index > 0 &&
        /^\s*(?:known information|what we know|given information)\s*:/i.test(
          item.text,
        ) &&
        (similarity >=
          config.duplicates.knownInformationJaccardReviewThreshold ||
          (numericalFacts(problem).length > 0 &&
            JSON.stringify(numericalFacts(problem)) ===
              JSON.stringify(numericalFacts(item.text))))
      )
        findings.push(
          makeFinding(
            lesson.id,
            "INFO",
            "intentional-known-information-summary",
            sourceFile,
            item.text,
            "The Learn panel restates the problem quantities in a clearly labeled known-information summary.",
            "Keep this concise summary when it helps learners identify the supplied quantities.",
            false,
          ),
        );
    }
  }
}

function isDefinedTerm(term, definedTerms, config) {
  const accepted = new Set([term]);
  for (const entry of config.terminologyAliases ?? []) {
    const aliases = [entry.canonical, ...(entry.accepted ?? [])].map((value) =>
      normalize(value, false),
    );
    if (aliases.includes(term))
      for (const alias of aliases) accepted.add(alias);
  }
  for (const defined of definedTerms) {
    const normalized = defined.replace(/-/g, " ");
    for (const candidate of accepted) {
      if (
        normalized === candidate ||
        normalized === `${candidate}s` ||
        normalized === `${candidate}es`
      )
        return true;
      const escaped = candidate.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (new RegExp(`(?:^|\\s)${escaped}(?:s|es)?(?:$|\\s)`).test(normalized))
        return true;
    }
  }
  return false;
}

function inspectLesson(id, options = {}) {
  const loaded = options.lesson
    ? {
        lesson: options.lesson,
        input: options.input ?? null,
        files: lessonFiles(id),
      }
    : readLesson(id);
  const { lesson, input, files } = loaded;
  const config = options.config ?? loadYaml(CONFIG_PATH);
  const findings = [];
  const sourceFile = options.sourceFile ?? path.relative(ROOT, files.lesson);
  const schemaIssues = [];
  try {
    visualLessonSchema.parse(lesson);
  } catch (error) {
    schemaIssues.push(
      `Lesson JSON: ${error.issues?.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ") ?? error.message}`,
    );
  }
  if (input) {
    try {
      curriculumSchema.parse(input);
    } catch (error) {
      schemaIssues.push(
        `Curriculum input: ${error.issues?.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ") ?? error.message}`,
      );
    }
  }
  if (schemaIssues.length) {
    findings.push(
      makeFinding(
        id,
        "ERROR",
        "schema-validation",
        `${sourceFile}${input ? ` ↔ ${path.relative(ROOT, files.input)}` : ""}`,
        schemaIssues.join("\n"),
        "Existing Zod validation rejected one or more structured lesson files.",
        "Correct the schema fields before rendering.",
        false,
      ),
    );
    return {
      lessonId: id,
      title: lesson.title ?? id,
      subject: lesson.subject ?? "unknown",
      curriculumStandard: lesson.curriculumStandard ?? "unknown",
      sourceFile,
      component: "components/VisualLessonPlayer.tsx",
      metrics: {
        essentialLeftPanelWords: 0,
        vocabularyTerms: 0,
        sentenceCount: 0,
        averageSentenceWords: 0,
        preferredSentenceCount: 0,
        preferredSentenceRange: `${config.readability.preferredSentenceWords.minimum}-${config.readability.preferredSentenceWords.maximum}`,
        sentencesOutsidePreferredRange: 0,
        sentencesOverMaximum: 0,
        longestSentenceWords: 0,
        paragraphCount: 0,
        longestParagraphWords: 0,
        hasRenderedLearnDom: false,
        hasNarration: false,
      },
      findings,
    };
  }
  addStructureFindings(lesson, input, findings, sourceFile);
  const animationPath = lesson.animation?.source
    ? path.join(ROOT, "animations", lesson.animation.source)
    : null;
  const animationSource =
    animationPath && fs.existsSync(animationPath)
      ? fs.readFileSync(animationPath, "utf8")
      : "";
  const math =
    lesson.subject === "Math"
      ? mathValidation.validateLessonMath(lesson, input, animationSource)
      : { checks: mathValidation.notApplicableChecks(), findings: [] };
  for (const item of math.findings)
    findings.push(
      makeFinding(
        id,
        item.severity,
        item.ruleId,
        item.file,
        item.affectedText,
        item.reason,
        item.suggestedCorrection,
        item.deterministicCorrectionPossible,
      ),
    );
  let sourceAudit = null;
  let knowledgeEntries = [];
  const knowledgePath = path.join(
    ROOT,
    "knowledge/science/matter-and-energy.json",
  );
  if (fs.existsSync(knowledgePath)) {
    try {
      knowledgeEntries = knowledgeFileSchema.parse(
        JSON.parse(fs.readFileSync(knowledgePath, "utf8")),
      ).entries;
    } catch (error) {
      findings.push(
        makeFinding(
          id,
          "ERROR",
          "knowledge-base-schema",
          "knowledge/science/matter-and-energy.json",
          "Knowledge base",
          `The existing knowledge base failed schema validation: ${error.message}`,
          "Repair the knowledge entry structure while preserving its review history.",
          false,
        ),
      );
    }
  }
  if (input && animationSource) {
    try {
      sourceAudit = contentAudit(lesson, input, animationSource);
      for (const item of sourceAudit.findings) {
        if (item.classification === "INFO") continue;
        const matchingKnowledge = knowledgeEntries.find(
          (entry) =>
            normalize(entry.canonicalStatement, false) ===
              normalize(item.claim, false) &&
            entry.lessonAssociations?.some(
              (association) =>
                association.lessonId === id &&
                association.claimPath === item.claimPath,
            ) &&
            entry.evidence?.referenceId === (item.referenceId ?? null) &&
            entry.evidence?.sourceSection === (item.sourceSection ?? null) &&
            entry.evidence?.supportingEvidence ===
              (item.supportingEvidence ?? null),
        );
        if (matchingKnowledge?.reviewStatus === "APPROVED") continue;
        findings.push(
          makeFinding(
            id,
            matchingKnowledge?.reviewStatus === "REJECTED"
              ? "ERROR"
              : item.classification,
            matchingKnowledge?.reviewStatus === "REJECTED"
              ? "knowledge-claim-rejected"
              : `source-${item.category}`,
            item.reference?.source ?? item.reference?.section ?? sourceFile,
            item.claim,
            item.reason,
            item.classification === "ERROR"
              ? "Correct the deterministic contradiction or numerical inconsistency."
              : "Verify this claim against the cited source and record an explicit reviewed paraphrase when appropriate.",
            item.classification === "ERROR",
          ),
        );
      }
    } catch (error) {
      findings.push(
        makeFinding(
          id,
          "REVIEW",
          "source-audit-unavailable",
          sourceFile,
          lesson.title,
          `Source traceability could not be fully evaluated: ${error.message}`,
          "Review lesson/input alignment and source mappings before approval.",
          false,
        ),
      );
    }
  }
  const knowledgeStats = {
    exactContextMatches: 0,
    approvedMatches: 0,
    pendingMatches: 0,
    staleMatches: 0,
    rejectedMatches: 0,
  };
  if (lesson.subject?.toLowerCase().includes("science")) {
    for (const claim of sourceAudit?.findings ?? []) {
      const exact = knowledgeEntries.find(
        (entry) =>
          normalize(entry.canonicalStatement, false) ===
            normalize(claim.claim, false) &&
          entry.lessonAssociations?.some(
            (association) =>
              association.lessonId === id &&
              association.claimPath === claim.claimPath,
          ) &&
          entry.evidence?.referenceId === (claim.referenceId ?? null) &&
          entry.evidence?.sourceSection === (claim.sourceSection ?? null) &&
          entry.evidence?.supportingEvidence ===
            (claim.supportingEvidence ?? null),
      );
      if (!exact) continue;
      knowledgeStats.exactContextMatches++;
      const key = `${exact.reviewStatus.toLowerCase()}Matches`;
      if (Object.hasOwn(knowledgeStats, key)) knowledgeStats[key]++;
    }
  }
  const dom = renderLearnDom(lesson);
  const records = getTextRecords(lesson);
  duplicateFindings(lesson, records, dom.nodes, findings, sourceFile, config);

  const learnerRecords = records.filter(
    (record) => !["review-question", "review-answer"].includes(record.section),
  );
  const sentences = learnerRecords.flatMap((record) =>
    sentenceSegments(record.text).map((text) => ({
      text,
      location: record.location,
    })),
  );
  const lengths = sentences.map((sentence) => words(sentence.text).length);
  const preferred = config.readability.preferredSentenceWords;
  const outsidePreferredRange = sentences.filter((sentence) => {
    const count = words(sentence.text).length;
    return count < preferred.minimum || count > preferred.maximum;
  }).length;
  for (const sentence of config.checks.excessiveSentenceLength === false
    ? []
    : sentences) {
    const count = words(sentence.text).length;
    if (count > config.readability.maximumSentenceWords)
      findings.push(
        makeFinding(
          id,
          "REVIEW",
          "long-sentence",
          sourceFile,
          `${sentence.location}: ${sentence.text}`,
          `This sentence has ${count} words; sentences over ${config.readability.maximumSentenceWords} words are flagged for review.`,
          "Split the explanation at a natural idea boundary while preserving academic terms and conditions.",
          false,
        ),
      );
    else if (count >= config.readability.complexSentenceReviewMinimumWords) {
      const connectors = config.readability.complexSentenceConnectors.filter(
        (term) => new RegExp(`\\b${term}\\b`, "i").test(sentence.text),
      ).length;
      if (connectors >= config.readability.complexSentenceConnectorMinimum)
        findings.push(
          makeFinding(
            id,
            "REVIEW",
            "complex-sentence",
            sourceFile,
            `${sentence.location}: ${sentence.text}`,
            `This ${count}-word sentence uses ${connectors} clause connectors and may be difficult to process in one pass.`,
            "Break it into short direct sentences where each carries one idea. Keep necessary terminology.",
            false,
          ),
        );
    }
  }
  if (outsidePreferredRange)
    findings.push(
      makeFinding(
        id,
        "INFO",
        "sentence-length-distribution",
        sourceFile,
        `${outsidePreferredRange} of ${sentences.length} sentences outside ${preferred.minimum}-${preferred.maximum} words`,
        "Sentence-length preferences are guidance for rhythm and processing, not a target that overrides terminology or accuracy.",
        "Review only where a change improves clarity without reducing rigor.",
        false,
      ),
    );

  const renderedParagraphs = dom.nodes
    .filter((node) => node.element === "p" || node.element === "dd")
    .map((node) => node.text);
  for (const [index, text] of (config.checks.excessiveParagraphLength === false
    ? []
    : renderedParagraphs
  ).entries()) {
    const count = words(text).length;
    if (count > config.readability.maximumParagraphWords)
      findings.push(
        makeFinding(
          id,
          "REVIEW",
          "long-paragraph",
          "components/VisualLessonPlayer.tsx (rendered Learn DOM)",
          `paragraph.${index}: ${text}`,
          `This paragraph has ${count} words; the configured maximum is ${config.readability.maximumParagraphWords}.`,
          "Break the text at a change in idea; keep related quantities together.",
          false,
        ),
      );
  }
  const essentialWords = words(dom.text).length;
  if (
    config.checks.excessiveLearnerFacingText !== false &&
    essentialWords > config.readability.preferredEssentialLeftPanelWords
  )
    findings.push(
      makeFinding(
        id,
        essentialWords > config.readability.maximumEssentialLeftPanelWords
          ? "REVIEW"
          : "INFO",
        "left-panel-text-length",
        "components/VisualLessonPlayer.tsx (rendered Learn DOM)",
        `${essentialWords} rendered Learn words`,
        `Essential left-panel text has ${essentialWords} words; the preferred limit is ${config.readability.preferredEssentialLeftPanelWords}${essentialWords > config.readability.maximumEssentialLeftPanelWords ? ` and the maximum is ${config.readability.maximumEssentialLeftPanelWords}` : ""}.`,
        "Retain essential quantities, definitions, and the problem; consider moving repeated explanations into narration.",
        false,
      ),
    );
  if (
    config.checks.excessiveLearnerFacingText !== false &&
    essentialWords > config.readability.maximumEssentialLeftPanelWords
  )
    findings.push(
      makeFinding(
        id,
        "REVIEW",
        "excessive-left-panel-text",
        "components/VisualLessonPlayer.tsx (rendered Learn DOM)",
        `${essentialWords} words`,
        `Rendered Learn text exceeds the configured maximum of ${config.readability.maximumEssentialLeftPanelWords} words.`,
        "Review repeated and non-essential text without removing academic terminology.",
        false,
      ),
    );

  const searchable = normalize(
    [
      dom.text,
      ...(lesson.scenes ?? []).flatMap((scene) => scene.lines ?? []),
    ].join(" "),
    false,
  );
  const definedTerms = new Set(
    (lesson.vocabulary ?? []).map((item) => normalize(item.term, false)),
  );
  const vocabularyCount = definedTerms.size;
  if (lesson.concept?.term)
    definedTerms.add(normalize(lesson.concept.term, false));
  for (const term of config.checks.unexplainedAcademicTerminology === false
    ? []
    : config.academicTerms) {
    const normalizedTerm = normalize(term, false);
    if (
      !searchable.includes(normalizedTerm) ||
      isDefinedTerm(normalizedTerm, definedTerms, config)
    )
      continue;
    findings.push(
      makeFinding(
        id,
        "REVIEW",
        "unexplained-academic-term",
        sourceFile,
        term,
        `The configured academic term “${term}” appears in learner-facing content but has no matching vocabulary definition or concept heading.`,
        "Add a concise definition or use the defined term consistently; do not remove necessary academic vocabulary.",
        false,
      ),
    );
  }

  const storyText = (lesson.scenes ?? [])
    .flatMap((scene) => scene.lines ?? [])
    .join(" ");
  const uniqueFindings = deduplicateFindings(findings);
  return {
    lessonId: id,
    title: lesson.title,
    subject: lesson.subject,
    curriculumStandard: lesson.curriculumStandard,
    sourceFile,
    component: "components/VisualLessonPlayer.tsx",
    validation: {
      mathematicalChecks: math.checks,
      sourceClaimsChecked: sourceAudit?.findings.length ?? 0,
      sourceExactMatches:
        sourceAudit?.findings.filter(
          (item) => item.category === "exact-source-match",
        ).length ?? 0,
      sourceClaimsForReview:
        sourceAudit?.findings.filter((item) => item.classification === "REVIEW")
          .length ?? 0,
      sourceContradictions:
        sourceAudit?.findings.filter((item) => item.classification === "ERROR")
          .length ?? 0,
      scientificSummary: sourceAudit?.summary ?? null,
      knowledgeBase: knowledgeStats,
    },
    metrics: {
      essentialLeftPanelWords: essentialWords,
      vocabularyTerms: vocabularyCount,
      sentenceCount: sentences.length,
      averageSentenceWords: lengths.length
        ? Math.round(
            (lengths.reduce((sum, count) => sum + count, 0) / lengths.length) *
              10,
          ) / 10
        : 0,
      preferredSentenceCount: lengths.filter(
        (count) => count >= preferred.minimum && count <= preferred.maximum,
      ).length,
      preferredSentenceRange: `${preferred.minimum}-${preferred.maximum}`,
      sentencesOutsidePreferredRange: outsidePreferredRange,
      sentencesOverMaximum: lengths.filter(
        (count) => count > config.readability.maximumSentenceWords,
      ).length,
      longestSentenceWords: lengths.length ? Math.max(...lengths) : 0,
      paragraphCount: renderedParagraphs.length,
      longestParagraphWords: Math.max(
        0,
        ...renderedParagraphs.map((paragraph) => words(paragraph).length),
      ),
      hasRenderedLearnDom: true,
      hasNarration: Boolean(storyText.trim()),
    },
    findings: uniqueFindings,
  };
}

function deduplicateFindings(findings) {
  const seen = new Map();
  for (const finding of findings) {
    const key = [
      finding.lessonId,
      finding.ruleId,
      normalize(finding.affectedText),
    ].join("\0");
    const prior = seen.get(key);
    if (
      !prior ||
      ["ERROR", "REVIEW", "INFO"].indexOf(finding.severity) <
        ["ERROR", "REVIEW", "INFO"].indexOf(prior.severity)
    )
      seen.set(key, finding);
  }
  return [...seen.values()];
}

function addCrossLessonTerminology(results, config) {
  const problemGroups = new Map();
  for (const result of results) {
    const { lesson } = readLesson(result.lessonId);
    if (!lesson.wordProblem) continue;
    const key = normalize(visible(lesson.wordProblem.context));
    if (!key) continue;
    const group = problemGroups.get(key) ?? [];
    group.push({ result, lesson });
    problemGroups.set(key, group);
  }
  for (const group of problemGroups.values()) {
    if (group.length < 2) continue;
    const affected = group
      .map(
        ({ result, lesson }) =>
          `${result.lessonId}: ${visible(lesson.wordProblem.context)}`,
      )
      .join("\n");
    for (const { result } of group)
      result.findings.push(
        makeFinding(
          result.lessonId,
          "REVIEW",
          "repeated-problem-across-lessons",
          result.sourceFile,
          affected,
          "The same real-world problem context occurs in multiple lessons. The reuse may be deliberate, but its instructional purpose needs review.",
          "Keep shared contexts when they support a clear sequence; otherwise vary the example while preserving the mathematical or scientific concept.",
          false,
        ),
      );
  }
  if (config.checks.inconsistentTerminology === false) return;
  const definitions = new Map();
  for (const result of results) {
    const { lesson } = readLesson(result.lessonId);
    for (const item of lesson.vocabulary ?? []) {
      const key = normalize(item.term, false).replace(/-/g, " ");
      const meaning = normalize(item.meaning, true);
      const entries = definitions.get(key) ?? [];
      entries.push({ result, item, meaning });
      definitions.set(key, entries);
    }
  }
  for (const entries of definitions.values()) {
    const distinctMeanings = new Set(entries.map((entry) => entry.meaning));
    const lessonIds = [
      ...new Set(entries.map((entry) => entry.result.lessonId)),
    ];
    if (lessonIds.length < 2 || distinctMeanings.size < 2) continue;
    const term = entries[0].item.term;
    const affected = entries
      .map((entry) => `${entry.result.lessonId}: ${entry.item.meaning}`)
      .join("\n");
    for (const id of lessonIds) {
      const result = results.find((item) => item.lessonId === id);
      result.findings.push(
        makeFinding(
          id,
          "REVIEW",
          "terminology-definition-varies",
          result.sourceFile,
          `${term}\n${affected}`,
          `The term “${term}” has different definitions across selected lessons. The differences may be appropriate by context, but need review.`,
          "Use a shared definition where meaning is the same; record the context if the term has a distinct meaning.",
          false,
        ),
      );
    }
  }
  for (const result of results)
    result.findings = deduplicateFindings(result.findings);
}

function lessonIdsForUnit(id) {
  const parsed = spawnSync(
    "python3",
    ["scripts/curriculum/parse_yaml.py", id],
    { cwd: ROOT, encoding: "utf8" },
  );
  if (parsed.status !== 0)
    throw Error(
      parsed.stderr.trim() || `Could not load curriculum unit: ${id}`,
    );
  const unit = JSON.parse(parsed.stdout);
  const available = allLessonIds().map((lessonId) => ({
    lessonId,
    title: JSON.parse(
      fs.readFileSync(
        path.join(ROOT, "lessons", `${lessonId}-video.json`),
        "utf8",
      ),
    ).title,
  }));
  return unit.lessons.map((entry) => {
    if (fs.existsSync(path.join(ROOT, "lessons", `${entry.id}-video.json`)))
      return entry.id;
    const normalizedTitle = normalize(entry.title, false);
    const match = available.find(
      (candidate) => normalize(candidate.title, false) === normalizedTitle,
    );
    if (!match)
      throw Error(
        `No lesson JSON matches curriculum entry ${entry.id} (${entry.title})`,
      );
    return match.lessonId;
  });
}

function allLessonIds() {
  return fs
    .readdirSync(path.join(ROOT, "lessons"))
    .filter((file) => file.endsWith("-video.json"))
    .map((file) => file.slice(0, -"-video.json".length))
    .sort();
}

function summarize(results, scope) {
  const findings = results.flatMap((result) => result.findings);
  const byRule = new Map();
  for (const item of findings)
    byRule.set(item.ruleId, (byRule.get(item.ruleId) ?? 0) + 1);
  const coverageBySubject = {};
  for (const result of results) {
    const key = /science/i.test(result.subject) ? "science" : "mathematics";
    if (!coverageBySubject[key])
      coverageBySubject[key] = {
        lessons: 0,
        checks: 0,
        notApplicable: 0,
        deterministicPassed: 0,
        deterministicFailed: 0,
        unchecked: 0,
        sourceClaims: 0,
        unsupportedOrUncertainClaims: 0,
      };
    const coverage = coverageBySubject[key];
    coverage.lessons++;
    for (const check of result.validation?.mathematicalChecks ?? []) {
      if (check.status === "NOT_APPLICABLE") {
        coverage.notApplicable++;
        continue;
      }
      coverage.checks++;
      if (check.status === "passed") coverage.deterministicPassed++;
      else if (check.status === "failed") coverage.deterministicFailed++;
      else coverage.unchecked++;
    }
    coverage.sourceClaims += result.validation?.sourceClaimsChecked ?? 0;
    coverage.sourceExactMatches =
      (coverage.sourceExactMatches ?? 0) +
      (result.validation?.sourceExactMatches ?? 0);
    coverage.sourceClaimsForReview =
      (coverage.sourceClaimsForReview ?? 0) +
      (result.validation?.sourceClaimsForReview ?? 0);
    coverage.sourceContradictions =
      (coverage.sourceContradictions ?? 0) +
      (result.validation?.sourceContradictions ?? 0);
    coverage.unsupportedOrUncertainClaims += result.findings.filter(
      (item) => item.ruleId.startsWith("source-") && item.severity === "REVIEW",
    ).length;
  }
  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    scope,
    summary: {
      lessonsInspected: results.length,
      passedLessons: results.filter(
        (result) =>
          !result.findings.some((finding) => finding.severity === "ERROR"),
      ).length,
      errors: findings.filter((finding) => finding.severity === "ERROR").length,
      reviewFindings: findings.filter(
        (finding) => finding.severity === "REVIEW",
      ).length,
      infoFindings: findings.filter((finding) => finding.severity === "INFO")
        .length,
      duplicateContentFindings: findings.filter((finding) =>
        /duplicate|repeated|redundant|similar-adjacent/.test(finding.ruleId),
      ).length,
      readability: {
        meanLeftPanelWords: results.length
          ? Math.round(
              (results.reduce(
                (sum, result) => sum + result.metrics.essentialLeftPanelWords,
                0,
              ) /
                results.length) *
                10,
            ) / 10
          : 0,
        sentencesOverConfiguredMaximum: results.reduce(
          (sum, result) => sum + result.metrics.sentencesOverMaximum,
          0,
        ),
        longestSentenceWords: Math.max(
          0,
          ...results.map((result) => result.metrics.longestSentenceWords),
        ),
      },
      mostFrequentDefects: [...byRule.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 8)
        .map(([ruleId, count]) => ({ ruleId, count })),
      mathematicalScientificQA: {
        confirmedMathematicalErrors: findings.filter(
          (item) =>
            item.severity === "ERROR" &&
            /fraction-calculation|ratio-calculation|equation|percent|visual-fraction/.test(
              item.ruleId,
            ),
        ).length,
        confirmedScientificContradictions: findings.filter(
          (item) =>
            item.severity === "ERROR" && item.ruleId.startsWith("source-"),
        ).length,
        inconsistentRepresentations: findings.filter((item) =>
          /cross-representation|measurement-unit-mismatch|measurement-value-mismatch/.test(
            item.ruleId,
          ),
        ).length,
        unsupportedOrUncertainClaims: findings.filter(
          (item) =>
            item.ruleId.startsWith("source-") && item.severity === "REVIEW",
        ).length,
        checksPerformed: Object.values(coverageBySubject).reduce(
          (sum, item) => sum + item.checks + item.sourceClaims,
          0,
        ),
        deterministicPassed: Object.values(coverageBySubject).reduce(
          (sum, item) => sum + item.deterministicPassed,
          0,
        ),
        deterministicFailed: Object.values(coverageBySubject).reduce(
          (sum, item) => sum + item.deterministicFailed,
          0,
        ),
        notApplicable: Object.values(coverageBySubject).reduce(
          (sum, item) => sum + item.notApplicable,
          0,
        ),
        unchecked: Object.values(coverageBySubject).reduce(
          (sum, item) => sum + item.unchecked,
          0,
        ),
        sourceExactMatches: Object.values(coverageBySubject).reduce(
          (sum, item) => sum + item.sourceExactMatches,
          0,
        ),
        sourceClaimsForReview: Object.values(coverageBySubject).reduce(
          (sum, item) => sum + item.sourceClaimsForReview,
          0,
        ),
        sourceContradictions: Object.values(coverageBySubject).reduce(
          (sum, item) => sum + item.sourceContradictions,
          0,
        ),
        coverageBySubject,
        knowledgeBase: {
          exactContextMatches: results.reduce(
            (sum, item) =>
              sum + (item.validation?.knowledgeBase.exactContextMatches ?? 0),
            0,
          ),
          approvedMatches: results.reduce(
            (sum, item) =>
              sum + (item.validation?.knowledgeBase.approvedMatches ?? 0),
            0,
          ),
          pendingMatches: results.reduce(
            (sum, item) =>
              sum + (item.validation?.knowledgeBase.pendingMatches ?? 0),
            0,
          ),
          staleMatches: results.reduce(
            (sum, item) =>
              sum + (item.validation?.knowledgeBase.staleMatches ?? 0),
            0,
          ),
          rejectedMatches: results.reduce(
            (sum, item) =>
              sum + (item.validation?.knowledgeBase.rejectedMatches ?? 0),
            0,
          ),
        },
      },
    },
    lessons: results,
  };
}

function markdownReport(report) {
  const { summary } = report;
  const lines = [
    "# Instructional Content QA",
    "",
    `Scope: **${report.scope}** · Generated: ${report.generatedAt}`,
    "",
    `Lessons inspected: ${summary.lessonsInspected} · Passed: ${summary.passedLessons} · Errors: ${summary.errors} · Review findings: ${summary.reviewFindings} · Info: ${summary.infoFindings}`,
    "",
    `Mean left-panel length: ${summary.readability.meanLeftPanelWords} words · Sentences over maximum: ${summary.readability.sentencesOverConfiguredMaximum} · Longest sentence: ${summary.readability.longestSentenceWords} words`,
    "",
    "## Mathematical and scientific checks",
    "",
    `Deterministic checks performed: ${summary.mathematicalScientificQA.checksPerformed} · Passed: ${summary.mathematicalScientificQA.deterministicPassed} · Failed: ${summary.mathematicalScientificQA.deterministicFailed} · Unchecked: ${summary.mathematicalScientificQA.unchecked}`,
    `Source evidence: ${summary.mathematicalScientificQA.sourceExactMatches} exact source matches · ${summary.mathematicalScientificQA.sourceClaimsForReview} claims requiring review · ${summary.mathematicalScientificQA.sourceContradictions} deterministic contradictions. Exact source wording is not human approval.`,
    `Knowledge base: ${summary.mathematicalScientificQA.knowledgeBase.exactContextMatches} exact context matches · ${summary.mathematicalScientificQA.knowledgeBase.approvedMatches} approved · ${summary.mathematicalScientificQA.knowledgeBase.pendingMatches} pending · ${summary.mathematicalScientificQA.knowledgeBase.staleMatches} stale · ${summary.mathematicalScientificQA.knowledgeBase.rejectedMatches} rejected.`,
    "",
    "## Most frequent defects",
    "",
    ...(summary.mostFrequentDefects.length
      ? summary.mostFrequentDefects.map(
          (item) => `- ${item.ruleId}: ${item.count}`,
        )
      : ["- None found."]),
    "",
    "## Lesson findings",
    "",
  ];
  for (const lesson of report.lessons) {
    const errors = lesson.findings.filter(
      (item) => item.severity === "ERROR",
    ).length;
    const reviews = lesson.findings.filter(
      (item) => item.severity === "REVIEW",
    ).length;
    lines.push(
      `### ${lesson.title} (${lesson.lessonId})`,
      "",
      `**${lesson.subject}** · ${lesson.curriculumStandard} · ${lesson.metrics.essentialLeftPanelWords} Learn words · ${lesson.metrics.sentenceCount} sentences · ${errors} errors · ${reviews} reviews`,
      "",
    );
    if (!lesson.findings.length) lines.push("No findings.", "");
    for (const item of lesson.findings) {
      lines.push(
        `- **${item.severity} · ${item.ruleId}** — ${item.reason}`,
        `  - File/component: \`${item.file}\``,
        `  - Affected: ${item.affectedText.replace(/\n/g, " / ")}`,
        `  - Suggestion: ${item.suggestedCorrection}`,
        `  - Deterministic correction: ${item.deterministicCorrectionPossible ? "possible" : "not safe"}`,
      );
    }
    if (lesson.findings.length) lines.push("");
  }
  lines.push(
    "## Classification",
    "",
    "ERROR findings identify deterministic omissions, contradictions, or confirmed visible duplication. REVIEW findings require a person to judge clarity, redundancy, or terminology. INFO entries report readability and intentional reinforcement. Readability thresholds do not authorize reducing curriculum rigor.",
    "",
  );
  return lines.join("\n");
}

function writeReports(report) {
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  fs.writeFileSync(JSON_REPORT, `${JSON.stringify(report, null, 2)}\n`);
  fs.writeFileSync(MARKDOWN_REPORT, markdownReport(report));
}

function run(scope, ids) {
  const unique = [...new Set(ids)];
  const results = unique.map((id) => inspectLesson(id));
  addCrossLessonTerminology(results, loadYaml(CONFIG_PATH));
  const report = summarize(results, scope);
  writeReports(report);
  console.log(`Instructional QA: ${scope}`);
  console.log(
    `Lessons ${report.summary.lessonsInspected} · passed ${report.summary.passedLessons} · errors ${report.summary.errors} · review ${report.summary.reviewFindings} · info ${report.summary.infoFindings}`,
  );
  console.log(`JSON ${path.relative(ROOT, JSON_REPORT)}`);
  console.log(`Markdown ${path.relative(ROOT, MARKDOWN_REPORT)}`);
  for (const lesson of report.lessons) {
    const summary = { ERROR: 0, REVIEW: 0, INFO: 0 };
    for (const item of lesson.findings) summary[item.severity]++;
    console.log(
      `${lesson.lessonId}\tERROR ${summary.ERROR}\tREVIEW ${summary.REVIEW}\tINFO ${summary.INFO}\tLearn ${lesson.metrics.essentialLeftPanelWords} words`,
    );
  }
  return report;
}

function inspectLessonId(id) {
  return inspectLesson(id);
}

function cli(args = process.argv.slice(2)) {
  const [mode, id] = args;
  if (mode === "lesson" && id) return run(`lesson:${id}`, [id]);
  if (mode === "unit" && id) return run(`unit:${id}`, lessonIdsForUnit(id));
  if (mode === "all" && !id) return run("all", allLessonIds());
  throw Error(
    "Usage: instructional-quality.cjs lesson <lesson-id> | unit <unit-id> | all",
  );
}

module.exports = {
  allLessonIds,
  addCrossLessonTerminology,
  addStructureFindings,
  inspectLesson,
  inspectLessonId,
  duplicateFindings,
  getTextRecords,
  isDefinedTerm,
  jaccard,
  loadYaml,
  normalize,
  numericalFacts,
  validatesSpokenFractionEquivalence,
  sentenceSegments,
  visible,
  words,
  renderLearnDom,
  run,
  summarize,
};

if (require.main === module) {
  try {
    const report = cli();
    if (report.summary.errors) process.exitCode = 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
