---
name: math-curriculum
description: Author and produce Massachusetts curriculum-aligned visual mathematics lessons with the existing local lesson pipeline.
---

# Mathematics Curriculum Builder

Use the existing curriculum and visual lesson tools. Do not redesign the
platform, call external inference APIs, use paid services, add learner screens,
or automatically approve a lesson. Keep local builds reproducible and render
sequentially by default.

## Discover and preserve the curriculum

1. Read `AGENTS.md`, the `lesson-player` and `curriculum-builder` skills,
   `animations/README.md`, `animations/pacing.json`, `animations/narrate.py`,
   `animations/visual_scene.py`, and the relevant unit, manifest, lesson JSON,
   Manim source, catalog, and media files.
2. Validate the selected unit with
   `npm run curriculum:validate -- <unit-id>` before authoring. Use the
   existing unit schema and exact framework identifiers. Treat 3–5 minutes as
   a guideline; use measured narration and the shared `animations/pacing.json`
   pauses. Never add duration padding.
3. Preserve existing lesson content, audio, video, cache, manifest status,
   catalog entry, and review history. Do not replace a lesson with existing
   authored or rendered assets. Equivalent Fractions, Adding Fractions with
   Unlike Denominators, and the existing interactive Linear Functions lesson
   are established V1 material.
4. Honor prerequisite order. Unit prerequisites must reference lesson IDs in
   that unit. Follow the numbered unit order for dependencies across units.
   If a prerequisite is absent, report the block and keep dependent files
   untouched.

## Author one mathematical concept

For each pending lesson, create `curriculum/<lesson-id>.json`,
`lessons/<lesson-id>-video.json`, and `animations/<snake_case_id>.py` using
the existing schemas and `VisualScene` components. Keep content separate from
animation code. Provide references and source sections for factual or
curriculum claims. Mark material as draft until a person reviews it.

Every lesson uses one familiar real-world word problem and answers these
questions in its continuous explanation:

1. What is happening?
2. What information do we know?
3. What are we trying to find?
4. Which operation is appropriate?
5. Why does that operation work?
6. Does the answer make sense?

Keep the current one-page 35/65 player. The left panel contains a concise title,
word problem, highlighted quantities, known information, target quantity,
vocabulary, and optional verbal review. The right panel contains one continuous
Manim story, Kokoro narration, captions, and existing native playback controls.
Talk it through stays collapsed by default. Do not add screens, forced waits,
typing, scoring, or timers.

Start with recognizable objects and represent quantities visually before
introducing equations. Show intermediate work, use large notation and
vertically stacked fractions, keep units attached, and explain why the result
makes sense. Use stable colors for the same quantities. Avoid decorative
motion, childish characters, excess text, and background music. Pair every
narration line with one storyboard beat, visual description, and valid source
reference. Use short spoken sentences and explain symbols in words.

Add exactly four optional verbal questions with expected answers in lesson
review metadata. Cover known information, operation choice, reasoning, and a
new example. These prompts never require a learner response.

## Deterministic mathematics checks

- Verify every worked answer and every review answer in code.
- Use rational integer arithmetic for fractions; reduce equivalent results and
  check both the value and the unit.
- Check percentage bases, calculations, and rounding statements.
- Check ratio units and conversions and confirm proportional equations.
- Check graph coordinates, axis labels, units, and scale against the equation.
- Check algebraic transformations by substitution and equivalent expressions.
- Reuse existing helpers. If a calculation type is new, add a deterministic
  helper and regression tests before using it in authored lessons.
- Preserve reference traceability. Unsupported calculations, claims, or
  paraphrases remain human-review findings; generated content is not verified
  by similarity or by a passing schema.

## Produce and review

Run instructional content QA before each new or changed rendering:

```bash
npm run qa:lesson -- <lesson-id>
npm run qa:unit -- <unit-id>
npm run qa:all
```

Use `config/instructional-quality.yaml` for the sentence, paragraph, left-panel,
vocabulary, and duplicate-content thresholds. QA validates lesson and
curriculum JSON with existing Zod schemas and checks the rendered Learn DOM.
`ERROR` blocks new production; `REVIEW` is preserved and permits a draft;
`INFO` does not block. Keep necessary mathematical terms and instructional
rigor even when a readability signal fires. Preserve existing media and review
records. Inspect `reports/instructional-quality.json` and its Markdown report
before changing lesson copy.

1. Validate unit JSON and lesson JSON with the existing Zod schemas. Run
   `node animations/validate.cjs <lesson-id>` and applicable deterministic
   math checks. Resolve ERROR findings; keep unresolved claims in the existing
   review report. Never write approval records.
2. Record authoring status through the existing manifest utilities. Preserve
   completed statuses and output paths. Set `authored` only when the input,
   lesson JSON, and Manim source exist. Set `validated` only after all
   applicable checks pass.
