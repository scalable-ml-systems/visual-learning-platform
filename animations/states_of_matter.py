"""Qualitative 2D model. Distances, speeds and times are not to scale."""
import numpy as np
from manim import (VGroup, Dot, Polygon, VMobject, RoundedRectangle, Rectangle,
                   Line, Arrow, Text, FadeIn, FadeOut, Create, UP, DOWN,
                   RIGHT, LEFT, WHITE, BOLD, config, UpdateFromAlphaFunc, linear)
from visual_scene import VisualScene

INK, CYAN, MINT, GOLD = "#101B31", "#78E4FF", "#76EACB", "#FFCA72"
BLUE, EDGE = "#278EDD", "#A1DBFA"
config.background_color = INK
FPS = 16


def point(x,y):
    return np.array([x,y,0.])


def text(value,x=0,y=0,size=28,color=WHITE):
    return Text(value,font="DejaVu Sans",weight=BOLD,font_size=size,color=color).move_to(point(x,y))


def cube(x,y,size):
    def face(coords, color):
        return Polygon(*[point(a,b) for a,b in coords],fill_color=color,fill_opacity=1,
                       stroke_color="#D5FAFF",stroke_width=2)
    return VGroup(face([(0,0),(1,0),(1,1),(0,1)],"#64C5F4"),
                  face([(0,1),(.31,1.23),(1.31,1.23),(1,1)],"#BDEFFF"),
                  face([(1,0),(1.31,.23),(1.31,1.23),(1,1)],"#398DCA"),
                  Line(point(.14,.68),point(.14,.87),color=WHITE,stroke_width=5),
                  Line(point(.14,.87),point(.34,.87),color=WHITE,stroke_width=5)
                  ).scale(size).move_to(point(x,y))


def vessel(x,y,w,h):
    return VMobject(stroke_color=EDGE,stroke_width=5).set_points_as_corners(
        [point(x+dx*w,y+dy*h) for dx,dy in [(-.5,1),(-.5,0),(.5,0),(.5,1)]])


def water(x,y,w,h):
    return Rectangle(width=w,height=h,fill_color=BLUE,fill_opacity=.88,
                     stroke_width=0).move_to(point(x,y+h/2))


def pouring(alpha):
    # Rotate about the lip. Clip the tilted vessel below a horizontal surface.
    # Area lost by the donor determines the receiving water level.
    w,h,volume=1.3,1.85,1.3*1.35
    lip=point(-3.95,.72)
    angle=alpha*1.565
    c,s=np.cos(angle),np.sin(angle)
    corners=[lip+point(x*c+y*s,y*c-x*s) for x,y in [(-w,0),(-w,-h),(0,-h),(0,0)]]
    level=lip[1]+min(0.,(volume/w-h)*c+w*s/2)
    wet=[]
    for a,b in zip(corners,corners[1:]+corners[:1]):
        if a[1]<=level:
            wet.append(a)
        if (a[1]<level<b[1]) or (b[1]<level<a[1]):
            wet.append(a+(b-a)*(level-a[1])/(b[1]-a[1]))
    xy=np.array(wet)[:,:2]
    area=abs(xy[:,0]@np.roll(xy[:,1],1)-xy[:,1]@np.roll(xy[:,0],1))/2
    depth=max(.001,(volume-area)/2.12)
    parts=VGroup(Polygon(*wet,fill_color=BLUE,fill_opacity=.88,stroke_width=0),
                 VMobject(stroke_color=EDGE,stroke_width=4).set_points_as_corners(corners),
                 water(-3.45,-2.48,2.12,depth),vessel(-3.45,-2.48,2.12,1.12))
    if depth>.002 and alpha<.997:
        parts.add(Line(lip,point(lip[0],-2.48+depth),color=BLUE,stroke_width=7))
    return parts


def lattice():
    # Three adjoining hexagonal rings in a planar projection of open ice.
    d=np.sqrt(3)
    sites=set()
    for x,y in [(0,0),(d,0),(d/2,1.5)]:
        for a in np.arange(6)*np.pi/3:
            sites.add((round(x+np.sin(a),5),round(y+np.cos(a),5)))
    p=np.array(sorted(sites))
    return (p-(p.min(0)+p.max(0))/2)*.79


