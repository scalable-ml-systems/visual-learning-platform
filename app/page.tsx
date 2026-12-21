import LessonPlayer from "../components/LessonPlayer";
import { loadLesson } from "../lib/loadLesson";

export default function Home() {
  try {
    const lesson = loadLesson("forces-and-motion");

    return <LessonPlayer lesson={lesson} />;
  } catch (error) {
    console.error(error);

    return <p>Unable to load this lesson.</p>;
  }
}
