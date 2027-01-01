import { z } from "zod";

const text = z.string().trim().min(1);
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const paragraph = z
  .array(z.union([z.string().min(1), z.strictObject({ strong: text })]))
  .min(1);
const definition = z.strictObject({ term: text, meaning: text });

const fraction = z.strictObject({
  numerator: z.int().nonnegative(),
  denominator: z.int().positive(),
});
const operands = z.strictObject({
  left: fraction,
  right: fraction,
  unit: text,
});
const fractionCalculation = z
  .strictObject({
    operation: z.enum(["subtract", "multiply", "divide", "compare"]),
    left: fraction,
    right: fraction,
    result: fraction,
    leftUnit: text,
    rightUnit: text,
    resultUnit: text,
    commonDenominator: z.int().positive().optional(),
    convertedLeft: fraction.optional(),
    convertedRight: fraction.optional(),
    comparison: z.enum(["left-greater", "right-greater", "equal"]).optional(),
  })
  .superRefine((calculation, ctx) => {
    if (
      calculation.commonDenominator !== undefined &&
      (!calculation.convertedLeft || !calculation.convertedRight)
    )
      ctx.addIssue({
        code: "custom",
        path: ["commonDenominator"],
        message: "A common denominator needs both converted fractions.",
      });
    if (
      calculation.operation === "compare" &&
      calculation.comparison === undefined
    )
      ctx.addIssue({
        code: "custom",
        path: ["comparison"],
        message: "A comparison calculation needs its ordering result.",
      });
  });
const ratioCalculation = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("part-to-part"),
    first: z.int().positive(),
    second: z.int().positive(),
    resultFirst: z.int().positive(),
    resultSecond: z.int().positive(),
  }),
  z.strictObject({
    kind: z.literal("scaled-ratio"),
    first: z.int().positive(),
    second: z.int().positive(),
    targetFirst: z.int().positive(),
    resultSecond: z.int().positive(),
  }),
  z.strictObject({
    kind: z.literal("unit-rate"),
    amount: z.int().positive(),
    count: z.int().positive(),
    resultNumerator: z.int().positive(),
    resultDenominator: z.int().positive(),
    amountUnit: text,
    countUnit: text,
  }),
  z.strictObject({
    kind: z.literal("compare-unit-rates"),
    firstTotalCents: z.int().positive(),
    firstCount: z.int().positive(),
    firstUnitCents: z.int().positive(),
    secondTotalCents: z.int().positive(),
    secondCount: z.int().positive(),
    secondUnitCents: z.int().positive(),
    lower: z.enum(["first", "second", "equal"]),
    differenceCents: z.int().nonnegative(),
    itemUnit: text,
  }),
]);
const visualGeometry = z
  .array(
    z.discriminatedUnion("kind", [
      z.strictObject({
        kind: z.literal("equal-unit-size"),
        id: slug,
        unit: text,
        dimensions: z.array(z.number().positive()).min(2),
        sourceEvidence: text,
      }),
      z.strictObject({
        kind: z.literal("fraction-model"),
        id: slug,
        partitionCount: z.int().positive(),
        equalUnitCount: z.int().positive(),
        shadedCount: z.int().nonnegative(),
        expectedFraction: text,
        sourceEvidence: text,
      }),
      z.strictObject({
        kind: z.literal("ratio-scale"),
        id: slug,
        before: z.tuple([z.number().positive(), z.number().positive()]),
        after: z.tuple([z.number().positive(), z.number().positive()]),
        scaleFactor: z.number().positive(),
        sourceEvidence: text,
      }),
      z.strictObject({
        kind: z.literal("container-fill"),
        id: slug,
        amount: text,
        capacity: text,
        fillFraction: text,
        unit: text,
        sourceEvidence: text,
      }),
      z.strictObject({
        kind: z.literal("graph"),
        id: slug,
        xUnitsPerGrid: z.number().positive(),
        yUnitsPerGrid: z.number().positive(),
        points: z.array(
          z.strictObject({
            x: z.number(),
            y: z.number(),
            gridX: z.number(),
            gridY: z.number(),
          }),
        ),
        sourceEvidence: text,
      }),
      z.strictObject({
        kind: z.literal("particle-model"),
        id: slug,
        particles: z
          .array(
            z.strictObject({
              state: text,
              identity: text,
              count: z.int().positive(),
              size: z.number().positive(),
            }),
          )
          .min(2),
        illustrativeModelNote: text,
        sourceEvidence: text,
      }),
      z.strictObject({
        kind: z.literal("energy-arrow"),
        id: slug,
        expectedDirection: z.enum([
          "warm-to-cool",
          "cool-to-warm",
          "into-system",
          "out-of-system",
        ]),
        observedDirection: z.enum([
          "warm-to-cool",
          "cool-to-warm",
          "into-system",
          "out-of-system",
        ]),
        sourceEvidence: text,
      }),
      z.strictObject({
        kind: z.literal("atomic-identity"),
        id: slug,
        element: text,
        symbol: text,
        atomicNumber: z.int().positive(),
        sourceEvidence: text,
      }),
      z.strictObject({
        kind: z.literal("force-vector"),
        id: slug,
        expectedAngleDegrees: z.number(),
        observedAngleDegrees: z.number(),
        expectedMagnitude: z.number().nonnegative(),
        observedMagnitude: z.number().nonnegative(),
        sourceEvidence: text,
      }),
    ]),
  )
  .optional();
