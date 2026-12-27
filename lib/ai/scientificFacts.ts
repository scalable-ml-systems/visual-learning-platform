import type { ExperimentConfig } from "../lessonSchema";
import { motionFromRest } from "../motionScience";

export function scientificFacts(config: ExperimentConfig, value: number) {
  const mass = config.variable === "mass" ? value : config.mass;
  const netForce = config.variable === "netForce" ? value : config.netForce;
  const { duration } = config;
  const { acceleration, finalSpeed, distance } = motionFromRest(
    { mass, netForce },
    duration,
  );
  return {
    mass: { value: mass, unit: "kg" },
    netForce: { value: netForce, unit: "N" },
    time: { value: duration, unit: "s" },
    acceleration: { value: acceleration, unit: "m/s²" },
    gainPerSecond: { value: acceleration, unit: "m/s" },
    speed: { value: finalSpeed, unit: "m/s" },
    distance: { value: distance, unit: "m" },
  } as const;
}

export function relationship(
  config: ExperimentConfig,
  value: number,
  previous?: number,
) {
  const change =
    previous === undefined
      ? "first"
      : value === previous
        ? "same"
        : value > previous
          ? "increased"
          : "decreased";
  return {
    change,
    fixed: config.variable === "mass" ? "netForce" : "mass",
    startsAtRest: true,
    constantNetForce: true,
    direction: config.variable === "netForce" && value === 0 ? "none" : "right",
    accelerationDependsOn: config.variable === "mass" ? "inverse" : "direct",
    speedChangeDependsOnAcceleration: "direct",
  } as const;
}
