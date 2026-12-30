# ETA 2824-2 / Sellita SW200-1

- [Fact sheet](facts.md)
- [Source index](sources.yaml)
- `measurements/outlines.json`: the plan view of 55 parts and sub-parts, plus side views and face outlines, measured from ETA's drawings by `tools/measure/eta2824.py`. Its header gives the units and axes.

## Documents

| File | What it is | Used for |
|---|---|---|
| `eta-ct-2824-2-fde-481688-15.pdf` | ETA technical communication, version 15, 2013 | Shapes, assembly order, oil points, torque |
| `eta-ih-2824-2-fde-478720-10.pdf` | ETA manufacturing information, version 10, 2010 | Dimensions, grades, rate limits, mainspring torque |
| `eta-ct-2824-2-fde-481688-10.pdf` | ETA technical communication, version 10, 2009 | Older part numbers |
| `sellita-doctec-sw200-1-07.pdf` | Sellita technical documentation, version 07, 2024 | Heights, SW200-1 parts, oils, torque, stem release |
| `sellita-doctec-sw200-1-05.pdf` | Sellita technical documentation, version 05, 2017 | Comparison |

Fetch them with `python3 resources/fetch.py eta-2824-2`. ETA's newest edition (version 25, 2022) is on [its own shop](https://shopb2b.eta.ch/technicaldocuments/index/pdf/id/1884/) and only opens in a browser.

## Where the sources disagree

- **Seconds wheel teeth.** ETA's drawing has 90, a count on photos of a real movement has 108. 108 gives the right beat.
- **Rotor screw.** ETA gives 18 N·mm, Sellita 16.
- **Power reserve.** Both promise 38 hours. ETA calls 42 typical, Sellita 41.
- **Automatic module jewels.** ETA marks fine oil, Sellita the thick one.
- **Date jumper.** ETA oils it twice, Sellita three times. The guide uses three.
- **Part positions.** From the cannon pinion on, Sellita numbers the dial side differently. ETA's 33 is Sellita's 32.
