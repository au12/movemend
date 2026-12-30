#!/usr/bin/env python3
"""Measure every ETA 2824-2 part from the maker's technical communication.

Reads the vector outlines in CT 2824-2 FDE 481688 15 (parts sheets, pages 6-7,
assembled dial-side view, page 8) and writes them in millimeters to
resources/eta-2824-2/measurements/outlines.json. The PDF itself is not in the
repo; run resources/fetch.py first.

    python3 tools/measure/eta2824.py [path/to/the.pdf]

Scale: the parts sheet on page 6 is stretched 2.6 % vertically (its circles are
ellipses), so it has one scale per axis. Both were set on the published 26.00
and 25.60 mm diameters; page 7 on the 23.30 mm date indicator.
"""
import json
import pathlib
import sys

import numpy as np
import pymupdf
from shapely.geometry import LineString, Polygon
from shapely.ops import polygonize, unary_union

ROOT = pathlib.Path(__file__).resolve().parents[2]
PDF = ROOT / "resources/eta-2824-2/documents/eta-ct-2824-2-fde-481688-15.pdf"
OUT = ROOT / "resources/eta-2824-2/measurements"
SCALE = {5: (3.6434, 3.7378), 6: (3.637, 3.637)}
AXIS = (115.93, 127.47)  # movement axis on page 6, found from the seconds pivot


def bez(p0, p1, p2, p3):
    P = [np.array([p.x, p.y]) for p in (p0, p1, p2, p3)]
    n = int(np.clip(sum(np.hypot(*(P[i + 1] - P[i])) for i in range(3)) / 0.28, 3, 40))
    t = np.linspace(0, 1, n + 1)[1:, None]
    return (1 - t) ** 3 * P[0] + 3 * (1 - t) ** 2 * t * P[1] + 3 * (1 - t) * t * t * P[2] + t**3 * P[3]


def subpaths(d):
    subs, cur = [], None
    for it in d["items"]:
        if it[0] == "re":
            r = it[1]
            subs.append([[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1], [r.x0, r.y0]])
            cur = None
            continue
        if it[0] == "qu":
            q = it[1]
            subs.append([[p.x, p.y] for p in (q.ul, q.ur, q.lr, q.ll, q.ul)])
            cur = None
            continue
        a = np.array([it[1].x, it[1].y])
        if cur is None or np.hypot(*(cur[-1] - a)) > 1e-3:
            cur = [a]
            subs.append(cur)
        cur.extend([np.array([it[2].x, it[2].y])] if it[0] == "l" else list(bez(*it[1:5])))
    return [np.array(s, float) for s in subs]


class Sheet:
    def __init__(self, pdf):
        doc = pymupdf.open(pdf)
        self.p = {n: doc[n].get_drawings() for n in (5, 6, 7)}

    def mm(self, s, pn, o):
        k = SCALE[pn]
        return np.c_[(s[:, 0] - o[0]) / k[0], -(s[:, 1] - o[1]) / k[1]]

    def box(self, i, pn):
        r = self.p[pn][i]["rect"]
        return (r.x0, r.y0, r.x1, r.y1)

    def rings(self, i, pn, o):
        return [self.mm(s, pn, o) for s in subpaths(self.p[pn][i]) if len(s) > 3]

    def lines(self, r, pn, o):
        out = []
        for d in self.p[pn]:
            q = d["rect"]
            if d["type"] == "f" or not (q.x0 >= r[0] and q.x1 <= r[2] and q.y0 >= r[1] and q.y1 <= r[3]):
                continue
            for s in subpaths(d):
                m = self.mm(s, pn, o)
                if len(m) > 1 and np.ptp(m[:, 0]) + np.ptp(m[:, 1]) > 0.01:
                    out.append(m)
        return out


def poly(rs):
    P = sorted((Polygon(r).buffer(0) for r in rs if len(r) > 3), key=lambda p: -p.area)
    return P[0].difference(unary_union(P[1:])).buffer(0) if len(P) > 1 else P[0]


