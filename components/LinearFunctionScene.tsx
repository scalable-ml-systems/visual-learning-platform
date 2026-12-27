import { useState } from "react";
import type { MathLesson } from "../lib/lessonSchema";
import { rentalSnapshot } from "../lib/math/linearFunction";

type Snapshot = ReturnType<typeof rentalSnapshot>;

function Graph({ data }: { data: Snapshot }) {
  const { points, start, capacity, hours, total } = data;
  const maximum = points.length - 1;
  const x = (hour: number) => `${(100 * hour) / maximum}%`;
  const y = (cost: number) => `${(100 * cost) / capacity}%`;
  return (
    <figure className="min-w-0 rounded-2xl bg-slate-800 px-4 py-3">
      <figcaption className="flex flex-wrap items-center justify-between gap-2 text-lg font-semibold">
        Total cost (y) in dollars
        <span className="rounded-lg bg-slate-950 px-3 py-1 text-sky-200 tabular-nums">
          ({hours}, {total})
        </span>
      </figcaption>
      <div
        role="img"
        aria-label={`Cost by hour. Line from (0, ${start}) to (${maximum}, ${capacity}). Selected point (${hours}, ${total}).`}
        className="relative ml-10 mr-3 mt-5 mb-8 h-[clamp(12rem,32dvh,24rem)] border-b-2 border-l-2 border-slate-300 text-base tabular-nums"
      >
        {points.map((p) => (
          <div
            key={p.x}
            className="absolute inset-y-0 border-l border-slate-500/60"
            style={{ left: x(p.x) }}
          >
            <span className="absolute top-full mt-1 -translate-x-1/2">
              {p.x}
            </span>
          </div>
        ))}
        {Array.from({ length: 6 }, (_, i) => (i * capacity) / 5).map((cost) => (
          <div
            key={cost}
            className="absolute inset-x-0 border-t border-slate-500/60"
            style={{ bottom: y(cost) }}
          >
            <span className="absolute right-full mr-2 -translate-y-1/2">
              {cost}
            </span>
          </div>
        ))}
        <svg
          aria-hidden="true"
          className="absolute inset-0 h-full w-full overflow-visible"
        >
          <title>Rental cost line</title>
          <line
            x1="0"
            y1={y(capacity - start)}
            x2="100%"
            y2="0"
            stroke="#5eead4"
            strokeWidth="4"
          />
        </svg>
        <span
          className="absolute left-0 size-4 -translate-x-1/2 translate-y-1/2 rounded-full bg-amber-300"
          style={{ bottom: y(start) }}
        />
        <span
          className="absolute size-6 -translate-x-1/2 translate-y-1/2 rounded-full border-4 border-white shadow-md motion-safe:transition-[left,bottom] motion-safe:duration-200"
          style={{
            left: x(hours),
            bottom: y(total),
            backgroundColor: hours ? "#0284c7" : "#fcd34d",
          }}
        />
      </div>
      <p className="text-center text-lg font-medium">Hours (x)</p>
    </figure>
  );
}

