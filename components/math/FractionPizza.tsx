import { motion } from "motion/react";
import { useId } from "react";
import {
  type Fraction,
  pizzaSlices,
  simplify,
  svgCoordinate,
} from "../../lib/math/fractions";

const radius = 116;
const crustMarks = Array.from({ length: 61 }, (_, i) =>
  svgCoordinate((i * 360) / 61),
);
const pepperoni = [
  [-66, -40],
  [-18, -74],
  [39, -69],
  [77, -23],
  [42, -12],
  [-17, -20],
  [-78, 15],
  [-43, 62],
  [8, 76],
  [66, 49],
  [1, 28],
];
const leaves = [
  [-43, -44, 30],
  [17, -49, -30],
  [59, 16, 58],
  [-52, 23, 80],
  [33, 54, -50],
];
const olives = [
  [-49, -75],
  [10, -85],
  [-41, -5],
  [17, 1],
  [26, 25],
  [-20, 49],
  [83, 13],
  [-70, 47],
  [63, -52],
];
// Deterministic positions keep both whole pizzas identical, including on hydration.
const flecks = Array.from({ length: 145 }, (_, i) => {
  const angle = i * 2.39996;
  const r = 97 * Math.sqrt(i / 145);
  return {
    x: svgCoordinate(r * Math.cos(angle)),
    y: svgCoordinate(r * Math.sin(angle)),
    r: 1 + (i % 5),
  };
});

function WholePizza({ id }: { id: string }) {
  return (
    <>
      <defs>
        <radialGradient id={`${id}crust`}>
          <stop offset="80%" stopColor="#994117" />
          <stop offset="87%" stopColor="#dc792b" />
          <stop offset="93%" stopColor="#f9b759" />
          <stop offset="100%" stopColor="#a14a1e" />
        </radialGradient>
        <radialGradient id={`${id}cheese`} cx="40%" cy="35%" r="70%">
          <stop stopColor="#ffedaa" />
          <stop offset=".74" stopColor="#ffc966" />
          <stop offset="1" stopColor="#ea832c" />
        </radialGradient>
        <radialGradient id={`${id}salami`}>
          <stop stopColor="#e45529" />
          <stop offset=".8" stopColor="#c63b1c" />
          <stop offset="1" stopColor="#8b2515" />
        </radialGradient>
      </defs>
      <circle r={radius} fill={`url(#${id}crust)`} />
      {crustMarks.map((rotation, i) => (
        <ellipse
          key={rotation}
          transform={`rotate(${rotation})`}
          cx={108 + (i % 4)}
          cy="0"
          rx={1 + (i % 3)}
          ry={2 + (i % 5)}
          fill={i % 3 ? "#8c3913" : "#ffe4a2"}
          opacity=".34"
        />
      ))}
      <circle r="104" fill="#b93618" />
      <circle r="100" fill={`url(#${id}cheese)`} />
      {flecks.map(({ x, y, r }) => (
        <circle
          key={x}
          cx={x}
          cy={y}
          r={r}
          fill={r % 2 ? "#fff4b8" : "#bd4715"}
          opacity={r % 2 ? 0.65 : 0.34}
        />
      ))}
      {pepperoni.map(([x, y]) => (
        <g key={x} transform={`translate(${x} ${y}) rotate(${x})`}>
          <circle cy="1" r="15" fill="#a14119" opacity=".5" />
          <circle r="14" fill={`url(#${id}salami)`} />
          <path
            d="M-10 -5Q-6 -13 4 -11"
            fill="none"
            stroke="#fa9b54"
            strokeWidth="1.5"
          />
          <path
            d="M-6 1h2m6-6h2m2 10h1m-10 2h1"
            stroke="#ffb071"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>
      ))}
      {olives.map(([x, y]) => (
        <circle
          key={x}
          cx={x}
          cy={y}
          r="5"
          fill="none"
          stroke="#382520"
          strokeWidth="3.5"
        />
      ))}
      {leaves.map(([x, y, a]) => (
        <g key={x} transform={`translate(${x} ${y}) rotate(${a})`}>
          <path d="M0 11Q-17 -1 0 -14Q16 2 0 11" fill="#437530" />
          <path d="M0 12V-10" stroke="#b1c76a" strokeWidth="1.5" />
        </g>
      ))}
    </>
  );
}

export default function FractionPizza({
  value,
  name,
  divided,
  highlight,
  reduced,
  exploring = false,
}: {
  exploring?: boolean;
  value: Fraction;
  name: string;
  divided: boolean;
  highlight: boolean;
  reduced: boolean;
}) {
  const id = useId();
  const slices = pizzaSlices(value, radius);
  const shaded = pizzaSlices(simplify(value), radius).filter((s) => s.eaten);
  const fade = {
    initial: reduced ? (false as const) : { opacity: 0 },
    animate: { opacity: 1 },
    transition: { duration: reduced ? 0 : 0.32 },
  };
  return (
    <svg
      viewBox="-122 -122 244 244"
      role="img"
      aria-label={`${name}’s pizza. ${!divided ? "Whole pizza." : highlight ? `${value.numerator} of ${value.denominator} equal slices eaten.` : `${value.denominator} equal slices.`}`}
      className="mx-auto block aspect-square w-full max-w-[min(32dvh,21rem)]"
    >
      <defs>
        <pattern
          id={`${id}stripe`}
          width="10"
          height="10"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(35)"
        >
          <rect width="10" height="10" fill="#164e63" />
          <path d="M0 0V10" stroke="#67e8f9" strokeWidth="3" />
        </pattern>
      </defs>
      <WholePizza id={id} />
      {highlight && (
        <motion.g {...fade}>
          {shaded.map((slice) => (
            <path key={slice.index} d={slice.path} fill={`url(#${id}stripe)`} />
          ))}
        </motion.g>
      )}
      {divided && (
        <motion.g
          key={slices.length}
          {...(exploring ? {} : fade)}
          stroke="#151d2d"
          strokeWidth="2.1"
          fill="none"
        >
          {slices.map((slice) => (
            <g key={slice.index}>
              <path
                d={slice.cut}
                pathLength="1"
                strokeDasharray="1 1"
                className={exploring && !reduced ? "pizza-cut" : undefined}
              />
              <path
                d={slice.path}
                data-eaten={highlight && slice.eaten}
                stroke="transparent"
                className={
                  exploring && !reduced && slice.eaten
                    ? "pizza-shaded"
                    : undefined
                }
              />
            </g>
          ))}
        </motion.g>
      )}
    </svg>
  );
}
