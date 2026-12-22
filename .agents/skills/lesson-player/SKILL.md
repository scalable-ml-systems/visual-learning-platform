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