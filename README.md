# Eighteen

A scroll-driven 3D page about one speed cube: MoYu's WeiLong V11, 18th Anniversary Edition.

**Live: https://vasiniks.github.io/wont/**

A cube has eighteen possible turns, and MoYu made this one for its eighteenth birthday. The page opens on a superflip, a position that takes twenty turns to solve. Scrolling makes nineteen of them. You make the last.

## What's in it

- **The cube.** Thirteen different parts, modelled in millimetres as signed-distance functions (`tools/build_parts.py`), then meshed and compressed to about 860 KB (285 KB on phones).
- **The rendering.** three.js with a custom pipeline: opaque and clear plastic share one multisampled pass, so every edge is clean. Every point of the clear parts knows how many millimetres of plastic lie under it, which is what gives them body: thin walls stay clear, posts and corners go smoky, and what is further back counts for less. Reflections come from softboxes placed at real distances, as in a product photo, and a faint Perlin swell in the cured coat keeps them from being ruler straight.
- **The pointer.** It carries an inspection lamp. Sweep it over the gloss.
- **The close-ups.** The camera visits a corner, an edge, a centre and the core, and each comes apart on the spot. The centre shows the whole mechanism in order: core arm with its T-shaped tip, housing, numbered dial, cup, two ring magnets, locking button, cap. There are no screws.
- **The magnets.** A layer left crooked is pulled straight, on screen and under your own pointer.
- **The page.** The background is a cube too: thirds of the screen turn like layers when the cube does.
- **The sound.** Every turn is one whole recorded turn, slide and landing, timed so it lands with the layer. Magnets are recorded too; the rest is modelled in the browser (`src/foley.js`). Each of the eighteen turns has its own note, so a solve is a tune, and you can send it as a link.

Reduced-motion settings are respected, and the text still reads without WebGL.

## Run it

```sh
npm install
npm run dev
npm test
```

`tools/` also holds the browser test (`e2e.mjs`), the frame-time checks (`perf.mjs` while scrolling, `bench.mjs` for the true cost of a frame) and the screenshot tool (`shots.mjs`). To rebuild the model you need Python with numpy and scikit-image:

```sh
python tools/build_parts.py raw .15
node tools/pack.mjs raw public/models/v11.glb .0013 .004
node tools/pack.mjs raw public/models/v11-lite.glb .004
```

## What is measured and what is guessed

Size, weight, magnet total and the 64 set-ups come from published specs. The adjuster, the housing and the core follow close-up photos of a real one taken apart; the corners and edges follow MoYu's own pictures of the loose pieces; the rest follows product photos. Proportions are read from pictures, not callipers. Still my best reading: the inside of the ball core, and how the 100 magnets split into 48, 20, 20 and 12.

Sources: [Cuboss](https://cuboss.com), [SpeedCubes.co.uk](https://speed-cubes.co.uk), [TheCubeology](https://thecubeology.com), and Wikipedia's list of speedcubing records for the 3.91-second average of 25 May 2025.

## Graphics levels

The button next to the sound switch steps through three, and remembers the choice.

| | Sharpness | Edges | Lens blur |
|---|---|---|---|
| Bare | 1 pixel per point | 2 samples | off |
| Default | the screen's own, up to 4.3 megapixels | 4 samples, then an edge-smoothing pass | on |
| Ultra | 1.5 times the screen, up to 10 megapixels | as many samples as the GPU allows, then smoothing | finer |

If the machine cannot keep up, Bare and Default lower the resolution a little and raise it again once things are calm. Ultra never does.

## How it stays fast

- Only the rectangle of screen the cube covers is rendered, on a 16 px grid so nothing shimmers as it moves.
- Everything the lens and the clear plastic need is packed into three buffers.
- Parts that are off screen or gone are never sent to the GPU, and shadows use a lighter copy of each part.
- The lens pass is skipped when nothing in view would blur by a whole pixel.
- Every shader is built behind the loader, so none is built mid-scroll.

## Credits

Recordings, both public domain (CC0): [magnets clicking together](https://freesound.org/people/Eneasz/sounds/176918/) by Eneasz and [Rubik's Cube 3x3](https://freesound.org/people/vladnegrila/sounds/388866/) by vladnegrila.

[three.js](https://threejs.org), [GSAP](https://gsap.com), [Lenis](https://lenis.darkroom.engineering), [cubejs](https://github.com/ldez/cubejs) and [meshoptimizer](https://github.com/zeux/meshoptimizer). Type is Anybody and Rubik, both under the SIL Open Font License.

An unofficial fan project. Not made or endorsed by MoYu. MoYu and WeiLong are names of their owner.
