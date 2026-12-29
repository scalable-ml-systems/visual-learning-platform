---
name: curriculum-builder
description: Generate curriculum-aligned visual mathematics and science lessons from structured curriculum specifications using the existing production pipeline.
---

# Curriculum Builder

Use this skill to author local draft lessons with the existing Visual Learning
Platform tools. Work as Codex in the current repository. Do not call external
inference APIs, use paid services, spawn authoring agents, render without an
explicit request, or approve a lesson.

## Start by discovering the unit

1. Read the repository `AGENTS.md`, `.agents/skills/lesson-player/SKILL.md`,
   `animations/README.md`, `animations/curriculum.cjs`, and the M4.5.1
   utilities in `scripts/curriculum/commands.cjs`.
2. Accept a curriculum unit ID, such as `matter-and-energy`. Load its YAML
   from `curriculum/science/grade8/<id>.yaml` with the existing curriculum
   command. Compare the result with `curriculum/schemas/unit.schema.json`.
   Run `npm run curriculum:validate -- <id>` before authoring.
3. Read `curriculum/.production/manifest.json` and the existing lesson
   specifications, animation sources, catalog entries, and media paths.
   Preserve all existing work. Never replace a lesson whose content files
   already exist or whose status is authored, validated, rendering, rendered,
   needs-review, or approved.
4. Resolve prerequisite order from the unit relationships. Author only after
   prerequisite lessons are present or complete. If a selected lesson has an
   unresolved prerequisite, explain the block and leave its files untouched.
5. Select one lesson, a list of lessons, or all pending lessons. Process the
   selection in prerequisite and sequence order. A request for all pending
   lessons means lessons without existing authored assets; it does not permit
   replacing drafts.

## Author each lesson

Use `curriculum/<lesson-id>.json` as the input contract for
`lib/visualLessonSchema.ts`. Use an existing approved source excerpt or other
material already supplied in the repository. The input records the title,
subject, grade, exact curriculum standard, objective, vocabulary, units,
references, and optional word problem. Do not invent standard identifiers or
citations. Distinguish direct alignment from prerequisite reinforcement and
enrichment exactly as the unit does.

Create `lessons/<lesson-id>-video.json` and
`animations/<snake_case_id>.py`. Follow `animations/README.md`, the
`adding-fractions` and `states-of-matter` lesson examples, and the shared
`VisualScene` contract:

- Treat 3–5 minutes as a guideline, not a target. Teach one central concept.
- Start with a familiar real-world question. Explain the visible example
  before introducing an abstract model or notation.
- Keep Learn content concise for the 35/65 layout. Include the concept,
  important information, academic vocabulary, and optional word problem.
- Keep speech in the lesson JSON. Pair every narration sentence with exactly
  one storyboard action, visual description, and valid reference ID.
- In the Manim `VisualScene` subclass, call `self.play_storyboard(...)` and
  implement one `beat_<action>(self)` method for every storyboard action.
  Use `self.lesson`, `self.timeline`, `self.cue`, `self.at`, and `self.until`
  where useful to align transformations with spoken sentences.
- Use purposeful continuous visuals, large readable labels, stable colors,
  source-backed representations, and brief configured processing pauses. Keep particles
  or mathematical quantities consistent where the model requires it. Label
  simplifications as models. Add no decorative motion or music.
- Include four optional verbal review questions and four expected answers.
  They must not require learner input or add a screen.

### Mathematics

Start with a real-world word problem. Identify known information and the
quantity to find. Show each reasoning step visually, synchronize it with
mathematical notation, and explain why the answer makes sense. Use exact
arithmetic and existing deterministic helpers where applicable. Add a
deterministic check before introducing a new calculation type.

### Science

Begin with an observable phenomenon. Show cause and effect in the model.
Preserve scientific terms, units, particle identity, and stated conditions.
Do not present illustrative motion as measured simulation data. Compare the
claims with approved references. Put uncertain or unsupported claims in a
separate review report; do not treat generated text as scientific evidence.

## Validate and record production state

