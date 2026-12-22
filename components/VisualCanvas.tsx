import {
  type AnimationPlaybackControls,
  useAnimate,
  useReducedMotion,
} from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { VisualConfig } from "../lib/lessonSchema";
import Assessment from "./Assessment";
import {
  DeliveryCartComparison,
  RobotComparison,
  RobotExamples,
} from "./ComparisonScene";
import PlaybackControls, {
  type PlaybackSpeed,
  type PlaybackState,
  PositionControls,
  SpeedControls,
} from "./PlaybackControls";

const carOrigin = 180;

function translateCar(position: number) {
  return `translate(${position - carOrigin}, 0)`;
}

export default function VisualCanvas({
  visual,
  stepKey,
}: {
  visual: Exclude<VisualConfig, { scene: "experiment" }>;
  stepKey: string;
}) {
  switch (visual.scene) {
    case "assessment":
      return <Assessment key={stepKey} visual={visual} />;
    case "loads":
    case "opposingForces":
      return <RobotExamples visual={visual} />;
    case "robots":
      return <RobotComparison visual={visual} />;
    case "carts":
      return <DeliveryCartComparison visual={visual} />;
    case "car":
      return <CarCanvas visual={visual} stepKey={stepKey} />;
  }
}

type CarVisual = Extract<VisualConfig, { scene: "car" }>;

function CarCanvas({
  visual,
  stepKey,
}: {
  visual: CarVisual;
  stepKey: string;
}) {
  const [speed, setSpeed] = useState<PlaybackSpeed>(1);
  const preference = useReducedMotion();
  const [reduced, setReduced] = useState(false);

  // Motion reads the initial preference. Also follow OS changes while mounted.
  useEffect(() => {
    setReduced(Boolean(preference));
    const query = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(Boolean(query?.matches));
    query?.addEventListener("change", update);
    return () => query?.removeEventListener("change", update);
  }, [preference]);

  return (
    <Scene
      key={`${stepKey}-${reduced}`}
      visual={visual}
      speed={speed}
      setSpeed={setSpeed}
      reduced={reduced}
    />
  );
}

function Scene({
  visual,
  speed,
  setSpeed,
  reduced,
}: {
  visual: CarVisual;
  speed: PlaybackSpeed;
  setSpeed: (speed: PlaybackSpeed) => void;
  reduced: boolean;
}) {
  const { from, to } = visual;
  const [scope, animate] = useAnimate();
  const car = useRef<SVGGElement>(null);
  const playback = useRef<AnimationPlaybackControls | null>(null);
  const [state, setState] = useState<PlaybackState>("idle");

  function changeSpeed(value: PlaybackSpeed) {
    if (playback.current) playback.current.speed = value;
    setSpeed(value);
  }

  function play() {
    if (playback.current) {
      playback.current.play();
    } else {
      playback.current = animate(from, to, {
        duration: 3,
        ease: "linear",
        onUpdate: (position) => {
          // Motion can deliver a final frame after pause.
          if (playback.current?.state === "paused") return;
          car.current?.setAttribute("transform", translateCar(position));
        },
        onComplete: () => {
          playback.current = null;
          setState("completed");
        },
      });
      playback.current.speed = speed;
    }
    setState("playing");
  }

  function pause() {
    playback.current?.pause();
    setState("paused");
  }

  function replay() {
    if (playback.current) playback.current.time = 0;
    car.current?.setAttribute("transform", translateCar(from));
    play();
  }

  return (
    <section
      ref={scope}
      className="flex flex-col items-center justify-center gap-4 bg-slate-900 p-4 md:px-8"
    >
      <svg
        viewBox="0 0 600 300"
        className="max-h-[clamp(8rem,100dvh_-_20rem,50dvh)] w-full"
      >
        <title>Car on a road</title>

        {/* Road */}
        <rect x="0" y="210" width="600" height="50" fill="#475569" />
        <g
          ref={car}
          transform={translateCar(reduced && state === "completed" ? to : from)}
        >
          {/* Car body */}
          <rect
            x={carOrigin}
            y="140"
            width="240"
            height="55"
            rx="15"
            fill="#3bf63b"
          />

          {/* Car roof */}
          <path d="M220 140 L255 95 H345 L380 140 Z" fill="#3b82f6" />

          {/* Windows */}
          <path d="M235 135 L260 105 H340 L365 135 Z" fill="#bae6fd" />

          {/* Wheels */}
          <circle cx="235" cy="190" r="25" fill="#020617" />
          <circle cx="365" cy="190" r="25" fill="#020617" />

          {/* Wheel centers */}
          <circle cx="235" cy="190" r="10" fill="#94a3b8" />
          <circle cx="365" cy="190" r="10" fill="#94a3b8" />
        </g>
      </svg>
      {reduced ? (
        <PositionControls
          revealed={state === "completed"}
          onChange={(shown) => setState(shown ? "completed" : "idle")}
        />
      ) : (
        <>
          <PlaybackControls
            state={state}
            onPlay={play}
            onPause={pause}
            onReplay={replay}
          />
          <SpeedControls speed={speed} onChange={changeSpeed} />
        </>
      )}
    </section>
  );
}
