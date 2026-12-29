"""Qualitative visual model for Convection; diagram is illustrative, not measured data."""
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
        pot = Rectangle(width=5.5, height=3.6, color=WHITE).move_to([0, 0.2, 0])
        loop = VGroup(Arrow([-1.5,-1.0,0],[-1.5,1.0,0],color=RED,buff=0.2), Arrow([1.5,1.0,0],[1.5,-1.0,0],color=BLUE,buff=0.2), Arrow([-1.3,1.1,0],[1.3,1.1,0],color=RED,buff=0.2), Arrow([1.3,-1.1,0],[-1.3,-1.1,0],color=BLUE,buff=0.2))
        self.diagram.add(pot, loop, label("WARM RISES", -2.2, 2.4, 18, RED), label("COOL SINKS", 2.2, -2.2, 18, BLUE))
        self.add(self.diagram)

    def show(self, heading, detail):
        next_heading = label(heading, y=2.75, size=30, color=CYAN)
        next_detail = label(detail, y=-2.65, size=21, color=WHITE)
        self.play(Transform(self.focus, next_heading), Transform(self.detail, next_detail), run_time=0.8)

    def beat_pot(self):
        self.show("POT", "A pot of water is warmed from below.")

    def beat_question(self):
        self.show("QUESTION", "What happens to the water near the heat source?")

    def beat_fluid(self):
        self.show("FLUID", "Water is a fluid, so it can move through the pot.")

    def beat_warm(self):
        self.show("WARM", "Fluid near the bottom warms and becomes less dense.")

    def beat_rise(self):
        self.show("RISE", "The warmer fluid rises through the surrounding water.")

    def beat_up_arrow(self):
        self.show("UP ARROW", "Show the upward part of a convection current.")

    def beat_cool(self):
        self.show("COOL", "Higher in the pot, the rising fluid can cool.")

    def beat_sink(self):
        self.show("SINK", "Cooler, denser fluid sinks toward the bottom.")

    def beat_circulate(self):
        self.show("CIRCULATE", "The rising and sinking movements form a circulation.")

    def beat_carry(self):
        self.show("CARRY", "The moving fluid carries energy through the pot.")

    def beat_name(self):
        self.show("NAME", "This transfer by fluid motion is convection.")

    def beat_motion(self):
        self.show("MOTION", "The fluid circulates; it does not stay in one place.")

    def beat_cause(self):
        self.show("CAUSE", "Heating from below starts the temperature difference.")

    def beat_compare(self):
        self.show("COMPARE", "Warm fluid rises and cooler fluid sinks.")

    def beat_recap(self):
        self.show("RECAP", "That circulation transfers thermal energy by convection.")
