"""Qualitative visual model for Heating and Cooling Curves; diagram is illustrative, not measured data."""
import numpy as np
from manim import Arrow, Axes, Circle, Create, Dot, DOWN, Line, Polygon, Rectangle, Text, Transform, VGroup, WHITE, YELLOW, BLUE, RED, GREEN, config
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
        axes = Axes(x_range=[0, 6, 1], y_range=[0, 5, 1], x_length=7, y_length=3.5, tips=False).shift(DOWN*0.1)
        graph = VGroup(Line([-3,-1.25,0],[-2,0,0],color=BLUE,stroke_width=5), Line([-2,0,0],[-0.6,0,0],color=YELLOW,stroke_width=5), Line([-0.6,0,0],[0.4,1.2,0],color=RED,stroke_width=5), Line([0.4,1.2,0],[1.8,1.2,0],color=YELLOW,stroke_width=5), Line([1.8,1.2,0],[3,2.5,0],color=RED,stroke_width=5))
        self.diagram.add(axes, graph, label("TEMPERATURE", -4.8, 1.6, 19), label("THERMAL ENERGY ADDED", 2.2, -2.0, 18))
        self.add(self.diagram)

    def show(self, heading, detail):
        next_heading = label(heading, y=2.75, size=30, color=CYAN)
        next_detail = label(detail, y=-2.65, size=21, color=WHITE)
        self.play(Transform(self.focus, next_heading), Transform(self.detail, next_detail), run_time=0.8)

    def beat_pot(self):
        self.show("POT", "A pot of ice water warms on a stove.")

    def beat_question(self):
        self.show("QUESTION", "How could a graph show what happens as energy enters?")

    def beat_curve(self):
        self.show("CURVE", "A heating curve connects temperature with added thermal energy.")

    def beat_solid(self):
        self.show("SOLID", "First, the ice warms while it remains solid.")

    def beat_slope(self):
        self.show("SLOPE", "On a sloped segment, the temperature changes within one state.")

    def beat_warming(self):
        self.show("WARMING", "As thermal energy enters, the temperature rises between phase changes.")

    def beat_melting(self):
        self.show("MELTING", "At the melting point, ice and liquid water can coexist.")

    def beat_plateau(self):
        self.show("PLATEAU", "During melting at fixed pressure, temperature stays constant.")

    def beat_phase_change(self):
        self.show("PHASE CHANGE", "The plateau marks a phase change, not a temperature rise.")

    def beat_cooling(self):
        self.show("COOLING", "A cooling curve shows temperature as thermal energy leaves.")

    def beat_cool_slope(self):
        self.show("COOL SLOPE", "Sloped sections show cooling within one state.")

    def beat_freezing(self):
        self.show("FREEZING", "A plateau can mark freezing while temperature stays constant.")

    def beat_summary(self):
        self.show("SUMMARY", "Heating and cooling curves organize a sequence of changes.")

    def beat_compare(self):
        self.show("COMPARE", "Slopes show temperature change; plateaus show phase changes.")

    def beat_model_limit(self):
        self.show("MODEL LIMIT", "The curve helps us connect observations to a particle model.")
