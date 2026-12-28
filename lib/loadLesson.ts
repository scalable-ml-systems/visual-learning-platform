import addingFractions from "../lessons/adding-fractions.json";
import equivalentFractions from "../lessons/equivalent-fractions.json";
import forces from "../lessons/forces.json";
import forcesAndMotion from "../lessons/forces-and-motion.json";
import linearFunctions from "../lessons/linear-functions.json";
import { type Lesson, lessonSchema, type ScienceLesson } from "./lessonSchema";

// Registry of available lessons
const lessonRegistry: Record<string, unknown> = {
  forces,
  "adding-fractions": addingFractions,
  "equivalent-fractions": equivalentFractions,
  "linear-functions": linearFunctions,
  "forces-and-motion": forcesAndMotion,
};

// Load and validate a lesson
export function loadLesson(
  lessonId: "forces" | "forces-and-motion",
): ScienceLesson;
export function loadLesson(lessonId: string): Lesson;
export function loadLesson(lessonId: string): Lesson {
  const lessonData = lessonRegistry[lessonId];

  if (!Object.hasOwn(lessonRegistry, lessonId)) {
    throw new Error(`Lesson not found: ${lessonId}`);
  }

  const result = lessonSchema.safeParse(lessonData);

  if (!result.success) {
    console.error("Lesson validation errors:", result.error.issues);

    throw new Error(`Invalid lesson: ${lessonId}`);
  }

  return result.data;
}
