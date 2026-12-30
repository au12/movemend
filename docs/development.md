# Development

Node 22 or newer. Python 3.11 or newer only to remeasure or rebuild the parts.

```
npm ci
npm run dev        # http://localhost:5173
npm test           # guide, gear math, docs, spelling
npm run build && npm run test:ui    # the real app in Chrome, desktop and phone size
npm run shots      # retake docs/screenshots
```

| Folder | What's in it |
|---|---|
| `web/` | The viewer: `main.js` (steps, modes, panel), `world.js` (where every part is at any moment), `run.js` (motion), `stage.js` (renderer), `materials.js` (metal and finishes), `marks.js` (engravings, tools, hairspring) |
| `movements/<id>/` | `guide.yaml` and the built parts |
| `resources/<id>/` | Sources, measurements, fact sheet |
| `tools/` | Measuring, modeling, compiling, icon, screenshots |

## Rebuild the parts

```
pip install pymupdf shapely numpy manifold3d
python3 resources/fetch.py
python3 tools/measure/eta2824.py   # drawings to measurements/outlines.json
python3 tools/build/check.py       # what collides
python3 tools/build/eta2824.py     # solids to parts.json and parts.bin
```

`tools/icon/icon.py` draws the icon from the measured escape wheel (needs Playwright).

## How the picture is made

A moving view is drawn once per frame. When it stops, up to 40 frames are averaged with the camera and light shifted slightly each time, so edges, shadows, and focus clean up within about a second. Finishes are calculated, not photographed: perlage, stripes, sunray brushing, and turning marks follow each part's shape.

## Release

Bump `version` in `package.json` and add a `## vX.Y.Z — YYYY-MM-DD` section to `CHANGELOG.md` in the same commit to `main`. CI tests, publishes the image, and makes the tag and release.
