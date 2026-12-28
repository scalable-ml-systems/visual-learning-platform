import Link from "next/link";
import { approved } from "../../lib/visualCatalog";

export default function Catalog() {
  return (
    <main className="mx-auto max-w-4xl space-y-5 p-8 text-xl">
      <h1 className="text-3xl font-bold">Visual lessons</h1>
      {approved.length === 0 && <p>No approved lessons yet.</p>}
      <ul>
        {approved.map(({ lesson }) => (
          <li key={lesson.id} className="border-t border-slate-300 py-4">
            <Link
              className="font-semibold text-teal-800 underline"
              href={`/visual/${lesson.id}`}
            >
              {lesson.title}
            </Link>
            <p>
              {lesson.subject} · Grade {lesson.gradeLevel}
            </p>
          </li>
        ))}
      </ul>
    </main>
  );
}
