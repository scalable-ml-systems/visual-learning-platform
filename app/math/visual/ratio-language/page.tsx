import VisualLessonPlayer from "../../../../components/VisualLessonPlayer";
import content from "../../../../lessons/ratio-language-video.json";
import { visualLessonSchema } from "../../../../lib/visualLessonSchema";

const lesson = visualLessonSchema.parse(content);
export const metadata = { title: `Understanding Ratios | Visual Math` };

export default function LessonPage() {
  return <VisualLessonPlayer lesson={lesson} />;
}
