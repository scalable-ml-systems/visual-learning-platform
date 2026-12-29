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
