import VisualLessonPlayer from "../../../../components/VisualLessonPlayer";
import content from "../../../../lessons/comparing-unit-prices-video.json";
import { visualLessonSchema } from "../../../../lib/visualLessonSchema";

const lesson = visualLessonSchema.parse(content);
export const metadata = { title: `Comparing Unit Prices | Visual Math` };

export default function LessonPage() {
  return <VisualLessonPlayer lesson={lesson} />;
}
