import "./water.css";
import LessonPlayer from "../../../components/LessonPlayer";
import { loadLesson } from "../../../lib/loadLesson";

export const metadata = {
  title: "Adding Fractions with Unlike Denominators | Math",
};
export default function AddingFractionsPage() {
  return <LessonPlayer lesson={loadLesson("adding-fractions")} />;
}
