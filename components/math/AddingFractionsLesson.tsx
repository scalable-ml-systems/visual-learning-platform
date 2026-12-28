import { useEffect, useState } from "react";
import type { AdditionLesson } from "../../lib/lessonSchema";
import { addFractions, type Fraction } from "../../lib/math/fractions";
import MeasuringContainer from "./MeasuringContainer";

function Amount({ value }: { value: Fraction }) {
  if (value.denominator === 1) return <strong>{value.numerator}</strong>;
  return (
    <span
      role="math"
      aria-label={`${value.numerator} over ${value.denominator}`}
      className="inline-grid min-w-[1.15em] text-center align-middle font-bold leading-none tabular-nums"
    >
      <span className="border-b-2 border-current pb-0.5">
        {value.numerator}
      </span>
      <span className="pt-0.5">{value.denominator}</span>
    </span>
  );
}

function Problem({ lesson: l }: { lesson: AdditionLesson }) {
  return (
    <section
      aria-label="Understand the problem"
      className="min-w-0 space-y-3 bg-slate-50 p-5 text-lg leading-snug text-slate-900 lg:text-xl"
    >
      <h1 className="text-3xl font-bold tracking-tight">{l.title}</h1>
      <p>
        {l.story[0]}{" "}
        <span className="text-sky-800">
          <Amount value={l.morning} />
        </span>{" "}
        {l.story[1]}{" "}
        <span className="text-teal-800">
          <Amount value={l.afternoon} />
        </span>{" "}
        {l.story[2]}
      </p>
      <p className="text-2xl font-bold">{l.question}</p>
      <div className="border-t border-slate-300 pt-2">
        <h2 className="font-bold">{l.known}</h2>
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
          <span className="text-sky-800">
            {l.labels[0]} <Amount value={l.morning} /> liter
          </span>
          <span className="text-teal-800">
            {l.labels[1]} <Amount value={l.afternoon} /> liter
          </span>
        </div>
      </div>
      <div>
        <h2 className="font-bold">{l.goal}</h2>
        <p>{l.task}</p>
      </div>
      <div>
        <h2 className="font-bold">{l.operation}</h2>
        <p>{l.why}</p>
      </div>
      <div className="border-t border-slate-300 pt-2">
        <h2 className="mb-1 text-xl font-bold">{l.remember}</h2>
        <dl className="space-y-1">
          {l.definitions.map(({ term, meaning }) => (
            <div key={term}>
              <dt className="inline font-bold text-indigo-800">{term}</dt>{" "}
              <dd className="inline">{meaning}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 font-semibold text-indigo-900">{l.rule}</p>
      </div>
    </section>
  );
}

function describe(lesson: AdditionLesson, sum: Fraction, added: number) {
  const f = lesson.feedback;
  const extra = sum.numerator - sum.denominator;
  const text =
    added === 0 ? f.none : extra < 0 ? f.less : extra === 0 ? f.whole : f.more;
  return text
    .replace("{added}", String(added))
    .replace("{total}", String(sum.numerator))
    .replace("{start}", String(sum.numerator - added))
    .replace("{extra}", extra === 1 ? f.oneExtra : f.twoExtra);
}

export default function AddingFractionsLesson({
  lesson,
}: {
  lesson: AdditionLesson;
}) {
  const { morning, afternoon, labels, steps } = lesson;
  const [selection, setSelection] = useState<number | null>(null);
  const [frame, setFrame] = useState({ stage: 0 });
  const [reduced, setReduced] = useState(false);
  const last = steps.length - 1;
  const stage = frame.stage;
  const exploring = selection !== null;
  const current = { ...afternoon, numerator: selection ?? afternoon.numerator };
  const { left, right, sum, simplified } = addFractions(morning, current);
  const extension = sum.numerator > sum.denominator;
  const empty = { numerator: 0, denominator: sum.denominator };
  const converted = stage >= 4;
  const combining = stage === 5;
  const complete = stage === last;
  const measured = [converted ? left : morning, right, sum];
  const show = [stage >= 1, stage >= 2, complete];

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    function update() {
      setReduced(media.matches);
      if (media.matches) setFrame({ stage: last });
    }
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [last]);

  useEffect(() => {
    if (complete || reduced) return;
    const next = window.setTimeout(
      () => setFrame({ stage: frame.stage + 1 }),
      frame.stage === 0 ? 600 : frame.stage >= 3 ? 2500 : 1700,
    );
    return () => window.clearTimeout(next);
  }, [frame, complete, reduced]);

  return (
    <main className="grid min-h-dvh md:grid-cols-[35%_65%]">
      <Problem lesson={lesson} />
      <section
        aria-label="Explore"
        className="flex min-w-0 flex-col justify-center gap-4 bg-slate-900 p-4 text-lg text-white lg:px-8"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xl font-bold">
            {exploring ? lesson.explore : lesson.original}
          </h2>
          <button
            type="button"
            className="min-h-11 rounded-lg border border-slate-400 px-4 hover:bg-slate-700 focus-visible:outline-4"
            onClick={() => {
              setSelection(null);
              setFrame({ stage: reduced ? last : 0 });
            }}
          >
            {lesson.replay}
          </button>
        </div>
        <div className="grid grid-cols-3 items-start gap-1 text-center">
          {labels.map((label, i) => (
            <figure
              key={label}
              className={["text-sky-300", "text-teal-300", "text-amber-200"][i]}
            >
              <figcaption className="font-bold text-base sm:text-xl lg:text-2xl">
                {label}
              </figcaption>
              <MeasuringContainer
                label={label}
                parts={
                  i === 0 && stage < 3 ? morning.denominator : sum.denominator
                }
                extension={extension && i === 2}
                expandedScale={extension}
                combining={combining}
                blue={
                  (i === 0 && stage >= 1) || (i === 2 && stage >= 5)
                    ? left
                    : empty
                }
                teal={
                  (i === 1 && stage >= 2) || (i === 2 && stage >= 5)
                    ? right
                    : empty
                }
              />
              <div className="flex min-h-14 items-center justify-center gap-1 text-xl">
                {show[i] && (
                  <>
                    <Amount value={measured[i]} /> L
                  </>
                )}
              </div>
            </figure>
          ))}
        </div>
        <div
          aria-live="polite"
          aria-atomic="true"
          className="rounded-2xl bg-slate-800 p-3 text-center"
        >
          <div className="flex min-h-16 flex-wrap items-center justify-center gap-2 text-2xl lg:gap-4 lg:text-3xl">
            <span className="text-sky-300">
              <Amount value={morning} />
            </span>
            {stage === 4 ? (
              <>
                <span>=</span>
                <span className="rounded-lg bg-sky-950 p-1 text-sky-200 ring-2 ring-sky-300">
                  <Amount value={left} />
                </span>
              </>
            ) : (
              <>
                <span>+</span>
                <span className="text-teal-300">
                  <Amount value={current} />
                </span>
                {stage >= 5 && (
                  <>
                    <span>=</span>
                    <span className="text-sky-300">
                      <Amount value={left} />
                    </span>
                    <span>+</span>
                    <span className="text-teal-300">
                      <Amount value={right} />
                    </span>
                  </>
                )}
              </>
            )}
            {complete && (
              <>
                <span>=</span>
                <span className="text-amber-200">
                  <Amount value={sum} />
                </span>
                {simplified.denominator !== sum.denominator && (
                  <>
                    ={" "}
                    <span className="text-amber-200">
                      <Amount value={simplified} />
                    </span>
                  </>
                )}
                <span className="text-xl">
                  {extension ? "liters" : "liter"}
                </span>
              </>
            )}
          </div>
          <p className="mx-auto mt-2 max-w-xl text-xl leading-snug">
            {exploring ? describe(lesson, sum, right.numerator) : steps[stage]}
          </p>
        </div>
        <label className="block font-semibold text-teal-200">
          {lesson.slider}
          <input
            type="range"
            min={0}
            max={afternoon.denominator}
            step={1}
            value={current.numerator}
            aria-label={lesson.slider}
            aria-valuetext={`${current.numerator} over ${current.denominator} liter`}
            onChange={(e) => {
              setSelection(e.currentTarget.valueAsNumber);
              setFrame({ stage: last });
            }}
            className="block h-11 w-full cursor-pointer accent-teal-300 focus-visible:outline-2 focus-visible:outline-white"
          />
          <span aria-hidden="true" className="flex justify-between text-xl">
            {Array.from(
              { length: afternoon.denominator + 1 },
              (_, numerator) => (
                <span
                  key={String(numerator)}
                  className={
                    current.numerator === numerator
                      ? "rounded bg-teal-200 px-1 text-slate-950"
                      : "px-1 text-white"
                  }
                >
                  <Amount
                    value={{ numerator, denominator: afternoon.denominator }}
                  />
                </span>
              ),
            )}
          </span>
        </label>
      </section>
    </main>
  );
}
