"""Qualitative visual model for Periodic Table; diagram is illustrative, not measured data."""
import numpy as np
from manim import Arrow, Axes, Circle, Create, Dot, Line, Polygon, Rectangle, Text, Transform, VGroup, WHITE, YELLOW, BLUE, RED, GREEN, config
from visual_scene import VisualScene

config.background_color = "#101B31"
CYAN = "#78E4FF"

def label(value, x=0, y=0, size=28, color=WHITE):
    return Text(value, font="DejaVu Sans", font_size=size, color=color).move_to([x, y, 0])

class Lesson(VisualScene):
    def construct(self):
        self.focus = label("", y=2.75, size=30, color=CYAN)
        self.detail = label("", y=-2.65, size=22, color=WHITE)
        self.diagram = VGroup()
        self.add(self.focus, self.detail)
        self.draw_diagram()
        self.play_storyboard(lambda title: label(title, y=3.38, size=32, color=CYAN))

    def draw_diagram(self):
        tiles = VGroup(*[Rectangle(width=1.4,height=1.35,color=CYAN).move_to([-2.2+i*2.2,0,0]) for i in range(3)])
        texts = VGroup(label("1\nH\nHydrogen",-2.2,0,19),label("2\nHe\nHelium",0,0,19),label("3\nLi\nLithium",2.2,0,19))
        self.diagram.add(tiles,texts,label("ATOMIC NUMBER INCREASES →",0,-1.5,18,YELLOW))
        self.add(self.diagram)

    def show(self, heading, detail):
        next_heading = label(heading, y=2.75, size=30, color=CYAN)
        next_detail = label(detail, y=-2.65, size=21, color=WHITE)
        self.play(Transform(self.focus, next_heading), Transform(self.detail, next_detail), run_time=0.8)

    def beat_chart(self):
        self.show("CHART", "A chemistry chart contains boxes for elements.")

    def beat_question(self):
        self.show("QUESTION", "How can one box identify an element?")

    def beat_cell(self):
        self.show("CELL", "Let’s read the information in a single cell.")

    def beat_symbol(self):
        self.show("SYMBOL", "A cell shows a chemical symbol and element name.")

    def beat_name(self):
        self.show("NAME", "The symbol is a short label for that element.")

    def beat_oxygen(self):
        self.show("OXYGEN", "For example, the symbol O identifies oxygen.")

    def beat_atomic_number(self):
        self.show("ATOMIC NUMBER", "The atomic number tells the number of protons.")

    def beat_oxygen_number(self):
        self.show("OXYGEN NUMBER", "For oxygen, the atomic number is eight.")

    def beat_protons(self):
        self.show("PROTONS", "That number identifies the proton count in an oxygen atom.")

    def beat_increasing(self):
        self.show("INCREASING", "The table places elements in increasing atomic number.")

    def beat_sequence(self):
        self.show("SEQUENCE", "Hydrogen is 1, helium is 2, and lithium is 3.")

    def beat_organize(self):
        self.show("ORGANIZE", "The number sequence helps organize the chart.")

    def beat_cell_summary(self):
        self.show("CELL SUMMARY", "A cell links an element name, symbol, and atomic number.")

    def beat_connect(self):
        self.show("CONNECT", "Atomic number connects the chart to proton count.")

    def beat_recap(self):
        self.show("RECAP", "The periodic table is a useful map of element information.")
