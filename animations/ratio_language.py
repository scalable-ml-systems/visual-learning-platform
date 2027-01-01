from manim import *
from visual_scene import VisualScene

INK = "#101B31"
APPLE = "#77EFCA"
ORANGE = "#FFBF60"
config.background_color = INK


def label(value, x, y, size=34, color=WHITE):
    return Text(str(value), font="DejaVu Sans", weight=BOLD, font_size=size, color=color).move_to([x, y, 0])


class UnderstandingRatios(VisualScene):
    def construct(self):
        self.apples = VGroup(*[Circle(.32, color=APPLE, fill_opacity=1).move_to([-2.9 + i * .85, .15, 0]) for i in range(3)])
        self.oranges = VGroup(*[Circle(.32, color=ORANGE, fill_opacity=1).move_to([.75 + i * .72, .15, 0]) for i in range(5)])
        self.labels = VGroup(label("Apples", -2.1, 1.15, 27, APPLE), label("Oranges", 2.2, 1.15, 27, ORANGE))
        self.development = 0
        self.add(self.apples, self.oranges, self.labels)
        self.play_storyboard(lambda title: label(title, 0, 3.4, 30))

    def beat_introduce(self):
        self.play(Indicate(self.apples, color=APPLE), Indicate(self.oranges, color=ORANGE), run_time=.7)

    def beat_known(self):
        self.play(Circumscribe(self.apples, color=APPLE), Circumscribe(self.oranges, color=ORANGE), run_time=.7)

    def beat_group(self):
        self.play(self.apples.animate.arrange(RIGHT, buff=.18).move_to([-2.3, .15, 0]), self.oranges.animate.arrange(RIGHT, buff=.14).move_to([2.1, .15, 0]), run_time=.8)

    def beat_order(self):
        self.play(Indicate(self.labels[0], color=APPLE), Indicate(self.labels[1], color=ORANGE), run_time=.7)

    def beat_notation(self):
        self.ratio = label("3 : 5", 0, -1.45, 48)
        self.play(FadeIn(self.ratio), run_time=.6)

    def beat_reverse(self):
        self.reverse = label("5 : 3", 0, -2.25, 34, ORANGE)
        self.play(FadeIn(self.reverse), Indicate(self.labels[1], color=ORANGE), run_time=.7)

    def beat_whole(self):
        self.whole = label("3 apples + 5 oranges = 8 fruit", 0, -2.55, 27)
        self.play(FadeIn(self.whole), run_time=.7)

    def beat_answer(self):
        self.play(Indicate(self.ratio, color=APPLE), run_time=.7)

    def beat_develop(self):
        groups = [self.apples, self.oranges, self.labels]
        self.play(Indicate(groups[self.development % len(groups)]), run_time=.55)
        self.development += 1
