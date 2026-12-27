import { explanationSchema } from "./explanationSchema";
import { approvedTemplate, renderTemplate } from "./fallbackExplanation";
import type { LessonContext } from "./lessonContext";

export function validateExplanation(
  context: LessonContext,
  candidate: unknown,
) {
  const parsed = explanationSchema.safeParse(candidate);
  if (!parsed.success) return { error: "schema" } as const;
  const { template, mode, terms, factReferences, relationship } = parsed.data;
  const expected = context.relationship;
  const claim =
    expected.direction === "none"
      ? "atRest"
      : expected.change === "same"
        ? "unchanged"
        : expected.accelerationDependsOn;
  if (
    mode !== (context.previous ? "comparison" : "result") ||
    relationship !== claim
  )
    return { error: "relationship" } as const;
  if (new Set(terms).size !== 4) return { error: "terms" } as const;
  // Exact matching rejects added claims, literals, unit swaps and misplaced references.
  if (template.replace(/\.\n/g, ". ") !== approvedTemplate(context))
    return { error: "template" } as const;
  const keys = new Set(
    Array.from(template.matchAll(/\{(\w+)\}/g), (match) => match[1]),
  );
  if (
    keys.size !== factReferences.length ||
    !factReferences.every((key) => keys.delete(key))
  )
    return { error: "references" } as const;
  try {
    return { explanation: renderTemplate(context, template) } as const;
  } catch {
    return { error: "render" } as const;
  }
}
