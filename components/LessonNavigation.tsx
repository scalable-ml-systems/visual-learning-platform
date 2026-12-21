type LessonNavigationProps = {
  onPrevious: () => void;
  onNext: () => void;
  previousDisabled: boolean;
  nextDisabled: boolean;
};

const buttonStyles =
  "min-h-12 flex-1 max-w-48 cursor-pointer rounded-lg bg-blue-700 px-3 py-3 text-xl font-semibold text-white hover:bg-blue-800 focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-slate-900 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-600";

export default function LessonNavigation({
  onPrevious,
  onNext,
  previousDisabled,
  nextDisabled,
}: LessonNavigationProps) {
  return (
    <nav
      aria-label="Lesson steps"
      className="sticky bottom-0 col-span-full flex justify-center gap-4 border-t border-slate-300 bg-white p-4"
    >
      <button
        type="button"
        className={buttonStyles}
        onClick={onPrevious}
        disabled={previousDisabled}
      >
        Previous
      </button>
      <button
        type="button"
        className={buttonStyles}
        onClick={onNext}
        disabled={nextDisabled}
      >
        Next
      </button>
    </nav>
  );
}
