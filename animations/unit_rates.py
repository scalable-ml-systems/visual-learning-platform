from manim import *
from visual_scene import VisualScene

INK = "#101B31"
BLUE = "#60D6FF"
MINT = "#77EFCA"
config.background_color = INK


def label(value, x, y, size=34, color=WHITE):
    return Text(str(value), font="DejaVu Sans", weight=BOLD, font_size=size, color=color).move_to([x, y, 0])


class UnitRates(VisualScene):
    def construct(self):
        self.bike = VGroup(Circle(.24, color=BLUE), Circle(.24, color=BLUE).shift(RIGHT * 1.25), Line(LEFT * .5, RIGHT * .9, color=BLUE, stroke_width=5)).scale(.8).move_to([0, 1.1, 0])
        self.miles = VGroup(*[Rectangle(width=1.65, height=.55, color=BLUE, fill_opacity=.75).move_to([-2.55 + i * 2.55, -.2, 0]) for i in range(3)])
        self.hours = VGroup(*[label("1 hour", -2.55 + i * 2.55, -1.15, 25, MINT) for i in range(3)])
        self.add(self.bike)
        self.development = 0
        self.play_storyboard(lambda title: label(title, 0, 3.4, 30))

    def beat_introduce(self):
        self.play(FadeIn(self.miles), FadeIn(self.hours), run_time=.8)

    def beat_known(self):
        self.total = label("36 miles", 0, 1.9, 38, BLUE)
        self.time_label = label("3 hours", 0, -2.0, 34, MINT)
        self.play(FadeIn(self.total), FadeIn(self.time_label), run_time=.7)

    def beat_group(self):
        self.play(LaggedStart(*[Indicate(part, color=BLUE) for part in self.miles], lag_ratio=.25), run_time=1)

    def beat_divide(self):
        self.calc = label("36 ÷ 3 = 12", 0, -.2, 39, MINT)
        self.play(FadeIn(self.calc), run_time=.7)

    def beat_table(self):
        self.table = VGroup(label("Hours", -1.8, .75, 27, MINT), label("Miles", 1.7, .75, 27, BLUE), label("3", -1.8, .05, 32), label("36", 1.7, .05, 32), label("1", -1.8, -.65, 32), label("12", 1.7, -.65, 32))
        self.play(FadeIn(self.table), run_time=.7)

    def beat_line(self):
        xs = [-2.7, -0.9, 0.9, 2.7]
        upper = Line([-3, -1.45, 0], [3, -1.45, 0], color=MINT, stroke_width=4)
        lower = Line([-3, -2.2, 0], [3, -2.2, 0], color=BLUE, stroke_width=4)
        upper_ticks = VGroup(*[Line([x, -1.57, 0], [x, -1.33, 0], color=MINT) for x in xs])
        lower_ticks = VGroup(*[Line([x, -2.32, 0], [x, -2.08, 0], color=BLUE) for x in xs])
        upper_values = VGroup(*[label(value, x, -1.78, 20, MINT) for value, x in zip(("0", "1", "2", "3"), xs, strict=True)])
        lower_values = VGroup(*[label(value, x, -2.53, 20, BLUE) for value, x in zip(("0", "12", "24", "36"), xs, strict=True)])
        self.line = VGroup(upper, lower, upper_ticks, lower_ticks, upper_values, lower_values)
        self.play(Create(upper), Create(lower), FadeIn(upper_ticks, lower_ticks, upper_values, lower_values), run_time=.8)

    def beat_per(self):
        self.rate = label("12 miles per hour", 0, -2.45, 38, MINT)
        self.play(FadeIn(self.rate), run_time=.7)

    def beat_check(self):
        self.check = label("12 × 3 = 36 miles", 0, -2.8, 30)
        self.play(FadeIn(self.check), run_time=.7)

    def beat_answer(self):
        self.play(Indicate(self.rate, color=MINT), run_time=.7)

    def beat_develop(self):
        groups = [self.bike, self.miles, self.hours]
        self.play(Indicate(groups[self.development % len(groups)]), run_time=.55)
        self.development += 1
