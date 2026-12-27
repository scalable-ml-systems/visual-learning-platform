import type { ScienceLesson } from "../lib/lessonSchema";

type LevelNavigationProps = {
  levels: ScienceLesson["levels"];
  activeLevelIndex: number;
  onSelectLevel: (index: number) => void;
};

export default function LevelNavigation({
  levels,
  activeLevelIndex,
  onSelectLevel,
}: LevelNavigationProps) {
  return (
    <nav
      aria-label="Learning levels"
      className="col-span-full flex justify-center border-b border-slate-200 bg-white"
    >
      {levels.map(({ id }, index) => (
        <button
          key={id}
          type="button"
          aria-current={index === activeLevelIndex ? "step" : undefined}
          onClick={() => onSelectLevel(index)}
          className="min-h-12 max-w-48 flex-1 cursor-pointer border-b-4 border-transparent px-2 pt-1 text-sm font-semibold text-slate-700 hover:bg-slate-100 focus-visible:outline-4 focus-visible:-outline-offset-4 focus-visible:outline-slate-900 aria-[current=step]:border-blue-700 aria-[current=step]:bg-blue-50 aria-[current=step]:text-blue-900 sm:text-lg"
        >
          {id.charAt(0).toUpperCase() + id.slice(1)}
        </button>
      ))}
    </nav>
  );
}
