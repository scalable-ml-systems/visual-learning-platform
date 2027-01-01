"""Reusable, readable fraction bars, grids and vertically stacked notation."""
from manim import Line, Rectangle, RIGHT, Text, VGroup, WHITE

BLUE = "#60D6FF"
AMBER = "#FFBF60"
MINT = "#77EFCA"
INK = "#101B31"
PINK = "#FF879D"


def label(value, x=0, y=0, size=30, color=WHITE):
    return Text(str(value), font="DejaVu Sans", font_size=size, color=color).move_to([x, y, 0])


def fraction(numerator, denominator, x=0, y=0, color=WHITE, size=34):
    top = label(numerator, x, y + .27, size, color)
    rule = Line([x - .34, y, 0], [x + .34, y, 0], color=color, stroke_width=3)
    bottom = label(denominator, x, y - .28, size, WHITE)
    return VGroup(top, rule, bottom)


def expression(parts, y=-1.8, size=32):
    items = []
    for value in parts:
        if isinstance(value, tuple):
            items.append(fraction(*value, y=y, size=size))
        else:
            items.append(label(value, size=size))
    group = VGroup(*items).arrange(RIGHT, buff=.28).move_to([0, y, 0])
    return group


def bar(numerator, denominator, x=0, y=.5, color=BLUE, width=6, height=.72):
    cell_width = width / denominator
    cells = VGroup()
    for index in range(denominator):
        cells.add(
            Rectangle(
                width=cell_width,
                height=height,
                stroke_color=WHITE,
                stroke_width=1.5,
                fill_color=color if index < numerator else INK,
                fill_opacity=.9 if index < numerator else .15,
            ).move_to([x - width / 2 + cell_width * (index + .5), y, 0])
        )
    return cells


def area_grid(columns, rows, filled, x=0, y=.45, color=BLUE, width=4.8, height=1.8):
    cell_width = width / columns
    cell_height = height / rows
    cells = VGroup()
    filled_cells = (
        set(range(filled)) if isinstance(filled, int) else set(filled)
    )
    for index in range(columns * rows):
        row, column = divmod(index, columns)
        cells.add(
            Rectangle(
                width=cell_width,
                height=cell_height,
                stroke_color=WHITE,
                stroke_width=1.5,
                fill_color=color if index in filled_cells else INK,
                fill_opacity=.88 if index in filled_cells else .12,
            ).move_to([
                x - width / 2 + cell_width * (column + .5),
                y + height / 2 - cell_height * (row + .5),
                0,
            ])
        )
    return cells
