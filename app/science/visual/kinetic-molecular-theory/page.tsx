import { notFound } from "next/navigation";
import VisualLessonPlayer from "../../../../components/VisualLessonPlayer";
import { catalog } from "../../../../lib/visualCatalog";

export const metadata = {
  title: "Kinetic Molecular Theory | Physical Science",
  robots: { index: false },
};

export default function KineticMolecularTheoryPage() {
  const entry = catalog.find(
    ({ lesson }) => lesson.id === "kinetic-molecular-theory",
  );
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