SITES=lattice()
N=len(SITES)
PHASE=np.arange(N)[:,None]*np.array([2.79,3.37])


def ice(t):
    return SITES+.046*np.sin(PHASE+t*np.array([13.,16.]))


def progress(t,start,end):
    return max(0,min(1,(t-start)/(end-start)))


def trajectories(gas_width=3.36):
    """Reflecting walls and equal-mass collisions. No molecules are created or lost."""
    rng=np.random.default_rng(88)
    pos=ice(68)
    velocity=rng.uniform(-1,1,(N,2))
    airborne=np.zeros(N,dtype=bool)
    frames=[]
    a,b=np.triu_indices(N,1)
    for frame in range(130*FPS+1):
        t=68+frame/FPS
        melt=progress(t,68,75)
        vapor=progress(t,112,126)
        cooling=progress(t,155,165)
        condense=progress(t,166,175)
        freeze=progress(t,186,193)
        if 112<=t<166 and airborne.sum()<int(N*vapor):
            k=np.argmax(np.where(airborne,-10,pos[:,1]))
            airborne[k]=True
            velocity[k]=[rng.uniform(-1.8,1.8),2.1]
        if t>=166 and airborne.sum()>round(N*(1-condense)):
            k=np.argmin(np.where(airborne,pos[:,1],10))
            airborne[k]=False
        for _ in range(2):
            speed=np.where(airborne,2.3-1.1*cooling,.83+.24*vapor-.42*condense)
            velocity*= (speed/np.maximum(np.linalg.norm(velocity,axis=1),.001))[:,None]
            pos+=velocity/(FPS*2)
            # A smaller occupied region after melting, with a mobile upper surface.
            lo=np.array([-1.54+.41*melt,-1.54])
            hi=np.array([1.54-.41*melt,1.54-1.46*melt])
            low=np.where(airborne[:,None],[-gas_width,-1.56],lo)
            high=np.where(airborne[:,None],[gas_width,1.56],hi)
            for _ in range(3):
                velocity=np.where(pos<low,abs(velocity),np.where(pos>high,-abs(velocity),velocity))
                limit=.041 if t>=166 else .5
                pos+=np.clip(np.clip(pos,low,high)-pos,-limit,limit)
                delta=pos[a]-pos[b]
                dist=np.linalg.norm(delta,axis=1)
                for j in np.flatnonzero(dist<.46):
                    normal=delta[j]/max(.0001,dist[j])
                    i,k=a[j],b[j]
                    shift=normal*(.46-dist[j])/2
                    pos[i]+=shift
                    pos[k]-=shift
                    impulse=min(0,(velocity[i]-velocity[k])@normal)*normal
                    velocity[i]-=impulse
                    velocity[k]+=impulse
        if freeze:
            if frame==118*FPS+1:
                from scipy.optimize import linear_sum_assignment
                order=linear_sum_assignment(np.linalg.norm(pos[:,None]-SITES,axis=2))[1]
                start=pos.copy()
            pos=(1-freeze)*start+freeze*ice(t)[order]
            # Relax the paths into the lattice without allowing symbols to overlap.
            for _ in range(6):
                delta=pos[a]-pos[b]
                dist=np.linalg.norm(delta,axis=1)
                for j in np.flatnonzero(dist<.45):
                    shift=delta[j]*(.45-dist[j])/(2*dist[j])
                    pos[a[j]]+=shift
                    pos[b[j]]-=shift
        frames.append(pos.copy())
    return np.array(frames)


def molecule():
    # One rigid symbol throughout. The small light circles represent hydrogen.
    return VGroup(Dot(point(-.128,.097),radius=.073,color=WHITE),
                  Dot(point(.128,.097),radius=.073,color=WHITE),
                  Dot(radius=.132,color="#FF806D"))


def moving_model(center,position):
    group=VGroup(*[molecule().rotate(i*2.39) for i in range(N)])
    previous=np.zeros((N,2))
    def update(mob,dt):
        coords=position()+center
        for item,delta in zip(mob,coords-previous,strict=True):
            item.shift(point(*delta))
        previous[:]=coords
    group.add_updater(update,call_updater=True)
    return group