3. For local rendering, use `npm run curriculum:build -- <unit-id>`. It
   validates content, uses Kokoro and Manim caches, synchronizes captions,
   checks MP4 streams, and updates draft production state. Use `--dry-run`,
   `--lesson <id>`, `--resume`, `--retry-failed`, and `--limit <n>` as needed.
   Render sequentially. Do not render a batch unless the request asks for it.
4. Run `npm run curriculum:validate -- <unit-id>`,
   `npm run curriculum:plan -- <unit-id>`,
   `npm run curriculum:status -- <unit-id>`, `npm run lint`,
   `npx tsc --noEmit`, `npm run build -- --webpack`, and `npm test` when the
   requested scope calls for the full application checks.
5. Human review must address source support, calculations, units, graph scale,
   narration, captions, and visual clarity. Only a human can approve a claim
   or lesson through the existing protected `/review` workflow.

## V1 Massachusetts Mathematics sequence

## Permanent narration pacing standard

Pacing is an instructional quality gate for every newly rendered mathematics
and science lesson.

- Use actual Kokoro clip and Manim timeline durations. Let sentence length and
  visual action determine scene duration; never allocate equal scene lengths.
- Preserve the authored voice and verify speech-rate measurements before
  changing speed. If effective narration pace is confirmed outside the target,
  adjust it only for an authorized pilot, then measure the candidate again.
  Never force a lesson duration or add silence to meet a target.
- Trim only leading and trailing quiet padding in cached Kokoro clips, retaining
  a 30 ms edge margin. Do not compress speech or remove quiet sounds between
  spoken words.
- Use `animations/pacing.json` defaults: sentences 0.4 s, concepts 0.6 s,
  definitions 1 s, questions 1 s, transitions 0.5 s, and final summary 1 s.
  Set one `pauseTypes` value per narration line when a line needs a concept,
  definition, or question pause. Scene-ending lines use the transition pause;
  the final line uses the final-summary pause.
- Do not add a second pause in Manim. `VisualScene.until` synchronizes the
  animation to the narration timeline. Keep a longer silent visual interval
  only while a meaningful mathematical transformation is actively shown and
  record its reason.
- Every build measures the actual MP4 and narration WAV with FFmpeg
  `silencedetect`, `freezedetect`, `volumedetect`, and ffprobe. Unexplained
  silence over 2 seconds is REVIEW; over 4 seconds is ERROR. Documented
  question, processing, and active visual-demonstration pauses remain visible
  as intentional. Reports distinguish effective narration WPM (words divided
  by narration cue-window duration), articulation WPM (words divided by
  FFmpeg-detected active audio at its disclosed threshold), and full-track WPM
  (including pauses and padding).
- Run `animations/.cache/tts/bin/python tests/pacing_report.test.py` when
  changing the silence measurement or trimming logic.
- Pilot one lesson after pacing changes. Continue sequentially only after its
  media and pacing checks pass. Reuse narration clips. Pacing config, narration
  code, and report code are renderer cache inputs, so timing changes invalidate
  rendered animation output.
- Preserve completed lesson assets when requested. Measure them without
  overwriting their MP4, poster, captions, source review record, or approval.
  Report existing pacing findings separately from regenerated drafts.

The unit files live in `curriculum/math/grade8/` and are processed in this
order:

1. `01-fractions`
2. `02-ratios`
3. `03-proportions`
4. `04-percentages`
5. `05-algebra`
6. `06-linear-functions`

