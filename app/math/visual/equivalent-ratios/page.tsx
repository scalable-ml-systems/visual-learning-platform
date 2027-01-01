import VisualLessonPlayer from "../../../../components/VisualLessonPlayer";
import content from "../../../../lessons/equivalent-ratios-video.json";
import { visualLessonSchema } from "../../../../lib/visualLessonSchema";

const lesson = visualLessonSchema.parse(content);
export const metadata = { title: `Equivalent Ratios | Visual Math` };

export default function LessonPage() {
  return <VisualLessonPlayer lesson={lesson} />;
}
