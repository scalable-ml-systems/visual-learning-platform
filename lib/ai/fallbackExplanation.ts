import { maxLength } from "./explanationSchema";
import type { LessonContext } from "./lessonContext";

// Resolve only approved lesson sentences. Leave all quantities as references.
export function approvedTemplate({ config, relationship }: LessonContext) {
  const lines =
    relationship.change === "first"
      ? config.relationship
      : config[relationship.change];
  const rest =
    config.variable === "netForce" && relationship.direction === "none";
  return lines
    .join(" ")
    .replace(
      "{push}",
      config.variable === "netForce" ? (rest ? config.zero : config.push) : "",
    )
    .replace(
      "{gain}",
      rest
        ? config.rest
        : config.gain.replace("{acceleration}", "{gainPerSecond}"),
    )
    .replace("{fixed}", `{${relationship.fixed}}`)
    .replace("{value}", `{${config.variable}}`)
    .replace(
      "{oldValue}",
      config.variable === "mass" ? "{oldMass}" : "{oldNetForce}",
    );
}

export function fallbackExplanation(context: LessonContext) {
  return renderTemplate(context, approvedTemplate(context));
}

export function renderTemplate(context: LessonContext, template: string) {
  const { facts, previous } = context;
  const quantities: Record<
    string,
    { value: number; unit: string } | undefined
  > = {
    ...facts,
    oldMass: previous?.mass,
    oldNetForce: previous?.netForce,
    oldAcceleration: previous?.acceleration,
    oldSpeed: previous?.speed,
  };
  // The previous acceleration shares the unit at the end of the comparison.
  const rendered = template
    .replace(
      "{oldAcceleration} to {acceleration} m/s²",
      "{oldAcceleration} m/s² to {acceleration} m/s²",
    )
    .replace(/\{(\w+)\} (m\/s²|m\/s|kg|N|seconds)/g, (_, key, unit) => {
      const fact = quantities[key];
      if (!fact || fact.unit !== (unit === "seconds" ? "s" : unit))
        throw new Error("Invalid lesson quantity");
      return `${fact.value} ${unit}`;
    });
  if (rendered.length > maxLength || /[{}]/.test(rendered))
    throw new Error("Invalid lesson template");
  return rendered;
}
