"use client";

import { useState } from "react";
import type { VisualLesson } from "../lib/visualLessonSchema";

function Paragraph({
  parts,
  color,
}: {
  parts: VisualLesson["importantInformation"][number];
  color?: string;
}) {
  return (
    <p>
      {parts.map((part) =>
        typeof part === "string" ? (
          part
        ) : (
          <strong key={part.strong} className={color}>
            {part.strong}
          </strong>
        ),
      )}
    </p>
  );
}

function normalizeParagraph(
  value: string | VisualLesson["importantInformation"][number],
) {
  const text =
    typeof value === "string"
      ? value
      : value
          .map((part) => (typeof part === "string" ? part : part.strong))
          .join("");
  return text
    .normalize("NFKC")
    .toLocaleLowerCase("en-US")
    .replace(/[’‘]/g, "'")
    .replace(/[.!?;:,]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export default function VisualLessonPlayer({
  lesson,
}: {
  lesson: VisualLesson;
}) {
  const [review, setReview] = useState(false);
  const [error, setError] = useState("");
  const { wordProblem, concept } = lesson;
  const compact = lesson.vocabulary.length > 4;
  const problemContext = wordProblem
    ? normalizeParagraph(wordProblem.context)
    : null;
  const repeatedProblemQuestion = Boolean(
    wordProblem && normalizeParagraph(wordProblem.question) === problemContext,
  );
  const importantInformation = lesson.importantInformation
    .map((parts, index) => ({ parts, index }))
    .filter(({ parts }) => normalizeParagraph(parts) !== problemContext);
  return (
    <main className="grid min-h-dvh md:grid-cols-[35%_65%]">
      <section
        aria-label="Learn"
        className={
          compact
            ? "min-w-0 space-y-3 bg-slate-50 p-5 text-lg leading-snug text-slate-900 lg:p-6"
            : "min-w-0 space-y-4 bg-slate-50 p-5 text-lg leading-snug text-slate-900 lg:p-7 lg:text-xl"
        }
      >
        <h1 className="text-3xl font-bold tracking-tight lg:text-4xl">
          {lesson.title}
        </h1>
        {wordProblem && <Paragraph parts={wordProblem.context} />}
        {importantInformation.map(({ parts, index }) => (
          <Paragraph
            key={JSON.stringify(parts)}
            parts={parts}
            color={index % 2 ? "text-violet-800" : "text-teal-800"}
          />
        ))}
        {wordProblem && !repeatedProblemQuestion && (
          <h2 className="text-2xl font-bold">{wordProblem.question}</h2>
        )}
        <div className="space-y-2 border-t border-slate-300 pt-4">
          <h2 className="text-xl font-bold">{concept.term}</h2>
          <p>{concept.meaning}</p>
          <p>{concept.explanation}</p>
        </div>
        {lesson.vocabularyHeading && (
          <h2 className="border-t border-slate-300 pt-3 text-xl font-bold">
            {lesson.vocabularyHeading}
          </h2>
        )}
        <dl
          className={
            compact ? "space-y-2" : "space-y-3 border-t border-slate-300 pt-4"
          }
        >
          {lesson.vocabulary.map(({ term, meaning }, i) => (
            <div key={term}>
              <dt
                className={
                  compact
                    ? "inline font-bold text-teal-800"
                    : i % 2
                      ? "font-bold text-amber-800"
                      : "font-bold text-teal-800"
                }
              >
                {term}
              </dt>{" "}
              <dd className={compact ? "inline" : undefined}>{meaning}</dd>
            </div>
          ))}
        </dl>
        {review && lesson.reviewQuestions && (
          <details className="border-t border-slate-300 pt-4">
            <summary className="cursor-pointer font-bold">
              Talk it through
            </summary>
            <ul className="list-disc space-y-2 pl-6">
              {lesson.reviewQuestions.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ul>
          </details>
        )}
      </section>
      <section
        aria-label="Explore"
        className="flex min-w-0 flex-col justify-center bg-[#101b31] text-white"
      >
        <video
          ref={(node) => {
            if (node?.error) setError("The video is unavailable.");
          }}
          className="aspect-[10/7] w-full"
          controls
          playsInline
          preload="metadata"
          poster={lesson.poster}
          aria-label={lesson.title}
          aria-describedby="visual-help"
          src={lesson.video}
          onPause={() => setReview(true)}
          onEnded={() => setReview(true)}
          onPlay={() => setReview(false)}
          onError={() => setError("The video is unavailable.")}
        >
          <track
            kind="captions"
            srcLang="en"
            label="English"
            src={lesson.captions}
            onError={() => setError("Captions are unavailable.")}
          />
        </video>
        <p className="sr-only" id="visual-help">
          {lesson.learningObjective} Mute for guided learning.{" "}
          {lesson.reviewQuestions &&
            "Pause for verbal review in the Learn panel."}
        </p>
        {error && (
          <div className="p-5 text-lg">
            <p role="alert">{error}</p>
            <details>
              <summary>Read the narration</summary>
              {lesson.scenes.map((scene) => (
                <p key={scene.title}>{scene.lines.join(" ")}</p>
              ))}
            </details>
          </div>
        )}
      </section>
    </main>
  );
}
