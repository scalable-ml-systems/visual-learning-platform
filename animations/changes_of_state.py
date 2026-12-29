"""Qualitative particle model for water phase changes. Motion is illustrative, not to scale."""

import numpy as np
from manim import (
    Arrow,
    Circle,
    Create,
    FadeIn,
    FadeOut,
    Line,
    Rectangle,
    RoundedRectangle,
    Text,
    VGroup,
    WHITE,
    config,
)

from visual_scene import VisualScene

config.background_color = "#101B31"

CYAN = "#78E4FF"
MINT = "#76EACB"
GOLD = "#FFCA72"
BLUE = "#278EDD"
CORAL = "#FF806D"
WATER_COUNT = 16
CENTER = np.array([0.0, -0.15, 0.0])


def label(value, x=0, y=0, size=28, color=WHITE):
    return Text(value, font="DejaVu Sans", font_size=size, color=color).move_to(
        np.array([x, y, 0.0])
    )


def water_molecule():
    oxygen = Circle(radius=0.16, color=CORAL, fill_color=CORAL, fill_opacity=1)
    hydrogen_left = Circle(
        radius=0.075, color=WHITE, fill_color=WHITE, fill_opacity=1
    ).move_to([-0.23, 0.17, 0])
    hydrogen_right = Circle(
        radius=0.075, color=WHITE, fill_color=WHITE, fill_opacity=1
    ).move_to([0.23, 0.17, 0])
    bonds = VGroup(
        Line([-0.12, 0.09, 0], [-0.2, 0.15, 0], color=WHITE, stroke_width=2),
        Line([0.12, 0.09, 0], [0.2, 0.15, 0], color=WHITE, stroke_width=2),
    )
    return VGroup(bonds, oxygen, hydrogen_left, hydrogen_right)


def state_positions(state):
    points = []
    if state == "solid":
        for row in range(4):
            for column in range(4):
                x = (column - 1.5) * 0.88 + (0.34 if row % 2 else 0)
                y = (row - 1.5) * 0.79
                points.append(np.array([x, y, 0.0]))
    elif state == "liquid":
        offsets = [
            (-0.13, 0.08),
            (0.04, -0.05),
            (0.1, 0.08),
            (-0.04, -0.1),
            (0.1, -0.06),
            (-0.08, 0.08),
            (0.0, -0.02),
            (0.08, 0.07),
            (-0.1, -0.08),
            (0.1, 0.06),
            (-0.04, 0.1),
            (0.02, -0.1),
            (0.08, 0.03),
            (-0.1, 0.06),
            (0.03, -0.04),
            (-0.02, 0.09),
        ]
        for index, (dx, dy) in enumerate(offsets):
            row, column = divmod(index, 4)
            points.append(
                np.array(
                    [
                        (column - 1.5) * 0.67 + dx,
                        (row - 1.5) * 0.56 + dy - 0.42,
                        0.0,
                    ]
                )
            )
    elif state == "gas":
        for index in range(WATER_COUNT):
            row, column = divmod(index, 4)
            points.append(
                np.array(
                    [
                        (column - 1.5) * 2.15 + (0.38 if row % 2 else 0),
                        (row - 1.5) * 1.0,
                        0.0,
                    ]
                )
            )
    else:
        raise ValueError(f"Unknown phase: {state}")
    return points


