import { z } from "zod";
import video from "../../../../lessons/equivalent-fractions-video.json";
import { loadLesson } from "../../../../lib/loadLesson";

export const metadata = { title: "Equivalent Fractions | Visual Math" };

export default function VisualFractionsPage() {
  const lesson = loadLesson("equivalent-fractions");
  if (!("people" in lesson) || lesson.id !== "equivalent-fractions")
    throw new Error("Expected fractions lesson");
  const { concept } = z.object({ concept: z.string().min(1) }).parse(video);
  const [numerator, denominator, equivalent] = lesson.definitions;

  return (
    <main className="grid min-h-dvh md:grid-cols-[35%_65%]">
      <section
        aria-label="Learn"
        className="min-w-0 space-y-4 bg-slate-50 p-5 text-lg leading-snug text-slate-900 lg:p-7 lg:text-xl"
      >
        <h1 className="text-3xl font-bold tracking-tight lg:text-4xl">
          {lesson.title}
        </h1>
        <p>
          {lesson.opening} <strong>{lesson.sameSize}</strong>.
        </p>
        {lesson.people.map((person, index) => (
          <p key={person.name}>
            {lesson.story.map((part, i) => {
              const text = part
                .replace("{name}", person.name)
                .replace("{total}", String(person.denominator))
                .replace("{eaten}", String(person.numerator));
              return i === 1 || i === 3 ? (
                <strong
                  key={part}
                  className={index ? "text-violet-800" : "text-teal-800"}
                >
                  {text}
                </strong>
              ) : (
                text
              );
            })}
          </p>
        ))}
        <h2 className="text-2xl font-bold">{lesson.question}</h2>
        <div className="space-y-2 border-t border-slate-300 pt-4">
          <h2 className="text-xl font-bold">{equivalent.term}</h2>
          <p>{equivalent.meaning}</p>
          <p>{concept}</p>
        </div>
        <dl className="space-y-3 border-t border-slate-300 pt-4">
          {[numerator, denominator].map(({ term, meaning }, i) => (
            <div key={term}>
              <dt
                className={
                  i ? "font-bold text-amber-800" : "font-bold text-teal-800"
                }
              >
                {term}
              </dt>
              <dd>{meaning}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section
        aria-label="Explore"
        className="flex min-w-0 items-center bg-[#101b31]"
      >
        <video
          className="aspect-video w-full"
          controls
          playsInline
          preload="metadata"
          poster="/videos/equivalent-fractions.jpg"
          aria-label={lesson.task}
          src="/videos/equivalent-fractions.mp4"
        >
          <track
            kind="captions"
            srcLang="en"
            label="English"
            src="/videos/equivalent-fractions.vtt"
          />
        </video>
      </section>
    </main>
  );
}
