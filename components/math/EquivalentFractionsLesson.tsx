import { motion } from "motion/react";
import { useEffect, useState } from "react";
import type { FractionsLesson } from "../../lib/lessonSchema";
import { type Fraction, repartition, simplify } from "../../lib/math/fractions";
import FractionPizza from "./FractionPizza";

const finalStage = 5;
const termColors = ["text-cyan-800", "text-amber-800", "text-indigo-800"];
const peopleColors = ["text-teal-800", "text-violet-800"];

function Stacked({
  value,
  animate = false,
}: {
  value: Fraction;
  animate?: boolean;
}) {
  return (
    <span
      role="math"
      aria-label={`${value.numerator} over ${value.denominator}`}
      className="inline-grid min-w-9 text-center align-middle text-2xl font-bold leading-tight tabular-nums"
    >
      <span
        className={`border-b-2 border-white text-cyan-200 ${animate ? "pizza-numerator" : ""}`}
      >
        {value.numerator}
      </span>
      <span className={`text-amber-200 ${animate ? "pizza-denominator" : ""}`}>
        {value.denominator}
      </span>
    </span>
  );
}

function emphasis(active: boolean) {
  return active
    ? "rounded bg-amber-200 px-0.5 underline decoration-2 underline-offset-4"
    : "";
}

