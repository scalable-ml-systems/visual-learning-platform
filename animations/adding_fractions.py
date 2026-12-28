"""The water level is invariant when the denominator changes."""
from manim import (VGroup, FadeIn, FadeOut, Create, GrowFromEdge, DOWN,
                   Circumscribe, Indicate, TransformFromCopy, LaggedStart,
                   config)
from measures import AMBER, BLUE, INK, MINT, Vessel, label, measure
from visual_scene import VisualScene

config.background_color = INK


class Water(VisualScene):
    def construct(self):
        self.a, self.b, self.total = [
            Vessel(x, name, color) for x, name, color in
            zip((-4.5,0,4.5),self.lesson["animation"]["labels"],(BLUE,AMBER,MINT), strict=True)]
        calc = self.lesson["calculation"]
        self.left = measure(calc["left"], self.a.x, BLUE)
        self.right = measure(calc["right"], self.b.x, AMBER)
        self.converted = measure(calc["convertedLeft"], self.a.x, BLUE)
        self.result = measure(calc["sum"], self.total.x, MINT)
        self.morning = self.a.part(0,.5,BLUE)
        self.afternoon = self.b.part(0,.25,AMBER)
        self.question = label("?",self.total.x,.3,70,MINT)
        self.middle = self.a.tick(.5)
        self.add(self.a.group,self.b.group)
        self.play_storyboard(lambda title: label(title,0,3.45,32))

    def beat_introduce(self):
        self.play(Indicate(self.a.name,color=BLUE),Indicate(self.b.name,color=AMBER))

    def beat_ask(self):
        self.play(FadeIn(self.question))

    def beat_whole(self):
        self.play(FadeIn(self.a.full), FadeIn(self.b.full))

    def beat_half(self):
        self.play(Create(self.middle), GrowFromEdge(self.morning,DOWN), FadeIn(self.left))

    def beat_denominator(self):
        self.play(Circumscribe(self.left[2],color=BLUE),Indicate(self.middle))

    def beat_numerator(self):
        self.play(Indicate(self.left[0],color=BLUE),Circumscribe(self.morning,color=BLUE))

    def beat_quarter(self):
        self.play(*[Create(self.b.tick(i/4)) for i in range(1,4)],
                  GrowFromEdge(self.afternoon,DOWN),FadeIn(self.right))

    def outline(self, vessel, count, color):
        self.play(LaggedStart(*[Circumscribe(vessel.part(i/4,.25,color),color=color,buff=.02)
                              for i in range(count)],lag_ratio=.6),run_time=2)

    def beat_four(self):
        self.outline(self.b,4,AMBER)

    def beat_one(self):
        self.play(Indicate(self.right[0]),Circumscribe(self.afternoon,color=AMBER))

    def beat_plus(self):
        self.plus = label("+",-2.25,-2.5,42)
        self.play(FadeIn(self.plus))

    def beat_compare(self):
        self.play(Indicate(self.left[2]),Indicate(self.right[2]))

    def beat_sizes(self):
        self.play(Circumscribe(self.morning,color=BLUE),Circumscribe(self.afternoon,color=AMBER))

    def beat_level(self):
        self.play(self.middle.animate.set_color(MINT).set_stroke(width=7))

    def beat_split(self):
        self.play(Create(self.a.tick(.25)),Create(self.a.tick(.75)))

    def beat_steady(self):
        self.play(Indicate(self.middle,color=MINT,scale_factor=1.05))

    def beat_count(self):
        self.outline(self.a,2,BLUE)

    def beat_rename(self):
        self.identity = VGroup(self.left.copy(),label("=",0,0,30),self.converted.copy())
        self.identity.arrange(buff=.19).scale(.75).move_to([self.a.x,-2.5,0])
        self.play(FadeOut(self.plus), FadeOut(self.right), FadeOut(self.left), FadeIn(self.identity))

    def beat_common(self):
        self.play(FadeOut(self.identity), FadeIn(self.converted), FadeIn(self.plus), FadeIn(self.right))
        self.play(Indicate(self.converted[2]), Indicate(self.right[2]))

    def beat_start(self):
        self.play(FadeOut(self.question),FadeIn(self.total.group),FadeIn(self.total.full),
                  *[Create(self.total.tick(i/4)) for i in range(1,4)],
                  FadeIn(label("=",2.25,-2.5,40)))
        self.play(TransformFromCopy(self.morning,self.total.part(0,.5,BLUE)))

    def beat_add(self):
        self.play(TransformFromCopy(self.afternoon,self.total.part(.5,.25,AMBER)))

    def beat_sum(self):
        self.play(FadeIn(self.result))

    def beat_keep(self):
        self.play(*[Indicate(f[2]) for f in (self.converted,self.right,self.result)])

    def beat_check(self):
        self.play(Create(self.total.tick(.5,MINT)),Indicate(self.total.full,color=MINT))

    def beat_answer(self):
        self.play(Circumscribe(self.result,color=MINT,buff=.15),run_time=2)
