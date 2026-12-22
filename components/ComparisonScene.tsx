import type { ComparisonConfig, VisualConfig } from "../lib/lessonSchema";
import { motionFromRest } from "../lib/motionScience";

type ComparisonProps = { visual: ComparisonConfig };

function Robot() {
  return (
    <g>
      <path d="M72 27V10" stroke="#cbd5e1" strokeWidth="5" />
      <circle cx="72" cy="9" r="6" fill="currentColor" />
      <rect x="32" y="22" width="80" height="43" rx="14" fill="#e2e8f0" />
      <rect x="43" y="30" width="62" height="26" rx="10" fill="#0f172a" />
      <path
        d="M68 40v6m20-6v6"
        stroke="currentColor"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <rect x="21" y="68" width="102" height="27" rx="10" fill="currentColor" />
      <path d="M44 80h25" stroke="#0f172a" strokeWidth="6" />
    </g>
  );
}

function DeliveryCart() {
  return (
    <g>
      <path
        d="M32 87L20 30H7"
        stroke="#cbd5e1"
        strokeWidth="7"
        fill="none"
        strokeLinecap="round"
      />
      <rect x="43" y="27" width="72" height="55" rx="4" fill="#e6ac70" />
      <path d="M72 27h14v20H72z" fill="#ffe0ae" />
      <path d="M53 67h22" stroke="#794528" strokeWidth="5" />
      <rect x="21" y="82" width="111" height="14" rx="5" fill="currentColor" />
    </g>
  );
}

function Arrow({
  force,
  maximum,
  left = false,
}: {
  force: number;
  maximum: number;
  left?: boolean;
}) {
  return (
    <div
      className={left ? "mt-2 h-6 rotate-180" : "mt-2 h-6"}
      aria-hidden="true"
    >
      {force > 0 && (
        <div
          className="h-full bg-current [clip-path:polygon(0_35%,calc(100%_-_14px)_35%,calc(100%_-_14px)_0,100%_50%,calc(100%_-_14px)_100%,calc(100%_-_14px)_65%,0_65%)]"
          style={{ width: `${(100 * force) / maximum}%` }}
        />
      )}
    </div>
  );
}

export function ForceArrow({
  force,
  maximum,
}: {
  force: number;
  maximum: number;
}) {
  return (
    <div>
      <p>
        Net force <strong>{force} N</strong>
      </p>
      <Arrow force={force} maximum={maximum} />
    </div>
  );
}

export function SpeedBar({
  speed,
  maximum,
}: {
  speed: number;
  maximum: number;
}) {
  return (
    <div>
      <p>
        Change in speed <strong>{speed} m/s</strong>
      </p>
      <div
        aria-hidden="true"
        className="mt-2 h-4 overflow-hidden rounded bg-slate-700"
      >
        <div
          className="h-full bg-current"
          style={{ width: maximum ? `${(100 * speed) / maximum}%` : "0%" }}
        />
      </div>
    </div>
  );
}

function VehicleImage({
  Vehicle,
  platform = false,
  load = 0,
}: {
  Vehicle: typeof Robot;
  platform?: boolean;
  load?: number;
}) {
  return (
    <svg
      aria-hidden="true"
      className="mx-auto w-full max-w-36"
      viewBox={platform ? "-36 0 180 116" : "0 0 144 116"}
    >
      <Vehicle />
      {platform && (
        <rect x="-32" y="76" width="60" height="10" fill="currentColor" />
      )}
      {load > 0 && (
        <g>
          <rect x="-30" y="32" width="46" height="44" rx="3" fill="#e6ac70" />
          <path d="M-12 32h10v17h-10z" fill="#ffe0ae" />
        </g>
      )}
      {[44, 104].map((x) => (
        <circle
          key={x}
          cx={x}
          cy="101"
          r="11"
          fill="#0f172a"
          stroke="#cbd5e1"
          strokeWidth="5"
        />
      ))}
    </svg>
  );
}