function CostBar({ data }: { data: Snapshot }) {
  return (
    <section aria-label="Cost breakdown" className="space-y-2">
      <div className="flex flex-wrap justify-between gap-2 text-lg font-semibold">
        <span className="text-amber-300">Starting fee ${data.start}</span>
        <span className="text-teal-300">Hourly charges ${data.extra}</span>
      </div>
      <ol className="flex h-16 overflow-hidden rounded-xl bg-slate-800 text-center font-bold text-slate-950">
        {data.charges.map((amount, index) => {
          const label = index ? `Hour ${index}` : "Starting fee";
          return (
            <li
              key={label}
              className={`flex flex-col items-center justify-center border-r-2 border-slate-900 ${index ? "bg-teal-300" : "bg-amber-300"}`}
              style={{ width: `${(100 * amount) / data.capacity}%` }}
            >
              <span className="sr-only lg:not-sr-only">{label} </span>
              <span>${amount}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Equation({ data }: { data: Snapshot }) {
  const m = <span className="text-teal-300">{data.rate}</span>;
  const b = <span className="text-amber-300">{data.start}</span>;
  return (
    <section
      aria-label="Equation"
      className="flex flex-col justify-center gap-3 rounded-2xl bg-slate-800 p-4 text-center text-2xl font-medium tabular-nums"
    >
      <p>
        y = <span className="text-teal-300">m</span>x +{" "}
        <span className="text-amber-300">b</span>
      </p>
      <p>
        y = {m}x + {b}
      </p>
      <p className="border-t border-slate-600 pt-3">
        y = {m} × <span className="text-sky-300">{data.hours}</span> + {b}
      </p>
      <p className="text-3xl font-bold">y = ${data.total}</p>
    </section>
  );
}

const colors = [
  "text-sky-800",
  "text-slate-950",
  "text-teal-800",
  "text-amber-800",
];

export default function LinearFunctionScene({
  lesson,
}: {
  lesson: MathLesson;
}) {
  const [hours, setHours] = useState(0);
  const { rental, feedback } = lesson;
  const data = rentalSnapshot(rental, hours);
  const fields: Record<string, number> = {
    hours: rental.hours,
    selected: hours,
    start: data.start,
    rate: data.rate,
    extra: data.extra,
    total: data.total,
  };
  const fill = (text: string) =>
    text.replace(/\{(\w+)\}/g, (_, key) => String(fields[key]));
  const charge =
    hours === 0 ? feedback.zero : hours === 1 ? feedback.one : feedback.many;
  const explanation =
    hours === rental.hours
      ? feedback.solution
      : [feedback.start, charge, feedback.total].join(" ");
  return (
    <main className="grid min-h-dvh md:grid-cols-[35%_65%]">
      <section
        aria-label="Learn"
        className="flex flex-col gap-4 bg-slate-100 p-5 text-xl leading-snug text-slate-800 lg:px-7 lg:py-5"
      >
        <h1 className="text-4xl font-bold tracking-tight text-slate-950">
          {lesson.title}
        </h1>
        <p>{fill(lesson.problem)}</p>
        <h2 className="text-2xl font-bold">{fill(lesson.question)}</h2>
        <p className="text-blue-900">{lesson.instruction}</p>
        <p
          aria-live="polite"
          aria-atomic="true"
          className="rounded-xl border-l-4 border-teal-700 bg-teal-50 p-3 font-medium text-teal-950"
        >
          {fill(explanation)}
        </p>
        <div className="border-t border-slate-300 pt-3">
          <h2 className="mb-2 text-2xl font-bold">{lesson.rememberTitle}</h2>
          <dl className="space-y-2 text-lg leading-snug">
            {lesson.definitions.map(({ term, meaning }, i) => (
              <div key={term}>
                <dt className={`inline font-bold ${colors[i]}`}>{term}</dt>{" "}
                <dd className="inline">{meaning}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
      <section
        aria-label="Explore"
        className="flex min-w-0 flex-col justify-center gap-5 bg-slate-900 p-5 text-white lg:p-8"
      >
        <div>
          <label
            htmlFor="hours"
            className="flex items-center justify-between text-2xl font-bold"
          >
            Hours{" "}
            <span className="text-sky-300">
              {hours} {hours === 1 ? "hour" : "hours"}
            </span>
          </label>
          <input
            id="hours"
            type="range"
            min={0}
            max={rental.maximum}
            step={1}
            value={hours}
            aria-valuetext={`${hours} ${hours === 1 ? "hour" : "hours"}`}
            onChange={(event) => setHours(event.currentTarget.valueAsNumber)}
            className="block h-11 w-full cursor-pointer accent-sky-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          />
          <div
            aria-hidden="true"
            className="flex justify-between px-1 text-lg text-slate-300"
          >
            {data.points.map(({ x }) => (
              <span key={x}>{x}</span>
            ))}
          </div>
        </div>
        <CostBar data={data} />
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_14rem]">
          <Graph data={data} />
          <Equation data={data} />
        </div>
      </section>
    </main>
  );
}
