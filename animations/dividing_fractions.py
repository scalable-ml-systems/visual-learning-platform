"""Count equal one-quarter-liter groups in one and one-half liters."""
from manim import Circumscribe, FadeIn, Indicate
from fraction_visuals import AMBER, BLUE, MINT, bar, expression, label
from visual_scene import VisualScene


class Lesson(VisualScene):
    def construct(self):
        self.groups = bar(6, 6, color=BLUE, width=7.2, height=.8)
        self.answer = label("6 bottles", y=-1.8, size=38, color=MINT)
        self.add(label("JUICE TO BOTTLE", y=2.3, size=28, color=BLUE))
        self.play_storyboard(lambda title: label(title, y=3.35, size=30, color=AMBER))

    def beat_introduce(self):
        self.play(FadeIn(label("1 1/2 L TOTAL", y=1.45, color=BLUE)))

    def beat_known(self):
        self.play(FadeIn(label("1/4 L IN EACH BOTTLE", y=-1.15, size=27, color=AMBER)))

    def beat_find(self):
        self.play(FadeIn(label("NUMBER OF BOTTLES?", y=-2.55, size=25, color=MINT)))

    def beat_total_and_group(self):
        self.play(Indicate(label("TOTAL AMOUNT ÷ GROUP SIZE", y=1.45, size=25), color=MINT))

    def beat_operation(self):
        self.play(FadeIn(label("DIVISION", y=-1.7, size=31, color=AMBER)))

    def beat_group_size(self):
        self.play(FadeIn(label("ONE BOTTLE = ONE GROUP", y=-2.5, size=24)))

    def beat_partition_total(self):
        self.play(FadeIn(self.groups), FadeIn(label("SIX EQUAL QUARTER-LITER GROUPS", y=1.35, size=24)))

    def beat_bottle_groups(self):
        self.play(*[Circumscribe(cell, color=AMBER, buff=.02) for cell in self.groups])

    def beat_count_groups(self):
        self.play(Indicate(label("1  2  3  4  5  6", y=-1.2, size=30, color=MINT)))

    def beat_division_notation(self):
        self.play(FadeIn(expression([(3, 2), "L ÷", (1, 4), "L per bottle"], y=-1.65, size=26)))

    def beat_quotient(self):
        self.play(FadeIn(expression([(3, 2), "÷", (1, 4), "=", (6, 1)], y=-2.45, size=28)))

    def beat_units(self):
        self.play(FadeIn(label("liters ÷ liters per bottle = bottles", y=-2.5, size=22)))

    def beat_answer(self):
        self.play(FadeIn(self.answer), Circumscribe(self.answer, color=MINT))

    def beat_check(self):
        self.play(Indicate(self.groups, color=BLUE))

    def beat_transfer(self):
        self.play(FadeIn(expression([(1, 2), "L ÷", (1, 8), "L per bottle =", (4, 1)], y=-2.5, size=22)))
