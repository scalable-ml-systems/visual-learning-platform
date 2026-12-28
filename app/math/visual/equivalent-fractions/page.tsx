import VisualLessonPlayer from "../../../../components/VisualLessonPlayer";
import content from "../../../../lessons/equivalent-fractions-video.json";
import { visualLessonSchema } from "../../../../lib/visualLessonSchema";

const lesson = visualLessonSchema.parse(content);
export const metadata = { title: `${lesson.title} | Visual ${lesson.subject}` };

export default function VisualFractionsPage() {
  return <VisualLessonPlayer lesson={lesson} />;
}