1. Parse the authoring input with `curriculumSchema` and the lesson with
   `visualLessonSchema`. Run `node animations/validate.cjs <lesson-id>` to
   check pipeline structure, references, source methods, and consistency.
   For mathematics, also run its deterministic calculation checks. Do not run
   `npm run visual:build` during authoring unless the user explicitly asks to
   render.
2. Record unresolved content concerns separately under
   `curriculum/.production/review/<lesson-id>.json`, with each concern,
   reference, and a clear human-review note. Warnings are not proof that a
   claim is false, and a clean structural validation is not educational
   approval.
3. Use `readManifest`, `upsertLessonRecord`, and `writeManifest` from
   `scripts/curriculum/commands.cjs` for manifest changes. Record input hash,
   version, output paths, validation errors, and timestamp. Set status to
   `authored` after the lesson JSON, input JSON, and Manim source are present.
   Use `validated` only after all applicable automated checks pass. Preserve
   rendered and approved statuses. Never set approved automatically.
4. Run the curriculum validate, plan, and status commands after changes.
   Report generated files, skipped existing lessons, blockers, warnings,
   manifest state, and whether the lesson was rendered. Keep drafts out of
   the approved learner catalog.

## Reusable claims and human approval (M4.5.4)

1. For an existing unit with a content-validation report, run
   `npm run curriculum:claims -- <unit-id>` to extract factual claims and
   preserve each lesson and claim-path association. Run
   `npm run curriculum:review -- <unit-id>` for the consolidated review and
   lesson-readiness report. Run `npm run curriculum:status -- <unit-id>` to
   see manifest and claim readiness together.
2. Treat extracted claims as `PENDING`. Exact text matches, source approval,
   repeated phrasing, keyword overlap, and generated output never count as a
   human approval. Reuse approval only when the canonical statement, grade,
   lesson context, conditions, and source evidence hash are unchanged.
3. If content, context, or supporting evidence changes, the prior approval
   becomes `STALE`; do not carry it forward. Deterministic contradictions stay
   `ERROR`, unsupported or paraphrased facts remain `PENDING`, and rejected
   claims block lesson approval until their content is corrected and reviewed.
4. Use `/review` on localhost for claim review. The existing token lives in
   ignored `.env.local`; validate it at first browser login and use the
   server-signed 30-day HttpOnly, SameSite cookie afterward. Every review
   request still requires same-origin loopback authorization and a named human
   reviewer. Keep the token local. Record evidence, rationale, and notes for
   every decision. Do not place approval credentials in JSON, lesson content,
   source files, or the learner interface.
5. Claim approval is separate from lesson approval. A parent must first
   review the rendered draft's visuals, narration, captions, and synchronization
   for its current revision. A second explicit action approves that lesson
   only after structural/media checks pass, no ERROR remains, and every factual
   claim used by the lesson has status `APPROVED`. The exact revision is then
   written through `curriculum/approvals.json` and the existing visual catalog
   registration path. Never set status `approved` from an authoring command.
6. Keep the append-only history under `knowledge/reviews/<unit-id>.json`.
   Do not delete or rewrite historical decisions. After updating any lesson
   material, rerun claims extraction and review readiness; resolve `STALE`
   entries before final approval.

## Invocation examples

Ask Codex with the skill name and unit ID. For example:

- One lesson: `$curriculum-builder matter-and-energy; author changes-of-state only.`
- Selected lessons: `$curriculum-builder matter-and-energy; author conduction and convection in prerequisite order.`
- Whole unit: `$curriculum-builder matter-and-energy; author every pending lesson in sequence.`
- Pending only: `$curriculum-builder matter-and-energy; use the manifest and author only lessons still planned.`
- Resume: `$curriculum-builder matter-and-energy; resume interrupted authoring, preserve existing files, and finish only missing outputs.`
- Review: `$curriculum-builder matter-and-energy; review changes-of-state for source support, instructional clarity, storyboard coverage, and schema compatibility. Do not render or approve.`

The lesson selector is conversational input to Codex, not a new authoring CLI.
The deterministic local commands include `curriculum:validate`,
`curriculum:plan`, `curriculum:status`, `curriculum:claims`, and
`curriculum:review`. Rendering remains the existing
`npm run visual:build -- <lesson-id>` command and is separate from authoring.
