import { notFound } from "next/navigation";
import { Suspense } from "react";
import VisualLessonPlayer from "../../../components/VisualLessonPlayer";
import { approved } from "../../../lib/visualCatalog";

type Props = { params: Promise<{ id: string }> };
async function Lesson({ params }: Props) {
  const { id } = await params;
  const entry = approved.find((e) => e.lesson.id === id);
  if (!entry) notFound();
  const { expectedAnswers: _answers, ...lesson } = entry.lesson;
  return <VisualLessonPlayer lesson={lesson} />;
}
export default function Page(props: Props) {
  return (
    <Suspense fallback={null}>
      <Lesson {...props} />
    </Suspense>
  );
}
