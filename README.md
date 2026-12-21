# Eighteen

A scroll-driven 3D page about one speed cube: MoYu's WeiLong V11, 18th Anniversary Edition.

**Live: https://vasiniks.github.io/wont/**

A cube has eighteen possible turns, and MoYu made this one for its eighteenth birthday. The page opens on a superflip, a position that takes twenty turns to solve. Scrolling makes nineteen of them. You make the last.

## What's in it

- **The cube.** Fifteen different parts, modelled in millimetres as signed-distance functions (`tools/build_parts.py`), then meshed and compressed to about 360 KB.
- **The rendering.** three.js with a custom pipeline: opaque and clear plastic share one multisampled pass, so every edge is clean. Reflections come from softboxes placed at real distances, as in a product photo.
- **The pointer.** It carries an inspection lamp. Sweep it over the gloss.
- **The close-ups.** The camera visits a corner, an edge, a centre and the core, and each comes apart on the spot. The two dials turn notch by notch.
- **The page.** The background is a cube too: thirds of the screen turn like layers when the cube does.
- **The sound.** All made in the browser by modelling small impacts on plastic, steel and magnets (`src/foley.js`), so there are no recordings. Each of the eighteen turns has its own note, so a solve is a tune, and you can send it as a link.

Reduced-motion settings are respected, and the text still reads without WebGL.

## Run it

```sh
npm install
npm run dev
npm test
```

`tools/` also holds the browser test (`e2e.mjs`), the frame-time check (`perf.mjs`) and the screenshot tool (`shots.mjs`). To rebuild the model you need Python with numpy and scikit-image:

```sh
python tools/build_parts.py raw .15
node tools/pack.mjs raw public/models/v11.glb .0013
node tools/pack.mjs raw public/models/v11-lite.glb .004
```

## What is measured and what is guessed

Size, weight, magnet total and the 64 set-ups come from published specs. The shape follows photos and MoYu's own diagram. These parts are my best reading, not measurements: the inside of the ball core, the blue of the corner magnet capsules, which of the two dials sets tension and which sets bounce, and how the 100 magnets split into 48, 20, 20 and 12.

Sources: [Cuboss](https://cuboss.com), [SpeedCubes.co.uk](https://speed-cubes.co.uk), [TheCubeology](https://thecubeology.com), and Wikipedia's list of speedcubing records for the 3.91-second average of 25 May 2025.

## Credits

[three.js](https://threejs.org), [GSAP](https://gsap.com), [Lenis](https://lenis.darkroom.engineering), [cubejs](https://github.com/ldez/cubejs) and [meshoptimizer](https://github.com/zeux/meshoptimizer). Type is Anybody and Rubik, both under the SIL Open Font License.

An unofficial fan project. Not made or endorsed by MoYu. MoYu and WeiLong are names of their owner.
