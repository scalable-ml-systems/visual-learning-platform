"""Model a fractional part of a recipe quantity with an area grid."""
from manim import Circumscribe, FadeIn, Indicate, Transform
from fraction_visuals import AMBER, BLUE, MINT, area_grid, expression, label
from visual_scene import VisualScene


class Lesson(VisualScene):
    def construct(self):
        self.grid = area_grid(4, 2, [0, 1, 2, 4, 5, 6], color=BLUE)
        self.half = area_grid(4, 2, [0, 1, 2], color=MINT)
        self.answer = expression([(3, 8), "cup"], y=-1.75)
        self.add(label("RECIPE AMOUNT", y=2.3, size=28, color=BLUE))
        self.play_storyboard(lambda title: label(title, y=3.35, size=30, color=AMBER))

    def beat_introduce(self):
        self.play(FadeIn(label("FULL RECIPE", y=1.5, color=BLUE)))

    def beat_known(self):
        self.play(FadeIn(label("3/4 cup", y=-1.2, size=28, color=BLUE)))

    def beat_find(self):
        self.play(FadeIn(label("HALF OF THIS AMOUNT?", y=-2.6, size=24, color=MINT)))

    def beat_fraction_of(self):
        self.play(Indicate(label("A FRACTION OF A QUANTITY", y=1.5, size=26), color=MINT))

    def beat_operation(self):
        self.play(FadeIn(expression([(1, 2), "×", (3, 4)], y=-1.7, size=30)))

    def beat_first_factor(self):
        self.play(Indicate(label("FIRST FACTOR: ONE HALF", y=-2.5, size=24, color=MINT)))

    def beat_show_quantity(self):
        self.play(FadeIn(self.grid), FadeIn(label("3 OF 4 COLUMNS", y=1.55, size=26, color=BLUE)))

    def beat_quarters(self):
        self.play(Indicate(self.grid, color=BLUE))

    def beat_split_half(self):
        self.play(FadeIn(label("SPLIT INTO TWO EQUAL ROWS", y=-1.15, size=25, color=AMBER)))

    def beat_grid_parts(self):
        self.play(Indicate(self.grid),
                  FadeIn(label("8 EQUAL PARTS; 6 SHADED", y=-1.2, size=24)))

    def beat_select_half(self):
        self.play(Transform(self.grid, self.half))
        self.play(Circumscribe(self.grid, color=MINT))

    def beat_equation(self):
        self.play(FadeIn(expression([(1, 2), "×", (3, 4), "=", (3, 8)], y=-1.75, size=28)))

    def beat_answer(self):
        self.play(FadeIn(self.answer), Circumscribe(self.answer, color=MINT))

    def beat_check(self):
        self.play(FadeIn(label("3/8 is half of 3/4", y=-2.55, size=24)))

    def beat_transfer(self):
        self.play(FadeIn(expression([(2, 3), "×", (3, 4), "=", (1, 2), "cup"], y=-2.45, size=24)))
