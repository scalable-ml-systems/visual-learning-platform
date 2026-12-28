"""Manim CE scene. Each nine-second beat matches one narration cue."""
import json
from pathlib import Path
from manim import *

INK = "#101B31"
MINT = "#69E6CE"
GOLD = "#FFCE73"
LILAC = "#C8B4FF"
config.background_color = INK
ROOT = Path(__file__).resolve().parents[1]


def label(value, x, y, size=32, color=WHITE):
    return Text(str(value), font="DejaVu Sans", weight=BOLD, font_size=size,
                color=color).move_to([x, y, 0])


def pizza(center):
    base = VGroup(*[Circle(radius=r, fill_color=c, fill_opacity=1, stroke_width=0)
                    for r, c in [(1.67, "#D38540"), (1.54, "#BB4936"), (1.48, GOLD)]])
    for i in range(8):
        direction = rotate_vector(RIGHT, (i + .5) * TAU / 8)
        base.add(Dot(1.13 * direction, radius=.17, color="#BF4437"),
                 Dot(.67 * direction, radius=.08, color="#844330"))
    return base.shift(center)


def cuts(center, count, offset=0):
    return VGroup(*[Line(center, center + 1.69 * rotate_vector(UP, offset-i*TAU/count),
                         color=INK, stroke_width=6) for i in range(count)])


def eaten(center, count):
    pieces = VGroup()
    for i in range(count // 2):
        wedge = Sector(radius=1.66, angle=TAU/count, start_angle=PI/2-(i+1)*TAU/count,
                       fill_color=MINT, fill_opacity=1, stroke_width=0)
        pieces.add(VGroup(wedge, *[Arc(radius=r, angle=TAU/count,
                    start_angle=PI/2-(i+1)*TAU/count, color="#268E89", stroke_width=4)
                    for r in np.arange(.16, 1.66, .18)]))
    return pieces.shift(center)


def fraction(x, top, bottom, width=.95):
    return VGroup(label(top, x, -1.91, 34, MINT),
                  Line([x-width/2, -2.35, 0], [x+width/2, -2.35, 0]),
                  label(bottom, x, -2.79, 34, GOLD))


class Pizza(Scene):
    def construct(self):
        beats = json.loads((ROOT / "lessons/equivalent-fractions-video.json").read_text())["beats"]
        people = json.loads((ROOT / "lessons/equivalent-fractions.json").read_text())["people"]
        a, b = [np.array([x, .38, 0]) for x in (-3.35, 3.35)]
        halves = [cuts(c, 2) for c in (a, b)]
        quarters = [cuts(c, 2, PI/2) for c in (a, b)]
        eighths = [cuts(c, 4, PI/4) for c in (a, b)]
        for lines in halves + quarters + eighths:
            lines.set_z_index(3)
        left, right = fraction(a[0], 2, 4), fraction(b[0], 4, 8)
        outline = VGroup(*[Sector(radius=1.66, start_angle=0, angle=PI/2,
                         fill_opacity=0, stroke_color=WHITE, stroke_width=9,
                         stroke_opacity=1).shift(c) for c in (a, b)]).set_z_index(4)
        self.add(pizza(a), pizza(b), *[label(p["name"], c[0], 2.59, 32, color)
                 for p, c, color in zip(people, (a,b), (MINT,LILAC))])
        caption = label(beats[0][0], 0, 3.45, 32)
        self.add(caption)
        self.wait(9)

        def beat(i, *actions, duration=1):
            nonlocal caption
            new = label(beats[i][0], 0, 3.45, 30)
            self.play(FadeOut(caption), FadeIn(new), *actions, run_time=duration)
            caption = new
            self.wait(9-duration)

        equal = label("=", 0, -2.35, 44)
        beat(1, *[Circumscribe(pizza(c), Circle, color=MINT, buff=.07) for c in (a,b)], duration=2)
        beat(2, Create(halves[0]), Create(quarters[0]))
        beat(3, FadeIn(left[1:]))
        beat(4, LaggedStart(*[FadeIn(w) for w in eaten(a,4)], lag_ratio=1), duration=4)
        beat(5, FadeIn(left[0]))
        beat(6, Create(halves[1]), Create(quarters[1]), Create(eighths[1]), duration=2)
        beat(7, FadeIn(right[1:]))
        beat(8, LaggedStart(*[FadeIn(w) for w in eaten(b,8)], lag_ratio=1), duration=6)
        beat(9, FadeIn(right[0]))
        beat(10, Indicate(left[0]), Indicate(right[0]), duration=2)
        beat(11, Create(outline), duration=2)
        beat(12, FadeOut(outline), Create(eighths[0]), duration=2)
        product = fraction(a[0], "2 × 2", "4 × 2", 2.1)
        beat(13, Transform(left, product))
        beat(14, Indicate(left[0], color=WHITE), duration=2)
        beat(15, FadeIn(equal))
        beat(16, *[FadeOut(lines) for lines in quarters+eighths], duration=2)
        simple = VGroup(fraction(a[0],1,2), fraction(b[0],1,2))
        beat(17, FadeOut(left), FadeOut(right), FadeIn(simple))
        summary = VGroup(fraction(a[0],2,4), fraction(0,4,8), fraction(b[0],1,2),
                         label("=", -1.675,-2.35,40), label("=",1.675,-2.35,40))
        beat(18, FadeOut(simple), FadeOut(equal), FadeIn(summary),
             FadeIn(quarters[0]), FadeIn(quarters[1]), FadeIn(eighths[1]))
        beat(19, Circumscribe(summary, color=MINT, buff=.15), duration=2)
