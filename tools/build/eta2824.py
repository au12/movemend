#!/usr/bin/env python3
"""Build the 3D parts of the ETA 2824-2 (and the parts the SW200-1 shares) from measured outlines.

    python3 tools/build/eta2824.py            # writes movements/eta-2824-2/{parts.json,parts.bin}

Plan outlines, pivot positions, tooth counts and side profiles are measured (tools/measure).
Heights come from the published sections where one exists; the rest are set so that every wheel
sits in the plane of the pinion it drives and nothing collides. docs/accuracy.md says which is which.
"""
import json
import math
import pathlib
import sys

import numpy as np
from shapely.affinity import rotate, translate
from shapely.geometry import LineString, MultiPolygon, Point, Polygon
from shapely.ops import unary_union

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from solids import *  # noqa: F403
from solids import M, EMPTY

ROOT = pathlib.Path(__file__).resolve().parents[2]
D = json.loads((ROOT / "resources/eta-2824-2/measurements/outlines.json").read_text())
G = lambda n: clean(unary_union([Polygon(p[0], p[1:]) for p in D["outline"][n]]), 0.003)
SOLID = lambda g: unary_union([Polygon(p.exterior) for p in polys(g)])
at = lambda g, x, y, a=0: translate(rotate(g, a, origin=(0, 0)), x, y)

# ------------------------------------------------------------------ layout (train side, mm)
C = dict(barrel=(-5.80, 2.89), inter=(-6.05, -4.18), third=(-2.49, -2.80), second=(0, 0), escape=(2.10, -3.07), pallet=(4.35, -1.36),
         balance=(6.60, 0.36), ratchet=(-5.80, 2.89), crown=(-0.57, 7.00), minute=(0.81, 3.53), date=(3.58, -5.31), corr=(-2.40, 6.80),
         setting=(-0.12, 7.21), datemid=(0.31, -4.22), aux=(3.32, -3.24), rev=(-0.76, -4.57), red=(-3.62, -4.16), drive=(-4.77, -1.11))
ZSTEM = 1.80  # published: stem axis below the dial seat
# offset of each part's own side view onto the movement's z axis
Z = dict(second=-1.55, third=0.03, inter=0.05, escape=0.72, pallet=0.71, balance=0.45, barrel=0.15, ratchet=3.07, crown=2.82,
         drive=3.00, red=2.84, rev=2.83, bearing=3.64)

parts = []


def add(pid, *meshes, spin=None, **kw):
    """Each mesh is (solid, material) or (solid, material, caliber) when only one caliber has it."""
    ms = [(q[0], q[1], q[2] if len(q) > 2 else None) for q in meshes]
    parts.append(dict(id=pid, meshes=[q for q in ms if q[0] is not None and not q[0].is_empty()], spin=spin, **kw))


def faces(n):
    out = []
    for f in D["faces"][n]:
        out.append(Polygon(f[0], f[1:]).buffer(0))
    return out


def leveled(n, table, rule=None):
    """Give every face a height; small faces inherit from the neighbor they share most edge with."""
    fs = faces(n)
    z = {i: table[i] for i in table if i < len(fs)}
    if rule:
        for i, f in enumerate(fs):
            if i not in z:
                q = rule(f)
                if q is not None:
                    z[i] = q
    for _ in range(4):
        for i, f in enumerate(fs):
            if i in z:
                continue
            b = f.buffer(0.02)
            best = max(((b.intersection(fs[j]).area, j) for j in z if b.intersects(fs[j])), default=None)
            if best and best[0] > 0:
                z[i] = z[best[1]]
    return [(fs[i], z[i]) for i in z]


def gear(n, tip, root, a0=0.0, fill=0.5):
    """Rounded tooth outline for the few pinions the drawings only show from the side."""
    pts = []
    for i in range(n):
        for u, r in ((-0.5, root), (-0.30, root + 0.02 * (tip - root)), (-0.25, root + 0.35 * (tip - root)), (-0.19, root + 0.72 * (tip - root)), (-0.10, tip - 0.06 * (tip - root)),
                     (0, tip), (0.10, tip - 0.06 * (tip - root)), (0.19, root + 0.72 * (tip - root)), (0.25, root + 0.35 * (tip - root)), (0.30, root + 0.02 * (tip - root))):
            a = (i + u * fill * 2) / n * 2 * math.pi + a0
            pts.append((r * math.cos(a), r * math.sin(a)))
    return Polygon(pts)


def hull(pts):
    return M.hull_points(np.asarray(pts, np.float64))


def saw(r0, r1, n, z0, h, sharp=True, rev=False):
    """Ring of face teeth: ratchet (Breguet) teeth or rounded crown teeth, standing on z0."""
    out = []
    for i in range(n):
        a = [2 * math.pi * (i + u) / n for u in (0, 0.92 if sharp else 0.5)]
        P = []
        for r in (r0, r1):
            if sharp:
                P += [(r * math.cos(a[0]), r * math.sin(a[0]), z0 - 0.02), (r * math.cos(a[1]), r * math.sin(a[1]), z0 - 0.02)]
                P += [(r * math.cos(a[0]), r * math.sin(a[0]), z0 + h)] if rev else [(r * math.cos(a[1]), r * math.sin(a[1]), z0 + h)]
            else:
                m = (a[0] + a[1]) / 2
                P += [(r * math.cos(t), r * math.sin(t), z0 - 0.02) for t in a]
                P += [(r * math.cos(m + d), r * math.sin(m + d), z0 + k * h) for d, k in ((-0.55 / n, 0.7), (0.55 / n, 0.7), (-0.2 / n, 1), (0.2 / n, 1))]
        out.append(hull(P))
    return union(out)


def jewel(x, y, ro, ri, z0, z1, sink=1, blind=False):
    """Hole jewel: domed bore, oil sink on one side, polished bevel."""
    t = z1 - z0
    ri = max(ri, 0.035)
    p = [(ri + 0.015, 0), (ro - 0.03, 0), (ro, 0.03), (ro, t - 0.03), (ro - 0.03, t), (min(ro * 0.62, ri + 0.26), t), (min(ro * 0.5, ri + 0.17), t - 0.05), (ri + 0.05, t - 0.09), (ri, t - 0.11), (ri, 0.02)]
    s = tube(p, seg=56)
    if sink < 0:
        s = s.mirror((0, 0, 1)).translate((0, 0, t))
    return s.translate((x, y, z0))


