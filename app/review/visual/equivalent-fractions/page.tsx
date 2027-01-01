import VisualLessonPlayer from "../../../../components/VisualLessonPlayer";
import content from "../../../../lessons/equivalent-fractions-video.json";
import {
  CandidateReviewSummary,
  candidateLesson,
} from "../../../../lib/reviewCandidate";
import { visualLessonSchema } from "../../../../lib/visualLessonSchema";

const lesson = visualLessonSchema.parse(content);
const reviewed = candidateLesson(lesson);

export const metadata = {
  title: "Equivalent Fractions · Lesson Review",
  robots: { index: false, follow: false },
};

export default function EquivalentFractionsReviewPage() {
  return (
    <>
      <header className="bg-amber-100 px-6 py-3 font-semibold text-slate-950">
        {reviewed.candidate
          ? `Candidate · ${reviewed.candidate.status} · Human review required`
          : "Existing lesson preview · Human review required"}{" "}
        · {Math.floor(reviewed.lesson.durationSeconds / 60)}:
        {String(Math.floor(reviewed.lesson.durationSeconds % 60)).padStart(
          2,
          "0",
        )}
      </header>
      <CandidateReviewSummary candidate={reviewed.candidate} />
      <VisualLessonPlayer lesson={reviewed.lesson} />
    </>
  );
}
