import { z } from "zod";

export const maxLength = 480;
export const explanationSchema = z.strictObject({
  mode: z.enum(["result", "comparison"]),
  template: z
    .string()
    .max(maxLength)
    .includes("{mass}")
    .includes("{netForce}")
    .includes("{acceleration}")
    .includes("{speed}")
    .regex(/^[^0-9]+$/),
  terms: z
    .array(z.enum(["mass", "netForce", "acceleration", "speed"]))
    .length(4),
  factReferences: z
    .array(
      z.enum([
        "mass",
        "netForce",
        "time",
        "acceleration",
        "gainPerSecond",
        "speed",
        "oldMass",
        "oldNetForce",
        "oldAcceleration",
        "oldSpeed",
      ]),
    )
    .min(1)
    .max(10),
  relationship: z.enum(["atRest", "direct", "inverse", "unchanged"]),
});
export type Explanation = z.infer<typeof explanationSchema>;