class Lesson(VisualScene):
    def construct(self):
        self.note = None
        self.counter = VGroup()
        self.particles = VGroup()
        self.molecules = []
        self.state = None
        self.play_storyboard(lambda title: label(title, y=3.38, size=34, color=CYAN))

    def note_text(self, value, color=WHITE):
        if self.note is not None:
            self.remove(self.note)
        self.note = label(value, y=-3.1, size=24, color=color)
        self.add(self.note)

    def show_counter(self):
        self.counter = VGroup(
            RoundedRectangle(
                width=2.4,
                height=2.1,
                corner_radius=0.12,
                color=CYAN,
                fill_color=BLUE,
                fill_opacity=0.75,
            ).move_to([-3.4, -0.55, 0]),
            Rectangle(width=4.8, height=0.24, color="#A1DBFA", fill_opacity=1).move_to(
                [-3.4, -1.78, 0]
            ),
            label("ICE", -3.4, -0.5, 30, WHITE),
            label("WARM COUNTER", -3.4, -2.2, 20, GOLD),
        )
        self.play(FadeIn(self.counter), run_time=1.2)

    def spawn_particles(self, state):
        self.molecules = [water_molecule() for _ in range(WATER_COUNT)]
        positions = state_positions(state)
        self.particles = VGroup(
            *[
                molecule.move_to(CENTER + position)
                for molecule, position in zip(self.molecules, positions, strict=True)
            ]
        )
        self.state = state
        self.add(self.particles)
        self.note_text("H₂O PARTICLE MODEL • NOT TO SCALE", CYAN)

    def move_to_state(self, state, duration=2.2):
        targets = state_positions(state)
        self.play(
            *[
                molecule.animate.move_to(CENTER + target)
                for molecule, target in zip(self.molecules, targets, strict=True)
            ],
            run_time=duration,
        )
        self.state = state

    def vibrate(self, amount=0.055):
        base = [molecule.get_center().copy() for molecule in self.molecules]
        shifted = [
            position + np.array([amount * (-1 if i % 2 else 1), amount, 0])
            for i, position in enumerate(base)
        ]
        self.play(
            *[
                molecule.animate.move_to(position)
                for molecule, position in zip(self.molecules, shifted, strict=True)
            ],
            run_time=1.0,
        )
        self.play(
            *[
                molecule.animate.move_to(position)
                for molecule, position in zip(self.molecules, base, strict=True)
            ],
            run_time=1.0,
        )

    def energy_arrows(self, direction):
        if direction == "in":
            start_x, end_x, color, words = -5.4, -4.15, GOLD, "THERMAL ENERGY IN"
        else:
            start_x, end_x, color, words = 5.4, 4.15, CYAN, "THERMAL ENERGY OUT"
        arrows = VGroup(
            *[
                Arrow(
                    [start_x, y, 0],
                    [end_x, y, 0],
                    buff=0,
                    color=color,
                    stroke_width=4,
                    max_tip_length_to_length_ratio=0.16,
                )
                for y in [0.55, 0.0, -0.55]
            ]
        )
        self.play(FadeIn(arrows), run_time=0.7)
        self.note_text(words, color)
        return arrows

    def beat_counter(self):
        self.show_counter()

    def beat_observe(self):
        self.note_text("A familiar change: solid ice becomes liquid water.")

    def beat_question(self):
        self.note_text("Where do the water molecules go?", MINT)

    def beat_model(self):
        self.play(FadeOut(self.counter), run_time=0.6)
        self.spawn_particles("solid")

    def beat_transfer(self):
        self.energy_in = self.energy_arrows("in")

    def beat_motion(self):
        self.vibrate()
        self.note_text("Before melting, the ice molecules move faster.", GOLD)

    def beat_plateau(self):
        line = Line([3.6, 0.55, 0], [5.55, 0.55, 0], color=GOLD, stroke_width=5)
        self.plateau = VGroup(
            line,
            label("TEMPERATURE", 4.55, 1.0, 18, GOLD),
            label("steady during melting", 4.55, 0.0, 18, WHITE),
            label("at constant pressure", 4.55, -0.45, 16, WHITE),
        )
        self.play(Create(line), FadeIn(self.plateau[1:]), run_time=0.8)
        self.note_text("A phase-change temperature plateau.", GOLD)

    def beat_arrangement(self):
        self.note_text("MELTING", MINT)
        self.move_to_state("liquid", duration=2.2)

    def beat_liquid(self):
        self.note_text("SOLID  →  LIQUID", MINT)
        self.vibrate(0.025)

    def beat_surface(self):
        line = Line([-2.6, 0.72, 0], [2.6, 0.72, 0], color=CYAN, stroke_width=3)
        self.play(Create(line), run_time=0.7)
        self.surface = line
        self.note_text("LIQUID SURFACE", CYAN)

    def beat_vaporize(self):
        self.note_text("Particles spread through available space.", GOLD)
        self.move_to_state("gas", duration=2.0)
        self.play(FadeOut(self.surface), run_time=0.45)

    def beat_vaporization(self):
        self.note_text("VAPORIZATION: LIQUID  →  GAS", MINT)

    def beat_evaporation(self):
        self.note_text("EVAPORATION begins at a liquid surface.", MINT)

    def beat_invisible(self):
        self.note_text("Water vapor is invisible. These symbols are a model.", CYAN)

    def beat_mist(self):
        droplets = VGroup(
            *[
                Circle(
                    radius=0.12,
                    color=CYAN,
                    fill_color=CYAN,
                    fill_opacity=0.6,
                ).move_to([x, y, 0])
                for x, y in [(-0.45, 1.65), (0.1, 1.8), (0.52, 1.58)]
            ]
        )
        self.play(FadeIn(droplets), run_time=0.6)
        self.droplets = droplets
        self.note_text("Visible mist is tiny liquid droplets.", CYAN)

    def beat_cool(self):
        if hasattr(self, "energy_in"):
            self.remove(self.energy_in)
        self.energy_out = self.energy_arrows("out")

    def beat_closer(self):
        self.note_text("Cooling slows the model molecules.", CYAN)
        self.move_to_state("liquid", duration=2.0)

    def beat_condensation(self):
        self.note_text("CONDENSATION: GAS  →  LIQUID", MINT)

    def beat_energy_out(self):
        self.note_text("FREEZING", CYAN)
        if hasattr(self, "energy_out"):
            self.remove(self.energy_out)
        if hasattr(self, "droplets"):
            self.play(FadeOut(self.droplets), run_time=0.45)
        self.energy_out = self.energy_arrows("out")

    def beat_freezing(self):
        self.note_text("FREEZING: LIQUID  →  SOLID", CYAN)
        self.move_to_state("solid", duration=2.0)

    def beat_fixed_positions(self):
        self.note_text("FIXED POSITIONS • MOLECULES STILL VIBRATE", MINT)
        self.vibrate(0.05)

    def beat_open_ice(self):
        self.note_text("Ice has a more open arrangement than liquid water.", CYAN)

    def beat_add_energy(self):
        self.clear_phase_model()
        self.recap = VGroup(
            label("ADDING THERMAL ENERGY", y=1.35, size=25, color=GOLD),
            label("SOLID  →  LIQUID  →  GAS", y=0.55, size=35, color=WHITE),
            label("melting           vaporization", y=-0.15, size=24, color=MINT),
        )
        self.play(FadeIn(self.recap), run_time=0.8)

    def beat_remove_energy(self):
        reverse = VGroup(
            label("REMOVING THERMAL ENERGY", y=-1.0, size=25, color=CYAN),
            label("GAS  →  LIQUID  →  SOLID", y=-1.8, size=33, color=WHITE),
            label("condensation           freezing", y=-2.5, size=22, color=MINT),
        )
        self.play(FadeIn(reverse), run_time=0.8)

    def beat_phase_change(self):
        self.note_text("FOUR CHANGES OF STATE", MINT)

    def beat_physical_change(self):
        self.note_text("A PHYSICAL CHANGE • NO NEW SUBSTANCE", CYAN)

    def beat_recap(self):
        self.note_text("Same water. Different particle motion and arrangement.", WHITE)

    def clear_phase_model(self):
        if self.particles:
            self.play(FadeOut(self.particles), run_time=0.45)
        for item_name in (
            "surface",
            "droplets",
            "energy_in",
            "energy_out",
            "plateau",
        ):
            item = getattr(self, item_name, None)
            if item is not None:
                self.remove(item)