export default function EquivalentFractionsLesson({
  lesson,
}: {
  lesson: FractionsLesson;
}) {
  const [gregory, alex] = lesson.people;
  const [frame, setFrame] = useState({ stage: 0 });
  const { stage } = frame;
  const [reduced, setReduced] = useState(false);

  const [selection, setSelection] = useState<number | null>(null);
  const explored = selection !== null;
  const count = selection ?? alex.denominator;
  const model = repartition(alex, count);
  const { comparison } = lesson;
  const size =
    count === alex.denominator
      ? comparison.same
      : count > alex.denominator
        ? comparison.more
        : comparison.fewer;
  const description = (
    model.numerator === 1 ? comparison.single : comparison.shaded
  )
    .replace("{numerator}", String(model.numerator))
    .replace("{denominator}", String(count));
  const done = stage === finalStage;

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    function update() {
      setReduced(media.matches);
      if (media.matches) setFrame({ stage: finalStage });
    }
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (done || reduced) return;
    const next = window.setTimeout(
      () => setFrame({ stage: frame.stage + 1 }),
      850,
    );
    return () => window.clearTimeout(next);
  }, [frame, done, reduced]);

  return (
    <main className="grid min-h-dvh md:grid-cols-[35%_65%]">
      <section
        aria-label="Understand the problem"
        className="min-w-0 space-y-2 bg-slate-50 p-4 text-lg leading-snug text-slate-900 lg:px-5 lg:text-[22px] lg:leading-tight"
      >
        <h1 className="text-3xl font-bold tracking-tight lg:text-4xl">
          {lesson.title}
        </h1>
        <p>
          {lesson.opening}{" "}
          <strong className={emphasis(stage === 0)}>{lesson.sameSize}</strong>.
        </p>
        {lesson.people.map((person, index) => {
          const parts = lesson.story.map((part) =>
            part
              .replace("{name}", person.name)
              .replace("{total}", String(person.denominator))
              .replace("{eaten}", String(person.numerator)),
          );
          return (
            <p key={person.name}>
              {parts[0]}
              <strong
                className={`${peopleColors[index]} ${emphasis(stage === index + 1)}`}
              >
                {parts[1]}
              </strong>
              {parts[2]}
              <strong
                className={`${peopleColors[index]} ${emphasis(stage === index + 3)}`}
              >
                {parts[3]}
              </strong>
              {parts[4]}
            </p>
          );
        })}
        <p className="text-2xl font-bold">{lesson.question}</p>
        <div className="border-t border-slate-300 pt-2">
          <h2 className="text-xl lg:text-2xl font-bold">{lesson.known}</h2>
          <table className="mt-1 w-full text-center tabular-nums">
            <thead>
              <tr>
                <td />
                {lesson.people.map((p, i) => (
                  <th scope="col" key={p.name} className={peopleColors[i]}>
                    {p.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(
                [
                  ["denominator", lesson.totalLabel],
                  ["numerator", lesson.eatenLabel],
                ] as const
              ).map(([key, label]) => (
                <tr key={key} className="border-t border-slate-200">
                  <th className="text-left font-medium" scope="row">
                    {label}
                  </th>
                  {lesson.people.map((p) => (
                    <td key={p.name}>{p[key]}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          <h2 className="text-xl lg:text-2xl font-bold">{lesson.goal}</h2>
          <p>{lesson.task}</p>
        </div>
        {explored && (
          <div className="border-t border-slate-300 pt-2">
            <h2 className="text-xl lg:text-2xl font-bold">{lesson.remember}</h2>
            <dl className="space-y-1">
              {lesson.definitions.map(({ term, meaning }, i) => (
                <motion.div
                  key={term}
                  initial={reduced ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{
                    duration: reduced ? 0 : 0.25,
                    delay: reduced ? 0 : i * 0.35,
                  }}
                >
                  <dt className={`inline font-bold ${termColors[i]}`}>
                    {term}
                  </dt>{" "}
                  <dd className="inline">{meaning}</dd>
                </motion.div>
              ))}
            </dl>
          </div>
        )}
      </section>
      <section
        aria-label="Explore"
        className="flex min-w-0 flex-col gap-2 bg-slate-900 p-4 text-lg text-white lg:px-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="size-5 rounded border border-cyan-200 bg-[repeating-linear-gradient(125deg,#164e63_0_5px,#67e8f9_5px_7px)]" />
            {lesson.legend}
          </div>
          <button
            type="button"
            className="min-h-11 rounded-lg border border-slate-400 px-4 font-semibold hover:bg-slate-700 focus-visible:outline-4"
            onClick={() => {
              setSelection(null);
              setFrame({ stage: reduced ? finalStage : 0 });
            }}
          >
            {lesson.replay}
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3 text-center">
          {lesson.people.map(({ name }, index) => {
            const value = index ? model : gregory;
            return (
              <figure key={name}>
                <figcaption
                  className={`text-2xl font-bold ${index ? "text-violet-300" : "text-teal-300"}`}
                >
                  {name}
                </figcaption>
                <FractionPizza
                  value={value}
                  name={name}
                  divided={stage >= index + 1}
                  highlight={stage >= index + 3}
                  exploring={index === 1 && explored}
                  reduced={reduced}
                />
                <div className="flex min-h-16 items-center justify-center gap-2">
                  {done && (
                    <>
                      {index && explored ? lesson.model : lesson.amount}
                      <Stacked
                        key={value.denominator}
                        value={value}
                        animate={index === 1 && explored && !reduced}
                      />
                    </>
                  )}
                </div>
              </figure>
            );
          })}
        </div>
        <div className="rounded-xl bg-slate-800 px-4 py-2">
          <label
            htmlFor="slices"
            className="block font-semibold text-violet-200"
          >
            {lesson.explore}{" "}
            <span className="block font-normal text-white lg:inline">
              {lesson.slider}
            </span>
          </label>
          <input
            type="range"
            id="slices"
            aria-valuetext={
              done
                ? `${count} equal slices, ${model.numerator} eaten`
                : `${count} equal slices`
            }
            min={lesson.divisions[0]}
            max={lesson.divisions[lesson.divisions.length - 1]}
            step={lesson.divisions[1] - lesson.divisions[0]}
            value={count}
            onChange={(e) => {
              setSelection(e.currentTarget.valueAsNumber);
              setFrame({ stage: finalStage });
            }}
            className="block h-11 w-full cursor-pointer accent-violet-300 focus-visible:outline-2 focus-visible:outline-white"
          />
          <div aria-hidden="true" className="flex justify-between px-1">
            {lesson.divisions.map((n) => (
              <span
                key={n}
                className={
                  n === count
                    ? "font-bold text-violet-200 underline underline-offset-4"
                    : ""
                }
              >
                {n}
              </span>
            ))}
          </div>
        </div>
        <div aria-live="polite" aria-atomic="true" className="text-center">
          {!explored ? (
            <p className="text-xl font-semibold">{lesson.think}</p>
          ) : (
            <>
              <div className="flex items-center justify-center gap-4 rounded-xl bg-slate-800 px-3 py-2">
                <Stacked value={model} />
                <p className="text-left">
                  <strong>{size}</strong> {description}
                </p>
              </div>
              <p className="mt-2 font-semibold text-slate-300">
                {lesson.original}
              </p>
              <div className="my-1 flex items-center justify-center gap-4 text-2xl">
                <Stacked value={gregory} />=<Stacked value={alex} />=
                <Stacked value={simplify(alex)} />
              </div>
              <p className="text-xl font-semibold text-teal-200">
                {lesson.answer}
              </p>
              <p className="mt-1">
                <strong>{lesson.why}</strong> {lesson.reason}
              </p>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
