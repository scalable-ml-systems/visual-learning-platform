import LessonPlayer from "../../../components/LessonPlayer";
import { loadLesson } from "../../../lib/loadLesson";

export const metadata = { title: "Linear Functions | Grade 8" };

export default function LinearFunctionsPage() {
  return <LessonPlayer lesson={loadLesson("linear-functions")} />;
}
