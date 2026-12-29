"""Qualitative visual model for Atoms and Elements; diagram is illustrative, not measured data."""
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
        nucleus = Circle(radius=0.55, color=RED, fill_color=RED, fill_opacity=0.7)
        shell = Circle(radius=1.55, color=CYAN)
        electrons = VGroup(Dot([1.55,0,0],color=BLUE), Dot([-1.55,0,0],color=BLUE))
        atom = VGroup(nucleus, shell, electrons)
        molecule = VGroup(Circle(radius=0.3,color=GREEN).move_to([2.8,-1.4,0]), Circle(radius=0.3,color=RED).move_to([3.5,-1.4,0]), Line([3.1,-1.4,0],[3.2,-1.4,0],color=WHITE))
        self.diagram.add(atom, molecule, label("ATOM MODEL", 0, 2.1, 18), label("CONNECTED ATOMS", 3.1, -2.0, 16))
        self.add(self.diagram)

    def show(self, heading, detail):
        next_heading = label(heading, y=2.75, size=30, color=CYAN)
        next_detail = label(detail, y=-2.65, size=21, color=WHITE)
        self.play(Transform(self.focus, next_heading), Transform(self.detail, next_detail), run_time=0.8)

    def beat_materials(self):
        self.show("MATERIALS", "A glass of water and a piece of metal look different.")

    def beat_tiny(self):
        self.show("TINY", "Both materials are made from tiny particles.")

    def beat_model(self):
        self.show("MODEL", "A particle model helps us look beyond what eyes can see.")

    def beat_atom(self):
        self.show("ATOM", "An atom is a tiny building block of matter.")

    def beat_symbol(self):
        self.show("SYMBOL", "Use one circle to represent one atom in this model.")

    def beat_scale(self):
        self.show("SCALE", "The circle is a symbol, not the atom’s actual size.")

    def beat_connect(self):
        self.show("CONNECT", "A molecule has two or more connected atoms.")

    def beat_molecule(self):
        self.show("MOLECULE", "Join two different atom symbols to model a molecule.")

    def beat_compound(self):
        self.show("COMPOUND", "A compound has atoms from different elements.")

    def beat_element(self):
        self.show("ELEMENT", "An element contains only one type of atom.")

    def beat_same_type(self):
        self.show("SAME TYPE", "A model of oxygen gas uses pairs of the same atom type.")

    def beat_water(self):
        self.show("WATER", "A water molecule model contains hydrogen and oxygen atoms.")

    def beat_compare(self):
        self.show("COMPARE", "Atoms are the building blocks; molecules are connected atoms.")

    def beat_sort(self):
        self.show("SORT", "An element has one atom type; a compound has different types.")

    def beat_recap(self):
        self.show("RECAP", "These models help describe how substances are made.")
