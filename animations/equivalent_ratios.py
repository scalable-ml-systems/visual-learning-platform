from manim import *
from visual_scene import VisualScene

INK = "#101B31"
BLUE = "#60D6FF"
AMBER = "#FFBF60"
MINT = "#77EFCA"
config.background_color = INK


def label(value, x, y, size=34, color=WHITE):
    return Text(str(value), font="DejaVu Sans", weight=BOLD, font_size=size, color=color).move_to([x, y, 0])


class EquivalentRatios(VisualScene):
    def construct(self):
        self.concentrate = label("Concentrate", -2.6, 1.55, 27, BLUE)
        self.water = label("Water", 2.4, 1.55, 27, AMBER)
        self.first = VGroup(*[Square(.48, color=BLUE, fill_opacity=.85).move_to([-3.15 + i * .62, .55, 0]) for i in range(2)])
        self.second = VGroup(*[Square(.48, color=AMBER, fill_opacity=.85).move_to([.75 + i * .57, .55, 0]) for i in range(5)])
        self.table = VGroup(label("2 cups", -2.5, -.55, 32, BLUE), label("5 cups", 2.5, -.55, 32, AMBER))
        self.add(self.concentrate, self.water, self.first, self.second)
        self.development = 0
        self.play_storyboard(lambda title: label(title, 0, 3.4, 30))

    def beat_introduce(self):
        self.play(Indicate(self.first, color=BLUE), Indicate(self.second, color=AMBER), run_time=.7)

    def beat_known(self):
        if self.table in self.mobjects:
            self.play(Indicate(self.table), run_time=.7)
        else:
            self.play(FadeIn(self.table), run_time=.7)

    def beat_table(self):
        if hasattr(self, "grid"):
            self.play(Indicate(self.grid), run_time=.7)
            return
        self.grid = VGroup(*[Line([-3.2, y, 0], [3.2, y, 0], color="#71829E") for y in (-.95, -.2, .55)])
        self.play(Create(self.grid), run_time=.7)

    def beat_scale(self):
        if hasattr(self, "scale"):
            self.play(Indicate(self.scale), run_time=.7)
            return
        self.scale = label("× 3", 0, .15, 32, MINT)
        self.play(FadeIn(self.scale), self.first.animate.scale(1.15), self.second.animate.scale(1.15), run_time=.8)

    def beat_line(self):
        if hasattr(self, "number_line"):
            self.play(Indicate(self.number_line), run_time=.7)
            return
        xs = [-2.8, -1.85, -.9, .05, 1, 1.95, 2.9]
        upper = Line([-3, -.75, 0], [3, -.75, 0], color=BLUE, stroke_width=4)
        lower = Line([-3, -1.55, 0], [3, -1.55, 0], color=AMBER, stroke_width=4)
        upper_ticks = VGroup(*[Line([x, -.87, 0], [x, -.63, 0], color=BLUE) for x in xs])
        lower_ticks = VGroup(*[Line([x, -1.67, 0], [x, -1.43, 0], color=AMBER) for x in xs])
        upper_values = VGroup(*[label(value, x, -.43, 21, BLUE) for value, x in zip(("0", "2", "4", "6"), xs[::2], strict=True)])
        lower_values = VGroup(*[label(value, x, -1.95, 21, AMBER) for value, x in zip(("0", "5", "10", "15"), xs[::2], strict=True)])
        self.number_line = VGroup(upper, lower, upper_ticks, lower_ticks, upper_values, lower_values)
        self.play(FadeOut(self.table), FadeOut(self.grid), FadeOut(self.scale), Create(upper), Create(lower), FadeIn(upper_ticks, lower_ticks, upper_values, lower_values), run_time=.8)
        self.number_line = VGroup(upper, lower, upper_ticks, lower_ticks, upper_values, lower_values)

    def beat_calculate(self):
        if not hasattr(self, "result"):
            self.result = label("5 × 3 = 15 cups", 0, -2.72, 36, AMBER)
            self.play(FadeIn(self.result), run_time=.7)
        else:
            total = label("6 + 15 = 21 cups total", 0, -2.72, 34, AMBER)
            self.play(Transform(self.result, total), run_time=.7)

    def beat_per(self):
        if hasattr(self, "pair"):
            self.play(Indicate(self.pair), run_time=.7)
        else:
            self.pair = label("2 concentrate for every 5 water", 0, -3.4, 26)
            self.play(FadeIn(self.pair), run_time=.7)

    def beat_check(self):
        self.equation = label("2 : 5 = 6 : 15", 0, -2.45, 36, MINT)
        self.play(Transform(self.result, self.equation), run_time=.7)

    def beat_answer(self):
        if not getattr(self, "answerShown", False):
            answer = label("15 cups of water", 0, -2.45, 36, MINT)
            self.play(Transform(self.result, answer), run_time=.7)
            self.answerShown = True
        else:
            self.play(Indicate(self.result, color=MINT), run_time=.7)

    def beat_develop(self):
        groups = [self.first, self.second, self.number_line] if hasattr(self, "number_line") else [self.first, self.second, self.table]
        self.play(Indicate(groups[self.development % len(groups)]), run_time=.55)
        self.development += 1
