"""Compare unlike fractions by making equal-sized twelfths."""
from manim import Circumscribe, FadeIn, Indicate, Transform
from fraction_visuals import AMBER, BLUE, MINT, bar, expression, label
from visual_scene import VisualScene


class Lesson(VisualScene):
    def construct(self):
        self.gregory = bar(3, 4, y=1.15, color=BLUE)
        self.alex = bar(2, 3, y=.05, color=AMBER)
        self.gregory_twelve = bar(9, 12, y=1.15, color=BLUE)
        self.alex_twelve = bar(8, 12, y=.05, color=AMBER)
        self.answer = expression([(1, 12), "mile farther"], y=-2.25, size=26)
        self.add(label("MILES WALKED", y=2.3, size=28, color=MINT))
        self.play_storyboard(lambda title: label(title, y=3.35, size=30, color=MINT))

    def beat_introduce(self):
        self.play(FadeIn(label("GREGORY", x=-2.1, y=1.8, color=BLUE)),
                  FadeIn(label("ALEX", x=-2.1, y=.7, color=AMBER)))

    def beat_known(self):
        self.play(FadeIn(self.gregory), FadeIn(self.alex))

    def beat_find(self):
        self.play(FadeIn(label("WHO WENT FARTHER? BY HOW MUCH?", y=-1.2, size=24, color=MINT)))

    def beat_denominators(self):
        self.play(FadeIn(expression([(3, 4), "versus", (2, 3)], y=-1.8, size=30)))

    def beat_common(self):
        self.play(FadeIn(label("COMMON DENOMINATOR: 12", y=-1.2, size=27, color=MINT)))

    def beat_rename_gregory(self):
        self.play(Transform(self.gregory, self.gregory_twelve),
                  FadeIn(expression([(3, 4), "=", (9, 12)], y=-1.8, size=27)))

    def beat_rename_alex(self):
        self.play(Transform(self.alex, self.alex_twelve),
                  FadeIn(expression([(2, 3), "=", (8, 12)], y=-1.8, size=27)))

    def beat_equal_parts(self):
        self.play(Indicate(self.gregory, color=BLUE), Indicate(self.alex, color=AMBER))

    def beat_compare(self):
        self.play(FadeIn(expression([(9, 12), "−", (8, 12), "=", (1, 12)], y=-1.8, size=27)))

    def beat_who(self):
        self.play(Circumscribe(self.gregory, color=MINT))

    def beat_difference(self):
        self.play(FadeIn(self.answer), Circumscribe(self.answer, color=MINT))

    def beat_reason(self):
        self.play(Indicate(label("9 TWELFTHS IS GREATER THAN 8", y=-2.85, size=22)))

    def beat_transfer_known(self):
        self.play(FadeIn(expression([(5, 8), "versus", (3, 4)], y=-1.5, size=27)))

    def beat_transfer_common(self):
        self.play(FadeIn(expression([(5, 8), "versus", (6, 8)], y=-2.1, size=27)))

    def beat_transfer_answer(self):
        self.play(FadeIn(label("ALEX IS FARTHER BY 1/8 MILE", y=-2.85, size=23, color=AMBER)))