def faces(ls, mina=0.004):
    def ext(l, e=0.03):
        c = np.asarray(l)
        if np.hypot(*(c[0] - c[-1])) < 1e-3:
            return LineString(c)
        def x(a, b):
            v = a - b
            n = np.hypot(*v)
            return a + v / n * e if n > 1e-9 else a
        return LineString(np.vstack([x(c[0], c[1]), c, x(c[-1], c[-2])]))
    f = [p for p in polygonize(unary_union([ext(l) for l in ls])) if p.area > mina]
    return sorted(f, key=lambda p: -p.area)


def dump(g):
    gs = [g] if g.geom_type == "Polygon" else [q for q in g.geoms if q.area > 1e-4]
    r = lambda c: [[round(float(x), 4), round(float(y), 4)] for x, y in list(c)[:-1]]
    return [[r(q.exterior.coords)] + [r(i.coords) for i in q.interiors if Polygon(i).area > 1e-4] for q in gs]


def rot(a):
    a = np.radians(a)
    return np.array([[np.cos(a), -np.sin(a)], [np.sin(a), np.cos(a)]])


# part: drawing index of its silhouette, page, frame it sits in
BRIDGES = {  # drawn in place; rotation, mirrored, translation found by matching screw and pin holes
    "13": (2362, (445, 252, 524, 306), 0, False, (0, 0), (-0.497, -5.729)),
    "16": (3543, (193, 381, 260, 452), 0, False, (0, 0), (-3.700, 3.728)),
    "22": (3986, (67, 542, 96, 572), 50.1, False, (-2.51, 0.52), (4.35, -1.36)),
    "24-1": (4295, (243, 529, 275, 585), 0, False, (0, 0), (6.126, 5.302)),
    "25": (4496, (471, 521, 524, 593), 0, False, (0, 0), (-0.09, -0.135)),
    "30": (6004, (226, 678, 267, 705), 0, True, (0, 0), (1.10, -5.785)),
}
LEVERS = {"5": (750, 5), "6": (771, 5), "7": (791, 5), "8": (799, 5), "39": (1707, 6), "40": (1721, 6), "41": (1768, 6)}
WHEELS = {"9": (829, 5), "10": (1084, 5), "11": (1664, 5), "12": (2025, 5), "14": (2492, 5), "19": (3686, 5), "20": (3762, 5),
          "26": (4586, 5), "27": (4868, 5), "27-lower": (4879, 5), "28": (5129, 5), "28-upper": (5131, 5), "29": (5817, 5),
          "31-2": (6325, 5), "32": (5, 6), "33": (155, 6), "34": (730, 6), "35": (845, 6), "37": (1078, 6), "38": (1487, 6),
          "41-wheel": (1998, 6), "10-pinion": (1092, 5), "11-pinion": (1673, 5), "12-pinion": (2036, 5), "23": (4017, 5), "36": (909, 6), "43": (2009, 6)}
LOOSE = {"1-1": (326, 5), "15": (3539, 5), "17": (3663, 5), "18": (3683, 5), "21": (3928, 5), "23-stud": (4027, 5), "24-2": (4391, 5),
         "24-3": (4406, 5), "31": (6032, 5), "42": (2002, 6), "shock-spring": (338, 5), "shock-spring-top": (4448, 5)}
SIDES = {"9": (985, 5), "10": (1138, 5), "11": (1685, 5), "12": (2052, 5), "14": (2518, 5), "21": (3948, 5), "23": (4064, 5), "26": (4631, 5),
         "27": (4948, 5), "29": (5845, 5), "31-2": (6450, 5), "4": (676, 5), "24-4": (4435, 5), "24-5": (4487, 5), "1-2": (377, 5),
         "33": (182, 6), "37": (1089, 6), "38": (1508, 6)}


