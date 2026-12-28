"""Illustrative liquid motion with a controlled spread of speeds, not measurements."""
import numpy as np
from manim import (Arrow, Circle, Create, Dot, FadeIn, FadeOut, Indicate, LEFT,
                   Line, Rectangle, RoundedRectangle, Transform, VGroup, WHITE, config)
from measures import label
from states_of_matter import CYAN, GOLD, INK, MINT, molecule, point, vessel, water
from visual_scene import VisualScene

config.background_color = INK
X = (-3.45, 3.45)
COLORS = (CYAN, GOLD)
FPS = 16
SPEEDS = np.linspace(.62, 1.92, 20)
N = len(SPEEDS)
FOCUS = (4, 15)


def temperature(time, side):
    if side:
        return 50
    rising = np.clip((time - 112) / 33, 0, 1)
    falling = np.clip((time - 152) / 34, 0, 1)
    return float(10 + 40 * (rising - falling))


def speed_factor(celsius):
    # Same molecular mass. Mean squared speed scales with absolute temperature.
    return np.sqrt((celsius + 273.15) / 283.15)


def paths(side):
    """Reflecting boundaries and deflections between neighboring symbols.

    The same set of baseline speeds is used in both panels. Exchange speeds
    between neighbors while preserving the distribution. The two highlighted
    examples retain their speed rank during the individual comparison.
    """
    rng = np.random.default_rng(641 + side)
    p = np.array([(x, y) for y in np.linspace(-.93,.93,4)
                  for x in np.linspace(-1.97,1.97,5)])
    rng.shuffle(p)
    angles = rng.uniform(0, 2*np.pi, N)
    direction = np.column_stack((np.sin(angles), np.cos(angles)))
    bounds = np.array([2.16, .99])
    ranks = SPEEDS.copy()
    i, j = np.triu_indices(N, 1)
    result = np.empty((210*FPS+1,N,2))
    for frame in range(len(result)):
        t = 30+frame/FPS
        result[frame] = p
        step = speed_factor(temperature(t, side))/(2*FPS)
        for _ in range(2):
            p += direction * ranks[:, None] * step
            for _ in range(3):
                direction = np.where(p>bounds,-abs(direction),
                                     np.where(p< -bounds,abs(direction),direction))
                p = np.clip(p,-bounds,bounds)
                delta = p[i]-p[j]
                distance = np.linalg.norm(delta,axis=1)
                neighbors = np.flatnonzero(distance<.505)
                if not len(neighbors):
                    break
                for k in neighbors:
                    a,b = i[k],j[k]
                    normal = delta[k]/distance[k]
                    shift = normal*(.505-distance[k])/2
                    p[a] += shift
                    p[b] -= shift
                    velocity = direction[[a,b]] * ranks[[a,b],None]
                    approach = (velocity[0]-velocity[1])@normal
                    if approach < 0:
                        velocity[0] -= approach*normal
                        velocity[1] += approach*normal
                        direction[[a,b]] = velocity/np.linalg.norm(velocity,axis=1)[:,None]
                        if FOCUS[side] not in (a,b):
                            ranks[a],ranks[b] = ranks[b],ranks[a]
    return result


def glass(x):
    return VGroup(water(x,-1.55,2.66,2.42),vessel(x,-1.55,2.66,3.17),
                  Line(point(x-1.31,.87),point(x+1.31,.87),color=CYAN,stroke_width=4),
                  Line(point(x-1.1,-1.26),point(x-1.1,1.34),stroke_width=3,
                       stroke_opacity=.55))


def thermometer(x,color):
    return VGroup(RoundedRectangle(width=.24,height=2.35,corner_radius=.12,
                   stroke_width=2,stroke_color=WHITE).move_to(point(x,.38)),
                   Dot(point(x,-.79),radius=.21,color=color),
                   *[Line(point(x+.16,y),point(x+.30,y),stroke_width=2)
                     for y in np.linspace(-.68,1.42,7)])


def meter(x,y,width,color):
    return Rectangle(width=width,height=.17,fill_opacity=1,
                     fill_color=color,stroke_width=0).move_to(point(x+width/2,y))


