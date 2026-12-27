import { useEffect, useId, useRef, useState } from "react";
import type { ExperimentConfig, ScienceLesson } from "../lib/lessonSchema";
import { motionFromRest } from "../lib/motionScience";
import { ForceArrow, Vehicle } from "./ComparisonScene";

type Trial = ReturnType<typeof motionFromRest> & { value: number };

const termColors: Record<string, string> = {
  force: "text-sky-800",
  "net force": "text-sky-800",
  mass: "text-amber-800",
  acceleration: "text-emerald-800",
};

function emphasize(line: string) {
  const tokens =
    /\b(?:net force|force|mass|acceleration|(?:final )?speed)\b|\d+(?:\.\d+)?(?: (?:m\/s²?|kg|N|seconds))?/gi;
  const parts = [];
  let offset = 0;
  for (const match of line.matchAll(tokens)) {
    const word = match[0];
    parts.push(
      line.slice(offset, match.index),
      <strong key={match.index} className={termColors[word.toLowerCase()]}>
        {word}
      </strong>,
    );
    offset = match.index + word.length;
  }
  return [...parts, line.slice(offset)];
}

export default function Experiment({
  title,
  question,
  instructions,
  visual,
  remember,
}: {
  title: string;
  question: string;
  instructions?: string;
  visual: ExperimentConfig;
  remember: ScienceLesson["remember"];
}) {
  const id = useId();
  const [value, setValue] = useState(visual.initial);
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<Trial[]>([]);
  const robot = useRef<HTMLDivElement>(null);
  const { duration, minimum, maximum } = visual;
  const forceMode = visual.variable === "netForce";
  const mass = forceMode ? visual.mass : value;
  const netForce = forceMode ? value : visual.netForce;
  const label = forceMode ? "Net force" : "Mass";
  const unit = forceMode ? "N" : "kg";
  const limit = motionFromRest(
    {
      mass: forceMode ? mass : minimum,
      netForce: forceMode ? maximum : netForce,
    },
    duration,
  ).distance;
  const [latest, previous] = results;
  const showRemember = latest && !running && remember;
  const description = (term: string) =>
    showRemember ? `${id}-${term}` : undefined;

  useEffect(() => {
    if (!running) return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const inputs = { mass, netForce };
    let frame: number | undefined;
    let start: number | undefined;
    function position(distance: number) {
      if (robot.current)
        robot.current.style.left = `${(100 * distance) / limit}%`;
    }
    function finish() {
      if (frame !== undefined) window.cancelAnimationFrame(frame);
      const result = motionFromRest(inputs, duration);
      position(result.distance);
      setResults((old) => [{ value, ...result }, ...old.slice(0, 1)]);
      setRunning(false);
    }
    function tick(now: number) {
      start ??= now;
      const elapsed = (now - start) / 1000;
      if (elapsed >= duration) {
        finish();
        return;
      }
      position(motionFromRest(inputs, elapsed).distance);
      frame = window.requestAnimationFrame(tick);
    }
    if (media.matches || netForce === 0) {
      finish();
      return;
    }
    media.addEventListener("change", finish);
    frame = window.requestAnimationFrame(tick);
    return () => {
      if (frame !== undefined) window.cancelAnimationFrame(frame);
      media.removeEventListener("change", finish);
    };
  }, [running, duration, mass, netForce, limit, value]);

  function explanation(current: Trial) {
    let template = visual.relationship;
    if (previous) {
      if (previous.value === current.value) template = visual.same;
      else
        template =
          current.value > previous.value ? visual.increased : visual.decreased;
    }
    const atRest = forceMode && current.value === 0;
    const fields: Record<string, number | undefined> = {
      mass: forceMode ? visual.mass : current.value,
      netForce: forceMode ? current.value : visual.netForce,
      fixed: forceMode ? visual.mass : visual.netForce,
      time: duration,
      value: current.value,
      acceleration: current.acceleration,
      speed: current.finalSpeed,
      oldValue: previous?.value,
      oldAcceleration: previous?.acceleration,
      oldSpeed: previous?.finalSpeed,
    };
    return template.map((line) => {
      const text = line
        .replace("{gain}", atRest ? visual.rest : visual.gain)
        .replace(
          "{push}",
          forceMode ? (atRest ? visual.zero : visual.push) : "",
        )
        .replace(/\{(\w+)\}/g, (_, key) => String(fields[key]));
      return <p key={line}>{emphasize(text)}</p>;
    });
  }

  function resetPosition() {
    if (robot.current) robot.current.style.left = "0%";
  }

  return (
    <>
      <section
        aria-label="Learn"
        className="min-w-0 space-y-2 bg-slate-100 p-4 text-slate-900 lg:px-6 lg:py-5"
      >
        <h1 className="text-4xl font-bold">{title}</h1>
        <p className="text-2xl leading-snug xl:text-3xl">
          {emphasize(question)}
        </p>
        <p className="text-xl leading-snug text-blue-900">
          {instructions && emphasize(instructions)}
        </p>
        <div aria-live="polite" aria-atomic="true">
          {running && <span className="sr-only">{visual.running}</span>}
          {latest && !running && (
            <div className="space-y-1 border-t border-slate-300 pt-2">
              <h2 className="text-2xl font-bold">{visual.heading}</h2>
              <div className="space-y-1 text-xl leading-snug">
                {explanation(latest)}
              </div>
            </div>
          )}
        </div>
        {showRemember && (
          <section
            aria-labelledby={`${id}-title`}
            className="space-y-1 border-t border-slate-300 pt-2 text-xl leading-snug"
          >
            <h2 id={`${id}-title`} className="text-2xl font-bold">
              {remember.title}
            </h2>
            <p>
              <strong className="text-sky-800">Force</strong>{" "}
              <span id={description("force")}>{remember.force}</span>
            </p>
            <p>
              <strong className="text-sky-800">Net force</strong>{" "}
              <span id={description("netForce")}>{remember.netForce}</span>
            </p>
            <p>
              <strong className="text-amber-800">Mass</strong>{" "}
              <span id={description("mass")}>{remember.mass}</span>
            </p>
            <p>
              <strong className="text-emerald-800">Acceleration</strong>{" "}
              <span id={description("acceleration")}>
                {remember.acceleration}
              </span>
            </p>
          </section>
        )}
      </section>
      <section
        aria-label="Explore"
        className="flex min-w-0 flex-col gap-4 bg-slate-900 p-4 text-lg text-white lg:p-6"
      >
        <p className="text-slate-200">
          Fixed:{" "}
          <strong>
            {forceMode ? `Mass ${mass} kg` : `Net force ${netForce} N`}
          </strong>{" "}
          · Time <strong>{duration} seconds</strong>
        </p>
        <div className="grid grid-cols-2 gap-6">
          <figure
            aria-label="Net force"
            aria-describedby={
              showRemember ? `${id}-netForce ${id}-force` : undefined
            }
            className="text-sky-300"
          >
            <ForceArrow force={netForce} maximum={10} />
          </figure>
          <figure
            aria-label="Mass"
            aria-describedby={description("mass")}
            className="text-amber-300"
          >
            Mass <strong>{mass} kg</strong>
            <div aria-hidden="true" className="mt-3 h-4 rounded bg-slate-700">
              <div
                className="h-full rounded bg-current"
                style={{ width: `${(100 * mass) / 6}%` }}
              />
            </div>
          </figure>
        </div>
        <div aria-hidden="true" className="mx-[8%]">
          <div className="relative border-b-2 border-slate-400">
            <div
              ref={robot}
              className="relative left-0 w-[19%] -translate-x-1/2 text-sky-300"
            >
              <Vehicle vehicle="robot" />
            </div>
          </div>
          <div className="flex justify-between text-base text-slate-300">
            <span>0 m</span>
            <span>{limit / 2} m</span>
            <span>{limit} m</span>
          </div>
        </div>
        <label className="font-bold">
          {label} · {value} {unit}
          <input
            className="block h-10 w-full cursor-pointer accent-sky-400 disabled:cursor-default"
            type="range"
            min={minimum}
            max={maximum}
            step={1}
            value={value}
            aria-label={label}
            aria-valuetext={`${value} ${unit}`}
            disabled={running}
            onChange={(e) => {
              resetPosition();
              setValue(e.currentTarget.valueAsNumber);
            }}
          />
          <span
            aria-hidden="true"
            className="flex justify-between text-base font-normal text-slate-300"
          >
            <span>
              {minimum} {unit}
            </span>
            <span>
              {maximum} {unit}
            </span>
          </span>
        </label>
        <button
          type="button"
          disabled={running}
          className="rounded-xl bg-sky-300 px-4 py-3 font-bold text-slate-950 hover:bg-sky-200 focus-visible:outline-4 focus-visible:outline-white disabled:opacity-70"
          onClick={() => {
            resetPosition();
            setRunning(true);
          }}
        >
          {visual.runLabel}
        </button>

        {latest && (
          <table className="w-full text-left text-base tabular-nums sm:text-lg">
            <thead>
              <tr>
                <th scope="col">Results</th>
                <th scope="col" className="text-sky-300">
                  Last run
                </th>
                {previous && <th scope="col">Previous</th>}
              </tr>
            </thead>
            <tbody>
              {[
                [label, ...results.map((r) => `${r.value} ${unit}`)],
                [
                  "Acceleration",
                  ...results.map((r) => `${r.acceleration} m/s²`),
                ],
                ["Final speed", ...results.map((r) => `${r.finalSpeed} m/s`)],
                ["Distance", ...results.map((r) => `${r.distance} m`)],
              ].map(([name, current, prior]) => (
                <tr key={name} className="border-t border-slate-700">
                  <th
                    scope="row"
                    aria-describedby={
                      name === "Acceleration"
                        ? description("acceleration")
                        : undefined
                    }
                    className={
                      name === "Acceleration"
                        ? "py-1 font-medium text-emerald-300"
                        : "py-1 font-medium"
                    }
                  >
                    {name}
                  </th>
                  <td className="font-bold text-sky-300">{current}</td>
                  {previous && <td>{prior}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
