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
