import { z } from "zod";

// 1. Validate visual configuration
const carSchema = z.object({
  scene: z.literal("car"),
  from: z.number().min(0).max(360),
  to: z.number().min(0).max(360),
});

const objectSchema = z.object({
  label: z.string().trim().min(1),
  load: z.number().nonnegative().optional(),
  mass: z.number().positive(),
  netForce: z.number().nonnegative(),
});

const comparison = z.object({
  setup: z.string().trim().min(1),
  phase: z.enum(["predict", "reveal"]),
  duration: z.number().positive(),
  objects: z.tuple([objectSchema, objectSchema]),
});

const forceCase = z.object({
  title: z.string().trim().min(1),
  effect: z.string().trim().min(1),
  left: z.number().positive(),
  right: z.number().positive(),
});

const loadedRobot = z.object({
  label: z.string().trim().min(1),
  load: z.number().nonnegative(),
});

const copy = z.string().trim().min(1);
const assessment = z.object({
  scene: z.literal("assessment"),
  setup: copy,
  evidencePrompt: copy,
  retry: copy,
  explanation: copy,
});
function evidencePair(first: string, second: string) {
  const option = z.object({ kind: z.enum([first, second]), text: copy });
  return z.tuple([option, option]).refine(([a, b]) => a.kind !== b.kind);
}
const activity = z.discriminatedUnion("model", [
  assessment.extend({
    model: z.literal("speed"),
    vehicle: z.enum(["robot", "cart"]),
    duration: comparison.shape.duration,
    objects: comparison.shape.objects.refine(
      ([a, b]) =>
        (a.mass === b.mass && a.netForce !== b.netForce) ||
        (a.mass !== b.mass && a.netForce === b.netForce && a.netForce > 0),
    ),
    evidence: evidencePair("mass", "netForce"),
  }),
  assessment.extend({
    model: z.literal("motion"),
    left: forceCase.shape.left,
    right: forceCase.shape.right,
    moving: copy,
    still: copy,
    evidence: evidencePair("sum", "difference"),
  }),
]);
export type Activity = z.infer<typeof activity>;

const experimentBase = z.object({
  scene: z.literal("experiment"),
  duration: z.literal(2),
  heading: copy,
  runLabel: copy,
  running: copy,
  gain: copy,
  same: z.array(copy).min(1),
  relationship: z.array(copy).min(1),
  increased: z.array(copy).min(1),
  decreased: z.array(copy).min(1),
});
const experiment = z.discriminatedUnion("variable", [
  experimentBase.extend({
    variable: z.literal("netForce"),
    mass: z.literal(2),
    minimum: z.literal(0),
    maximum: z.literal(10),
    initial: z.number().int().min(0).max(10),
    zero: copy,
    push: copy,
    rest: copy,
  }),
  experimentBase.extend({
    variable: z.literal("mass"),
    netForce: z.literal(6),
    minimum: z.literal(1),
    maximum: z.literal(6),
    initial: z.number().int().min(1).max(6),
  }),
]);
export type ExperimentConfig = z.infer<typeof experiment>;

const rentalSchema = z
  .object({
    slope: z.number().int().positive().max(100),
    intercept: z.number().int().positive().max(100),
    hours: z.number().int().positive().max(100),
    maximum: z.number().int().positive().max(12),
  })
  .refine(
    ({ hours, maximum }) => hours <= maximum,
    "Question must be within slider range",
  );
export type Rental = z.infer<typeof rentalSchema>;

const visualSchema = z.discriminatedUnion("scene", [
  carSchema,
  z.object({
    scene: z.literal("opposingForces"),
    cases: z.tuple([forceCase, forceCase]),
  }),
  z.object({
    scene: z.literal("loads"),
    setup: z.string().trim().min(1),
    robotMass: z.number().positive(),
    objects: z.tuple([loadedRobot, loadedRobot]),
  }),
  comparison.extend({ scene: z.literal("robots") }),
  comparison.extend({ scene: z.literal("carts") }),
]);

// 2. Validate individual lesson steps
const stepSchema = z.object({
  prompt: z.string().trim().min(1).optional(),
  instruction: z.string().trim().min(1),
  visual: z.union([visualSchema, activity, experiment]),
});

// 3. Validate learning levels
const levelSchema = z.object({
  id: z.enum(["discover", "understand", "apply"]),
  steps: z.array(stepSchema).min(1),
});

