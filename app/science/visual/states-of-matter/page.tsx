import { notFound } from "next/navigation";
import VisualLessonPlayer from "../../../../components/VisualLessonPlayer";
import { catalog } from "../../../../lib/visualCatalog";

export const metadata = {
  title: "Three States of Matter | Physical Science",
  robots: { index: false },
};

export default function StatesOfMatterPage() {
  const entry = catalog.find(({ lesson }) => lesson.id === "states-of-matter");
  if (!entry) notFound();
  const { expectedAnswers: _answers, ...lesson } = entry.lesson;
  return (
    <>
      {entry.status === "draft" && (
        <header className="bg-amber-100 px-5 py-2 font-semibold text-slate-950">
          Draft preview · Grade 8 Physical Science
        </header>
      )}
      <VisualLessonPlayer lesson={lesson} />
    </>
  );
}