export function ForceDiagram({
  left,
  right,
  maximum,
}: {
  left: number;
  right: number;
  maximum: number;
}) {
  return (
    <div className="grid grid-cols-[1fr_28%_1fr] items-center text-sky-300">
      {[left, right].map((force, index) => {
        const direction = index === 0 ? "left" : "right";
        return (
          <div
            key={direction}
            className={index === 0 ? "text-right" : "col-start-3 row-start-1"}
          >
            <strong>
              {force} N {direction}
            </strong>
            <Arrow force={force} maximum={maximum} left={index === 0} />
          </div>
        );
      })}
      <div className="col-start-2 row-start-1">
        <VehicleImage Vehicle={Robot} />
      </div>
    </div>
  );
}
export function Vehicle({ vehicle }: { vehicle: "robot" | "cart" }) {
  return <VehicleImage Vehicle={vehicle === "robot" ? Robot : DeliveryCart} />;
}
export function RobotExamples({
  visual,
}: {
  visual: Extract<VisualConfig, { scene: "loads" | "opposingForces" }>;
}) {
  const panel =
    "flex flex-col justify-center gap-4 bg-slate-900 p-4 text-lg text-white lg:p-8 lg:text-xl";
  const card = "rounded-2xl bg-slate-800 p-4";
  if (visual.scene === "loads")
    return (
      <section className={panel}>
        <p>{visual.setup}</p>
        {visual.objects.map(({ label, load }) => (
          <article
            key={label}
            className={`${card} grid grid-cols-[36%_1fr] items-center gap-4`}
          >
            <div className="text-sky-300">
              <VehicleImage Vehicle={Robot} platform load={load} />
            </div>
            <div>
              <h2 className="font-bold text-2xl">{label}</h2>
              <p>Robot {visual.robotMass} kg</p>
              <p>Load {load} kg</p>
              <strong className="text-sky-300">
                Total mass {visual.robotMass + load} kg
              </strong>
            </div>
          </article>
        ))}
      </section>
    );
  const maximum = Math.max(...visual.cases.flatMap((c) => [c.left, c.right]));
  return (
    <section className={panel}>
      {visual.cases.map(({ title, left, right, effect }) => {
        const net = right - left;
        return (
          <article key={title} className={card}>
            <h2 className="text-xl font-bold lg:text-2xl">{title}</h2>
            <ForceDiagram left={left} right={right} maximum={maximum} />
            <strong className="text-amber-300">
              Net force {Math.abs(net)} N{" "}
              {net > 0 ? "right" : net < 0 ? "left" : ""}
            </strong>
            <p>{effect}</p>
          </article>
        );
      })}
    </section>
  );
}

function Comparison({
  visual,
  Vehicle,
}: ComparisonProps & { Vehicle: typeof Robot }) {
  const { objects, duration, phase, setup } = visual;
  const maxForce = Math.max(...objects.map((o) => o.netForce));
  const speeds =
    phase === "reveal"
      ? objects.map((o) => motionFromRest(o, duration).finalSpeed)
      : null;

  return (
    <section className="flex flex-col justify-center gap-4 bg-slate-900 p-4 text-lg text-white lg:gap-6 lg:p-8 lg:text-xl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p>{setup}</p>
        <p className="rounded-full bg-slate-800 px-4 py-1">
          Time: {duration} seconds
        </p>
      </div>
      {objects.map(({ label, mass, netForce, load }, index) => (
        <article
          key={label}
          className={`grid grid-cols-[36%_1fr] items-center gap-4 rounded-2xl bg-slate-800 p-4 lg:p-6 ${index === 0 ? "text-sky-300" : "text-amber-300"}`}
        >
          <div className="text-center">
            <h2 className="text-xl font-bold lg:text-2xl">{label}</h2>
            <VehicleImage
              Vehicle={Vehicle}
              platform={load !== undefined}
              load={load}
            />
          </div>
          <div className="space-y-3">
            <p className="text-white">
              Mass <strong>{mass} kg</strong>
            </p>
            <ForceArrow force={netForce} maximum={maxForce} />
            {speeds && (
              <SpeedBar speed={speeds[index]} maximum={Math.max(...speeds)} />
            )}
          </div>
        </article>
      ))}
    </section>
  );
}

export function RobotComparison({ visual }: ComparisonProps) {
  return <Comparison visual={visual} Vehicle={Robot} />;
}

export function DeliveryCartComparison({ visual }: ComparisonProps) {
  return <Comparison visual={visual} Vehicle={DeliveryCart} />;
}
