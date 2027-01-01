"""Frame-aligned Manim helpers for a validated lesson and its recorded narration."""
import json
import os
from pathlib import Path

from manim import Scene, config


class VisualScene(Scene):
    def setup(self):
        folder = Path(os.environ["VISUAL_LESSON_DIR"])
        self.lesson = json.loads((folder / "lesson.json").read_text())
        self.timeline = json.loads((folder / "timeline.json").read_text())

    def until(self, seconds):
        fps = config.frame_rate
        frames = round(seconds * fps) - round(self.time * fps)
        if frames > 0:
            self.wait(frames / fps)

    def at(self, seconds, *actions, duration=1):
        self.until(seconds)
        fps = config.frame_rate
        self.play(*actions, run_time=round(duration * fps) / fps)

    def cue(self, scene, sentence, position=0):
        """One-based scene/sentence numbers, fractional position in recorded speech."""
        start, end = self.timeline[scene - 1]["timing"][sentence - 1]
        return start + position * (end - start)

    def play_storyboard(self, heading):
        """Dispatch one named scene action per measured speech interval."""
        from manim import FadeIn, FadeOut

        title = None
        for scene in self.timeline:
            new = heading(scene["title"])
            if title is None:
                self.add(new)
            else:
                self.until(scene["start"])
                self.play(FadeOut(title), run_time=.25)
                self.play(FadeIn(new), run_time=.25)
            title = new
            for beat, (start, end) in zip(scene["storyboard"], scene["timing"], strict=True):
                self.until(start + .15 * (end - start))
                getattr(self, "beat_" + beat["action"])()
        self.until(self.lesson["durationSeconds"])
