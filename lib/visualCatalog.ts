import { z } from "zod";
import data from "../lessons/visual-catalog.json";
import { curriculumSchema, visualLessonSchema } from "./visualLessonSchema";

const record = z.object({
  lesson: visualLessonSchema,
  report: z.object({
    curriculum: curriculumSchema,
    issues: z.array(z.string()),
    wordCount: z.number(),
    longest: z.number(),
  }),
  timing: z.array(z.array(z.tuple([z.number(), z.number()]))),
  revision: z.string().regex(/^[a-f0-9]{64}$/),
  status: z.enum(["draft", "approved"]),
  reviewer: z.string().trim().min(1).nullable(),
});
export const catalog = z.array(record).parse(data);
export const approved = catalog.filter(
  (entry) => entry.status === "approved" && entry.reviewer,
);
