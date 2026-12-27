import { z } from "zod";
import { loadLesson } from "../loadLesson";
import { relationship, scientificFacts } from "./scientificFacts";

const inputSchema = z.strictObject({
  lessonId: z.literal("forces"),
  variable: z.enum(["netForce", "mass"]),
  value: z.number().int(),
  previousValue: z.number().int().optional(),
});

export function lessonContext(input: unknown) {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return null;
  const { lessonId, variable, value, previousValue } = parsed.data;
  const lesson = loadLesson(lessonId);
  const { standard, learningObjective, remember } = lesson;
  const step = lesson.levels
    .flatMap((level) => level.steps)
    .find(
      (s) => s.visual.scene === "experiment" && s.visual.variable === variable,
    );
  if (
    !standard ||
    !learningObjective ||
    !remember ||
    step?.visual.scene !== "experiment"
  )
    throw new Error("Incomplete approved experiment");
  const config = step.visual;
  for (const setting of [value, previousValue]) {
    if (
      setting !== undefined &&
      (setting < config.minimum || setting > config.maximum)
    )
      return null;
  }
  return {
    lessonId,
    grade: lesson.grade,
    standard,
    learningObjective,
    definitions: remember,
    question: step.instruction,
    config,
    facts: scientificFacts(config, value),
    previous:
      previousValue === undefined
        ? undefined
        : scientificFacts(config, previousValue),
    relationship: relationship(config, value, previousValue),
  };
}
export type LessonContext = NonNullable<ReturnType<typeof lessonContext>>;