class Matter(VisualScene):
    def construct(self):
        self.path=trajectories()
        self.cues={beat["action"]:beat["visual"] for scene in self.timeline
                   for beat in scene["storyboard"]}
        self.block=cube(0,0,2.25)
        self.note=VGroup()
        self.add(self.block)
        self.play_storyboard(lambda title:text(title,y=3.42,size=34,color=CYAN))

    def caption(self,key):
        self.remove(self.note)
        self.note=text(self.cues[key],y=-3.19,size=24)
        self.add(self.note)

    def state(self,value,color=MINT):
        if hasattr(self,"phase"):
            self.remove(self.phase)
        self.phase=text(value,-4.1,2.25,27,color)
        self.add(self.phase)

    def beat_cube(self):
        self.caption("cube")

    def beat_puddle(self):
        self.caption("puddle")
        self.glass=vessel(0,-1.65,3.4,3.55)
        self.fill=water(0,-1.65,3.4,1.65)
        self.play(FadeIn(self.glass),run_time=.75)
        self.play(self.block.animate.scale(.035).move_to(point(0,-1.55)),
                  FadeIn(self.fill,scale=.15,shift=DOWN*.7),run_time=2.25)
        self.remove(self.block)

    def beat_invisible(self):
        self.caption("invisible")
        self.play(self.fill.animate.stretch(.001,1,about_edge=DOWN),run_time=3.25)
        self.remove(self.fill)

    def beat_inside(self):
        self.caption("inside")
        self.block=cube(0,0,2.25)
        self.play(FadeOut(self.glass),FadeIn(self.block))

    def beat_solid(self):
        self.caption("solid")

    def beat_shape(self):
        self.caption("shape")
        self.outline=RoundedRectangle(width=3.45,height=3.2,corner_radius=.15,stroke_color=CYAN,stroke_opacity=.6,fill_opacity=0)
        self.play(Create(self.outline))

    def beat_zoom(self):
        self.caption("zoom")
        self.play(FadeOut(self.outline),self.block.animate.scale(.77).shift(LEFT*4.1))
        self.panel=VGroup(RoundedRectangle(width=7.45,height=3.85,corner_radius=.24,
                stroke_color="#5781A5",fill_color="#0C1527",fill_opacity=1).move_to(point(2.65,-.2)),
                text("WATER MOLECULE MODEL",2.65,2.55,22,MINT))
        lens=RoundedRectangle(width=.62,height=.62,corner_radius=.08,color=WHITE).move_to(self.block)
        self.play(Create(lens),run_time=.5)
        self.play(lens.animate.stretch_to_fit_width(7.45).stretch_to_fit_height(3.85)
                  .move_to(point(2.65,-.2)),run_time=1.25)
        self.remove(lens)
        self.add(self.panel)
        self.model=moving_model([2.65,-.2],lambda:ice(self.time) if self.time<68
                                else self.path[min(round((self.time-68)*FPS),len(self.path)-1)])
        self.add(self.model)
        self.state("Ice")

    def beat_vibrate(self):
        self.caption("vibrate")
        self.sites=VGroup(*[Dot(point(*(p+[2.65,-.2])),radius=.235,fill_opacity=0,
                            stroke_color=CYAN,stroke_width=1.6,stroke_opacity=.75) for p in SITES])
        self.play(FadeIn(self.sites))

    def beat_sites(self):
        self.caption("sites")

    def beat_melt(self):
        self.caption("melt")
        self.state("Adding thermal energy",GOLD)
        self.donor=vessel(-4.6,-1.13,1.3,1.85)
        self.fill=water(-4.6,-1.13,1.3,1.35)
        self.heat=VGroup(*[Arrow(point(x,-2.26),point(x,-1.24),buff=.05,color=GOLD)
                          for x in [-5.05,-4.6,-4.15]])
        self.play(FadeOut(self.sites),self.block.animate.scale(.53).move_to(point(-4.6,-.5)),
                  FadeIn(self.donor),FadeIn(self.heat))
        self.add(self.fill)
        self.play(UpdateFromAlphaFunc(self.fill,lambda m,a:m.become(water(-4.6,-1.13,1.3,max(.001,1.35*a)))),
                  self.block.animate.scale(.01).shift(DOWN*.59),run_time=5,rate_func=linear)
        self.remove(self.block)

    def beat_slide(self):
        self.caption("slide")
        self.state("LIQUID")
        self.play(FadeOut(self.heat))
        # Expand the viewing window, keeping the molecular symbols at fixed scale.
        window=RoundedRectangle(width=.85,height=.72,corner_radius=.1,color=WHITE).move_to(self.fill)
        self.play(Create(window),run_time=.5)
        self.play(window.animate.stretch_to_fit_width(3.1).stretch_to_fit_height(2.23)
                  .move_to(point(2.65,-.94)),run_time=1.5)
        self.play(FadeOut(window))

    def beat_pour(self):
        self.caption("pour")
        self.remove(self.donor,self.fill)
        group=pouring(0)
        self.add(group)
        self.play(UpdateFromAlphaFunc(group,lambda m,a:m.become(pouring(a))),run_time=6)
        self.remove(group)
        self.glass=vessel(-3.45,-2.48,2.12,1.12)
        self.fill=water(-3.45,-2.48,2.12,1.3*1.35/2.12)
        self.add(self.glass,self.fill)

    def beat_volume(self):
        self.caption("volume")
        self.play(VGroup(self.glass,self.fill).animate.shift(LEFT*.65+UP*1.77))

    def beat_escape(self):
        self.caption("escape")
        self.state("Adding thermal energy",GOLD)
        self.heat.shift(RIGHT*.5)
        self.play(FadeIn(self.heat))
        self.play(self.fill.animate.stretch(.32,1,about_edge=DOWN),run_time=7)

    def beat_vapor(self):
        self.caption("vapor")
        self.play(self.fill.animate.stretch(.001,1,about_edge=DOWN),run_time=3)
        self.remove(self.fill,self.heat)
        self.state("GAS")

    def beat_apart(self):
        self.caption("apart")
        self.vapor=text("Water vapor",-4.1,1.28,26)
        self.add(self.vapor)

    def beat_travel(self):
        self.caption("travel")

    def beat_spread(self):
        self.caption("spread")

    def beat_cool(self):
        self.caption("cool")
        self.state("GAS",CYAN)
        self.cooling=text("Cooling",-4.1,1.29,25,color=CYAN)
        self.play(FadeOut(self.vapor),FadeIn(self.cooling))

    def beat_drops(self):
        self.caption("drops")
        self.state("CONDENSATION")
        self.fill=water(-4.1,-.71,2.12,.001)
        self.add(self.fill)
        self.play(self.fill.animate.stretch(828,1,about_edge=DOWN),run_time=6)

    def beat_condense(self):
        self.caption("condense")
        self.state("LIQUID")

    def beat_freeze(self):
        self.caption("freeze")
        self.state("FREEZING")
        self.block=cube(-4.1,0,1.4)
        self.play(FadeOut(self.cooling),FadeOut(self.fill),FadeOut(self.glass),
                  FadeIn(self.block,scale=.05),run_time=6)
        self.state("SOLID")

    def beat_compare(self):
        self.remove(self.model,self.panel,self.block,self.phase)
        self.caption("compare")
        self.boxes=VGroup()
        for x,name,description in [(-4.55,"SOLID","Vibrate in place"),
                                   (0,"LIQUID","Slide past each other"),
                                   (4.55,"GAS","Move freely")]:
            self.boxes.add(RoundedRectangle(width=4.18,height=3.85,corner_radius=.17,
                            stroke_color="#5781A5").move_to(point(x,.03)),
                           text(name,x,2.48,25,MINT),text(description,x,-2.36,22))
        self.add(self.boxes)
        comparison=trajectories(1.79)
        self.models=[moving_model([-4.55,.03],lambda:ice(self.time)),
                     moving_model([0,.03],lambda:self.path[round((self.time-195+9)*FPS)]),
                     moving_model([4.55,.03],lambda:comparison[round((self.time-195+58)*FPS)])]
        self.add(*self.models)

    def beat_contrast(self):
        self.caption("contrast")

    def beat_recap(self):
        self.remove(*self.models,self.boxes)
        self.caption("recap")
        self.play(FadeIn(self.block),FadeIn(text("Adding thermal energy",1.78,1.75,26,GOLD)),
                  FadeIn(text("Solid → Liquid → Gas",1.78,.85,36)))
        self.play(FadeIn(text("Removing thermal energy",1.78,-.65,26,CYAN)),
                  FadeIn(text("Gas → Liquid → Solid",1.78,-1.55,36)))
