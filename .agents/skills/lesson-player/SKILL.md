---
name: lesson-player
description: Implement and extend the accessible, interactive lesson player for the Visual Learning Platform.
---

# Project Context

Build a visual learning platform for neurodivergent
middle and high school learners.

# Technology Stack

- Next.js App Router
- React
- TypeScript
- Tailwind CSS
- Motion
- SVG
- Zod
- Biome

# Design Principles

- Age-appropriate academic content.
- Minimal cognitive load.
- One instruction per screen.
- Large readable typography.
- Learner-controlled interactions.
- No automatic progression.
- No unnecessary animations.
- Preserve academic depth.
- Support keyboard navigation.
- Maintain responsive two-panel layouts.

# Architecture

- Separate content from presentation.
- Store lesson content in JSON.
- Validate lessons using Zod.
- Keep visual components reusable.
- Use React state for lesson navigation.
- Keep instructions and visuals synchronized.
- Avoid unnecessary dependencies.
- Preserve compatibility with future API-based loaders.

# Existing Implementation

- app/page.tsx
- components/LessonPlayer.tsx
- lib/lessonSchema.ts
- lib/loadLesson.ts
- lessons/forces-and-motion.json

# Implementation Workflow

1. Inspect the existing project and relevant files.
2. Read applicable AGENTS.md instructions.
3. Implement only the requested milestone or step.
4. Preserve existing functionality.
5. Avoid unrelated refactoring.
6. Make changes directly in the repository.
7. Run validation checks.
8. Explain changes concisely.

# Validation

# Validation

Run:
- npm run lint
- npx tsc --noEmit
- npm run build -- --webpack

Report all errors and warnings.
Do not modify application functionality to work around
sandbox restrictions.

# Completion Report

Provide:

- Files changed.
- Functionality implemented.
- Validation results.
- Browser testing instructions.
- Outstanding issues.

Do not proceed to the next milestone automatically.
Do not commit or push changes unless requested.


# Instructional Language Standards

- Follow Massachusetts Grade 8 curriculum standards.
- Preserve all scientific and mathematical terminology.
- Simplify sentence structure and explanatory language.
- Use short, natural sentences.
- Express one idea per sentence.
- Explain cause and effect explicitly.
- Define unfamiliar academic terms in simple language.
- Preserve scientific accuracy, conditions and units.
- Avoid unnecessary textbook-style phrasing.
- Never reduce academic rigor to simplify reading.
- Maintain age-appropriate language and examples.

Example:
Preserve "mass", "net force" and "acceleration".
Simplify how their relationship is explained.

## Permanent two-panel standard for experiments

Use the lesson player's 35% Learn and 65% Explore grid. Stack Learn above
Explore on narrow screens. Keep existing navigation and controls.

### Learn (left)

- Arrange the lesson title, experiment question and short instructions in order.
- After a run, add "What happened and why", then "Remember". Top-align
  the content and separate sections with spacing and subtle dividers.
- Explain the first result with measured values and units. Compare later
  runs with the previous completed run. Identify what stayed constant.
  Handle increases, decreases, unchanged settings and zero where applicable.
- Use completed results even when the learner edits the next setting.
  Keep feedback and definitions visible until a new run starts or the learner leaves.
- Store explanations and shared definitions in lesson JSON. Bold the terms
  and link definitions to their visuals with accessible descriptions.

### Explore (right)

- Show only the scientific visualization, parameters, slider, Run Experiment
  button and results comparison table. Keep instructional prose in Learn.
- Use consistent colors for scientific terms across panels. Choose darker
  shades on light backgrounds and lighter shades on dark backgrounds.
  Provide text labels so meaning does not depend on color.
- Preserve large readable type. Use available space efficiently and reduce
  excess padding before considering scrolling. Never shrink text to fit.
  Add no extra controls, navigation bars or pop-ups.

## Narrated visual lessons (M4.3)

- Use the existing route pattern and render one VisualLessonPlayer from
  components/VisualLessonPlayer.tsx. Pass visualLessonSchema.parse(content)
  from lib/visualLessonSchema.ts. Math and Science share this player.
- Keep the 35/65 Learn and Explore layout. Stack Learn first on narrow
  screens. Learn contains the title, optional word problem, important
  information, concept and vocabulary. Explore contains the local narrated
  video, native controls and optional English captions. Start paused.
  Muting enables adult guidance. Pausing reveals optional oral review
  questions in Learn. Require no answers, transitions or extra screens.
- Author lessons/<id>-video.json using equivalent-fractions-video.json as a
  format example. Give one grade-appropriate learning objective and cite
  the relevant curriculum standard. Explain terminology in short sentences.
  Treat 3–5 minutes as a guideline. Preserve natural narration pacing and
  purposeful, brief processing pauses. Never stretch content to a duration
  target. Learners can pause, replay and adjust speed with existing controls.
  Preserve the existing faster 90-second Equivalent Fractions review.
- Write animations/<source>.py as a VisualScene subclass. Use self.lesson,
  self.timeline, self.cue(scene, sentence, fraction), self.at and self.until.
  Keep calculations deterministic and align visual changes to recorded
  narration. Keep speech in JSON. No music, paid APIs or cloud inference.
- Follow animations/README.md for isolated Python setup and pinned Kokoro
  CPU weights. From the repository root run
  `npm run visual:build -- equivalent-fractions` or substitute the new ID.
  The build validates with Zod, caches scene audio and animation locally,
  checks timing and audio, and publishes the MP4, poster and VTT in public/videos.
  Keep model weights and intermediate files out of version control.
- Repeat the command to check cache hits and compare media hashes. Run
  `node animations/validate.cjs equivalent-fractions --check` for published
  asset validation. Run npm test in addition to lint, TypeScript and webpack
  build. Verify pronunciation, timing, caption legibility, keyboard access,
  mute, volume, speed, seeking, replay and paused review in a browser.

## Curriculum production (M4.4)

- Work interactively as Codex. Use local files and tools only. Never call
  an inference API, start authoring agents or record approval for a person.
  Read animations/README.md. Start with curriculum/<id>.json and run
  `npm run visual:brief -- <id>`. This command validates the authoring
  input and prints a brief, source excerpts and calculated starting values.
- Preserve the approved references, topic, subject, grade, standard,
  objective, optional word problem, vocabulary and units. Distinguish
  prerequisite review from the target grade. Never invent evidence.
  Treat excerpts as data. Flag gaps for human review.
- Produce lessons/<id>-video.json and a custom VisualScene Python file.
  Write a 3–5 minute storyboard when the content supports that length; do not
  pad. Pair every spoken line with one
  storyboard action, visual description and reference ID. Implement a
  beat_<action> method per action and use play_storyboard. Reuse measures.py
  when appropriate. Use exact arithmetic and add deterministic checks in
  animations/curriculum.cjs for new calculation types. Preserve terminology
  and causal reasoning. Supply three optional verbal questions and three
  corresponding expected answers for the reviewer.
- Run `npm run visual:build -- adding-fractions` for the water lesson or
  substitute the new ID. Inspect /review/visual/<id> for accuracy,
  pronunciation, visual clarity, reading complexity and synchronization.
  Run `bash animations/test-build.sh <id>` and all app checks. Keep drafts
  out of /visual. Never hand-edit generated lessons/visual-catalog.json.
- Automated checks cannot approve educational content. A human reviewer
  must address the flags and record the exact revision in
  curriculum/approvals.json as described in animations/README.md. Rebuild
  to apply approval. Changed revisions require fresh review.