def main():
    pdf = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else PDF
    s = Sheet(pdf)
    out = {"units": "mm", "frame": "origin on the movement axis, +y toward the stem, seen from the train side", "faces": {}, "outline": {}, "side": {}}
    # plate, train side
    rs = s.rings(5, 5, AXIS)
    sil = poly(rs)
    ls = s.lines((67.5, 76.5, 168.5, 177), 5, AXIS) + rs
    out["outline"]["1"] = dump(sil)
    out["faces"]["1"] = [dump(f)[0] for f in faces(ls) if sil.contains(f.representative_point())]
    # plate, dial side: page 8, seen from the dial and therefore mirrored
    c, k, dl = (199.93, 423.54), 4.857, []
    for d in s.p[7]:
        if d.get("fill") and abs(d["fill"][0] - 0.75) >= 0.03:
            continue
        for q in subpaths(d):
            m = np.c_[-(q[:, 0] - c[0]) / k, -(q[:, 1] - c[1]) / k]
            if len(m) > 1 and np.hypot(*m.T).max() < 13.1:
                dl.append(m)
    out["faces"]["1-dial"] = [dump(f)[0] for f in faces(dl, 0.02)]
    for n, (i, r, a, flip, m, t) in BRIDGES.items():
        o = ((r[0] + r[2]) / 2, (r[1] + r[3]) / 2)
        f = lambda q: ((q - m) * [-1 if flip else 1, 1]) @ rot(a).T + t
        rs = [f(q) for q in s.rings(i, 5, o)]
        sil = poly(rs)
        out["outline"][n] = dump(sil)
        out["faces"][n] = [dump(g)[0] for g in faces([f(q) for q in s.lines(r, 5, o)] + rs) if sil.buffer(0.001).contains(g.representative_point())]
    fit = json.loads((pathlib.Path(__file__).parent / "levers.json").read_text())
    for n, (i, pn) in LEVERS.items():
        a, flip, t, m = fit[n]
        dy = -0.11 if n in "5678" else 0
        out["outline"][n] = dump(poly([((q - m) * [-1 if flip else 1, 1]) @ rot(a).T + [t[0], t[1] + dy] for q in s.rings(i, pn, (0, 0))]))
    for n, (i, pn) in {**WHEELS, **LOOSE}.items():
        b = s.box(i, pn)
        o = ((b[0] + b[2]) / 2, (b[1] + b[3]) / 2)
        g = poly(s.rings(i, pn, o))
        big = max([g] if g.geom_type == "Polygon" else g.geoms, key=lambda q: q.area)
        c = np.array(Polygon(big.exterior).convex_hull.centroid.coords[0]) if n in WHEELS else np.zeros(2)
        out["outline"][n] = [[[[round(x - c[0], 4), round(y - c[1], 4)] for x, y in r] for r in p] for p in dump(g)]
    for n, (i, pn) in SIDES.items():
        q = max(s.rings(i, pn, (0, 0)), key=lambda r: Polygon(r).buffer(0).area)
        p = Polygon(q).buffer(0)
        p = p if p.geom_type == "Polygon" else max(p.geoms, key=lambda g: g.area)
        q = np.asarray(p.simplify(0.006).exterior.coords)
        x = (q[:, 0].min() + q[:, 0].max()) / 2
        out["side"][n] = [[round(float(a - x), 3), round(float(b - q[:, 1].min()), 3)] for a, b in q[:-1]]
    b = s.box(*LOOSE["21"])  # pallet stones share the lever's frame
    o = ((b[0] + b[2]) / 2, (b[1] + b[3]) / 2)
    for n, i in (("21-stone-a", 3932), ("21-stone-b", 3930)):
        out["outline"][n] = dump(poly(s.rings(i, 5, o)))
    # loose line work the outlines don't carry
    def grab(n, i, pn):
        b = s.box(i, pn)
        o = ((b[0] + b[2]) / 2, (b[1] + b[3]) / 2)
        return [[[round(float(x), 4), round(float(y), 4)] for x, y in l] for l in s.lines((b[0] - 0.3, b[1] - 0.3, b[2] + 0.3, b[3] + 0.3), pn, o)]
    out["detail"] = {n: grab(n, *WHEELS.get(n, LOOSE.get(n))) for n in ("9", "21", "23", "24-2", "24-3", "26", "33", "34", "35", "38", "31")}
    OUT.mkdir(parents=True, exist_ok=True)
    f = OUT / "outlines.json"
    f.write_text(json.dumps(out, separators=(",", ":")))
    print(f, round(f.stat().st_size / 1e6, 2), "MB", {k: len(v) for k, v in out["faces"].items()})


if __name__ == "__main__":
    main()