The approved standards source is the [Massachusetts Curriculum Framework for
Mathematics (2017)](https://www.doe.mass.edu/frameworks/math/2017-06.pdf).
Standards from earlier grades are identified as foundational or prerequisite
reinforcement, not Grade 8 core coverage. The `linear-functions` lesson keeps
its existing interactive implementation; visual production is a separate
pending workflow item.

### Commands

```bash
npm run curriculum:validate -- 01-fractions
npm run curriculum:plan -- 01-fractions
npm run curriculum:status -- 01-fractions
npm run curriculum:build -- 01-fractions --dry-run
npm run curriculum:build -- 01-fractions --lesson equivalent-fractions
npm run curriculum:build -- 06-linear-functions --resume
```

Validate and plan all six units individually. Author missing lessons in
prerequisite order. A batch build can then use a selected unit or lesson ID;
it never grants approval.

### Mathematical and scientific QA

- Run `npm run qa:lesson -- <lesson-id>` before a lesson build, then run
  `npm run qa:unit -- <unit-id>` or `npm run qa:all` for the wider baseline.
- Use exact rational arithmetic for fraction operations and equivalence,
  ratio scaling, percentages, discounts, and answer checks. Validate algebra,
  linear functions, graph scales/coordinates, unit dimensions, and rounding
  from structured data where available.
- Reconcile the word problem, known values, operations, intermediate work,
  final result, narration, storyboard, and review answers. Numerical or unit
  conflicts are errors; claims that cannot be safely parsed remain review or
  unchecked.
- Never claim visual correctness from narrative source alone. Structured
  scene geometry may be checked deterministically; other visuals need M4.6.3
  manual inspection.
- Similar wording is not proof. Only an exact matching, context-bound
  `APPROVED` knowledge claim can reuse a human decision. QA must never alter
  review status or approve lessons.

## Visual QA (M4.6.3)

- Run `npm run qa:visual -- <lesson-id>` after rendering, then the visual unit
  or catalog command as appropriate. Keep `ERROR`, `REVIEW`, `UNCHECKED`, and
  `NOT_APPLICABLE` distinct; exclude only NOT_APPLICABLE from coverage.
- Add structured scene geometry only when its values map to explicit Manim
  source. Check equal-sized ratio units, fraction partitions and proportions,
  ratio scaling, measurement fills, graph coordinates and scales. Missing
  geometry stays unchecked. Do not infer correctness from narration.
- FFmpeg/ffprobe verifies media and creates scene contact sheets. Inspect the
  sheets for label collisions, clipped notation, out-of-frame objects, stale
  text, and model geometry; automated sampling only detects mostly-black
  frames. Keep rendered-frame verification distinct from metadata checks.
- Local Playwright checks the 1280×720, 1366×768, 1920×1080, and 390×844
  learner layouts only when a local browser is installed and the learner route
  is public. Never bypass parent-review authentication. Preserve all existing
  lesson media and review records; QA never approves a lesson.

## Narration, silence, and video pacing QA (M4.6.4)

- Use `animations/pacing.json`. The preferred duration is 180–300 seconds,
  but it is guidance only. Never extend scenes to reach a duration target.
  Derive scene timing from measured narration, active visual work, configured
  processing pauses, and necessary transitions.
- Preserve natural Kokoro speed. The default estimated speaking target is
  120–145 words per minute; 90–180 is the severe range. The estimate uses
  narration word count and measured non-silent audio, not a phonetic transcript.
- Defaults are 0.4 seconds between sentences, 0.75 between concepts, 1.5 after
  questions, 1 second at transitions, and 1.5 for the final summary. Document
  longer pedagogical demonstrations in timeline metadata. Avoid extra
  `wait()` calls or static scenes.
- Run `npm run qa:pacing -- <lesson-id>`, `npm run qa:pacing:unit -- <unit-id>`,
  and `npm run qa:pacing:all`. `npm run qa:all` runs instructional and pacing
  QA independently so both reports are written even when either finds errors.
- Inspect JSON and Markdown in `reports/pacing-qa/`. Reports include timestamped
  silence, active audio, WPM, opening/closing silence, caption alignment,
  freezes during silence, loudness, clipping indicators, and scene timing.
  Unexplained silence over 2 seconds is REVIEW; over 4 seconds is ERROR.
- Spoken-form normalization prepares fractions, ratios, percentages, equations,
  units, temperatures, and chemical formulas for TTS. It does not verify actual
  pronunciation. Keep that check UNCHECKED until a person listens or trusted
  speech evidence is available.
- Cache keys include lesson, audio, video, timeline, captions, policy,
  normalizer, and validator contents. QA does not regenerate or overwrite
  media, caches, review records, or approvals.

## Candidate catalog regeneration (M4.6.4b)

- Discover the current lesson set from the visual catalog, plus any existing
  special-route lesson. Record legacy media checksums and preserve all
  review/approval history before batch work.
- Use `npm run curriculum:regenerate -- --all --dry-run`, then
  `npm run curriculum:regenerate -- --all`. Rendering remains sequential. Use
  `--all --resume` after interruption or `--failed` for failed/blocked entries;
  no more than two retries are allowed for one lesson.
- Keep all output in isolated candidate directories. Review copies are served
  only on parent review routes; learner routes and the approved catalog remain
  pointed at their existing assets until a person explicitly approves.
- `npm run qa:candidates` validates the actual candidate media, captions,
  narration timeline, math/science checks, structured geometry, decoded frames,
  and available browser playback. Unsupported or unmeasurable checks stay
  `UNCHECKED`; review findings do not mean a claim has been verified.
- Candidate production status is independent from claim and lesson approval.
  Open `/review/visual/<lesson-id>` or the grouped candidate section on
  `/review`; check every finding, the full animation, narration, captions, and
  synchronization before recording human approval.
- `npm run curriculum:production-report` writes the per-lesson comparison and
  catalog totals. See `docs/m4.6.4b-catalog-regeneration.md` for commands and
  rollback. Preserve the report as the production audit record.
