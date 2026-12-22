import { z } from "zod";

// 1. Validate visual configuration
const carSchema = z.object({
  scene: z.literal("car"),
  from: z.number().min(0).max(360),
  to: z.number().min(0).max(360),
});

const objectSchema = z.object({
  label: z.string().trim().min(1),
  load: z.number().nonnegative().optional(),
  mass: z.number().positive(),
  netForce: z.number().nonnegative(),
});

const comparison = z.object({
  setup: z.string().trim().min(1),
  phase: z.enum(["predict", "reveal"]),
  duration: z.number().positive(),
  objects: z.tuple([objectSchema, objectSchema]),
});

const forceCase = z.object({
  title: z.string().trim().min(1),
  effect: z.string().trim().min(1),
  left: z.number().positive(),
  right: z.number().positive(),
});

const loadedRobot = z.object({
  label: z.string().trim().min(1),
  load: z.number().nonnegative(),
});

const copy = z.string().trim().min(1);
const assessment = z.object({
  scene: z.literal("assessment"),
  setup: copy,
  evidencePrompt: copy,
  retry: copy,
  explanation: copy,
});
function evidencePair(first: string, second: string) {
  const option = z.object({ kind: z.enum([first, second]), text: copy });
  return z.tuple([option, option]).refine(([a, b]) => a.kind !== b.kind);
}
const activity = z.discriminatedUnion("model", [
  assessment.extend({
    model: z.literal("speed"),
    vehicle: z.enum(["robot", "cart"]),
    duration: comparison.shape.duration,
    objects: comparison.shape.objects.refine(
      ([a, b]) =>
        (a.mass === b.mass && a.netForce !== b.netForce) ||
        (a.mass !== b.mass && a.netForce === b.netForce && a.netForce > 0),
    ),
    evidence: evidencePair("mass", "netForce"),
  }),
  assessment.extend({
    model: z.literal("motion"),
    left: forceCase.shape.left,
    right: forceCase.shape.right,
    moving: copy,
    still: copy,
    evidence: evidencePair("sum", "difference"),
  }),
]);
export type Activity = z.infer<typeof activity>;

const visualSchema = z.discriminatedUnion("scene", [
  carSchema,
  z.object({
    scene: z.literal("opposingForces"),
    cases: z.tuple([forceCase, forceCase]),
  }),
  z.object({
    scene: z.literal("loads"),
    setup: z.string().trim().min(1),
    robotMass: z.number().positive(),
    objects: z.tuple([loadedRobot, loadedRobot]),
  }),
  comparison.extend({ scene: z.literal("robots") }),
  comparison.extend({ scene: z.literal("carts") }),
]);

// 2. Validate individual lesson steps
const stepSchema = z.object({
  prompt: z.string().trim().min(1).optional(),
  instruction: z.string().trim().min(1),
  visual: z.union([visualSchema, activity]),
});

// 3. Validate learning levels
const levelSchema = z.object({
  id: z.enum(["discover", "understand", "apply"]),
  steps: z.array(stepSchema).min(1),
});

// 4. Validate the complete lesson
export const lessonSchema = z.object({
  standard: z
    .object({
      code: z.string().trim().min(1),
      jurisdiction: z.string().trim().min(1),
      framework: z.string().trim().min(1),
      topic: z.string().trim().min(1),
    })
    .optional(),
  schemaVersion: z.literal(1),
  id: z.string().trim().min(1),
  subject: z.enum(["Science", "Math"]),
  grade: z.number().int().min(1).max(12),
  title: z.string().trim().min(1),
  levels: z.array(levelSchema).length(3),
});

// 5. Generate TypeScript types from the schema
export type Lesson = z.infer<typeof lessonSchema>;
export type LessonStep = z.infer<typeof stepSchema>;
export type VisualConfig = LessonStep["visual"];
export type ComparisonConfig = z.infer<typeof comparison>;