def phase(fixed, moving, n, x, y, steps=36):
    """Turn a wheel within one tooth pitch until its teeth interleave with the fixed ones."""
    best = min(((fixed.intersection(at(moving, x, y, 360 / n * k / steps)).area, k) for k in range(steps)))
    ks = [k for k in range(steps) if fixed.intersection(at(moving, x, y, 360 / n * k / steps)).area < best[0] + 2e-5]
    # middle of the widest free run
    run, cur = [], []
    for k in ks + [i + steps for i in ks]:
        cur = cur + [k] if cur and k == cur[-1] + 1 else [k]
        run = cur if len(cur) > len(run) else run
    return 360 / n * run[len(run) // 2] / steps


PH = {}


def phases():
    w = lambda n: SOLID(G(n))
    put = lambda g, c, a=0: at(g, *C[c], a)
    PH["10p"] = phase(put(w("14"), "barrel"), w("10-pinion"), 17, *C["inter"])
    PH["11p"] = phase(put(w("10"), "inter"), LEAF["11"], 13, *C["third"])
    PH["33"] = phase(put(LEAF["11"], "third", PH["11p"]), w("33"), 78, 0, 0)
    PH["12p"] = phase(put(w("11"), "third"), LEAF["12"], 9, 0, 0)
    PH["9p"] = phase(LEAF["108"], LEAF["9"], 9, *C["escape"])
    PH["34"] = phase(LEAF["33"], w("34"), 36, *C["minute"])
    PH["37"] = phase(put(LEAF["34"], "minute"), w("37"), 64, 0, 0)
    PH["41"] = phase(put(w("37"), "second", PH["37"]), LEAF["41w"], 24, *C["datemid"])
    PH["38"] = phase(put(LEAF["41p"], "datemid"), w("38"), 64, *C["date"])
    PH["19"] = phase(put(w("20"), "ratchet", 1.5), w("19"), 26, *C["crown"])
    PH["26p"] = phase(put(w("20"), "ratchet", 1.5), LEAF["26"], 9, *C["drive"])
    PH["29p"] = phase(put(w("26"), "drive"), LEAF["29"], 9, *C["red"])
    PH["28p"] = phase(put(w("29"), "red"), LEAF["28"], 10, *C["rev"])
    PH["31"] = phase(put(w("28-upper"), "rev"), w("31-2"), 38, 0, 0)
    PH["27u"] = phase(put(w("31-2"), "second", PH["31"]), w("28-upper"), 28, *C["aux"])
    PH["27l"] = phase(put(w("28"), "rev"), w("27"), 39, *C["aux"])


LEAF = {"11": gear(13, .635, .40), "12": gear(9, .41, .22), "108": gear(108, 3.474, 3.330), "9": gear(9, .344, .19), "33": gear(16, 1.231, .87), "34": gear(12, .665, .42), "41w": gear(24, 1.24, 1.03),
        "41p": gear(12, .62, .42), "26": gear(9, .624, .40), "29": gear(9, .489, .32), "28": gear(10, .60, .39)}

SCREW = {
    "900": dict(profile=[(0, 0), (.25, .067), (.25, .3), (.4, .387), (.4, 1.2), (.57, 1.2), (.7, 1.33), (.7, 1.45), (.35, 1.478), (0, 1.49)], slot=(.2, .16), thread=(.42, 1.12, .4, .1)),
    "901": dict(profile=[(0, 0), (.253, 0), (.4, .085), (.4, .82), (.48, .82), (.6, .94), (.6, 1.053), (.3, 1.077), (0, 1.09)], slot=(.2, .15), thread=(.12, .76, .4, .1)),
    "902": dict(profile=[(0, 0), (.25, .067), (.25, .25), (.4, .337), (.4, .95), (.45, 1.0), (1.83, 1.0), (1.85, 1.02), (1.85, 1.15), (1.83, 1.17), (.838, 1.17), (.798, 1.21), (.798, 1.43), (.76, 1.475), (.4, 1.5), (0, 1.51)], slot=(.25, .3), thread=(.38, .9, .4, .1)),
    "903": dict(profile=[(0, 0), (.28, 0), (.32, .03), (.32, .5), (.4, .57), (.4, 1.41), (.55, 1.52), (.8, 1.52), (.8, 1.7), (.4, 1.74), (0, 1.76)], slot=(.25, .18), thread=(.62, 1.36, .4, .1)),
    "904": dict(profile=[(0, 0), (.25, 0), (.4, .08), (.4, .83), (.58, .95), (.58, 1.2), (.52, 1.36), (.26, 1.39), (0, 1.4)], slot=(.2, .2), thread=(.12, .8, .4, .1)),
    "905": dict(profile=[(0, 0), (.25, 0), (.41, .09), (.41, 1.21), (.5, 1.21), (.6, 1.32), (.6, 1.46), (.3, 1.5), (0, 1.51)], slot=(.2, .16), thread=(.12, .92, .41, .1)),
    "906": dict(profile=[(0, 0), (.35, 0), (.41, .06), (.41, .73), (.5, .84), (.98, .84), (1.0, .86), (1.0, .98), (.98, 1.0), (.84, 1.0), (.8, 1.03), (.8, 1.16), (.4, 1.2), (0, 1.21)], slot=(.25, .2), thread=(.1, .7, .41, .1)),
    "907": dict(profile=[(0, 0), (.24, .06), (.24, .54), (.4, .63), (.4, 1.64), (.52, 1.68), (.52, 1.77), (.7, 1.77), (.7, 1.95), (.35, 2.0), (0, 2.02)], slot=(.2, .15)),
}


def fastener(pid, kind, x, y, z, up=1, turn=20, left=False, only=None):
    add(pid, (screw(kind, x, y, z, SCREW[kind], up, turn, left=left), "screw", only), axis=[x, y], screw=kind, left=left or None, up=up, slot=turn * up)


def seat(x, y, z, r=0.62, d=0.27, shank=0.45, z0=-1, up=1):
    """Clearance for a countersunk screw whose head top sits at z."""
    s = up
    a = lathe([(r + 0.02, 0.0), (r + 0.02, d * 0.60), (shank + 0.05, d + 0.012), (shank, d + 0.013)], seg=48)
    a = a if s < 0 else a.mirror((0, 0, 1))
    return a.translate((x, y, z)) + cyl(x, y, r + 0.02, z - 0.001 if s > 0 else z - 2, z + 2 if s > 0 else z + 0.001) + cyl(x, y, shank, z - 3 if s > 0 else z, z if s > 0 else z + 3)


# =================================================================== 1 main plate
def main_plate():
    sil = SOLID(G("1"))
    holes = [Polygon(i) for p in polys(G("1")) for i in p.interiors]
    top = {0: 2.1, 3: 2.1, 8: 2.1, 1: .74, 2: 1.42, 4: .50, 5: .96, 6: 1.75, 7: .60, 9: 1.95, 10: 1.72, 11: .86, 12: 1.80, 13: 1.45, 14: 1.95, 15: 1.70, 16: 1.20, 17: .92, 18: 1.95, 19: 1.95, 20: 1.95, 21: 1.80,
           23: 1.95, 24: 1.45, 25: 1.45, 26: 1.69, 29: .78, 30: 1.45, 31: 1.75, 32: 1.75, 34: 1.6, 35: 1.55, 36: 1.95, 37: 1.75, 38: .86, 40: 1.45, 41: 1.95, 42: 1.80, 44: .90, 46: .86, 54: 1.9, 55: 1.75, 58: 1.9, 60: 1.95}
    rim = lambda f: 1.2 if np.hypot(*np.array(f.representative_point().coords[0])) > 12.70 else None
    lv = leveled("1", top, rim)
    base = [(sil.intersection(circle(0, 0, 12.8, 256)), 0.45)]
    s = terrace(lv + base, 0.0, 0.025)
    # dial side, from the assembled view on page 8; zones from the published dial section
    fd = faces("1-dial")
    dz = {0: .06, 2: .06, 7: .42, 6: .30, 12: .50, 8: .66, 32: .70, 43: .70, 95: .70, 21: .66, 31: .66, 52: .70, 59: .45, 10: .79, 19: .83, 35: .90, 18: .81, 20: .64, 24: .70, 25: .66, 100: .66, 49: .50, 41: .68, 15: .62, 17: .55,
          30: .55, 42: .42, 54: .42, 56: .42}
    done = unary_union([fd[i] for i in dz])
    floor = [(fd[i].buffer(0.012), z) for i, z in dz.items()]  # (outline, depth from the dial seat)
    cut = []
    zones = [(0, 8.2, .06), (8.2, 8.95, .44), (8.95, 9.15, .38), (9.15, 9.95, .50), (9.95, 11.08, .60), (11.08, 11.95, .78), (11.95, 12.55, .36), (12.55, 13.2, .80)]
    for a, b, z in zones:
        z_ = circle(0, 0, b, 256).difference(circle(0, 0, a, 256)) if a else circle(0, 0, b, 256)
        floor.append((z_.difference(done), z))
    lev = {n: G(n) for n in "5678"}
    # milled pockets for the keyless works: the levers' footprint, opened up to what a cutter leaves
    milled = lambda ids, d, r: SOLID(unary_union([lev[i] for i in ids]).buffer(d + r, quad_segs=12).buffer(-r, quad_segs=12)).buffer(-.18, quad_segs=8).buffer(.18, quad_segs=8)
    inside = circle(0, 0, 12.52, 256)
    floor.append((milled("5678", .30, .9).intersection(inside), .57))
    floor.append((milled("567", .24, .8).intersection(inside), 1.26))
    floor.append((milled("5", .22, .5), 1.57))
    # the drawing also carries stamped letters; those are not holes
    cut += [prism(clean(h), -1, 3) for h in holes if not (h.area < .30 and np.hypot(h.centroid.x, h.centroid.y) > 9.3 and h.minimum_rotated_rectangle.area > 1.35 * h.area)]
    stem = M.cylinder(4, .66, .66, 48).rotate((-90, 0, 0)).translate((0, 10.1, ZSTEM)) + M.cylinder(2, .24, .24, 32).rotate((-90, 0, 0)).translate((0, 5.6, ZSTEM))
    cut += [stem, M.cylinder(2.95, .95, .95, 48).rotate((-90, 0, 0)).translate((0, 7.1, ZSTEM)), M.cylinder(.78, 1.45, 1.45, 48).rotate((-90, 0, 0)).translate((0, 9.55, ZSTEM))]
    # bearing seats and tapped holes
    seats = [("barrel", .70, .08, .60), ("inter", .60, .08, .50), ("third", .34, .06, .42), ("escape", .43, .62, .97), ("pallet", .43, .56, .87)]
    for n, r, a, b in seats:
        cut.append(cyl(*C[n], r, a - .5, b + .3))
    cut += [cyl(*C["balance"], .95, -.5, 1.4), cyl(*C["balance"], 1.15, -.5, .48), cyl(0, 0, .345, -1, 3), cyl(*C["date"], .15, .3, 1.6), cyl(*C["corr"], .25, .3, 1.0)]
    for x, y in TRAIN_SCREWS + BARREL_SCREWS + PALLET_SCREWS + [COCK_SCREW, (-.79, -6.32), (5.18, 7.34), (2.31, 6.62)]:
        cut.append(cyl(x, y, .41, -1, 3))
    def relief(g, z, d=.12):
        floor.append((SOLID(g).buffer(d), z))
    relief(G("40"), .50), relief(G("41"), .18), relief(G("39"), .17)
    relief(circle(*C["date"], 3.0), .66), relief(circle(*C["minute"], 2.70), .64), relief(circle(*C["corr"], 1.52), .61), relief(circle(*C["corr"], .47), .67), relief(circle(*C["date"], .47), .69)
    relief(circle(*C["setting"], 1.0), 1.30), relief(translate(G("42"), *C["setting"]), .46), relief(circle(*C["datemid"], 1.26), .38), relief(circle(*C["datemid"], .66), .69)
    relief(circle(0, 0, 3.27), .80), relief(circle(0, 0, .56), .92), relief(circle(*C["third"], .66), .10)
    floor.append((circle(0, 0, 11.75, 256).difference(circle(0, 0, 8.15, 256)), .385))
    cut += [seat(-.79, -6.32, .02, r=.72, d=.30, up=-1), seat(5.18, 7.34, .37, r=.72, d=.30, up=-1), seat(2.31, 6.62, .05, r=.72, d=.30, up=-1), cyl(2.31, 6.62, .54, -1, .45)]
    cut += [cyl(*C["barrel"], 6.27, 1.76, 4, seg=160), cyl(*C["barrel"], 5.95, .74, 4, seg=160), cyl(*C["barrel"], 2.36, .57, 4), cyl(*C["third"], .76, .37, 4), cyl(*C["inter"], 3.42, .52, .85, seg=96)]
    cut.append(prism(SOLID(place_stop()).buffer(.12), 1.82, 4))
    # No cutter leaves walls thinner than about 0.15 mm or loose crumbs, so take those down to the next floor
    for z in sorted({z for _, z in floor}):
        deep = unary_union([g for g, d in floor if d >= z - 1e-9])
        land = sil.difference(deep).buffer(-.075, quad_segs=6).buffer(.075, quad_segs=6)
        land = unary_union([p for p in polys(land) if p.area > .55])
        cut.append(prism(clean(sil.buffer(.2).difference(land)), -1, z))
    s = s - union(cut)
    extra = [cyl(x, y, r, 1.7, 2.5, .04) for x, y, r in STEADY]
    extra += [cyl(5.11, 1.58, .42, 1.3, 1.80, .04), cyl(6.76, -3.42, .42, 1.3, 1.80, .04)]
    extra += [cyl(3.21, 8.67, .23, 1.6, 2.35, .03), cyl(6.59, 10.2, .20, 1.3, 1.8, .03), cyl(-6.56, -10.25, .20, 1.3, 1.8, .03)]
    dial = lambda x, y, r, z0, z1: lathe([(r - .03, z0), (r, z0 + .03), (r, z1)], x, y, 40)
    extra += [dial(*C["minute"], .21, .10, 1.0), dial(*C["datemid"], .17, .08, 1.0), dial(.52, -7.28, .28, .02, 1.0), dial(5.74, 9.29, .29, .40, 1.7), dial(1.98, 8.89, .29, 1.2, 1.9)]
    center = tube([(.215, -.70), (.24, -.78), (.32, -.78), (.345, -.74), (.345, 1.66), (.40, 1.66), (.40, 1.72), (.235, 1.72), (.235, -.50), (.215, -.50)], seg=56)
    J = [jewel(*C["barrel"], .70, .36, .12, .56), jewel(*C["inter"], .60, .15, .08, .44), jewel(*C["third"], .34, .08, .07, .36), jewel(*C["escape"], .43, .055, .66, .94), jewel(*C["pallet"], .43, .055, .60, .86)]
    add("1", (s, "plate"), (union(extra) + center, "steel"), (union(J), "ruby"))


STEADY = [(-10.78, -3.92, .38), (4.31, -8.12, .43), (-3.23, 11.07, .30), (8.71, 7.20, .38), (2.91, 10.92, .30)]
PINS = lambda: [cyl(x, y, r + .012, 1, 2.52) for x, y, r in STEADY] + [cyl(3.21, 8.67, .24, 1, 2.37)]
TRAIN_SCREWS = [(6.16, -7.12), (-4.69, -8.23)]
BARREL_SCREWS = [(4.29, 7.70), (-3.43, 9.53), (-10.13, -2.62)]
PALLET_SCREWS = [(5.01, 2.98), (7.21, -1.92)]
COCK_SCREW = (6.37, 8.15)
ROTOR_SCREWS = [(3.11, 4.68), (.76, -7.42)]


# =================================================================== bridges
def train_bridge():
    lv = leveled("13", {0: 2.62, 1: 2.95, 19: 2.95, 3: 2.72, 5: 2.72, 2: 3.28, 4: 3.16, 7: 3.16, 8: 2.62, 6: 3.26, 9: 2.62, 10: 2.72, 11: 3.0, 12: 2.62, 13: 2.62, 14: 2.62})
    sil = G("13")
    text = [f for f, _ in lv if False]
    s = terrace([(f, z) for f, z in lv], 2.1, 0.03)
    pocket = unary_union([unary_union([circle(*C["third"], 3.62), circle(0, 0, 3.62), circle(*C["escape"], .75)]).intersection(circle(-1, -1.2, 6.2)), circle(*C["inter"], 1.38)])
    cut = [prism(pocket, 1.5, 2.97), prism(circle(*C["barrel"], 6.33), 1.5, 2.72)]
    J = []
    for n, r, ri in (("second", .47, .12), ("third", .45, .07), ("inter", .58, .15), ("escape", .34, .05)):
        zt = 3.27 if n in ("second", "escape") else 3.21 if n == "third" else 3.17
        cut.append(cyl(*C[n], r, 1.5, 4))
        J.append(jewel(*C[n], r, ri, zt - .24, zt))
    for x, y in TRAIN_SCREWS:
        cut.append(seat(x, y, 2.63))
    cut += PINS() + [prism(SOLID(G("30")).buffer(.12), 2.74, 4), prism(prism_rim(SOLID(G("25"))).buffer(.05), 2.98, 4), cyl(.76, -7.42, .41, 1, 4), cyl(2.09, -6.37, .70, 1, 4)]
    holes = [Polygon(i) for p in polys(sil) for i in p.interiors if Polygon(i).area > 1.2]
    cut += [prism(h, 1, 4) for h in holes]
    # engraving on the lower shelf
    add("13", (s - union(cut), "bridge"), (union(J), "ruby"))


def barrel_bridge():
    lv = leveled("16", {0: 3.03, 1: 2.80, 2: 2.62, 3: 2.48, 4: 2.95, 5: 2.62, 6: 3.0, 7: 3.0, 8: 3.37, 11: 3.37, 25: 3.37, 9: 3.03, 10: 2.62, 12: 2.9, 13: 2.62, 14: 3.03, 15: 2.48})
    s = terrace(lv, 2.1, 0.03)
    cut = [prism(circle(*C["barrel"], 6.33), 1.5, 2.66), cyl(*C["barrel"], .72, 1, 4), cyl(*C["crown"], .41, 1, 4), cyl(3.66, 6.73, .245, 1, 4), cyl(3.11, 4.68, .41, 1, 4)]
    cut += [seat(-3.43, 9.53, 2.63), seat(-10.13, -2.62, 2.63), seat(4.29, 7.70, 2.63)]
    holes = [Polygon(i) for p in polys(G("16")) for i in p.interiors if Polygon(i).area > .5]
    cut += [prism(h, 1, 4) for h in holes]
    cut.append(M.cylinder(4, .66, .66, 48).rotate((-90, 0, 0)).translate((0, 10.1, ZSTEM)))
    cut.append(M.cylinder(.8, 1.46, 1.46, 48).rotate((-90, 0, 0)).translate((0, 9.52, ZSTEM)))
    cut += PINS() + [prism(circle(*C["balance"], 5.45), 1, 2.52), M.cylinder(2.5, .93, .93, 48).rotate((-90, 0, 0)).translate((0, 7.1, ZSTEM)), prism(SOLID(place_stop()).buffer(.15), 1.5, 2.14)]
    cg, sg = click_shapes()
    cut += [prism(cg.buffer(.05), 2.47, 2.8), prism(sg.buffer(.05), 2.49, 2.8)]
    b16 = s - union(cut)
    add("16", (b16, "bridge", "eta-2824-2"), (b16 - cyl(*C["barrel"], 1.02, 2, 4), "bridge", "sw200-1"), (tube([(.73, 2.70), (1.0, 2.70), (1.02, 2.72), (1.02, 3.0), (1.0, 3.02), (.80, 3.02), (.73, 2.95)], *C["barrel"]), "ruby", "sw200-1"))


def pallet_bridge():
    lv = leveled("22", {0: 1.84, 1: 1.84, 2: 1.95, 3: 1.70, 4: 1.60, 5: 1.84, 6: 1.84, 10: 1.84, 12: 1.84, 13: 1.95, 14: 1.95, 9: 1.95, 7: 1.95})
    s = terrace(lv, 1.42, 0.03)
    cut = [cyl(*C["pallet"], .43, 1, 3), cyl(5.11, 1.58, .44, 1, 3), cyl(6.76, -3.42, .44, 1, 3)] + [seat(x, y, 1.85) for x, y in PALLET_SCREWS]
    cut.append(cyl(*C["pallet"], .30, 1, 1.78))
    one = [cut[k] for k in range(len(cut)) if k != 3]  # Sellita holds this bridge with a single screw
    add("22", (s - union(cut), "bridge", "eta-2824-2"), (s - union(one), "bridge", "sw200-1"), (jewel(*C["pallet"], .43, .055, 1.785, 1.945), "ruby"))


def balance_cock():
    lv = leveled("24-1", {0: 2.62, 1: 3.14, 2: 3.17, 3: 3.0, 4: 3.05, 5: 3.0, 6: 2.62, 14: 3.17, 9: 3.14, 7: 3.0, 15: 3.09, 19: 3.09, 24: 3.09, 25: 3.09, 26: 3.09, 27: 3.09, 23: 3.09, 28: 3.09, 29: 3.09, 16: 3.09})
    s = terrace(lv, 2.1, 0.03)
    cut = [prism(circle(*C["balance"], 5.75), 1, 2.68), cyl(*C["balance"], .955, 1, 4), seat(*COCK_SCREW, 2.63), cyl(6.47, 4.85, .24, 1, 4)] + PINS()
    add("24-1", (s - union(cut), "bridge"))


def rotor_frame():
    top = {0: 4.26, 18: 3.95, 1: 3.62, 2: 3.55, 3: 3.80, 4: 4.10, 5: 4.0, 6: 3.58, 7: 4.18, 8: 4.05, 9: 4.05, 10: 3.62, 11: 4.05, 12: 4.05, 13: 3.9, 17: 3.55, 20: 4.16, 29: 4.16, 30: 4.16, 42: 4.16, 28: 3.8}
    lv = leveled("25", top)
    s = terrace(lv, 3.02, 0.03)
    sil = G("25")
    inner = circle(0, 0, 3.0).buffer(0)
    cut = [prism(SOLID(sil).buffer(1).difference(unary_union([circle(.76, -7.42, .52), prism_rim(sil), circle(3.11, 4.68, 1.0)])), 2.0, 3.41),
           prism(circle(*C["drive"], 3.12), 2, 3.72), prism(circle(*C["red"], 2.62), 2, 3.50), prism(circle(*C["red"], .85), 2, 3.93), prism(circle(*C["drive"], .46), 2, 3.82), tube([(.535, 3.59), (3.0, 3.59), (3.0, 5), (.535, 5)]), prism(circle(*C["rev"], 2.42), 2, 4.03), prism(circle(*C["aux"], 2.42), 2, 4.03),
           prism(circle(*C["crown"], 3.30), 2, 3.42), prism(circle(*C["crown"], 2.0), 2, 3.62), cyl(*C["ratchet"], 1.0, 2, 3.7), cyl(0, 0, .42, 2, 5), cyl(-.58, 7.02, .85, 2, 5)]
    cut += [seat(3.11, 4.68, 3.88, d=.30), seat(.76, -7.42, 3.60, d=.30), cyl(2.09, -6.375, .41, 2, 3.8)]
    J = []
    for n in ("aux", "rev", "red"):
        cut.append(cyl(*C[n], .38, 2, 5))
        J.append(jewel(*C[n], .38, .13, 4.02, 4.25))
    s = s - union(cut)
    hub = cyl(0, 0, .53, 3.4, 4.16, .03) - cyl(0, 0, .42, 3.0, 5)
    post = cyl(*C["drive"], .19, 3.05, 3.80)
    add("25", (s + hub, "bridge2"), (post, "steel"), (union(J), "ruby"))


def prism_rim(sil):
    """The rim that carries the lower bridge: outside r 6.9 on the 6 o'clock side."""
    return sil.intersection(Polygon([(-7, -9), (8, -9), (8, -3.0), (5.9, -3.4), (4.4, -6.0), (2.6, -6.55), (.4, -7.0), (-2.6, -6.9), (-4.6, -5.3), (-7, -3)]))


def lower_bridge():
    s = plate(SOLID(G("30")), 2.78, 3.02, .02, .02)
    cut = [cyl(.76, -7.42, .55, 2, 4), cyl(2.09, -6.375, .51, 2, 4), cyl(2.09, -6.375, .61, 2, 2.87)]
    for x, y in ((-2.80, -7.12), (5.42, -5.185)):
        cut.append(cyl(x, y, .35, 2, 4))
    J = []
    for n in ("aux", "rev", "red"):
        cut.append(cyl(*C[n], .38, 2, 4))
        J.append(jewel(*C[n], .38, .13, 2.79, 3.01, -1))
    add("30", (s - union(cut), "bridge2"), (union(J), "ruby"))


# =================================================================== going train
def wheel(n, z0, z1, x, y, a=0, inner=None, top=0.0):
    g = at(G(n), x, y, a)
    return prism(g, z0, z1) if not top else plate(g, z0, z1, top, top)


def going_train():
    x, y = C["barrel"]
    z = Z["barrel"]
    teeth = plate(at(SOLID(G("14")), x, y), z + 1.70, z + 2.03, .02, .02)
    drum = lathe([(2.11, .49), (2.27, .65), (5.66, .65), (5.83, .67), (5.86, .70), (5.86, 1.72), (5.86, 2.26), (5.77, 2.29), (3.05, 2.29), (2.58, 2.46), (0, 2.46)], x, y, 192).translate((0, 0, z))
    bore = cyl(x, y, .6, 0, 4)
    arbor = lathe([(.25, 0), (.28, .05), (.33, .05), (.35, .08), (.35, .34), (.33, .36), (.33, .4), (.47, .4), (.5, .45), (.5, .6), (.6, .62), (.6, 2.44), (.82, 2.46), (.82, 2.51), (.68, 2.51), (.7, 2.57), (.7, 2.92)], x, y, 64).translate((0, 0, z))
    sq = plate(at(Polygon([(-.54, -.4), (-.4, -.54), (.4, -.54), (.54, -.4), (.54, .4), (.4, .54), (-.4, .54), (-.54, .4)]), x, y), z + 2.9, z + 3.09, .03)
    arbor = arbor + sq - cyl(x, y, .415, 1.75, 5)
    add("14", ((teeth + drum) - bore, "barrel"), (arbor, "steel"), spin=[x, y])
    # intermediate wheel
    x, y = C["inter"]
    z = Z["inter"]
    pin = lathe([(.05, 0), (.142, .09), (.142, .37), (.223, .37), (.274, .42), (.274, .49), (.8, .49), (.8, .9), (.798, 1.42), (.30, 2.30), (.274, 2.35), (.274, 2.71), (.223, 2.76), (.142, 2.76), (.142, 3.07), (.05, 3.159)], x, y, 48).translate((0, 0, z))
    leaves = at(SOLID(G("10-pinion")), x, y, PH["10p"])
    pin = pin + plate(leaves, z + 1.60, z + 2.24, .05, .10) + plate(leaves, z + .61, z + .86, .06)
    add("10", (wheel("10", z + .49, z + .61, x, y) - cyl(x, y, .7, 0, 1), "gilt"), (pin, "pinion"), spin=[x, y])
    # third wheel
    x, y = C["third"]
    z = Z["third"]
    pin = lathe([(.02, 0), (.073, .07), (.073, .30), (.123, .30), (.175, .35), (.175, .38), (.325, .38), (.325, 2.27), (.35, 2.30), (.604, 2.30), (.635, 2.33), (.635, 2.50), (.13, 2.50), (.13, 2.91), (.112, 2.94), (.063, 2.94), (.063, 3.09), (.03, 3.119)], x, y, 48).translate((0, 0, z))
    lv = LEAF["11"]
    pin = pin + plate(at(lv, x, y, PH["11p"]), z + .38, z + .85, .03, .03)
    add("11", (wheel("11", z + 2.499, z + 2.599, x, y) - cyl(x, y, .12, 0, 4), "gilt"), (pin, "pinion"), spin=[x, y])
    # seconds wheel: outline drawn with 90 teeth, cut here with the 108 the beat needs
    z = Z["second"]
    g = G("12")
    outer = LEAF["108"]
    g = outer.difference(unary_union([Polygon(i) for p in polys(g) for i in p.interiors if Polygon(i).area > .5]))
    pin = lathe([(.098, 0), (.116, .018), (.134, .65), (.144, .687), (.144, 1.0), (.192, 1.0), (.21, 1.017), (.21, 1.129), (.19, 1.149), (.19, 4.448), (.29, 4.448), (.29, 4.498), (.147, 4.498), (.13, 4.49), (.13, 4.52), (.112, 4.538), (.064, 4.538), (.064, 4.754), (.03, 4.818)], seg=48).translate((0, 0, z))
    pin = pin + plate(at(LEAF["12"], 0, 0, PH["12p"]), z + 3.898, z + 4.348, .02, .02)
    add("12", (prism(g, z + 4.348, z + 4.448) - cyl(0, 0, .19, 0, 5), "gilt"), (pin, "pinion"), spin=[0, 0])
    # escape wheel
    x, y = C["escape"]
    z = Z["escape"]
    pin = lathe([(.01, 0), (.043, .043), (.043, .22), (.09, .222), (.09, .33), (.171, .33), (.171, .49), (.338, .49), (.35, .51), (.35, .75), (.338, .769), (.15, .769), (.15, 2.279), (.1, 2.279), (.1, 2.309), (.079, 2.329), (.043, 2.329), (.043, 2.505), (.01, 2.549)], x, y, 48).translate((0, 0, z))
    pin = pin + plate(at(LEAF["9"], x, y, PH["9p"]), z + 1.929, z + 2.279, .02, .02)
    add("9", (plate(at(G("9"), x, y), z + .37, z + .49, .015, .015), "polish"), (pin, "pinion"), spin=[x, y])


def pallets():
    x, y = C["pallet"]
    z = Z["pallet"]
    a = 37.4
    ax, ay = -.955, -.17
    f = lambda g: at(translate(g, -ax, -ay), x, y, a)
    full = SOLID(G("21"))
    fork = Polygon([(.62 - 0, -.9), (1.75, -.9), (1.75, .6), (.62, .6)])
    dart = Polygon([(1.05, -.27), (1.42, -.27), (1.60, -.17), (1.42, -.07), (1.05, -.07)])
    slot = Polygon([(1.02, -.33), (1.8, -.33), (1.8, -.01), (1.02, -.01)])
    body = plate(f(full.difference(slot).difference(Polygon([(1.02, -.9), (1.8, -.9), (1.8, .6), (1.02, .6)]))), z + .28, z + .46, .015, .015)
    horns = plate(f(full.intersection(fork).difference(slot)), z + .40, z + .69, .015, .015)
    body = body + horns + plate(f(dart.union(Polygon([(.6, -.25), (1.1, -.25), (1.1, -.09), (.6, -.09)]))), z + .28, z + .40, .01, .01)
    st = []
    for s in ("a", "b"):
        g = SOLID(G("21-stone-" + s))
        body = body - prism(f(g.buffer(.004)), z, z + .6)
        r = g.minimum_rotated_rectangle
        st.append(plate(f(g), z + .28, z + .59, .012, .012))
    arbor = lathe([(.02, 0), (.05, .01), (.05, .18), (.1, .18), (.155, .23), (.155, 1.03), (.1, 1.08), (.05, 1.08), (.05, 1.25), (.02, 1.26)], x, y, 40).translate((0, 0, z))
    add("21", (body, "polish"), (arbor, "steel"), (union(st), "ruby"), spin=[x, y])


box_ = rect
STUD_ANGLE = -58.0


def balance():
    x, y = C["balance"]
    z = Z["balance"]
    g = at(G("23"), x, y)
    rim = circle(x, y, 5.30, 256).difference(circle(x, y, 4.86, 256))
    w = plate(rim, z + 1.46, z + 1.95, .06, .06) + plate(g.intersection(circle(x, y, 4.95)), z + 1.60, z + 1.80, .03, .03) + cyl(x, y, .62, z + 1.33, z + 1.80, .03)
    w = w - cyl(x, y, .24, 0, 5)
    staff = lathe([(.0, 0), (.03, .02), (.04, .04), (.05, .21), (.07, .25), (.11, .28), (.12, .32), (.12, .55), (.25, .58), (.25, 2.1), (.21, 2.12), (.21, 2.21), (.12, 2.21), (.12, 2.44), (.11, 2.48), (.07, 2.51), (.05, 2.56), (.04, 2.72), (.0, 2.76)], x, y, 48).translate((0, 0, z))
    pa = math.atan2(C["pallet"][1] - y, C["pallet"][0] - x)
    roller = lathe([(.38, .55), (.40, .57), (.40, .73), (.38, .75), (.30, .75), (.30, 1.14), (.88, 1.14), (.90, 1.16), (.90, 1.28), (.88, 1.30), (.30, 1.32)], x, y, 64).translate((0, 0, z))
    crescent = cyl(x + .50 * math.cos(pa), y + .50 * math.sin(pa), .22, z + .4, z + .80)
    jx, jy = x + .70 * math.cos(pa), y + .70 * math.sin(pa)
    roller = roller - crescent - cyl(jx, jy, .12, 0, 4) - cyl(x, y, .25, 0, 4)
    d = circle(0, 0, .115, 32).difference(Polygon([(.055, -1), (1, -1), (1, 1), (.055, 1)]))
    jew = plate(translate(rotate(d, math.degrees(pa), origin=(0, 0)), jx, jy), z + .82, z + 1.29, .015, .015)
    collet = plate(at(circle(0, 0, .52, 64).difference(circle(0, 0, .24, 48)).difference(Polygon([(0, -.06), (1, -.06), (1, .06), (0, .06)])), x, y, STUD_ANGLE + 170), z + 1.93, z + 2.14, .02, .02)
    arms = unary_union([rotate(box_(-.33, 0, .33, 5.0), 100 + 120 * k, origin=(0, 0)) for k in range(3)])
    rimS = circle(x, y, 5.35, 256).difference(circle(x, y, 4.88, 256))
    wS = plate(rimS, z + 1.46, z + 1.93, .06, .06) + plate(at(arms, x, y).union(circle(x, y, .8)), z + 1.60, z + 1.80, .03, .03) + cyl(x, y, .62, z + 1.33, z + 1.80, .03)
    wS = wS - cyl(x, y, .24, 0, 5)
    add("23", (w, "balance", "eta-2824-2"), (wS, "balance", "sw200-1"), (staff, "steel"), (roller, "polish"), (jew, "ruby"), (collet, "brass"), spin=[x, y])
    a = math.radians(STUD_ANGLE)
    sx, sy = x + 2.95 * math.cos(a), y + 2.95 * math.sin(a)
    stud = plate(at(G("23-stud"), sx, sy, STUD_ANGLE + 180), z + 2.69, z + 2.87, .02, .02) + lathe([(.28, 2.10), (.33, 2.34), (.33, 2.45), (.29, 2.61), (.29, 2.70)], sx, sy, 32).translate((0, 0, z))
    add("23-stud", (stud, "brass"), host="23")


# =================================================================== winding
def place_stop():
    g = G("15")
    # pivot ring on the pin at (3.21, 8.67); long arm across to the sliding pinion, brake arm to the balance rim
    hole = min((Polygon(i) for p in polys(g) for i in p.interiors), key=lambda p: -p.area).centroid
    return translate(rotate(translate(g, -hole.x, -hole.y), STOP_A, origin=(0, 0)), 3.21, 8.67)


STOP_A = 75.0


def click_place():
    g = G("17")
    return g


def click_frame(h):
    return translate(rotate(translate(h, -1.38, -.5), 330, origin=(0, 0)), 3.66, 6.73)


def click_shapes():
    c = click_frame(SOLID(G("17")))
    return c, translate(rotate(G("18"), 48, origin=(0, 0)), 1.29, 5.92).difference(c.buffer(.01))


def winding():
    x, y = C["ratchet"]
    add("20", (plate(at(G("20"), x, y, 1.5), 3.07, 3.35, .03, .03), "ratchet"), spin=[x, y])
    x, y = C["crown"]
    add("19", (plate(at(G("19"), x, y, PH["19"]), 2.82, 3.38, .05, .05), "steelb"), spin=[x, y])
    add("15", (plate(place_stop(), 1.86, 2.08, .02, .02) - M.cylinder(3, .91, .91, 48).rotate((-90, 0, 0)).translate((0, 7.4, ZSTEM)), "steelb"))
    # click: its post pivots in the bridge at (3.66, 6.73); the upright pin drops between the crown wheel's teeth
    f = click_frame
    cg, sg = click_shapes()
    cw = at(SOLID(G("19")), x, y, PH["19"])
    spot = min(((f(Point(a, b).buffer(.16)).intersection(cw).area, abs(np.hypot(*np.array(f(Point(a, b)).coords[0]) - (x, y)) - 2.80), a, b) for a in np.linspace(-.80, -.42, 9) for b in np.linspace(.4, 1.3, 25)))
    body = plate(cg, 2.50, 2.77, .025, .025) + cyl(3.66, 6.73, .235, 2.15, 2.55) + prism(f(Point(spot[2], spot[3]).buffer(.15)), 2.7, 3.27)
    add("17", (body, "steelb"))
    add("18", (prism(sg, 2.52, 2.74), "blued"))


def keyless():
    # stem lies along +y; tip of its pilot at y = 5.75
    p = [(a, b) for a, b in D["side"]["4"]]
    yt = 5.75
    half = [(8.62, .124), (8.42, .197), (7.141, .197), (7.141, .345), (7.111, .375), (6.861, .375), (6.819, .446), (4.651, .446), (4.595, .39), (4.495, .39), (4.463, .446), (4.332, .446), (4.188, .547), (4.043, .547), (4.023, .527), (4.023, .36), (3.423, .36), (3.423, .53), (3.393, .547), (1.574, .547),
            (1.574, .62), (1.544, .647), (1.374, .647), (1.217, .43), (1.017, .43), (.974, .45), (-5.3, .45)]
    stem = lathe([(r, yt + 8.62 - x) for x, r in half], seg=56)
    sqr = prism(circle(0, 0, .9).difference(Polygon([(-.345, -.345), (.345, -.345), (.345, .345), (-.345, .345)])), yt + 1.82, yt + 3.95)
    stem = stem - sqr
    th = helix_cut(yt + 8.0, yt + 13.9, .45, .18)
    stem = stem - th
    crown = [(-5.2, 2.36), (-7.55, 2.36), (-7.6, 1.95), (-8.62, 1.95)]
    cg = gear(52, 2.36, 2.22)
    cr = plate(cg, yt + 8.62 + 5.25, yt + 8.62 + 7.5, .06, .06) + cyl(0, 0, 1.95, yt + 16.0, yt + 17.24, .08) - cyl(0, 0, .44, yt + 13, yt + 15.6)
    tilt = lambda s: s.rotate((-90, 0, 0)).translate((0, 0, ZSTEM))
    add("4", (tilt(stem), "steel"), (tilt(cr), "crown"), spin=[0, 0], spinY=True)
    # winding pinion: disc in the plate's cross slot, ratchet teeth facing the sliding pinion
    z0 = 9.76
    w = plate(gear(10, 1.375, 1.02), z0, z0 + .37, .05, .05) + cyl(0, 0, .82, z0 - .05, z0 + .1)
    w = w + saw(.50, .82, 10, 0, .13, rev=True).mirror((0, 0, 1)).translate((0, 0, z0 - .05)) - cyl(0, 0, .46, 5, 15) - cyl(0, 0, .565, 10.04, 15)
    cw = prism(at(SOLID(G("19")), *C["crown"], PH["19"]), 2.82, 3.38)
    w = min((w.rotate((0, 0, 3.6 * k)) for k in range(10)), key=lambda q: (tilt(q) ^ cw).volume())
    add("3", (tilt(w), "steelb"), spin=[0, 0], spinY=True)
    # sliding pinion: measured 1.34 long, groove .53 to .98 from the crown-tooth end
    z0 = 8.35
    c = lathe([(.8, .27), (.885, .30), (.885, .50), (.86, .53), (.54, .53), (.54, 1.03), (.86, 1.03), (.885, 1.05), (.885, 1.19), (.86, 1.21)], seg=56).translate((0, 0, z0))
    c = c + saw(.50, .86, 10, 0, .125).translate((0, 0, z0 + 1.21)) + saw(.50, .87, 12, 0, .27, False).mirror((0, 0, 1)).translate((0, 0, z0 + .28))
    sq = Polygon([(-.36, -.36), (.36, -.36), (.36, .36), (-.36, .36)])
    c = min((c.rotate((0, 0, 3.6 * k)) for k in range(10)), key=lambda q: (q ^ w).volume()) - prism(sq, 5, 12)
    add("2", (tilt(c), "steelb"), spin=[0, 0], spinY=True)
    lever = lambda n, a, b, c=.025: plate(G(n), a, b, c, c)
    stemcut = M.cylinder(6, .37, .37, 40).rotate((-90, 0, 0)).translate((0, 6, ZSTEM))
    add("5", (lever("5", 1.27, 1.52, .02) - stemcut + lathe([(.24, .15), (.29, .20), (.30, .23), (.30, 1.2)], *C["setting"], 32), "steelb"))
    # setting lever: its pivot runs through the plate, which is where the stem release is pressed
    add("6", (lever("6", .88, 1.20) + lathe([(.342, 1.18), (.342, 1.95), (.27, 2.07)], -1.39, 11.07, 40) + cyl(-2.85, 9.60, .16, .41, .9) + cyl(-.05, 10.64, .10, 1.18, 1.40, .02), "steelb"))
    # yoke: flat arm above the setting lever, folded tab down into the sliding pinion's groove
    y7 = SOLID(G("7"))
    add("7", (lever("7", .60, .86, .02) + prism(y7.intersection(rect(-.42, 8.93, .42, 9.33)), .7, 1.22), "steelb"))
    add("8", (lever("8", .39, .55, .02) - cyl(-2.85, 9.60, .20, 0, 1) - cyl(5.74, 9.29, .33, 0, 1) - seat(5.18, 7.34, .37, up=-1, r=.72, d=.29), "steelb"))


# =================================================================== dial side
def dial_side():
    x, y = C["setting"]
    g = at(G("32"), x, y)
    add("32", (plate(g, .42, 1.26, .06, .02).mirror((0, 0, 1)).translate((0, 0, 1.68)) - cyl(x, y, .32, 0, 3), "steelb"), spin=[x, y])
    clip = translate(G("42"), x, y - .02)
    add("42", (plate(clip, .16, .41, .03, .03), "steelb"))
    z = .90  # z = .90 - h
    f = lambda s: s.mirror((0, 0, 1)).translate((0, 0, z))
    w = prism(at(G("33"), 0, 0, PH["33"]).buffer(0), .15, .27) - cyl(0, 0, .5, 0, 1)
    pipe = lathe([(.483, 0), (.545, .08), (.536, .15), (.475, .54), (.495, .625), (.495, .82), (.48, .86), (.48, 1.28), (.495, 1.32), (.495, 1.57), (.484, 1.6), (.45, 1.6), (.45, 1.90), (.433, 1.95)], seg=56) + plate(LEAF["33"], .27, .53, .03)
    pipe = pipe - cyl(0, 0, .355, -1, 3)
    add("33", (f(w), "gilt"), (f(pipe), "steel"), spin=[0, 0])
    x, y = C["minute"]
    f34 = lambda s: s.mirror((0, 0, 1)).translate((x, y, .61))
    add("34", (f34(plate(at(G("34").buffer(0).union(circle(0, 0, .6)), 0, 0, PH["34"]), 0, .18, .02, .02) + plate(LEAF["34"], .18, .49, .02) - cyl(0, 0, .225, -1, 1)), "steelb"), spin=[x, y])
    f37 = lambda s: s.mirror((0, 0, 1)).translate((0, 0, .34))
    hw = plate(at(SOLID(G("37")), 0, 0, PH["37"]), 0, .22, .02, .02) - tube([(.9, .15), (2.0, .15), (2.06, .3), (.9, .3)])
    hp = lathe([(.9, 0), (.9, .2), (.735, .22), (.735, .41), (.75, .437), (.75, .95), (.699, 1.01)], seg=64)
    spring = tube([(.78, .23), (1.1, .27), (1.45, .40), (1.69, .55), (1.70, .54), (1.46, .38), (1.1, .245), (.78, .205)], seg=64)
    bore = cyl(0, 0, .505, -1, 3)
    add("37", (f37(hw + hp - bore), "brass"), (f37(spring), "brass"), spin=[0, 0])
    x, y = C["date"]
    f38 = lambda s: s.mirror((0, 0, 1)).translate((x, y, 1.0))
    w = plate(at(SOLID(G("38")), 0, 0, PH["38"]), .37, .52, .015, .015) - cyl(0, 0, .3, 0, 1)
    hub = lathe([(.09, 0), (.14, .05), (.14, .33), (.42, .33), (.44, .35), (.44, .52), (.73, .52), (.73, .65), (1.8, .65), (1.8, .72), (.88, .72), (.88, .84), (.7, .88)], seg=64)
    fing = Polygon([(1.62, .25), (1.86, .28), (2.02, -.12), (2.08, -.62), (1.92, -1.08), (1.60, -.92), (1.72, -.5), (1.74, -.1)])
    add("38", (f38(w), "gilt"), (f38(hub + plate(fing, .54, .80, .02, .02)), "steel"), spin=[x, y])
    x, y = C["corr"]
    star = max((Polygon(l).buffer(0) for l in D["detail"]["35"] if len(l) > 12 and Polygon(l).buffer(0).area > 1.0 and Polygon(l).buffer(0).area < 4), key=lambda p: p.area)
    f35 = lambda s: s.mirror((0, 0, 1)).translate((x, y, .80))
    add("35", (f35(plate(SOLID(G("35")), .22, .32, .015, .015) + plate(star, .32, .58, .02) + lathe([(.223, 0), (.243, .02), (.243, .16), (.44, .16), (.44, .23)])), "steelb"), spin=[x, y])
    ring = G("36")
    add("36", (plate(ring, .16, .36, .02, .02), "date"), spin=[0, 0])
    add("43", (prism(G("43"), 0.0, .2) + prism(circle(0, 0, 12.80, 256).difference(circle(0, 0, 12.60, 256)).difference(unary_union([Point(12.8, 0).buffer(.55), Point(-12.8, 0).buffer(.55)])), .02, .80), "brassn"))
    b39 = plate(SOLID(G("39")), .02, .145, .015, .015)
    win = [Polygon(i) for p in polys(G("39")) for i in p.interiors if Polygon(i).area < .9]
    cut = [prism(w_, -1, 1) for w_ in win] + [cyl(*C["minute"], .85, -1, 1), seat(2.31, 6.62, .06, up=-1, shank=.55, r=.72, d=.2)]
    add("39", (b39 - union(cut), "bridge2"))
    g40 = G("40")
    sq40 = lambda q: [(a * k, b * k) for a, b in q.coords[:-1] for r in [math.hypot(a, b)] for k in [1 if r < 8.2 else (8.2 + (r - 8.2) * .22) / r]]
    g40 = unary_union([Polygon(sq40(p.exterior), [sq40(i) for i in p.interiors]).buffer(0) for p in polys(g40)])  # spring loaded against the date teeth
    add("40", (plate(g40, .30, .47, .015, .015), "steelb"))
    x, y = C["datemid"]
    g41 = SOLID(G("41")).difference(circle(x, y, 1.32)).union(circle(x, y, .62)).union(LineString([(x, y), (-.4, -5.4)]).buffer(.42))
    pl = plate(g41, .04, .15, .015, .015) - seat(-.79, -6.32, .03, r=.72, d=.29, up=-1) - cyl(.52, -7.28, .35, -1, 1) - cyl(x, y, .2, -1, 1)
    add("41", (pl, "bridge2"))
    mid = plate(at(LEAF["41w"], x, y, PH["41"]), .17, .35, .02, .02) + plate(at(LEAF["41p"], x, y), .35, .66, .02, .02) - cyl(x, y, .185, -1, 1)
    add("41-wheel", (mid, "gilt"), spin=[x, y], host="41")


# =================================================================== shock settings and regulator
def shock(pid, prof, sign, zref, spring, host=None):
    x, y = C["balance"]
    ring = tube(prof + [(.60, 0), (.60, .30), (.80, .34), (.80, max(z for _, z in prof))][::-1], seg=72)
    T = max(z for _, z in prof)
    f = lambda s: (s.mirror((0, 0, 1)) if sign < 0 else s).translate((x, y, zref))
    setting = tube([(.10, .10), (.56, .10), (.66, .30), (.66, .36), (.10, .36)], seg=48)
    hole = tube([(.055, .12), (.30, .12), (.30, .26), (.055, .26)], seg=40)
    cap = lathe([(.50, .37), (.53, .39), (.53, .48), (.40, .55), (0, .56)], seg=48)
    sp = plate(G(spring), .555, .60, .01, .01)
    lyre = circle(0, 0, .80, 64).difference(circle(0, 0, .62, 64)).difference(rect(-.12, -1, .12, -.3))
    lyre = lyre.union(rect(-.2, .5, .2, .98)).union(Polygon([(-.62, .1), (-.35, .45), (-.16, .1), (-.16, -.1), (-.35, -.45), (-.62, -.1)]).union(Polygon([(.62, .1), (.35, .45), (.16, .1), (.16, -.1), (.35, -.45), (.62, -.1)])).difference(circle(0, 0, .30, 40)))
    slot = prism(rect(-.215, -2, .215, 2), T - .16, T + 1)
    add(pid, (f(ring), "steel", "eta-2824-2"), (f(ring - slot), "steel", "sw200-1"), (f(setting), "gold"), (f(union([hole, cap])), "ruby"), (f(sp), "gold", "eta-2824-2"), (f(plate(lyre, .555, .60, .01, .01)), "gold", "sw200-1"), host=host, axis=[x, y])


def shocks():
    shock("1-2", [(.68, 0), (.929, .15), (.949, .186), (.949, .406), (1.119, .406), (1.149, .436), (1.149, .726), (1.099, .776)], -1, .86, "shock-spring", None)
    shock("24-5", [(.68, 0), (.917, 0), (.949, .136), (.949, .406), (1.589, .406), (1.609, .426), (1.729, .426), (1.749, .445), (1.749, .712), (1.70, .756)], 1, 2.97, "shock-spring-top")
    x, y = C["balance"]
    g = G("24-2")
    ring = translate(rotate(translate(g, -.73, 0), STUD_ANGLE + 180, origin=(0, 0)), x, y)
    a = math.radians(STUD_ANGLE)
    add("24-2", (plate(ring, 3.0, 3.135, .02, .02) - cyl(x + 2.95 * math.cos(a), y + 2.95 * math.sin(a), .36, 2, 4), "steelb"))
    g = G("24-3")
    reg = translate(g, x - .13, y + .55)
    a = Point(x - 1.45, y - 2.48)
    block = cyl(a.x, a.y, .30, 2.44, 3.2, .03)
    add("24-3", (plate(reg, 3.18, 3.34, .02, .02), "steelb"), (block, "brass"))
    c = lathe([(.23, 0), (.23, .34), (.57, .34), (.62, .39), (.62, .71), (.57, .76)], seg=48) - M.cube((3, .2, .4), True).translate((0, 0, .76))
    add("24-4", (c.translate((6.47, 4.85, 3.02)), "polish"), axis=[6.47, 4.85])


# =================================================================== automatic winding
def automatic():
    x, y = C["drive"]
    z = Z["drive"]
    g = SOLID(G("26"))
    w = plate(at(g, x, y), z + .44, z + .62, .02, .02)
    pin = plate(at(LEAF["26"], x, y, PH["26p"]), z, z + .45, .02, .02) + cyl(x, y, .34, z + .6, z + .77, .03)
    b = cyl(x, y, .20, 2, 5)
    add("26", (w - cyl(x, y, .38, 2, 5), "gilt"), (pin + cyl(x, y, .4, z + .4, z + .64) - b, "pinion"), spin=[x, y])
    x, y = C["red"]
    z = Z["red"]
    pin = lathe([(.101, 0), (.116, .015), (.116, .26), (.181, .26), (.207, .286), (.207, 1.173), (.181, 1.199), (.116, 1.199), (.116, 1.424), (.091, 1.45)], x, y, 40).translate((0, 0, z)) + plate(at(LEAF["29"], x, y, PH["29p"]), z + .54, z + 1.03, .02, .02)
    add("29", (prism(at(SOLID(G("29")), x, y), z + .46, z + .56) - cyl(x, y, .2, 2, 5), "gilt"), (pin, "pinion"), spin=[x, y])
    for pid, n, lo, up in (("28", "rev", "28", "28-upper"), ("27", "aux", "27", "28-upper")):
        x, y = C[n]
        z = Z["rev"]
        low = plate(at(G(lo), x, y, PH["27l"] if pid == "27" else 0), z + .60, z + .82, .02, .02)
        upg = plate(at(G("28-upper"), x, y, PH["27u"] if pid == "27" else 0), z + .96, z + 1.139, .02, .02)
        core = lathe([(.092, 0), (.122, .029), (.113, .25), (.176, .25), (.233, .307), (.247, .6), (.247, 1.139), (.378, 1.139), (.358, 1.169), (.248, 1.169), (.228, 1.189), (.113, 1.189), (.122, 1.41), (.092, 1.439)], x, y, 40).translate((0, 0, z))
        disc = cyl(x, y, 1.72, z + .81, z + .95) - union([cyl(x + 1.2 * math.cos(k * math.pi / 3.5), y + 1.2 * math.sin(k * math.pi / 3.5), .2, 0, 9) for k in range(7)])
        if pid == "28":
            core = core + plate(at(LEAF["28"], x, y, PH["28p"]), z + .25, z + .60, .02, .02)
        add(pid, (low + upg, "rev"), (disc, "steelb"), (core, "pinion"), spin=[x, y])
    # ball bearing and oscillating weight
    z = Z["bearing"]
    gb = at(SOLID(G("31-2")), 0, 0, PH["31"])
    outer = plate(gb, z, z + .43, .03, .03) + cyl(0, 0, 2.44, z + .4, z + .95, .04) - cyl(0, 0, 1.72, z - 1, z + 3)
    race = tube([(1.70, .02), (1.75, .02), (1.75, .60), (1.70, .60), (1.70, .42), (1.62, .31), (1.70, .20)], seg=72).translate((0, 0, z + .10))
    inner = tube([(.58, .0), (1.12, .0), (1.15, .03), (1.15, .20), (1.24, .31), (1.15, .42), (1.15, .59), (1.12, .62), (.58, .62)], seg=72).translate((0, 0, z - .03))
    balls = union([M.sphere(.245, 32).translate((1.43 * math.cos(k * math.pi * 2 / 7), 1.43 * math.sin(k * math.pi * 2 / 7), z + .41)) for k in range(7)])
    cage = (tube([(1.18, .0), (1.68, .0), (1.68, .08), (1.18, .08)], seg=72).translate((0, 0, z + .52)) - union([cyl(1.43 * math.cos(k * math.pi * 2 / 7), 1.43 * math.sin(k * math.pi * 2 / 7), .235, 0, 9) for k in range(7)]))
    add("31-2", (outer, "steelb"), (inner, "polish"), (balls, "polish"), (cage, "gold"), spin=[0, 0])
    g = G("31")
    hole = max((Polygon(i) for p in polys(g) for i in p.interiors), key=lambda p: p.area)
    g = translate(SOLID(g), -hole.centroid.x, -hole.centroid.y)
    sect = tube([(2.45, 4.32), (7.5, 4.32), (7.5, 4.30), (8.62, 4.30), (8.62, 3.44), (10.45, 3.44), (10.45, 2.84), (12.60, 2.84), (12.65, 2.89), (12.65, 3.48), (12.60, 3.54), (9.88, 4.56), (7.60, 4.56), (7.52, 4.50), (2.45, 4.50)], seg=256)
    web = tube([(2.45, 4.32), (7.52, 4.32), (7.52, 4.50), (2.45, 4.50)], seg=256)
    gs = circle(0, 0, 4.0, 128).union(rect(-13, -13, 13, -.22).intersection(circle(0, 0, 13, 256)))
    gs = gs.buffer(-.6, quad_segs=16).buffer(.6, quad_segs=16).buffer(.45, quad_segs=16).buffer(-.45, quad_segs=16).difference(circle(0, 0, 2.43, 128))
    add("31-1", (sect ^ prism(g, 2.0, 5.0), "rotor", "eta-2824-2"), (sect ^ prism(gs, 2.0, 5.0), "rotor", "sw200-1"), spin=[0, 0])


def fasteners():
    for i, (x, y) in enumerate(TRAIN_SCREWS):
        fastener(f"901-13-{i+1}", "901", x, y, 2.635, turn=[25, 70][i])
    for i, (x, y) in enumerate(BARREL_SCREWS):
        fastener(f"901-16-{i+1}", "901", x, y, 2.635, turn=[80, 10, 130][i])
    for i, (x, y) in enumerate(PALLET_SCREWS):
        fastener(f"901-22-{i+1}", "901", x, y, 1.86, turn=[40, 100][i], only=["eta-2824-2", None][i])
    fastener("901-24", "901", *COCK_SCREW, 2.635, turn=60)
    fastener("902", "902", *C["crown"], 3.38 + .51, turn=15, left=True)
    fastener("903", "903", *C["ratchet"], 3.35 + .24, turn=55)
    fastener("904", "904", 2.09, -6.375, 2.36, up=-1, turn=35)
    fastener("905-1", "905", *ROTOR_SCREWS[0], 3.89, turn=20)
    fastener("905-2", "905", *ROTOR_SCREWS[1], 3.61, turn=85)
    fastener("906", "906", 0, 0, 4.60, turn=90)
    fastener("900-8", "900", 5.18, 7.34, .375, up=-1, turn=45)
    fastener("900-41", "900", -.79, -6.32, .025, up=-1, turn=0)
    fastener("907", "907", 2.31, 6.62, .055, up=-1, turn=0)


def bolts():
    g = G("1-1")
    for pid, i in (("1-1-a", 25), ("1-1-b", 24)):
        add(pid, (plate(SOLID(faces("1")[i]), 1.50, 1.80, .03, .03) - cyl(6.59, 10.2, .21, 1, 3) - cyl(-6.56, -10.25, .21, 1, 3), "steelb"))


def build():
    parts.clear()
    phases()
    main_plate(); bolts(); shocks()  # noqa: E702
    keyless(); going_train(); train_bridge()  # noqa: E702
    winding(); barrel_bridge(); pallets(); pallet_bridge(); balance(); balance_cock()  # noqa: E702
    dial_side(); rotor_frame(); lower_bridge(); automatic(); fasteners()  # noqa: E702
    return parts


def export(out, name):
    buf, man, o = bytearray(), [], 0
    tri = 0
    for p in parts:
        ms = []
        for s, m, only in p["meshes"]:
            P, N, F = mesh_arrays(s)
            c = (P.min(0) + P.max(0)) / 2
            sc = float(np.abs(P - c).max()) or 1.0
            q = np.round((P - c) / sc * 32767).astype("<i2")
            n = np.round(N * 127).astype("i1")
            idx = F.astype("<u4") if len(P) > 65535 else F.astype("<u2")
            while len(buf) % 4:
                buf.append(0)
            ms.append(dict(mat=m, o=len(buf), nv=len(P), ni=int(idx.size), w=idx.itemsize, c=[round(float(v), 5) for v in c], s=round(sc, 6)))
            buf += q.tobytes() + n.tobytes()
            while len(buf) % 4:
                buf.append(0)
            ms[-1]["i"] = len(buf)
            if only:
                ms[-1]["only"] = only
            buf += idx.tobytes()
            tri += len(F)
        bb = np.array([np.r_[s.bounding_box()] for s, *_ in p["meshes"]])
        man.append({k: v for k, v in p.items() if k != "meshes" and v is not None} | dict(meshes=ms, box=[[round(float(v), 3) for v in bb[:, :3].min(0)], [round(float(v), 3) for v in bb[:, 3:].max(0)]]))
    out.mkdir(parents=True, exist_ok=True)
    (out / "parts.bin").write_bytes(bytes(buf))
    (out / "parts.json").write_text(json.dumps(dict(movement=name, size=len(buf), triangles=tri, centers={k: list(v) for k, v in C.items()}, parts=man), separators=(",", ":")))
    print(f"{len(parts)} parts, {tri} triangles, {len(buf)/1e6:.1f} MB")


if __name__ == "__main__":
    build()
    export(ROOT / "movements/eta-2824-2", "eta-2824-2")
