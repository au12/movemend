# Movemend: rules for this repo

**Goal:** the most detailed and accurate 3D repair guide for a watch movement, one that can be corrected and extended by editing one file.

**Out of scope:** a shop, accounts, a backend, brand logos, and part files for manufacturing.

## Settled

- **Facts have sources.** Every step and fault names at least one id from `resources/<id>/sources.yaml`. Use `practice` when no maker backs it. Say plainly what is measured, published, or worked out (`docs/accuracy.md`).
- **Never commit the makers' PDFs** or images cut from them. Their terms forbid it and the repo is public. `resources/fetch.py` gets them. A test checks.
- **No code or geometry from yepher/eta-2824-2-watch.** It is all rights reserved. It was read only for its open questions.
- **Engravings are plain text** ("2824-2", "25 JEWELS"). No maker's logo.
- **The guide is data.** Text, steps, oil, and torque live in `guide.yaml`, never in `main.js`. Exception: the accuracy note at the end of Reference.
- **`facts.md` is generated.** Run `npm run facts` after changing the guide.
- **`parts.json` and `parts.bin` are built and committed.** CI has no Python step. Rebuild with `tools/build/eta2824.py` and run `check.py` first; anything over 0.01 mm³ is a mistake.
- **Seconds wheel: 108 teeth,** not the 90 in ETA's drawing.
- **Port 2824.** No data folder, no PUID or PGID, because nothing is stored.
- **No debug switch.** The app has no server side. The last 200 actions stay in memory and go into the report; notes never do.
- **Don't add an IPv6 `listen` line** to `docker/nginx.conf`: nginx won't start where IPv6 is off.

## Frames

Movement frame: millimeters, origin on the center axis at the dial seat, z toward the rotor, +y toward the stem, seen from the back. Bench frame: z up, x right, y away.

## Before a push

`npm test && npm run build && npm run test:ui`. After a visible change, `npm run shots`, and look at the pictures. Software rendering is slow; 14 to 24 frames are enough for a shot.

## Release

One commit on `main` with the version in `package.json` and its `CHANGELOG.md` section. Never cancel a run on `main`.

## Open, for Adam

- Whether to ask ETA and Sellita for permission to include their documents
- Which movement is next
