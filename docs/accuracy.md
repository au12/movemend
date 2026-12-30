# Accuracy

What this model is good for: learning the order of work, finding a part, and seeing how it fits. What it isn't good for: making parts.

## Where each thing comes from

| What | How | How good |
|---|---|---|
| Outlines, holes, teeth, spokes, levers | Measured from the vector drawings in ETA's CT 2824-2, version 15, pages 6 to 8 | A few hundredths of a millimeter |
| Pivots, arbors, screw heads, threads | Same drawings, side views | A few hundredths |
| 26.00 and 25.60 mm diameters, 4.60 mm height, dial-side stack, stem axis and stem | Published by the makers | As published |
| Screw torque, oils, rate limits, positions, part numbers | Published by the makers | As published |
| Heights inside the plate and bridges, wheel heights | Set by hand until the train meshes and nothing collides | Plausible, not known |
| Hairspring, shock spring, and jumper thickness | From the drawings and ordinary practice | Approximate |
| Finish and color | Modeled on the common decorated grade | For looks |

## Checks

- **Registration.** The train bridge's six holes and the barrel bridge's four line up with the plate's within 0.004 mm. They were measured from separate drawings.
- **Teeth.** Counts from the outlines match an independent count made on microscope photos, on every wheel but one. ETA's drawing gives the seconds wheel 90 teeth and the photo 108. Only 108 gives 28,800 beats an hour, so the model has 108.
- **Speed.** From those counts the seconds wheel turns once in 60 seconds, the cannon pinion once an hour, the hour wheel in 12, and the date wheel in 24.
- **Escapement.** The escape wheel locks where the measured pallet stones meet the measured teeth.
- **Collisions.** `tools/build/check.py` compares every pair of parts in both calibers. Three contacts are left, each under 0.006 mm³: a hairline where a screw head or lever touches its seat.

## Not checked

- Nothing here was compared with a real movement.
- The drawing on ETA's page 6 is stretched 2.6 % from top to bottom. The measurements correct for it, using the two published diameters.
- The SW200-1 shares ETA's shapes except for the weight, balance, shock settings, pallet bridge screw, and 26th jewel. Sellita's wheels and bridges may differ in detail.
- Steps marked "Standard bench practice" have no maker's document behind them.
