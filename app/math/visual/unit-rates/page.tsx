import VisualLessonPlayer from "../../../../components/VisualLessonPlayer";
import content from "../../../../lessons/unit-rates-video.json";
import { visualLessonSchema } from "../../../../lib/visualLessonSchema";

const lesson = visualLessonSchema.parse(content);
export const metadata = { title: `Unit Rates | Visual Math` };

export default function LessonPage() {
  return <VisualLessonPlayer lesson={lesson} />;
}
