"use client";

import { useState } from "react";
import type { Lesson, ScienceLesson } from "../lib/lessonSchema";
import Experiment from "./Experiment";
import LessonNavigation from "./LessonNavigation";
import LevelNavigation from "./LevelNavigation";
import LinearFunctionScene from "./LinearFunctionScene";
import AddingFractionsLesson from "./math/AddingFractionsLesson";
import EquivalentFractionsLesson from "./math/EquivalentFractionsLesson";
import VisualCanvas from "./VisualCanvas";

type LessonPlayerProps = {
  lesson: Lesson;
};

export default function LessonPlayer({ lesson }: LessonPlayerProps) {
  if (lesson.subject === "Math" && lesson.id === "adding-fractions")
    return <AddingFractionsLesson lesson={lesson} />;
  if (lesson.subject === "Math" && lesson.id === "equivalent-fractions")
    return <EquivalentFractionsLesson lesson={lesson} />;
  return lesson.subject === "Math" ? (
    <LinearFunctionScene lesson={lesson} />
  ) : (
    <SciencePlayer lesson={lesson} />
  );
}
function SciencePlayer({ lesson }: { lesson: ScienceLesson }) {
  const [cursor, setCursor] = useState({ levelIndex: 0, stepIndex: 0 });
  const currentLevel = lesson.levels[cursor.levelIndex];
  const currentStep = currentLevel.steps[cursor.stepIndex];

  const { levelIndex, stepIndex } = cursor;
  const isFirst = levelIndex === 0 && stepIndex === 0;
  const isLast =
    levelIndex === lesson.levels.length - 1 &&
    stepIndex === currentLevel.steps.length - 1;

  function handlePrevious() {
    setCursor((current) => {
      const { levelIndex, stepIndex } = current;
      if (stepIndex > 0) return { levelIndex, stepIndex: stepIndex - 1 };
      if (levelIndex === 0) return current;
      return {
        levelIndex: levelIndex - 1,
        stepIndex: lesson.levels[levelIndex - 1].steps.length - 1,
      };
    });
  }

  function handleNext() {
    setCursor((current) => {
      const { levelIndex, stepIndex } = current;
      if (stepIndex < lesson.levels[levelIndex].steps.length - 1) {
        return { levelIndex, stepIndex: stepIndex + 1 };
      }
      if (levelIndex === lesson.levels.length - 1) return current;
      return { levelIndex: levelIndex + 1, stepIndex: 0 };
    });
  }

  return (
    <div className="grid min-h-dvh grid-cols-1 grid-rows-[auto_auto_1fr_auto] md:grid-rows-[auto_1fr_auto] md:grid-cols-[35%_65%]">
      <LevelNavigation
        levels={lesson.levels}
        activeLevelIndex={levelIndex}
        onSelectLevel={(index) =>
          setCursor({ levelIndex: index, stepIndex: 0 })
        }
      />

      {currentStep.visual.scene === "experiment" ? (
        <Experiment
          key={`${levelIndex}-${stepIndex}`}
          visual={currentStep.visual}
          title={lesson.title}
          question={currentStep.instruction}
          instructions={currentStep.prompt}
          remember={lesson.remember}
        />
      ) : (
        <>
          {/* Left panel — Instructions */}
          <section
            aria-live="polite"
            aria-atomic="true"
            className="flex flex-col justify-center gap-4 bg-slate-100 p-5 lg:gap-8 lg:p-10"
          >
            <h1 className="text-4xl font-bold text-slate-900">
              {lesson.title}
            </h1>

            <p
              className={
                currentStep.visual.scene === "car"
                  ? "text-3xl leading-relaxed text-slate-700"
                  : "text-2xl leading-snug text-slate-700 xl:text-3xl"
              }
            >
              {currentStep.instruction}
            </p>
            {currentStep.prompt && (
              <p className="text-xl font-medium text-blue-800">
                {currentStep.prompt}
              </p>
            )}
          </section>

          {/* Right panel — Visual */}
          <VisualCanvas
            stepKey={`${levelIndex}-${stepIndex}`}
            visual={currentStep.visual}
          />
        </>
      )}
      <LessonNavigation
        onPrevious={handlePrevious}
        onNext={handleNext}
        previousDisabled={isFirst}
        nextDisabled={isLast}
      />
    </div>
  );
}