// 4. Validate the complete lesson
const scienceSchema = z
  .object({
    learningObjective: copy.optional(),
    remember: z
      .object({
        title: copy,
        force: copy,
        netForce: copy,
        mass: copy,
        acceleration: copy,
      })
      .optional(),
    standard: z
      .object({
        code: z.string().trim().min(1),
        jurisdiction: z.string().trim().min(1),
        framework: z.string().trim().min(1),
        topic: z.string().trim().min(1),
      })
      .optional(),
    schemaVersion: z.literal(1),
    id: z.string().trim().min(1),
    subject: z.literal("Science"),
    grade: z.number().int().min(1).max(12),
    title: z.string().trim().min(1),
    levels: z.array(levelSchema).length(3),
  })
  .refine(
    (lesson) =>
      lesson.remember !== undefined ||
      !lesson.levels.some((level) =>
        level.steps.some((step) => step.visual.scene === "experiment"),
      ),
    { path: ["remember"], message: "Experiments require shared definitions." },
  );

const definition = z.object({ term: copy, meaning: copy });
const mathSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.literal("linear-functions"),
  subject: z.literal("Math"),
  grade: z.literal(8),
  title: copy,
  standard: scienceSchema.shape.standard.unwrap(),
  learningObjective: copy,
  rental: rentalSchema,
  problem: copy,
  question: copy,
  instruction: copy,
  rememberTitle: copy,
  definitions: z.tuple([definition, definition, definition, definition]),
  feedback: z.object({
    start: copy,
    zero: copy,
    one: copy,
    many: copy,
    total: copy,
    solution: copy,
  }),
});
const person = z.object({
  name: copy,
  numerator: z.number().int().positive(),
  denominator: z.number().int().positive(),
});
const fractionsSchema = z
  .object({
    schemaVersion: z.literal(1),
    subject: z.literal("Math"),
    id: z.literal("equivalent-fractions"),
    people: z.tuple([person, person]),
    divisions: z.array(z.number().int().min(2).max(12)).length(6),
    definitions: z.tuple([definition, definition, definition]),
    title: copy,
    learningObjective: copy,
    opening: copy,
    sameSize: copy,
    story: z.tuple([z.string(), copy, z.string(), copy, z.string()]),
    question: copy,
    known: copy,
    totalLabel: copy,
    eatenLabel: copy,
    goal: copy,
    task: copy,
    think: copy,
    replay: copy,
    slider: copy,
    explore: copy,
    original: copy,
    legend: copy,
    amount: copy,
    model: copy,
    comparison: z.object({
      fewer: copy,
      same: copy,
      more: copy,
      shaded: copy,
      single: copy,
    }),
    answer: copy,
    why: copy,
    reason: copy,
    remember: copy,
  })
  .refine(
    ({ people: [a, b], divisions }) =>
      divisions.every((n, i) => n === 2 * (i + 1)) &&
      divisions.includes(b.denominator) &&
      a.denominator === 2 * a.numerator &&
      b.denominator === 2 * a.denominator &&
      b.denominator === 2 * b.numerator,
    "The story requires two halves with twice as many slices for Alex.",
  );
export type FractionsLesson = z.infer<typeof fractionsSchema>;
const additionSchema = z.object({
  schemaVersion: z.literal(1),
  subject: z.literal("Math"),
  id: z.literal("adding-fractions"),
  title: copy,
  learningObjective: copy,
  morning: z.object({ numerator: z.literal(1), denominator: z.literal(2) }),
  afternoon: z.object({ numerator: z.literal(1), denominator: z.literal(4) }),
  story: z.tuple([copy, copy, copy]),
  question: copy,
  known: copy,
  labels: z.tuple([copy, copy, copy]),
  goal: copy,
  task: copy,
  operation: copy,
  why: copy,
  remember: copy,
  definitions: z.tuple([definition, definition, definition, definition]),
  rule: copy,
  original: copy,
  explore: copy,
  replay: copy,
  slider: copy,
  steps: z.tuple([copy, copy, copy, copy, copy, copy, copy]),
  feedback: z.object({
    none: copy,
    less: copy,
    whole: copy,
    more: copy,
    oneExtra: copy,
    twoExtra: copy,
  }),
});
export type AdditionLesson = z.infer<typeof additionSchema>;
export const lessonSchema = z.union([
  scienceSchema,
  z.discriminatedUnion("id", [mathSchema, fractionsSchema, additionSchema]),
]);
export type MathLesson = z.infer<typeof mathSchema>;
export type ScienceLesson = z.infer<typeof scienceSchema>;

// 5. Generate TypeScript types from the schema
export type Lesson = z.infer<typeof lessonSchema>;
export type LessonStep = z.infer<typeof stepSchema>;
export type VisualConfig = LessonStep["visual"];
export type ComparisonConfig = z.infer<typeof comparison>;
