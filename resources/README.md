# Resources

What each guide was made from, one folder per movement.

| In each folder | What it is |
|---|---|
| `sources.yaml` | Every document, page, and thread used: link, edition, date, checksum, and what it was used for |
| `facts.md` | The facts in one sheet: sizes, rate limits, torque, oils, tooth counts, part numbers, order of work, faults |
| `measurements/` | Shapes measured from the drawings, in millimeters |
| `documents/` | The makers' PDFs, after you fetch them |

## Why the PDFs aren't here

ETA and Sellita both write on their documents that they may not be copied or passed on without written permission, and this repo is public. So the repo has their addresses and a script that downloads them and checks they are the same files:

```
python3 resources/fetch.py
```

They land in `<movement>/documents/`, which git ignores. If a link dies, the checksum in `sources.yaml` tells you whether a copy from somewhere else is the same edition.

## Movements

- [ETA 2824-2 / Sellita SW200-1](eta-2824-2/README.md)
