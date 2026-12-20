"use client";

import type { Lesson } from "../lib/lessonSchema";

type LessonPlayerProps = {
  lesson: Lesson;
};

export default function LessonPlayer({
  lesson,
}: LessonPlayerProps) {

  const currentLevel = lesson.levels[0];
  const currentStep = currentLevel.steps[0];
  const startPosition = currentStep.visual.from;
  return (
    <div className="grid min-h-screen grid-cols-1 md:grid-cols-[35%_65%]">

      {/* Left panel — Instructions */}
      <section className="flex flex-col justify-center gap-8 bg-slate-100 p-10">
        <h1 className="text-4xl font-bold text-slate-900">
          {lesson.title}
        </h1>

        <p className="text-3xl leading-relaxed text-slate-700">
          {currentStep.instruction}
        </p>
      </section>

      {/* Right panel — Visual */}
      <section className="flex items-center justify-center bg-slate-900 p-8">
        <svg viewBox="0 0 600 300" className="w-full">
          <title>Blue car standing on a road</title>

          {/* Road */}
          <rect x="0" y="210" width="600" height="50" fill="#475569" />
          <g transform={`translate(${startPosition - 180}, 0)`}>
          {/* Car body */}
          <rect x="180" y="140" width="240" height="55"
            rx="15" fill="#3b82f6" />

          {/* Car roof */}
          <path d="M220 140 L255 95 H345 L380 140 Z"
            fill="#3b82f6" />

          {/* Windows */}
          <path d="M235 135 L260 105 H340 L365 135 Z"
            fill="#bae6fd" />

          {/* Wheels */}
          <circle cx="235" cy="190" r="25" fill="#020617" />
          <circle cx="365" cy="190" r="25" fill="#020617" />

          {/* Wheel centers */}
          <circle cx="235" cy="190" r="10" fill="#94a3b8" />
          <circle cx="365" cy="190" r="10" fill="#94a3b8" />
          </g>
        </svg>
      </section>

    </div>
  );
}