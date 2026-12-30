#!/usr/bin/env python3
"""Report every pair of parts that occupies the same space, and by how much."""
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import eta2824 as b
from solids import union, EMPTY
import numpy as np

def collisions(parts, limit=0.0, caliber="eta-2824-2"):
    S = {}
    for p in parts:
        S[p["id"]] = union([s for s, _, only in p["meshes"] if only in (None, caliber)])
    B = {k: np.array(s.bounding_box()) for k, s in S.items()}
    ids = list(S); out = []
    for i, a in enumerate(ids):
        for c in ids[i+1:]:
            if (B[a][:3] >= B[c][3:]).any() or (B[c][:3] >= B[a][3:]).any(): continue
            x = S[a] ^ S[c]; v = x.volume()
            if v > limit:
                q = np.array(x.bounding_box()); out.append((v, a, c, q.round(2).tolist()))
    return sorted(out, reverse=True)

if __name__ == "__main__":
    parts = b.build()
    t = sorted(((sum(s.num_tri() for s, *_ in p["meshes"]), p["id"]) for p in parts), reverse=True)
    if "-t" in sys.argv: print(t[:24])
    for cal in ("eta-2824-2", "sw200-1"):
        print(cal)
        for v, a, c, q in collisions(parts, 2e-3, cal): print(f"{v:.4f} mm3  {a} x {c}  {q}")
