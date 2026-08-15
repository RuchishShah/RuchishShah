# Starship Explorer

An interactive 3D model of SpaceX's **Starship** and **Super Heavy**, built entirely from
publicly available information. Orbit the stack, click any component to read what it does, slice
the vehicle open to see the propellant tanks, pull it apart in an exploded view, and compare
Block 1, Block 2 and Block 3 side by side.

No build step, no bundler, no external services — open `index.html` and it runs.

## Running it

```bash
# any static file server works; ES modules need http(s), not file://
python3 -m http.server 8000
# then open http://localhost:8000/starship-explorer/
```

To publish it with GitHub Pages, enable Pages for the repository (Settings → Pages → deploy from
branch) and the app will be served at `https://<user>.github.io/<repo>/starship-explorer/`.

## What you can do

| | |
|---|---|
| **Orbit / zoom / pan** | Drag, scroll or pinch, right-drag. You can go under the vehicle to look up into the engine bay. |
| **Click a part** | Any surface in the 3D view, or any entry in the left-hand component list. The right panel shows what it is and its published figures. |
| **Cutaway** (`X`) | Slices the stack down its centreline: main LOX and methane tanks, common bulkheads, downcomers and the nose header tanks. |
| **Exploded** (`E`) | Separates every assembly along its mounting axis. |
| **Hot-stage separation** (`Space`) | Plays the staging event — the ship lights its engines while still attached and flies off the booster. |
| **Version switch** | Block 1 / 2 / 3. Heights, grid fin count and layout, hot-stage design, engine generation and all specs change with it. |
| **Camera presets** (`1`–`5`) | Full stack, ship, booster, engine bay, nose. |
| **Labels** (`L`), **Engines lit** (`F`), **Scale ref** | 1.8 m human figure included for scale. |

## What is modelled

**Starship (upper stage)** — nosecone, LOX and methane header tanks in the nose, payload bay with
the PEZ-style Starlink dispenser slot, main methane and LOX tanks with a common bulkhead, the four
downcomers, forward and aft flaps (windward on Block 1, leeward from Block 2), the hexagonal tile
heat shield on the windward face, three sea-level Raptors and three Raptor Vacuums.

**Super Heavy** — aft skirt and thrust puck, the 33-engine cluster in its 3 / 10 / 20 rings,
methane and LOX tanks with the LOX downcomer running through the methane tank, grid fins (four at
90° on Block 1/2, three in a "T" on Block 3), tower catch fittings, and the hot-stage section —
a bolt-on ring on Block 1/2, an integrated vented lattice on Block 3.

## Accuracy

Every number in the app comes from published material — SpaceX's own Starship pages, the
Wikipedia articles on Starship and Super Heavy, and NASASpaceflight / Everyday Astronaut
reporting. Figures SpaceX has never formally published are shown with a **≈**, and the in-app
**Sources** dialog lists everything.

The geometry is a faithful *schematic*, not an engineering drawing. Section heights, diameters,
engine counts and layouts are to scale; tank proportions follow the ~3.6:1 LOX-to-methane mass
ratio; small hardware (plumbing, vents, pressurant bottles) is representative rather than exact.
Starship is an actively changing vehicle and public figures shift between test flights.

This project is not affiliated with or endorsed by SpaceX.

## How it is built

Plain ES modules and [three.js](https://threejs.org) (r171, vendored under `vendor/three/` —
MIT licensed). There are no model files: the whole vehicle is generated procedurally at runtime
from lathes, cylinders and extrusions, and every texture — the stainless mill finish with its
1.83 m weld rings, and the hexagonal tile pattern — is drawn to a canvas on load.

```
index.html                 markup, import map, boot guard
styles/main.css            layout and theme
src/
  main.js                  wiring: picking, selection, modes, animation loop
  scene.js                 renderer, camera, lighting, ground, camera framing
  ui.js                    part list, info panel, modals, mobile drawers
  data/vehicle.js          all specs and part copy — the single source of truth
  model/
    materials.js           procedural textures, PBR materials, cutaway plane
    helpers.js             shared primitives (ogive, dome, Raptor, grid fin, flap)
    booster.js             Super Heavy
    ship.js                Starship upper stage
    stack.js               assembly, part index, explode / separation / plumes
vendor/three/              three.js runtime + OrbitControls, CSS2DRenderer, RoomEnvironment
```

Adding a part means adding an entry to `data/vehicle.js` and tagging the geometry with the same
id via `part('my-id')` in a model builder — the list, picking, info panel and labels all key off
that id.

## Browser support

Needs WebGL 2. Tested in current Chromium; works on mobile Safari and Chrome with a touch-adapted
layout.
