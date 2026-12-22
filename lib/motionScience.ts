export function motionFromRest(
  { netForce, mass }: { netForce: number; mass: number },
  duration: number,
) {
  const acceleration = netForce / mass;
  return {
    acceleration,
    finalSpeed: acceleration * duration,
    distance: 0.5 * acceleration * duration ** 2,
  };
}
