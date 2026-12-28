"""Manim CE scene timed from the Kokoro sentence recordings."""
from visual_scene import VisualScene
from manim import *

INK = "#101B31"
MINT = "#69E6CE"
GOLD = "#FFCE73"
LILAC = "#C8B4FF"
config.background_color = INK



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


def ring(pie, color=MINT):
    return ShowPassingFlash(Circle(radius=1.75, color=color).move_to(pie), time_width=.8)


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


class Pizza(VisualScene):
    def construct(self):
        scenes = self.timeline
        people = self.lesson["animation"]["labels"]
        a, b = [np.array([x, .38, 0]) for x in (-3.35, 3.35)]
        halves = [cuts(c, 2) for c in (a, b)]
        quarters = [cuts(c, 2, PI/2) for c in (a, b)]
        eighths = [cuts(c, 4, PI/4) for c in (a, b)]
        for lines in halves + quarters + eighths:
            lines.set_z_index(3)
        left, right = fraction(a[0], 2, 4), fraction(b[0], 4, 8)
        pies = [pizza(a), pizza(b)]
        portions = [eaten(a, 4), eaten(b, 8)]
        title = label(scenes[0]["title"], 0, 3.45)
        self.add(*pies, title, *[label(p, c[0], 2.59, 32, color)
                 for p, c, color in zip(people, (a,b), (MINT,LILAC))])

        at = self.at

        def scene(number, *changes):
            nonlocal title
            data = scenes[number - 1]
            if number > 1:
                new = label(data["title"], 0, 3.45)
                at(data["start"], FadeOut(title), FadeIn(new), *changes, duration=.625)
                title = new

            # Relative word onsets measured against the default American voice.
            return lambda sentence, position: self.cue(number, sentence, position)

        cue = scene(1)
        at(cue(1, .65), *[ring(p)
                           for p in pies], duration=2)
        question = label(scenes[0]["lines"][1], 0, -2.2, 36)
        at(cue(2, .12), FadeIn(question))

        for i, value in enumerate((left, right)):
            cue = scene(i + 2, *([FadeOut(question)] if i == 0 else []))
            cuts_to_show = [halves[i], quarters[i]] + ([eighths[i]] if i else [])
            at(cue(1, .46 if not i else .51), *map(Create, cuts_to_show))
            at(cue(2, .35), LaggedStart(*map(FadeIn, portions[i]), lag_ratio=.65))
            at(cue(3, .33), FadeIn(value))
            at(cue(3, 1) + .15, Indicate(value[0], color=MINT),
               Indicate(value[2], color=GOLD), duration=1)

        cue = scene(4)
        at(cue(1, .38), ring(pies[0]))
        product = fraction(a[0], "2 × 2", "4 × 2", 2.1)
        at(cue(1, .8), LaggedStart(*map(Create, eighths[0]), lag_ratio=.75),
           Transform(left, product), duration=1.5)

        cue = scene(5)
        at(cue(1, .34), Transform(left, fraction(a[0], 4, 8)))
        equal = label("=", 0, -2.35, 42)
        at(cue(2, .52), FadeIn(equal), *[Circumscribe(p, color=MINT)
                                          for p in portions], duration=2)

        cue = scene(6, FadeOut(equal))
        at(cue(1, .06), FadeOut(eighths[0]), Transform(left, fraction(a[0], 2, 4)), duration=.75)
        at(cue(1, .33), Indicate(right), duration=.75)
        at(cue(1, .56), FadeIn(equal))
        half = fraction(0, 1, 2)
        signs = VGroup(label("=", -1.675, -2.35, 40), label("=", 1.675, -2.35, 40))
        at(cue(2, .5), FadeOut(equal), FadeIn(signs), FadeIn(half),
           FadeOut(quarters[0]), FadeOut(quarters[1]), FadeOut(eighths[1]))

        cue = scene(7, FadeOut(half), FadeOut(signs), FadeIn(quarters[0]),
                    FadeIn(quarters[1]), FadeIn(eighths[1]))
        definitions = self.lesson["vocabulary"]
        top = label(definitions[0]["term"], 0, -1.91, 27, MINT)
        bottom = label(definitions[1]["term"], 0, -2.79, 27, GOLD)
        at(cue(1, .15), FadeIn(top), Indicate(left[0]), Indicate(right[0]),
           *[Circumscribe(p, color=MINT) for p in portions], duration=2)
        at(cue(2, .10), FadeIn(bottom), Indicate(left[2]), Indicate(right[2]),
           *[ring(p, GOLD) for p in pies], duration=2)

        cue = scene(8, FadeOut(top), FadeOut(bottom))
        at(cue(1, .52), FadeIn(equal))
        at(cue(2, .34), FadeOut(quarters[0]), FadeOut(quarters[1]), FadeOut(eighths[1]),
           Transform(left, fraction(a[0], 1, 2)), Transform(right, fraction(b[0], 1, 2)))
        self.until(scenes[-1]["end"])
