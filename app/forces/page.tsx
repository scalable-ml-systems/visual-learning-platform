import LessonPlayer from "../../components/LessonPlayer";
import { loadLesson } from "../../lib/loadLesson";

export const metadata = { title: "Forces and Motion | Grade 8" };

export default function ForcesPage() {
  return <LessonPlayer lesson={loadLesson("forces")} />;
}
