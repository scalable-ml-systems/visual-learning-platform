# Curriculum production

Curriculum input lives under `curriculum/<subject>/grade<grade>/` and is
validated against `curriculum/schemas/unit.schema.json` by the M4.5.1
infrastructure. References belong in each unit's `references` array with a
stable ID, source URL, title, and approval flag. Lesson claims and references
remain subject to the M4.5.2a report; generated content is never considered
verified solely because it passed structural checks.

Use the `curriculum-builder` Codex skill to author missing lesson JSON,
storyboards, narration, and Manim sources. Authoring does not render a video.
The local build command uses the existing M4.4 Kokoro and Manim pipeline and
does not call an external inference service.

## Validate and plan

```sh
npm run curriculum:validate -- matter-and-energy
npm run curriculum:plan -- matter-and-energy
npm run curriculum:status -- matter-and-energy
```

Before rendering, preview the unit-wide actions and findings without changing
the manifest or creating assets:

```sh
npm run curriculum:build -- matter-and-energy --dry-run
```

## Render lessons

Build all eligible lessons in sequence:

```sh
npm run curriculum:build -- matter-and-energy
```

Select one lesson or cap the number of new render attempts:

```sh
npm run curriculum:build -- matter-and-energy --lesson changes-of-state
npm run curriculum:build -- matter-and-energy --limit 1
```

Review findings do not block a draft render. Any deterministic or structural
`ERROR` blocks that lesson. A blocked or failed lesson is recorded, and the
runner continues to independent lessons. Existing rendered and approved
lessons are preserved. Every new catalog entry is forced to `draft` and is
available through `/review/visual/<lesson-id>`; batch production does not
approve or publish it to the learner catalog.

## Resume and retry

An interrupted `rendering` record is checked against its input hash and all
published media. A complete, valid MP4 can be recovered into the manifest;
incomplete output is regenerated:

```sh
npm run curriculum:build -- matter-and-energy --resume
```

Failed lessons require an explicit bounded retry. The runner allows at most
three retry attempts and continues independent lessons after a failure:

```sh
npm run curriculum:build -- matter-and-energy --retry-failed
```

Narration and animation assets are cached by the existing M4.4 pipeline. The
batch runner hashes lesson inputs, checks available disk space before each
render, verifies the final H.264/AAC MP4 with `ffprobe`, and atomically updates
`curriculum/.production/manifest.json`. The consolidated run report is written
to `curriculum/.production/batch-report.json`. Each report item includes
validation findings, narration and video durations, render time, size, cache
results, preview URL, and failure detail when applicable.

The manifest keeps `renderInputHash` beside the curriculum specification hash.
Curriculum validation can update its unit hash without invalidating an
unchanged lesson render; changes to lesson content, Manim source, or production
scripts change the render hash and cause a rebuild.

The runner is sequential and sets CPU math and ONNX thread counts to one. A
minimum of 1 GiB free disk space is required before each render. To validate
cached audio/video assets for one lesson with the existing M4.4 cache test:

```sh
bash animations/test-build.sh changes-of-state
```

## Content review and approval (M4.5.4)

The review workflow uses local JSON files. It does not call an inference API
and never approves extracted claims automatically.

```sh
npm run curriculum:claims -- matter-and-energy
npm run curriculum:review -- matter-and-energy
npm run curriculum:status -- matter-and-energy
```

`curriculum:claims` refreshes the source-alignment report and extracts the
lesson claims into `knowledge/science/matter-and-energy.json`. The JSON Schema
is in `knowledge/schemas/claim.schema.json`. The append-only human decision
history and current consolidated report are stored in
`knowledge/reviews/matter-and-energy.json`.

The initial nine-lesson reconciliation is 2 rendered, 6 authored, 0 pending,
and 1 needs-review. The content checker found 269 REVIEW occurrences, which
deduplicate to 260 unique factual claims and 9 repeated occurrences. The 15
INFO findings are instructional prompts, kept in the extracted review data
without being treated as scientific claims. This is review-work reuse only;
the 269 findings are preserved and none are marked verified by extraction.
Twenty-seven claims currently have source metadata without a valid web URL;
their recorded evidence and section remain visible, and they stay pending
until a parent can verify the source.

The review token is configured once as `CURRICULUM_REVIEW_TOKEN` in the
repository's ignored `.env.local` file. `.env*` is excluded by `.gitignore`.
If the variable is missing, generate it without printing it to the terminal:

```sh
printf '\nCURRICULUM_REVIEW_TOKEN=%s\n' "$(openssl rand -hex 32)" >> .env.local
chmod 600 .env.local
```

The token uses 32 random bytes encoded as hex, exceeding the 24-character
minimum. Keep `.env.local` private. Start the app with:

```sh
npm run dev
```

On first visit to `/review` in a browser, enter the value from `.env.local`
once. The server validates the existing token and issues a signed
`HttpOnly; SameSite=Strict` session cookie with a 30-day lifetime. The server
validates the cookie against the configured token for every review request;
it never trusts a client-supplied session flag. HTTPS localhost also receives
the `Secure` cookie attribute. Later visits restore the session automatically.
Use **Sign Out** to clear it. Claim decisions remain restricted to same-origin
loopback requests. The review page displays claim wording, conditions,
evidence, source section, affected lessons, and draft preview links. Parents
can approve, reject, or leave claims pending and record notes.

