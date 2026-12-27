import "./pizza.css";
import LessonPlayer from "../../../components/LessonPlayer";
import { loadLesson } from "../../../lib/loadLesson";

export const metadata = { title: "Equivalent Fractions | Math" };
export default function EquivalentFractionsPage() {
  return <LessonPlayer lesson={loadLesson("equivalent-fractions")} />;
}
