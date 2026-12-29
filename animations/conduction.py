"""Qualitative visual model for Conduction; diagram is illustrative, not measured data."""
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
        bar = Rectangle(width=7, height=1.25, color=WHITE).move_to([0, 0, 0])
        dots = VGroup(*[Dot([-3.0+i*0.75, 0, 0], radius=0.09, color=(RED if i<4 else BLUE)) for i in range(9)])
        arrow = Arrow([-3, -1.2, 0], [3, -1.2, 0], color=YELLOW, buff=0.1)
        self.diagram.add(bar, dots, arrow, label("WARM SOUP", -2.5, 1.3, 20, RED), label("COOLER SPOON", 2.1, 1.3, 20, BLUE))
        self.add(self.diagram)

    def show(self, heading, detail):
        next_heading = label(heading, y=2.75, size=30, color=CYAN)
        next_detail = label(detail, y=-2.65, size=21, color=WHITE)
        self.play(Transform(self.focus, next_heading), Transform(self.detail, next_detail), run_time=0.8)

    def beat_spoon(self):
        self.show("SPOON", "A metal spoon rests in warm soup.")

    def beat_question(self):
        self.show("QUESTION", "Why can its handle become warmer?")

    def beat_contact(self):
        self.show("CONTACT", "The spoon touches the soup, creating a path for energy transfer.")

    def beat_compare(self):
        self.show("COMPARE", "The soup is warmer than the spoon at first.")

    def beat_particles(self):
        self.show("PARTICLES", "A particle model shows faster average motion in the warmer region.")

    def beat_model(self):
        self.show("MODEL", "The model keeps each particle the same size.")

    def beat_interact(self):
        self.show("INTERACT", "Nearby particles interact where the objects touch.")

    def beat_transfer(self):
        self.show("TRANSFER", "Thermal energy transfers from the warmer soup into the cooler spoon.")

    def beat_matter(self):
        self.show("MATTER", "Energy moves across the contact; the metal itself does not flow.")

    def beat_spread(self):
        self.show("SPREAD", "As energy spreads through the spoon, its temperature rises.")

    def beat_balance(self):
        self.show("BALANCE", "The warmer and cooler regions move toward thermal balance.")

    def beat_difference(self):
        self.show("DIFFERENCE", "The transfer slows as the temperature difference becomes smaller.")

    def beat_definition(self):
        self.show("DEFINITION", "Conduction transfers thermal energy through contact.")

    def beat_direction(self):
        self.show("DIRECTION", "Energy moves from warmer regions toward cooler regions.")

    def beat_recap(self):
        self.show("RECAP", "A spoon in soup is one everyday example of conduction.")