Lesson approval is a separate two-step human action. First record a visual
review for the current video revision, including visuals, narration, captions,
and synchronization. Then explicitly approve the lesson. The final action
requires valid rendered media, no ERROR findings, every associated factual
claim approved, and that current-revision visual review. It writes the exact
revision approval to `curriculum/approvals.json`, registers that revision in
`lessons/visual-catalog.json`, and marks the manifest lesson approved. Only an
approved catalog entry appears in the learner catalog. A changed claim context
or evidence hash marks an inherited claim approval STALE and records the
invalidation in review history.

The history array is append-only: each claim decision, stale invalidation,
visual review, and final lesson approval records the reviewer, timestamp,
content version or video revision, prior and new status, and notes. Keep
`CURRICULUM_REVIEW_TOKEN` private and use the page only on the local machine.

## Automated visual and layout QA (M4.6.3)

Run visual checks against one lesson, a unit, or the complete catalog:

```sh
npm run qa:visual -- equivalent-ratios
npm run qa:visual:unit -- matter-and-energy
npm run qa:visual:all
```

The checks validate local MP4, poster, and caption assets with ffprobe; sample
the beginning, middle, and end of each scene with FFmpeg; detect mostly-black
sampled frames; produce contact sheets under `reports/visual-qa/frames/`; and
run structured geometry checks when lesson JSON provides geometry metadata.
Findings and evidence go to `reports/visual-qa/visual-quality.json` and
`reports/visual-qa/visual-quality.md`. The report records ERROR, REVIEW, INFO,
UNCHECKED, and NOT_APPLICABLE separately. NOT_APPLICABLE is excluded from
coverage. UNCHECKED geometry and frames are never counted as passed.

If Playwright and its local Chromium browser are installed, browser checks
inspect direct learner routes at 1280×720, 1366×768, 1920×1080, and 390×844.
Set `VISUAL_QA_BASE_URL` if the running local app is not at
`http://127.0.0.1:3000`. The check does not enter or bypass parent-review
authentication. Lessons without a public learner route remain unchecked for
browser layout. When Playwright or Chromium is unavailable, the report records
the viewport checks as UNCHECKED; it does not infer layout results from source.

Frame inspection currently detects sampled near-black frames automatically.
Contact sheets are evidence for review, not automated proof of text collision,
out-of-bounds placement, equation legibility, or scene geometry. A recorded
frame observation is associated with the source video and contact-sheet tiles.
Do not regenerate an existing video as a QA side effect.

Visual QA results are cached using the lesson JSON, Manim source, MP4, timeline,
QA configuration, schemas, route component, and validator versions. A lesson
build runs visual QA after rendering and ffprobe checks, then stores its result
in the production manifest. Visual ERROR findings block approval; REVIEW and
UNCHECKED findings remain visible and require human judgment. Automated
checks never approve content.

Production manifest updates acquire a local exclusive lock, reread the latest
manifest, merge lesson records, and atomically rename a unique temporary file.
Concurrent curriculum commands therefore do not overwrite each other's lesson
updates. The behavior is covered by a multi-process regression test.

## Review and approve

Open the draft URL in the batch report and review scientific accuracy,
animation clarity, narration, reading complexity, captions, and synchronization.
Resolve `REVIEW` findings against their cited references. Approval remains a
separate human action through the existing approval workflow; neither the
batch runner nor the content report can approve a lesson.

## Add another subject or grade

Add the unit YAML in the corresponding subject and grade directory, provide
source material and standard mappings, and extend the curriculum schema or
loader only when the new metadata shape requires it. Keep curriculum IDs
source-backed, prerequisites earlier in sequence, and references specific
enough to review. Author lessons with `$curriculum-builder <unit-id>`, validate
and plan them, then use `curriculum:build` for deterministic local rendering.

## Narration, silence, and video pacing QA (M4.6.4)

Pacing policy is centralized in `animations/pacing.json`. The preferred
180–300 second duration is a guideline only. Do not force a lesson duration,
allocate the same duration to every scene, accelerate Kokoro, or pad silence.
Lesson timing derives from measured narration, meaningful visual work,
intentional processing pauses, and scene transitions. The defaults are 0.4
seconds between sentences, 0.75 between concepts, 1.5 after questions, 1
second at scene transitions, and 1.5 at the final summary. Longer pauses need
an intentional reason recorded in timeline metadata.

Run the local pacing checks with:

```bash
npm run qa:pacing -- periodic-table
npm run qa:pacing -- equivalent-ratios
npm run qa:pacing:unit -- matter-and-energy
npm run qa:pacing:all
npm run qa:all
```

Before Manim, the build measures Kokoro WAV duration and timeline structure.
After rendering, FFmpeg and ffprobe measure MP4 streams, silence, audio level,
static-frame overlap, and timing. The report checks narration rate, opening and
closing silence, scene gaps, caption timing, repetition and text complexity.
The speech rate uses word count divided by active audio duration and is marked
estimated. Text normalization for fractions, ratios, percentages, equations,
units, temperatures, and chemical formulas is input preparation, not proof of
pronunciation. Pronunciation remains unchecked until a person listens or
trusted speech evidence is available.

Unexplained silence above 2 seconds is REVIEW; above 4 seconds is ERROR.
Intentional visual demonstrations and thinking time stay identified separately.
JSON and Markdown reports are written to `reports/pacing-qa/`. Cache keys cover
lesson content, WAV, MP4, timeline, captions, policy, normalizer, and validator
versions. Running QA does not overwrite lesson media, narration caches,
production manifests, knowledge entries, or review history. Technical QA is
separate from parent approval.
