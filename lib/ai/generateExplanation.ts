import { loadLesson } from "../loadLesson";
import { approvedTemplate, fallbackExplanation } from "./fallbackExplanation";
import { type LessonContext, lessonContext } from "./lessonContext";
import { validateExplanation } from "./validateExplanation";

type Provider = (
  context: LessonContext & { template: string },
) => Promise<unknown>;

export async function generateExplanation(input: unknown, provider?: Provider) {
  const context = lessonContext(input);
  if (!context) {
    const lesson = loadLesson("forces");
    return {
      explanation: lesson.levels[0].steps[0].instruction,
      source: "fallback",
      validation: "invalid_input",
    } as const;
  }
  if (provider) {
    try {
      const candidate = await provider(
        structuredClone({ ...context, template: approvedTemplate(context) }),
      );
      const result = validateExplanation(context, candidate);
      if (result.explanation !== undefined)
        return {
          explanation: result.explanation,
          source: "generated",
          validation: "passed",
        } as const;
      console.warn("Explanation rejected", result.error);
    } catch {
      console.warn("Explanation provider failed");
    }
  }
  let explanation: string;
  try {
    explanation = fallbackExplanation(context);
  } catch {
    console.warn("Invalid approved experiment template");
    return {
      explanation: context.learningObjective,
      source: "fallback",
      validation: "failed",
    } as const;
  }
  return {
    explanation,
    source: "fallback",
    validation: provider ? "failed" : "not_requested",
  } as const;
}
