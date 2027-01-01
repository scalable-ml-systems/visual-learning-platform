from manim import *
from visual_scene import VisualScene

INK = "#101B31"
BLUE = "#60D6FF"
AMBER = "#FFBF60"
MINT = "#77EFCA"
config.background_color = INK


def label(value, x, y, size=34, color=WHITE):
    return Text(str(value), font="DejaVu Sans", weight=BOLD, font_size=size, color=color).move_to([x, y, 0])


class ComparingUnitPrices(VisualScene):
    def construct(self):
        self.pack_a = VGroup(*[RoundedRectangle(width=.58, height=.82, corner_radius=.06, color=BLUE, fill_opacity=.7).move_to([-3.25 + i * .72, .65, 0]) for i in range(4)])
        self.pack_b = VGroup(*[RoundedRectangle(width=.45, height=.72, corner_radius=.05, color=AMBER, fill_opacity=.75).move_to([.8 + i * .55, .65, 0]) for i in range(6)])
        self.a_label = label("4 notebooks", -2.2, 1.55, 25, BLUE)
        self.b_label = label("6 notebooks", 2.2, 1.55, 25, AMBER)
        self.add(self.pack_a, self.pack_b, self.a_label, self.b_label)
        self.development = 0
        self.play_storyboard(lambda title: label(title, 0, 3.4, 30))

    def beat_introduce(self):
        self.play(Indicate(self.pack_a, color=BLUE), Indicate(self.pack_b, color=AMBER), run_time=.7)

    def beat_known(self):
        self.prices = VGroup(label("$6.00", -2.2, -.35, 36, BLUE), label("$8.40", 2.2, -.35, 36, AMBER))
        self.play(FadeIn(self.prices), run_time=.7)

    def beat_group(self):
        self.play(LaggedStart(*[Indicate(item, color=BLUE) for item in self.pack_a], lag_ratio=.2), run_time=.9)

    def beat_first_rate(self):
        self.first_rate = label("600¢ ÷ 4 = 150¢ each", -2.1, -1.35, 29, BLUE)
        self.play(FadeIn(self.first_rate), run_time=.8)

    def beat_second_pack(self):
        self.play(LaggedStart(*[Indicate(item, color=AMBER) for item in self.pack_b], lag_ratio=.15), run_time=.9)

    def beat_second_rate(self):
        self.second_rate = label("840¢ ÷ 6 = 140¢ each", 2.1, -1.35, 29, AMBER)
        self.play(FadeIn(self.second_rate), run_time=.8)

    def beat_compare(self):
        self.compare = VGroup(
            label("Notebooks", -2.2, -1.85, 20),
            label("Total cents", 0, -1.85, 20),
            label("Cents each", 2.2, -1.85, 20, MINT),
            label("4", -2.2, -2.35, 25, BLUE),
            label("600", 0, -2.35, 25, BLUE),
            label("150", 2.2, -2.35, 25, BLUE),
            label("6", -2.2, -2.8, 25, AMBER),
            label("840", 0, -2.8, 25, AMBER),
            label("140", 2.2, -2.8, 25, AMBER),
        )
        self.difference = label("10¢ less for each notebook", 0, -3.38, 24, MINT)
        self.play(FadeIn(self.compare), FadeIn(self.difference), run_time=.8)

    def beat_per(self):
        self.play(Indicate(self.compare[2], color=MINT), run_time=.7)

    def beat_answer(self):
        self.play(Indicate(self.second_rate, color=MINT), Indicate(self.pack_b, color=MINT), run_time=.8)

    def beat_develop(self):
        groups = [self.pack_a, self.pack_b, self.a_label, self.b_label]
        self.play(Indicate(groups[self.development % len(groups)]), run_time=.55)
        self.development += 1
