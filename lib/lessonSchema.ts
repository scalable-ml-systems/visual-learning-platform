import { z } from "zod";

// 1. Validate visual configuration
const carSchema = z.object({
  scene: z.literal("car"),
  from: z.number().min(0).max(360),
  to: z.number().min(0).max(360),
});

const objectSchema = z.object({
  label: z.string().trim().min(1),
  mass: z.number().positive(),
  netForce: z.number().nonnegative(),
});

const comparison = z.object({
  setup: z.string().trim().min(1),
  phase: z.enum(["predict", "reveal"]),
  duration: z.number().positive(),
  objects: z.tuple([objectSchema, objectSchema]),
});

const visualSchema = z.discriminatedUnion("scene", [
  carSchema,
  comparison.extend({ scene: z.literal("robots") }),
  comparison.extend({ scene: z.literal("carts") }),
]);

// 2. Validate individual lesson steps
const stepSchema = z.object({
  prompt: z.string().trim().min(1).optional(),
  instruction: z.string().trim().min(1),
  visual: visualSchema,
});

// 3. Validate learning levels
const levelSchema = z.object({
  id: z.enum(["discover", "understand", "apply"]),
  steps: z.array(stepSchema).min(1),
});

// 4. Validate the complete lesson
export const lessonSchema = z.object({
  standard: z.string().optional(),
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
export type VisualConfig = z.infer<typeof visualSchema>;
export type ComparisonConfig = z.infer<typeof comparison>;
