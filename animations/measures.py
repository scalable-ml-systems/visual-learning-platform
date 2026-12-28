"""Reusable liter models and stacked measurements."""
from manim import (VGroup, Text, Line, Rectangle, RoundedRectangle, BOLD, WHITE)

BLUE = "#60D6FF"
AMBER = "#FFBF60"
MINT = "#77EFCA"
INK = "#101B31"


def label(text, x, y, size=32, color=WHITE):
    return Text(str(text), font="DejaVu Sans", weight=BOLD, font_size=size,
                color=color).move_to([x, y, 0])


def measure(fraction, x, color):
    return VGroup(label(fraction["numerator"], x, -2.08, 34, color),
                  Line([x-.45,-2.5,0], [x+.45,-2.5,0]),
                  label(fraction["denominator"], x, -2.93, 34),
                  label("L", x+.83, -2.5, 29))


class Vessel:
    bottom = -1.45
    height = 3.4
    width = 2.45

    def __init__(self, x, name, color):
        self.x = x
        self.frame = VGroup(
            RoundedRectangle(width=self.width, height=self.height, corner_radius=.09,
                             stroke_color="#D1E1F4", stroke_width=4),
        ).move_to([x,self.bottom+self.height/2,0]).set_z_index(3)
        self.name = label(name, x, 2.59, 28, color)
        self.full = label("1 L", x+self.width/2+.49, self.bottom+self.height, 21)
        self.group = VGroup(self.frame, self.name)

    def tick(self, fraction, color=WHITE):
        y = self.bottom + self.height * fraction
        return Line([self.x-self.width/2,y,0],[self.x+self.width/2,y,0],
                    color=color,stroke_width=3).set_z_index(4)

    def part(self, start, amount, color):
        return Rectangle(width=self.width-.06, height=self.height*amount,
                         stroke_width=0,fill_color=color,fill_opacity=.85).move_to(
            [self.x,self.bottom+self.height*(start+amount/2),0])
