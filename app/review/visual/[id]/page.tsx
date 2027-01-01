import { notFound } from "next/navigation";
import { Suspense } from "react";
import VisualLessonPlayer from "../../../../components/VisualLessonPlayer";
import {
  CandidateReviewSummary,
  candidateLesson,
} from "../../../../lib/reviewCandidate";
import { catalog } from "../../../../lib/visualCatalog";

export const metadata = {
  title: "Visual lesson review",
  robots: { index: false },
};
type Props = { params: Promise<{ id: string }> };
function stamp(time: number) {
  return `${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, "0")}`;
}
async function Review({ params }: Props) {
  const { id } = await params;
  const entry = catalog.find((e) => e.lesson.id === id);
  if (!entry) notFound();
  const {
    lesson: sourceLesson,
    report,
    timing,
    revision,
    status,
    reviewer,
  } = entry;
  const { lesson, candidate } = candidateLesson(sourceLesson);
  return (
    <>
      <header className="bg-amber-100 px-6 py-3 font-semibold text-slate-950">
        {candidate
          ? `Candidate · ${candidate.status} · Human review required`
          : status === "draft"
            ? "Draft · Human review required"
            : `Approved by ${reviewer}`}{" "}
        · {stamp(lesson.durationSeconds)} · Review notes below the player
      </header>
      <CandidateReviewSummary candidate={candidate} />
      <VisualLessonPlayer lesson={lesson} />
      <article className="mx-auto max-w-5xl space-y-6 p-6 text-lg text-slate-900">
        <h2 className="text-3xl font-bold">Review guide</h2>
        <p>
          Grade {lesson.gradeLevel} · {lesson.curriculumStandard}
        </p>
        <p>{lesson.learningObjective}</p>
        <p>
          {report.wordCount} spoken words · Longest sentence is {report.longest}{" "}
          words. Check reading level, definitions, units and the reasoning
          behind each step.
        </p>
        <p>
          Listen for pronunciation and pauses. Watch each cue with captions on.
          Check that labels remain readable and each change matches the spoken
          explanation.
        </p>
        <h3 className="text-2xl font-bold">Educational accuracy</h3>
        <p>
          Source matches are text comparisons. A person must check the meaning
          of every claim, the standard and the examples.
        </p>
        <ul className="list-disc space-y-2 pl-6">
          {report.issues.map((issue) => (
            <li key={issue}>{issue}</li>
          ))}
        </ul>
        <h3 className="text-2xl font-bold">
          Storyboard and reference material
        </h3>
        {lesson.scenes.map((scene, i) => (
          <section
            key={scene.title}
            className="space-y-4 border-t border-slate-300 pt-4"
          >
            <h4 className="text-xl font-bold">{scene.title}</h4>
            {scene.storyboard?.map((beat, j) => {
              const ref = report.curriculum.references.find(
                (r) => r.id === beat.reference,
              );
              return (
                <div key={beat.action} className="space-y-1">
                  <p>
                    <strong>{timing[i][j].map(stamp).join(" – ")}</strong>{" "}
                    {scene.lines[j]}
                  </p>
                  <p>{beat.visual}</p>
                  <p className="text-slate-600">
                    {ref?.source} · {ref?.id} · {ref?.text}
                  </p>
                </div>
              );
            })}
          </section>
        ))}
        <h3 className="text-2xl font-bold">
          Verbal review and expected answers
        </h3>
        {lesson.reviewQuestions?.map((q, i) => (
          <div key={q}>
            <strong>{q}</strong>
            <p>{lesson.expectedAnswers?.[i]}</p>
          </div>
        ))}
        <p className="break-all">
          Review revision <code>{revision}</code>
        </p>
      </article>
    </>
  );
}
export default function Page(props: Props) {
  return (
    <Suspense fallback={null}>
      <Review {...props} />
    </Suspense>
  );
}
