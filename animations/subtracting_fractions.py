"""Subtract unlike fractions with a twelve-part water model."""
from manim import Circumscribe, FadeIn, FadeOut, Indicate, Transform
from fraction_visuals import AMBER, BLUE, MINT, bar, expression, label
from visual_scene import VisualScene


class Lesson(VisualScene):
    def construct(self):
        self.amount = bar(3, 4, color=BLUE)
        self.removed = bar(4, 12, y=-.25, color=AMBER)
        self.answer = expression([(5, 12), "L"], y=-1.8)
        self.add(label("BOTTLE OF WATER", y=2.3, size=28, color=BLUE))
        self.play_storyboard(lambda title: label(title, y=3.35, size=30, color=MINT))

    def beat_introduce(self):
        self.play(FadeIn(self.amount), Indicate(label("STARTING AMOUNT", y=1.2)))

    def beat_known(self):
        self.play(FadeIn(label("3/4 liter", y=-.35, color=BLUE)))

    def beat_find(self):
        self.play(FadeIn(label("AMOUNT LEFT?", y=-1.1, color=MINT)))

    def beat_take_away(self):
        self.play(Indicate(self.amount, color=BLUE))

    def beat_operation(self):
        self.play(FadeIn(label("SUBTRACTION", y=-1.1, color=AMBER)))

    def beat_need_parts(self):
        self.play(FadeIn(label("Make the part sizes match", y=-1.7, size=26)))

    def beat_denominators(self):
        self.play(Indicate(label("4", x=-.7, y=-1.1, size=46), color=BLUE),
                  Indicate(label("3", x=.7, y=-1.1, size=46), color=AMBER))

    def beat_common(self):
        self.common = label("COMMON DENOMINATOR: 12", y=-1.7, size=27, color=MINT)
        self.play(FadeIn(self.common))

    def beat_rename_start(self):
        self.play(FadeOut(self.common), Transform(self.amount, bar(9, 12, color=BLUE)),
                  FadeIn(expression([(3, 4), "=", (9, 12)], y=-1.7, size=28)))

    def beat_rename_drink(self):
        self.play(FadeIn(self.removed),
                  FadeIn(expression([(1, 3), "=", (4, 12)], y=-1.7, size=28)))

    def beat_equal_parts(self):
        self.play(Indicate(self.amount, color=MINT), Indicate(self.removed, color=AMBER))

    def beat_subtract(self):
        self.play(FadeIn(expression([(9, 12), "−", (4, 12), "=", (5, 12)], y=-1.75, size=28)))

    def beat_answer(self):
        self.play(FadeIn(self.answer), Circumscribe(self.answer, color=MINT))

    def beat_check(self):
        self.play(FadeIn(label("5/12 is less than 3/4", y=-2.55, size=24)))

    def beat_transfer(self):
        self.play(FadeIn(expression([(2, 3), "−", (1, 6), "=", (1, 2), "L"], y=-2.45, size=23)))
