# Edit the guide or add a movement

## Edit the guide

All text, steps, oil points, torque, and faults are in `movements/eta-2824-2/guide.yaml`. Change it and run:

```
npm run compile
npm run facts
```

`compile` refuses a guide that doesn't add up: a step that removes a part twice, a part nobody removes, an unknown source, a missing text. `facts` rewrites the fact sheet in `resources`.

A step looks like this:

```yaml
  - id: balance
    name: Lift off the balance
    refit: Fit the balance
    side: back              # which side is up: back or dial
    needs: [rotor]          # steps that must come first
    tool: 1.00 mm screwdriver, tweezers
    ops: [[screw, "901-6"], [lift, cock]]
    cam: [20, 48, 40]       # direction, height, distance, and optionally where to look (x, y)
    text: "What to do on the way out."
    warn: "What goes wrong."
    back: "What to do on the way in."
    oil:
      - {type: fine, at: [6.6, 0.36, 3.6], where: "Upper cap jewel"}
    src: [eta-ct-15:14, sellita-07:14]   # source id, then page
```

Quote any text with a comma or colon in it. `{eta: 902 | sw: 102}` inside a text shows whichever caliber is on.

A new source goes in `resources/<movement>/sources.yaml` first. If nothing backs a step, use `practice`.

## Add a movement

1. Make `resources/<id>/` with a `sources.yaml`. Find the maker's technical document; the ones with vector drawings can be measured.
2. Measure it. `tools/measure/eta2824.py` shows how: read the outlines, set the scale on a published diameter, and save them to `measurements/`.
3. Build the parts. `tools/build/solids.py` has the shapes (stepped plates, wheels, pinions, screws, jewels). `tools/build/eta2824.py` is one movement made with them. It writes `parts.json` and `parts.bin`.
4. Run a collision check like `tools/build/check.py`.
5. Write `guide.yaml` and run `npm run compile`. With two movements in the folder, a picker appears by itself.

Not yet general, and tied to the 2824 family:

- `web/src/run.js`: tooth counts and how the train and escapement move
- `web/src/marks.js`: engravings, date numbers, and the hairspring
- A few part numbers in `web/src/main.js`: the balance, the automatic module, and the plate
