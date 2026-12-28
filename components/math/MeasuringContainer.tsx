import { useId } from "react";
import { type Fraction, svgCoordinate } from "../../lib/math/fractions";

const liter = 160;
const base = 184;
const height = (value: Fraction) =>
  svgCoordinate((liter * value.numerator) / value.denominator);

export default function MeasuringContainer({
  label,
  blue,
  teal,
  parts,
  extension,
  expandedScale,
  combining,
}: {
  label: string;
  blue: Fraction;
  teal: Fraction;
  parts: number;
  extension: boolean;
  expandedScale: boolean;
  combining: boolean;
}) {
  const id = useId();
  const top = base - liter - (extension ? liter / 2 : 0);
  const lower = height(blue);
  const upper = height(teal);
  const headroom = expandedScale ? liter / 2 : 0;
  const layers = [
    { name: "morning", height: lower, bottom: base },
    { name: "afternoon", height: upper, bottom: base - lower },
  ];
  return (
    <svg
      role="img"
      aria-label={`${label}, ${svgCoordinate((lower + upper) / liter)} liters`}
      viewBox={`0 ${-headroom} 162 ${204 + headroom}`}
      className="mx-auto w-full max-h-[min(32dvh,19rem)]"
    >
      <defs>
        <linearGradient id={`${id}glass`}>
          <stop stopColor="#cbd5e1" stopOpacity=".45" />
          <stop offset=".12" stopColor="white" stopOpacity=".09" />
          <stop offset=".72" stopColor="white" stopOpacity=".04" />
          <stop offset="1" stopColor="#e0f2fe" stopOpacity=".32" />
        </linearGradient>
        {layers.map(({ name }, i) => (
          <linearGradient key={name} id={id + name}>
            <stop stopColor={i ? "#0f766e" : "#0369a1"} />
            <stop offset=".35" stopColor={i ? "#5eead4" : "#7dd3fc"} />
            <stop offset="1" stopColor={i ? "#14b8a6" : "#0284c7"} />
          </linearGradient>
        ))}
        <clipPath id={`${id}inside`}>
          <rect x="24" y={top} width="114" height={base - top} rx="6" />
        </clipPath>
      </defs>
      <ellipse cx="81" cy="192" rx="64" ry="7" fill="#020617" opacity=".6" />
      <path
        d={`M20 ${top} V178 Q20 190 32 190 H130 Q142 190 142 178 V${top}`}
        stroke="#cbd5e1"
        strokeWidth="2.5"
        fill={`url(#${id}glass)`}
      />
      <g clipPath={`url(#${id}inside)`}>
        {layers.map(({ name, height, bottom }, i) => (
          <rect
            key={name}
            data-water={name}
            x="24"
            y={bottom - height}
            width="114"
            height={height}
            fill={`url(#${id + name})`}
            className="motion-safe:transition-[height,y] motion-safe:duration-500"
            stroke="#e0f2fe"
            strokeWidth="1.5"
            style={{ transitionDelay: combining && i === 1 ? "500ms" : "0ms" }}
          />
        ))}
        <path
          d={`M32 ${top}V177 M132 ${top}V173`}
          stroke="white"
          strokeWidth="5"
          opacity=".28"
        />
      </g>
      <ellipse
        cx="81"
        cy={top}
        rx="62"
        ry="6"
        fill="#dbeafe"
        fillOpacity=".12"
        stroke="#e0f2fe"
        strokeWidth="2"
      />
      {Array.from(
        { length: (extension ? parts * 1.5 : parts) - 1 },
        (_, i) => i + 1,
      ).map((mark) => (
        <g
          key={base - (liter * mark) / parts}
          transform={`translate(0 ${svgCoordinate(base - (liter * mark) / parts)})`}
        >
          <g className="motion-safe:animate-[show-mark_500ms_ease-out]">
            <path
              d="M23 0H139"
              stroke="#0f172a"
              strokeWidth="3"
              opacity=".65"
            />
            <path
              d="M23 0H139"
              stroke="white"
              strokeWidth="1.5"
              strokeDasharray={mark === parts ? "none" : "5 3"}
            />
          </g>
        </g>
      ))}
      <text
        x="81"
        y={base - liter - 10}
        textAnchor="middle"
        fill="white"
        stroke="#0f172a"
        strokeWidth="4"
        paintOrder="stroke"
        fontSize="17"
        fontWeight="bold"
      >
        1 L
      </text>
      <path d="M31 185H131" stroke="#e0f2fe" opacity=".6" strokeWidth="3" />
    </svg>
  );
}
