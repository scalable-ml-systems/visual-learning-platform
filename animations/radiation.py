"""Qualitative visual model for Radiation; diagram is illustrative, not measured data."""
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
        sun = Circle(radius=0.75, color=YELLOW, fill_color=YELLOW, fill_opacity=0.8).move_to([-3.2,0,0])
        earth = Circle(radius=0.75, color=BLUE, fill_color=BLUE, fill_opacity=0.8).move_to([3.2,0,0])
        wave = VGroup(*[Line([-2.2+i*0.55,0.35,0],[-1.95+i*0.55,-0.35,0],color=YELLOW,stroke_width=4) for i in range(8)])
        self.diagram.add(sun, earth, wave, label("SOURCE", -3.2, -1.2, 18), label("RECEIVER", 3.2, -1.2, 18))
        self.add(self.diagram)

    def show(self, heading, detail):
        next_heading = label(heading, y=2.75, size=30, color=CYAN)
        next_detail = label(detail, y=-2.65, size=21, color=WHITE)
        self.play(Transform(self.focus, next_heading), Transform(self.detail, next_detail), run_time=0.8)

    def beat_sun(self):
        self.show("SUN", "Sunlight crosses space before reaching Earth.")

    def beat_question(self):
        self.show("QUESTION", "How can energy travel across that gap?")

    def beat_gap(self):
        self.show("GAP", "This transfer does not need the Sun and Earth to touch.")

    def beat_definition(self):
        self.show("DEFINITION", "Radiation transfers energy by electromagnetic waves.")

    def beat_wave(self):
        self.show("WAVE", "Draw a simple wave path from the Sun toward Earth.")

    def beat_model(self):
        self.show("MODEL", "The wave drawing is a model, not a picture of visible light alone.")

    def beat_arrive(self):
        self.show("ARRIVE", "Energy carried by radiation reaches Earth’s surface.")

    def beat_absorb(self):
        self.show("ABSORB", "The surface absorbs some of that energy and warms.")

    def beat_separate(self):
        self.show("SEPARATE", "The Sun and Earth remain separated during transfer.")

    def beat_conduction(self):
        self.show("CONDUCTION", "Conduction transfers energy through contact.")

    def beat_convection(self):
        self.show("CONVECTION", "Convection transfers energy through moving fluid.")

    def beat_radiation(self):
        self.show("RADIATION", "Radiation transfers energy by waves without direct contact.")

    def beat_recap(self):
        self.show("RECAP", "Radiation can transfer energy across open space.")

    def beat_waves(self):
        self.show("WAVES", "Electromagnetic waves carry energy from source to receiver.")

    def beat_example(self):
        self.show("EXAMPLE", "Sunlight warming Earth is a familiar example.")
