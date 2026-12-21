export type PlaybackState = "idle" | "playing" | "paused" | "completed";

type PlaybackControlsProps = {
  state: PlaybackState;
  onPlay: () => void;
  onPause: () => void;
  onReplay: () => void;
};

export default function PlaybackControls({
  state,
  onPlay,
  onPause,
  onReplay,
}: PlaybackControlsProps) {
  const controls = [
    {
      label: "Play",
      icon: <path fill="currentColor" d="M6 3v18l15-9z" />,
      action: onPlay,
      disabled: state === "playing" || state === "completed",
    },
    {
      label: "Pause",
      icon: <path fill="currentColor" d="M5 4h5v16H5zM14 4h5v16h-5z" />,
      action: onPause,
      disabled: state !== "playing",
    },
    {
      label: "Replay",
      icon: (
        <path
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          d="M3 4v6h6M3 10a9 9 0 1 1 1 7"
        />
      ),
      action: onReplay,
      disabled: state === "idle",
    },
  ];

  return (
    <fieldset className="flex w-full min-w-0 max-w-md justify-center gap-2 sm:gap-4">
      <legend className="sr-only">Animation playback</legend>
      <span aria-live="polite" className="sr-only">
        Playback {state}
      </span>
      {controls.map(({ label, icon, action, disabled }) => (
        <button
          key={label}
          type="button"
          onClick={action}
          disabled={disabled}
          className="flex min-h-12 min-w-12 flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg bg-blue-700 py-2 font-semibold text-white hover:bg-blue-800 focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-white disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-300 sm:flex-row sm:gap-2 sm:text-lg"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5">
            {icon}
          </svg>
          {label}
        </button>
      ))}
    </fieldset>
  );
}

const speeds = [
  [0.25, "Very slow"],
  [0.5, "Slow"],
  [1, "Normal"],
] as const;

export type PlaybackSpeed = (typeof speeds)[number][0];

export function SpeedControls({
  speed,
  onChange,
}: {
  speed: PlaybackSpeed;
  onChange: (speed: PlaybackSpeed) => void;
}) {
  return (
    <fieldset className="flex w-full min-w-0 max-w-xs gap-2">
      <legend className="sr-only">Playback speed</legend>
      {speeds.map(([value, label]) => (
        <button
          key={value}
          type="button"
          aria-pressed={speed === value}
          onClick={() => onChange(value)}
          className="min-h-12 min-w-12 flex-1 cursor-pointer rounded-lg border border-slate-500 text-white aria-pressed:border-sky-200 aria-pressed:bg-sky-200 aria-pressed:font-bold aria-pressed:text-slate-950 focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-white"
        >
          {value}x <span className="block text-sm">{label}</span>
        </button>
      ))}
    </fieldset>
  );
}

export function PositionControls({
  revealed,
  onChange,
}: {
  revealed: boolean;
  onChange: (revealed: boolean) => void;
}) {
  const style =
    "min-h-12 min-w-12 cursor-pointer rounded-lg bg-blue-700 px-4 font-semibold text-white focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-white disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-300";
  return (
    <div className="flex gap-3">
      <button
        type="button"
        className={style}
        disabled={revealed}
        onClick={() => onChange(true)}
      >
        Show final position
      </button>
      <button
        type="button"
        className={style}
        disabled={!revealed}
        onClick={() => onChange(false)}
      >
        Reset
      </button>
      <span aria-live="polite" className="sr-only">
        {revealed ? "Final position" : "Starting position"}
      </span>
    </div>
  );
}