class Lesson(VisualScene):
    def construct(self):
        self.tracks = [paths(i) for i in range(2)]
        self.glasses = VGroup(*map(glass,X))
        self.names = VGroup()
        self.readings = VGroup()
        self.columns = VGroup()
        self.note = label("Equal amounts of liquid water",0,-2.75,30)
        self.add(self.glasses,self.note)
        for side,x in enumerate(X):
            color = COLORS[side]
            self.names.add(label(["Cold water","Warm water"][side],x-.86,2.22,27,color))
            self.readings.add(self.reading(side,temperature(0,side)))
            self.add(thermometer(x+2.51,color))
            self.columns.add(Line(point(x+2.51,-.79),point(x+2.51,temperature(0,side)*.035-.68),
                                  stroke_width=9,color=color))
        self.add(self.names,self.readings,self.columns)
        self.play_storyboard(lambda s:label(s,0,3.46,34))

    def reading(self,side,value):
        return label(f"{value:.0f}°C",X[side]+1.35,2.22,30,COLORS[side])

    def message(self,s):
        self.remove(self.note)
        self.note=label(s,0,-3.16,24)
        if self.note.width>13.4:
            self.note.scale_to_fit_width(13.4)
        self.add(self.note)

    def beat_equal(self):
        self.play(*[Indicate(g[2],color=MINT,scale_factor=1.06) for g in self.glasses])

    def beat_temperatures(self):
        for i in range(2):
            self.play(Indicate(self.readings[i],color=COLORS[i]),run_time=1.25)

    def beat_question(self):
        self.message("What is different inside?")
        self.windows=VGroup(*[RoundedRectangle(width=1.2,height=.66,corner_radius=.1,
                            stroke_color=WHITE).move_to(point(x,-.27)) for x in X])
        self.play(Create(self.windows))

    def samples(self,side):
        sample=VGroup(*[molecule().rotate(i*2.4) for i in range(N)])
        previous=np.zeros((N,2))
        def move(group,dt):
            frame=min(round((self.time-30)*FPS),len(self.tracks[side])-1)
            coords=self.tracks[side][frame]+[X[side]-.25,.39]
            for symbol,delta in zip(group,coords-previous,strict=True):
                symbol.shift(point(*delta))
            previous[:]=coords
        sample.add_updater(move,call_updater=True)
        return sample

    def beat_zoom(self):
        self.remove(self.note)
        panels=VGroup(*[RoundedRectangle(width=4.93,height=2.63,corner_radius=.16,
                stroke_color=COLORS[i],stroke_width=2.5,fill_color="#102B43",fill_opacity=1)
                .move_to(point(x-.25,.39)) for i,x in enumerate(X)])
        self.legend=label("Simplified models  •  Illustrative motion",0,2.89,21,MINT)
        self.play(Transform(self.windows,panels),FadeOut(self.glasses),FadeIn(self.legend),run_time=2)
        self.groups=[self.samples(i) for i in range(2)]
        self.add(*self.groups)
        self.message("Each symbol represents one water molecule.")

    def beat_moving(self):
        self.message("Molecules keep moving at both temperatures.")

    def beat_average(self):
        self.comparison=VGroup(*[label(s,x,-1.87,27,c) for s,x,c in zip(
            ("Slower on average","Faster on average"),X,COLORS)])
        self.play(FadeIn(self.comparison))
        self.message("Individual speeds vary in both samples.")

    def beat_track(self):
        self.remove(self.comparison)
        self.message("Follow the circles. A longer arrow means a higher speed.")
        self.markers=VGroup()
        self.speed=VGroup()
        for i,x in enumerate(X):
            target=self.groups[i][FOCUS[i]]
            ring=Circle(radius=.272,stroke_width=3,color=MINT)
            ring.add_updater(lambda m, obj=target: m.move_to(obj),call_updater=True)
            self.markers.add(ring)
            length=1.65*SPEEDS[FOCUS[i]]*speed_factor(temperature(75,i))
            self.speed.add(label("Speed",x-1.73,-1.56,24),
                        Arrow(point(x-.8,-1.56),point(x-.8+length,-1.56),
                              color=MINT,buff=0,stroke_width=6))
        self.add(self.markers)
        self.play(FadeIn(self.speed))

    def beat_energy(self):
        self.message("For identical molecules, faster motion means more kinetic energy.")
        self.individual=VGroup()
        for i,x in enumerate(X):
            v=SPEEDS[FOCUS[i]]*speed_factor(temperature(95,i))
            self.individual.add(label("Kinetic energy",x-1.51,-2.3,20),
                                meter(x-.1,-2.3,.85*v*v,COLORS[i]))
        self.play(FadeIn(self.individual))

    def beat_heat(self):
        self.remove(self.markers,self.speed,self.individual,self.names)
        self.message("Thermal energy enters the left sample. Both stay liquid.")
        self.change=label("Heating",X[0]-.86,2.22,27,GOLD)
        self.reference=label("Unchanged",X[1]-.86,2.22,27,GOLD)
        self.add(self.change,self.reference)
        self.bars=VGroup()
        self.scales=VGroup()
        for i,x in enumerate(X):
            self.scales.add(label("Average kinetic energy",x,-1.51,23))
            self.scales.add(meter(x-2.18,-2.14,4.36,"#364864"))
            self.bars.add(meter(x-2.18,-2.14,4.36*(temperature(110,i)+273.15)/323.15,COLORS[i]))
        self.add(self.scales,self.bars)
        digits=[self.reading(0,t) for t in range(10,51)]
        previous=[10]
        def synchronize(group,dt):
            value=temperature(self.time,0)
            if round(value)!=previous[0]:
                self.readings[0].become(digits[round(value)-10])
                previous[0]=round(value)
            self.columns[0].put_start_and_end_on(point(X[0]+2.51,-.79),point(X[0]+2.51,value*.035-.68))
            group[0].stretch_to_fit_width(4.36*(value+273.15)/323.15,about_edge=LEFT)
        # Keep readouts in the moving layer with the temperature-driven bars.
        self.remove(self.readings,self.columns,self.bars)
        self.gauges=VGroup(self.bars[0],self.bars[1],self.readings,self.columns)
        self.gauges.add_updater(synchronize,call_updater=True)
        self.add(self.gauges)
        self.until(self.cue(4,1,1)+2)
        self.message("Thermal energy involves molecular motion and interactions.")

    def beat_increase(self):
        self.message("Higher temperature → Greater average kinetic energy")

    def beat_cool(self):
        self.remove(self.change)
        self.change=label("Cooling",X[0]-.86,2.22,27,CYAN)
        self.add(self.change)
        self.message("Thermal energy leaves the left sample.")

    def beat_slower(self):
        self.message("The left sample is still liquid. Its molecules keep moving.")
        self.until(self.cue(5,2,1)+2)
        self.message("Compare the thermometer readings and the energy bars.")

    def beat_decrease(self):
        self.message("Lower temperature → Lower average kinetic energy")

    def beat_higher(self):
        self.gauges.clear_updaters()
        self.remove(self.change,self.reference,self.scales,self.gauges)
        self.add(self.names,self.readings,self.columns)
        self.message("Temperature is related to average kinetic energy.")
        self.play(Indicate(self.names[1],color=GOLD))
        self.summary(1,"Higher temperature","Faster average motion","Greater average kinetic energy")

    def summary(self,side,first,second,third):
        x=X[side]
        for i,s in enumerate([first,second,third]):
            self.play(FadeIn(label(("→  " if i else "")+s,x,-1.32-.62*i,20,COLORS[side])),run_time=.75)

    def beat_lower(self):
        self.play(Indicate(self.names[0],color=CYAN))
        self.summary(0,"Lower temperature","Slower average motion","Lower average kinetic energy")
        self.message("Both samples contain moving water molecules.")
        self.until(self.cue(6,2,1)+3)
        self.message("Compare the groups. Individual speeds can overlap.")
