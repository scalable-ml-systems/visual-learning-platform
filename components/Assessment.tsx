import { useState } from "react";
import type { Activity } from "../lib/lessonSchema";
import { motionFromRest } from "../lib/motionScience";
import { ForceArrow, ForceDiagram, Vehicle } from "./ComparisonScene";

function solve(activity: Activity) {
  if (activity.model === "motion") {
    const net = Math.abs(activity.right - activity.left);
    return {
      answer: net === 0 ? 1 : 0,
      evidence: "difference",
      results: `Net force ${net} N`,
    };
  }
  const [a, b] = activity.objects;
  const speeds = activity.objects.map(
    (o) => motionFromRest(o, activity.duration).finalSpeed,
  );
  return {
    answer: speeds[0] > speeds[1] ? 0 : 1,
    evidence: a.mass === b.mass ? "netForce" : "mass",
    results: activity.objects
      .map((o, i) => `${o.label} +${speeds[i]} m/s`)
      .join(" · "),
  };
}

const choice =
  "relative rounded-xl bg-slate-800 p-4 cursor-pointer hover:bg-slate-700 focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-white has-aria-pressed:ring-2 has-aria-pressed:ring-sky-300 aria-pressed:ring-2 aria-pressed:ring-sky-300 aria-pressed:underline";
export default function Assessment({ visual }: { visual: Activity }) {
  const [picked, setPicked] = useState<number>();
  const [reason, setReason] = useState<string>();
  const solution = solve(visual);
  const correct = picked === solution.answer;
  const complete = correct && reason === solution.evidence;
  function select(index: number) {
    setPicked(index);
    setReason(undefined);
  }
  return (
    <section className="flex flex-col justify-center gap-4 bg-slate-900 p-4 text-lg text-white lg:p-8 lg:text-xl">
      <p>
        {visual.setup}{" "}
        {visual.model === "speed" && <>Time: {visual.duration} seconds</>}
      </p>
      {visual.model === "speed" ? (
        <div className="grid grid-cols-2 gap-4">
          {visual.objects.map(({ label, mass, netForce }, index) => (
            <article key={label} className={choice}>
              <button
                type="button"
                aria-pressed={picked === index}
                onClick={() => select(index)}
                aria-label={`${label}, mass ${mass} kg, net force ${netForce} N right`}
                className="block w-full cursor-pointer text-xl font-bold after:absolute after:inset-0 focus-visible:after:outline-4 focus-visible:after:outline-white aria-pressed:underline"
              >
                {label}
                <Vehicle vehicle={visual.vehicle} />
              </button>
              <p>
                Mass <strong>{mass} kg</strong>
              </p>
              <div className="text-sky-300">
                <ForceArrow
                  force={netForce}
                  maximum={Math.max(...visual.objects.map((o) => o.netForce))}
                />
              </div>
            </article>
          ))}
        </div>
      ) : (
        <>
          <ForceDiagram
            left={visual.left}
            right={visual.right}
            maximum={Math.max(visual.left, visual.right)}
          />
          <div className="grid grid-cols-2 gap-4">
            {[visual.moving, visual.still].map((label, index) => (
              <button
                type="button"
                key={label}
                className={choice}
                aria-pressed={picked === index}
                onClick={() => select(index)}
              >
                <span
                  aria-hidden="true"
                  className="relative mx-auto block w-16 text-sky-300"
                >
                  <Vehicle vehicle="robot" />
                  {index === 0 && (
                    <span className="absolute right-full top-2 text-xl">≡</span>
                  )}
                </span>
                {label}
              </button>
            ))}
          </div>
        </>
      )}
      <div aria-live="polite" aria-atomic="true">
        {picked !== undefined &&
          (correct ? (
            <strong>
              {solution.results}. {visual.evidencePrompt}
            </strong>
          ) : (
            visual.retry
          ))}
      </div>
      {correct && (
        <div className="grid gap-3">
          {visual.evidence.map(({ kind, text }) => (
            <button
              type="button"
              key={kind}
              className={choice}
              aria-pressed={reason === kind}
              onClick={() => setReason(kind)}
            >
              {text}
            </button>
          ))}
        </div>
      )}
      <div aria-live="polite" className="font-semibold text-sky-200">
        {reason && (complete ? visual.explanation : visual.retry)}
      </div>
    </section>
  );
}
