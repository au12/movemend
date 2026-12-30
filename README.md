<p align="center"><img src="icon.png" width="128" alt="Movemend icon: an escape wheel tooth against a ruby pallet stone"></p>
<h1 align="center">Movemend</h1>
<p align="center">A 3D teardown and living repair guide for watch movements.<br>First on the bench: the <b>ETA 2824-2</b> and its twin, the <b>Sellita SW200-1</b>.</p>

![The movement on its holder, ready for a complete overhaul](docs/screenshots/desktop-start.jpg)

## What it does

- **Repairs, part by part.** Pick what's wrong. Movemend plans the shortest way in, shows every screw and part coming out, and lays them on a numbered mat.
- **Then back together.** The same route in reverse, with the oil for each point, screw torque, and the traps.
- **All 70 modeled parts.** Tap any one for its name, the maker's part number, and when it comes out.
- **Both calibers.** Switch between ETA and Sellita numbering, parts, torque, and rate limits.
- **See it work.** Run it in slow motion, pull it apart, look through the plates, or cut it in half.
- **Every claim has a source.** Each step links to the page it came from.
- **Yours to grow.** The guide is one readable file. Edit a step, add a fault, or add a movement.

More in [Features](docs/features.md).

| | |
|---|---|
| ![Lifting the balance](docs/screenshots/desktop-balance.jpg) | ![Refitting the train, with oil points](docs/screenshots/desktop-refit.jpg) |
| ![Dial side](docs/screenshots/desktop-dial.jpg) | ![Cut in half](docs/screenshots/desktop-section.jpg) |
| ![Running in slow motion, SW200-1, dark theme](docs/screenshots/desktop-running.jpg) | ![Every part on the mat](docs/screenshots/desktop-parts.jpg) |

<p><img src="docs/screenshots/mobile-start.jpg" width="24%" alt="Phone: start"> <img src="docs/screenshots/mobile-step.jpg" width="24%" alt="Phone: a step"> <img src="docs/screenshots/mobile-refit.jpg" width="24%" alt="Phone: refitting the balance"> <img src="docs/screenshots/mobile-explore.jpg" width="24%" alt="Phone: exploded view"></p>

## How accurate is it?

- **Measured:** outlines, hole positions, tooth shapes, pivots, and threads, taken from the vector drawings in ETA's own technical document. Bridge holes land on the plate's holes within 0.004 mm.
- **Published:** overall sizes, dial-side heights, the stem, torque, oils, and rate limits.
- **Worked out:** the heights of steps and pockets inside the plate and bridges. No maker publishes them, so they were set until every wheel met its pinion and nothing collided.

It has not been compared with a real movement on a bench. Don't make parts from it. Details in [Accuracy](docs/accuracy.md).

## Install

**Unraid.** In Docker, Add Container, paste this as the template URL, and press Apply:

```
https://raw.githubusercontent.com/au12/movemend/main/unraid/movemend.xml
```

**Docker**

```
docker run -d --name movemend -p 2824:2824 --read-only --tmpfs /tmp --restart unless-stopped ghcr.io/au12/movemend:latest
```

**Compose:** use [docker-compose.yml](docker-compose.yml).

Then open `http://your-server:2824`. There are no settings, no accounts, and no data folder. For https, a reverse proxy, and offline use, see [Hosting](docs/hosting.md).

## The research

Everything found for each movement is in [resources](resources/README.md): the source index with links and checksums, the measurements, and a [fact sheet](resources/eta-2824-2/facts.md). ETA and Sellita don't allow their PDFs to be passed on, so the repo holds a script that fetches them from where they are published:

```
python3 resources/fetch.py
```

## Limits

- Two calibers, one shared model. The SW200-1 has its own weight, balance, shock settings, pallet bridge screw, and jewel; the rest uses ETA's shapes.
- Date version only. No day, GMT, or no-date variants.
- Springs move in a simplified way. The mainspring inside the barrel isn't shown.
- Needs a browser with WebGL 2. Tried in desktop Chrome at desktop and phone sizes, not yet on a real phone.

## Docs

[Features](docs/features.md) · [Accuracy](docs/accuracy.md) · [Hosting](docs/hosting.md) · [Edit the guide or add a movement](docs/adding-a-movement.md) · [Development](docs/development.md) · [Changelog](CHANGELOG.md) · [Roadmap](ROADMAP.md)

## Credits and license

Code and models are [MIT](LICENSE). Built with [three.js](https://threejs.org) (MIT), [N8AO](https://github.com/N8python/n8ao) (CC0), [Manifold](https://github.com/elalish/manifold) (Apache 2.0), and the [Barlow](https://github.com/jpt/barlow) typeface ([OFL](web/src/fonts/OFL.txt)). Tooth counts were checked against [Peter Hudson's](https://github.com/peterhudson/timegrapher/blob/main/docs/research/2824-train-wheel-counts.md).

Not affiliated with ETA or Sellita. Their names and part numbers are used only to say what fits what.
