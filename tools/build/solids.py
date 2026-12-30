"""Small solid-modeling kit for watch parts, on top of manifold3d and shapely.

Units are millimeters. Movement frame: origin on the movement axis at the dial
seat, +z toward the rotor, +y toward the winding stem, seen from the train side.
"""
import math
import numpy as np
import manifold3d as m3
from shapely.geometry import MultiPolygon, Point, Polygon, box
from shapely.ops import unary_union

M = m3.Manifold
EMPTY = M()


def polys(g):
    if g.is_empty:
        return []
    if g.geom_type == "Polygon":
        return [g]
    return [p for p in g.geoms if p.geom_type == "Polygon" and p.area > 1e-6]


def ring(r, ccw):
    p = np.asarray(r.coords)[:-1, :2]
    return p if r.is_ccw == ccw else p[::-1]


def clean(g, tol=0.004):
    g = g.buffer(0).simplify(tol)
    return g.buffer(0)


def cross(g):
    out = []
    for p in polys(g):
        out.append(ring(p.exterior, True))
        out += [ring(i, False) for i in p.interiors]
    return m3.CrossSection([np.asarray(r, np.float64) for r in out])


def prism(g, z0, z1):
    g = g if hasattr(g, "geom_type") else Polygon(g)
    if g.is_empty or z1 - z0 < 1e-6:
        return EMPTY
    return solid(cross(g).extrude(z1 - z0).translate((0, 0, z0)))


def _inset_ring(p, d, sign):
    """Move every vertex of a ring inward by d along its miter."""
    n = len(p)
    a, b = np.roll(p, 1, 0), np.roll(p, -1, 0)
    e0, e1 = p - a, b - p
    l0, l1 = np.hypot(*e0.T), np.hypot(*e1.T)
    e0, e1 = e0 / l0[:, None], e1 / l1[:, None]
    n0, n1 = np.c_[-e0[:, 1], e0[:, 0]], np.c_[-e1[:, 1], e1[:, 0]]
    m = n0 + n1
    k = np.clip(1 + (n0 * n1).sum(1), 0.35, None)
    return p + sign * m / k[:, None] * d


def frustum(g, z0, z1, d):
    """Loft from g at z0 to g inset by d at z1. Falls back to small terraces."""
    out = EMPTY
    for p in polys(g):
        rings = [np.asarray(p.exterior.coords)[:-1]] + [np.asarray(i.coords)[:-1] for i in p.interiors]
        rings[0] = rings[0] if Polygon(rings[0]).exterior.is_ccw else rings[0][::-1]
        for i in range(1, len(rings)):
            rings[i] = rings[i][::-1] if Polygon(rings[i]).exterior.is_ccw else rings[i]
        ins = [_inset_ring(r, d, 1) for r in rings]
        try:
            q = Polygon(ins[0], ins[1:])
            ok = q.is_valid and abs(q.area - p.buffer(-d).area) < 0.06 * max(p.area - p.buffer(-d).area, 1e-3) + 2e-3
        except Exception:
            ok = False
        if ok:
            tri = m3.triangulate([np.asarray(r, np.float64) for r in rings])
            tri = np.asarray(tri)
            low = np.vstack(rings)
            top = np.vstack(ins)
            n = len(low)
            V = np.vstack([np.c_[low, np.full(n, z0)], np.c_[top, np.full(n, z1)]])
            F = [tri[:, ::-1], tri + n]
            o = 0
            for r in rings:
                k = len(r)
                i = np.arange(k) + o
                j = np.roll(np.arange(k), -1) + o
                F += [np.c_[i, j, j + n], np.c_[i, j + n, i + n]]
                o += k
            s = M(m3.Mesh64(np.asarray(V, np.float64), np.asarray(np.vstack(F), np.uint64)))
            if s.status() == m3.Error.NoError and s.volume() > 0:
                out += s
                continue
        for i in range(3):
            out += prism(p.buffer(-d * (i + 0.5) / 3, quad_segs=2).simplify(0.004), z0 + (z1 - z0) * i / 3, z0 + (z1 - z0) * (i + 1) / 3)
    return out


def plate(g, z0, z1, top=0.03, bot=0.0):
    """Extrusion with beveled top and bottom edges."""
    g = clean(g)
    a, b = z0 + bot, z1 - top
    s = prism(g, a, b)
    if top > 0:
        s = solid(s + frustum(g, b, z1, top))
    if bot > 0:
        s = solid(s + frustum(g, -a, -z0, bot).mirror((0, 0, 1)))
    return s


def lathe(profile, x=0, y=0, seg=64):
    """Revolve [(r, z), ...]; closed to the axis at both ends."""
    p = [(max(r, 0), z) for r, z in profile]
    if p[0][0] > 0:
        p = [(0, p[0][1])] + p
    if p[-1][0] > 0:
        p = p + [(0, p[-1][1])]
    g = Polygon(p).buffer(0)
    return cross(g).revolve(seg).translate((x, y, 0))


def tube(profile, x=0, y=0, seg=64):
    g = Polygon(profile).buffer(0)
    return cross(g).revolve(seg).translate((x, y, 0))


def cyl(x, y, r, z0, z1, c=0.0, seg=48):
    if c:
        return lathe([(r, z0), (r, z1 - c), (r - c, z1)], x, y, seg)
    return M.cylinder(z1 - z0, r, r, int(seg)).translate((x, y, z0))


