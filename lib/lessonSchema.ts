import { z } from "zod";

// 1. Validate visual configuration
const visualSchema = z.object({
  scene: z.literal("car"),
  from: z.number().min(0).max(360),
  to: z.number().min(0).max(360),
});

// 2. Validate individual lesson steps
const stepSchema = z.object({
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