const wordProblem = z.strictObject({ context: paragraph, question: text });
export const curriculumSchema = z
  .strictObject({
    id: slug,
    subject: z.enum(["Math", "Science", "Physical Science"]),
    gradeLevel: z.int().min(1).max(12),
    curriculumStandard: text,
    topic: text,
    learningObjective: text,
    wordProblem: wordProblem.optional(),
    vocabulary: z.array(definition).min(1),
    units: z.array(text),
    fractionAddition: operands.optional(),
    fractionCalculation: fractionCalculation.optional(),
    fractionReviewCalculations: z.array(fractionCalculation).optional(),
    ratioCalculations: z.array(ratioCalculation).optional(),
    ratioReviewCalculations: z.array(ratioCalculation).optional(),
    references: z
      .array(
        z
          .strictObject({
            id: slug,
            source: text,
            text,
            section: text.optional(),
            approved: z.boolean().optional(),
            reviewedParaphrases: z
              .array(
                z.strictObject({
                  text,
                  reviewer: text,
                  reviewedAt: text,
                  rationale: text,
                }),
              )
              .optional(),
          })
          .superRefine((reference, ctx) => {
            for (const [index, paraphrase] of (
              reference.reviewedParaphrases ?? []
            ).entries()) {
              if (Number.isNaN(Date.parse(paraphrase.reviewedAt)))
                ctx.addIssue({
                  code: "custom",
                  path: ["reviewedParaphrases", index, "reviewedAt"],
                  message: "Use a valid review timestamp.",
                });
            }
          }),
      )
      .min(1),
    claimEvidence: z
      .array(
        z.strictObject({
          claimPath: text,
          reference: slug,
        }),
      )
      .optional(),
  })
  .superRefine((input, ctx) => {
    const references = new Set(
      input.references.map((reference) => reference.id),
    );
    const claimPaths = new Set<string>();
    for (const [index, evidence] of (input.claimEvidence ?? []).entries()) {
      if (!references.has(evidence.reference))
        ctx.addIssue({
          code: "custom",
          path: ["claimEvidence", index, "reference"],
          message: `Unknown reference ${evidence.reference}.`,
        });
      if (claimPaths.has(evidence.claimPath))
        ctx.addIssue({
          code: "custom",
          path: ["claimEvidence", index, "claimPath"],
          message: `Duplicate claim path ${evidence.claimPath}.`,
        });
      claimPaths.add(evidence.claimPath);
    }
  });