def solid(s):
    """Evaluate now; long lazy trees are slow and have crashed the library."""
    s.num_tri()
    return s


def union(items):
    items = [i for i in items if i is not None and not i.is_empty()]
    return solid(M.batch_boolean(items, m3.OpType.Add)) if items else EMPTY


def terrace(levels, z0, bevel=0.03):
    """Solid with a stepped top. levels = [(region, z), ...]; z0 = underside."""
    zs = sorted({round(z, 3) for _, z in levels})
    out, lo = [], z0
    for z in zs:
        reg = unary_union([r.buffer(0.002) for r, q in levels if q >= z - 1e-6]).buffer(-0.002)
        reg = clean(reg.buffer(0.012, join_style=2).buffer(-0.012, join_style=2), 0.003)
        c = min(bevel, (z - lo) * 0.45)
        # only the part of the level that is exposed gets a bevel; the overlap hides the rest
        out.append(prism(reg, z0, z - c))
        out.append(frustum(reg, z - c, z, c))
        lo = z
    return union(out)


def screw(kind, x, y, z_head, d, up=1, turn=0.0, thread=True, left=False):
    """d: dict(head=[(r,z)...] profile from tip to top, slot w/h, major, minor, z range of the thread)."""
    body = lathe(d["profile"], seg=48)
    if thread and d.get("thread"):
        z0, z1, rmaj, pitch = d["thread"]
        body = body - helix_cut(z0, z1, rmaj, pitch, left)
    H = max(z for _, z in d["profile"])
    w, h = d["slot"]
    s = M.cube((10, w, h + 0.05), True).translate((0, 0, H - h / 2 + 0.025))
    body = (body - s).rotate((0, 0, turn)).translate((0, 0, -H))
    if up < 0:
        body = body.rotate((180, 0, 0))
    return body.translate((x, y, z_head))


def helix_cut(z0, z1, r, pitch, left=False, seg=20, depth=None):
    depth = depth or pitch * 0.55
    n = max(2, int((z1 - z0) / pitch * seg))
    t = np.arange(n + 1)
    a = t / seg * 2 * math.pi * (-1 if left else 1)
    z = z0 + t * pitch / seg
    prof = [(r + 0.05, -pitch * 0.42), (r - depth, 0), (r + 0.05, pitch * 0.42)]
    V = np.vstack([np.c_[np.cos(a) * pr, np.sin(a) * pr, z + pz] for pr, pz in prof])
    k = n + 1
    F = []
    i = np.arange(n)
    for u, v in ((0, 1), (1, 2), (2, 0)):
        F += [np.c_[u * k + i, u * k + i + 1, v * k + i + 1], np.c_[u * k + i, v * k + i + 1, v * k + i]]
    F += [np.array([[0, k, 2 * k]]), np.array([[n, 2 * k + n, k + n]])]
    F = np.vstack(F)
    s = M(m3.Mesh64(np.asarray(V, np.float64), np.asarray(F, np.uint64)))
    if s.volume() < 0 or s.status() != m3.Error.NoError:
        s = M(m3.Mesh64(np.asarray(V, np.float64), np.asarray(F[:, ::-1], np.uint64)))
    return s if s.status() == m3.Error.NoError else EMPTY


def mesh_arrays(s, crease=32.0):
    """Triangles with smooth normals split at creases. Returns pos, nrm, idx."""
    m = s.to_mesh()
    P = np.asarray(m.vert_properties, np.float64)[:, :3]
    F = np.asarray(m.tri_verts, np.int64)
    # weld by position, manifold keeps coincident verts only when needed
    a, b, c = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]
    N = np.cross(b - a, c - a)
    A = np.linalg.norm(N, axis=1)
    keep = A > 1e-10
    F, N, A, a, b, c = F[keep], N[keep], A[keep], a[keep], b[keep], c[keep]
    U = N / A[:, None]

    def ang(p, q, r):
        u, v = q - p, r - p
        w = (u * v).sum(1) / (np.linalg.norm(u, axis=1) * np.linalg.norm(v, axis=1) + 1e-15)
        return np.arccos(np.clip(w, -1, 1))

    W = np.stack([ang(a, b, c), ang(b, c, a), ang(c, a, b)], 1)
    cos = math.cos(math.radians(crease))
    corner_v = F.reshape(-1)
    corner_f = np.repeat(np.arange(len(F)), 3)
    corner_w = W.reshape(-1)
    order = np.argsort(corner_v, kind="stable")
    starts = np.flatnonzero(np.r_[True, np.diff(corner_v[order]) > 0, True])
    nrm = np.zeros((len(corner_v), 3))
    for s0, s1 in zip(starts[:-1], starts[1:]):
        o = order[s0:s1]
        u = U[corner_f[o]]
        w = corner_w[o]
        near = (u @ u.T) > cos
        n = (near * w[None]) @ u
        nrm[o] = n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)
    key = np.c_[corner_v, np.round(nrm * 60).astype(np.int64)]
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    return P[corner_v[first]], nrm[first], inv.reshape(-1, 3)


def circle(x, y, r, n=64):
    return Point(x, y).buffer(r, quad_segs=n // 4)


def rect(x0, y0, x1, y1):
    return box(x0, y0, x1, y1)