export const visualLessonSchema = z
  .strictObject({
    schemaVersion: z.literal(1),
    id: slug,
    title: text,
    subject: z.enum(["Math", "Science", "Physical Science"]),
    gradeLevel: z.number().int().min(1).max(12),
    curriculumStandard: text,
    learningObjective: text,
    concept: definition.extend({ explanation: text }),
    wordProblem: wordProblem.optional(),
    units: z.array(text).optional(),
    vocabularyHeading: text.optional(),
    expectedAnswers: z.array(text).min(3).max(4).optional(),
    calculation: operands
      .extend({
        convertedLeft: fraction,
        convertedRight: fraction,
        sum: fraction,
      })
      .optional(),
    fractionCalculation: fractionCalculation.optional(),
    fractionReviewCalculations: z.array(fractionCalculation).optional(),
    ratioCalculations: z.array(ratioCalculation).optional(),
    ratioReviewCalculations: z.array(ratioCalculation).optional(),
    visualGeometry,
    importantInformation: z.array(paragraph).min(1),
    vocabulary: z.array(definition).min(1),
    reviewQuestions: z.array(text).min(1).optional(),
    narration: z.strictObject({
      voice: z.string().regex(/^a[fm]_[a-z0-9]+$/),
      speed: z.number().min(0.5).max(2),
    }),
    scenes: z
      .array(
        z.strictObject({
          title: text,
          durationSeconds: z.int().positive().optional(),
          pauseTypes: z
            .array(z.enum(["sentence", "concept", "definition", "question"]))
            .optional(),
          storyboard: z
            .array(
              z.strictObject({
                action: z.string().regex(/^[a-z][a-z0-9_]*$/),
                visual: text,
                reference: slug,
              }),
            )
            .min(1)
            .optional(),
          pronunciation: z.record(text, text).optional(),
          lines: z.array(text.regex(/^[^\r\n]+$/)).min(1),
        }),
      )
      .min(1),
    animation: z.strictObject({
      source: z.string().regex(/^[a-z][a-z0-9_]*\.py$/),
      scene: z.string().regex(/^[A-Z][a-zA-Z0-9_]*$/),
      labels: z.array(text).optional(),
    }),
    video: z.string().regex(/^\/videos\/[a-z0-9-]+\.mp4$/),
    captions: z.string().regex(/^\/videos\/[a-z0-9-]+\.vtt$/),
    poster: z.string().regex(/^\/videos\/[a-z0-9-]+\.jpg$/),
    durationSeconds: z.number().positive(),
  })
  .superRefine((lesson, ctx) => {
    if (
      lesson.scenes.some((s) => s.durationSeconds !== undefined) &&
      (lesson.scenes.some((s) => !s.durationSeconds) ||
        lesson.scenes.reduce((n, s) => n + (s.durationSeconds ?? 0), 0) !==
          lesson.durationSeconds)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["scenes"],
        message: "Timed scenes must cover the lesson exactly.",
      });
    }
    if (
      lesson.expectedAnswers &&
      lesson.expectedAnswers.length !== lesson.reviewQuestions?.length
    )
      ctx.addIssue({
        code: "custom",
        path: ["expectedAnswers"],
        message: "Match each question to one answer.",
      });
    for (const [index, scene] of lesson.scenes.entries()) {
      if (scene.pauseTypes && scene.pauseTypes.length !== scene.lines.length)
        ctx.addIssue({
          code: "custom",
          path: ["scenes", index, "pauseTypes"],
          message: "Add one pause type for each narration line.",
        });
    }
    for (const key of ["video", "captions", "poster"] as const) {
      if (!lesson[key].startsWith(`/videos/${lesson.id}.`))
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: "Asset name must match the lesson ID.",
        });
    }
  });
export type VisualLesson = z.infer<typeof visualLessonSchema>;
