# Eighteen: design

**Intent.** A public, single-page fan tribute to the MoYu WeiLong V11 18th Anniversary Edition, whose
internals are clear plastic. It should be the most animated site the visitor has seen, and still be easy to follow.

**Idea.** A cube has exactly 18 possible turns (6 faces x 3 ways). It opens in the superflip, a position
that needs exactly 20 turns. Scrolling spends 19 of them. The visitor makes the last one.

**Rules**
- The camera never flies. The cube stays centred; layers, tiles and type move instead.
- Every chapter owns one flat colour taken from the cube or its red box. No dark-glow look.
- Page and cube behave alike: the giant type is cut into rows and columns that slide like layers.
- The clear parts really refract the type behind them.

**Chapters:** Red hero / White: eighteen turns / Blue: inside / Green: 100 magnets / Orange: 64 set-ups /
White: last turn / Yellow: 3.91 / Red: yours (scramble, time, solve, share).

**Cursor.** A compass needle: it swings towards the nearest thing you can act on and takes the colour under it.
**Sound.** Synthesised live, never auto-played; each of the 18 turns has its own note.

**Approaches considered.** (a) Pre-rendered image sequence: prettiest frames, not turnable. (b) Stock three.js
transmission: clear parts cannot see each other. (c, chosen) exact SDF-built parts plus an order-independent
clear-plastic pass: every layer visible, live, and cheap.

**Must hold.** Reduced motion, keyboard, mute, phones; WebGL failure still leaves a readable page.
**Not doing.** Shop links, prices, shop photos, claims of endorsement. Record facts are dated.

**Known guesses in the model.** Corner magnet capsules are blue as on the standard V11 (only the green edge ones
are visible in anniversary photos); hidden core geometry follows MoYu's own V11 diagram.

## Revision after first review (2026-12-21)

This section replaces anything above that disagrees with it.

- **Camera:** it moves. Each page is a row of keys in `src/shots.js`; the path is a monotone cubic, so it flows through keys without stopping or overshooting. Pages change on a whip-pan.
- **New chapter, `coat`:** a curing lamp crosses frosted plastic and leaves gloss behind it. The gloss is even across every face.
- **`inside`:** x-ray scan, layers part, pieces part, then close-ups of the dials and one clear corner. **`magnets`:** colour strips away and the camera dives into the ball core.
- **Cursor:** no custom cursor. The normal pointer carries an inspection lamp that lights the gloss, the page and the shadow.
- **Edges:** 1.75 mm between colours and 1.3 mm at the seams, after comparing with photos.
- **Rendering:** solids and clear plastic share one multisampled pass, and solids are tone mapped before the samples are averaged.

## Second revision (2026-12-21)

- **New chapter, `parts`:** corner, edge, centre, core. Everything else clears the stage (`solo`), the piece opens part by part (`o1` to `o4`) and shuts again. Each part has its own leave order, distance and sound.
- **`feel`:** opens inside the mechanism. Scroll runs both dials end to end, one click per notch. The grid turns the same dials.
- **Sound:** `src/foley.js` rings modelled resonances from modelled impacts. The room dries out and brightens as the camera closes in.

## Third revision (2026-12-21)

- **Adjuster, corrected from photos of a real one:** no screws. The core's arm ends in a T that locks into a mint button. Under it: a ring magnet, a second ring in the floor of a mint cup, one orange dial (16 teeth, 1 to 8 twice, gaps that only widen outwards), the clear housing. The dial sets tension, the cup sets bounce. More bounce brings the rings closer.
- **`magnets`, last act:** a layer is held off its mark and let go; it speeds up into line and rings. The visitor can do it by hand.
- **`last`:** the top layer tugs the right way and an arrow shows the path. Any sideways drag on the cube counts, and the wrong way only gives a little.
- **Coat:** two octaves of tiling Perlin noise tilt the gloss by a fraction of a degree, differently on every piece.
- **Sound:** CC0 recordings of magnets and of a cube turning, layered over the modelled foley, which still works alone if they fail to load.
- **Speed:** see the README. Each step was compared with the unoptimised build pixel by pixel.
- **Turning, softened:** a turn used to be three bright clicks on top of each other. It is now one complete recording, picked from twelve, whose landing is lined up with the layer's; only a faint magnet and a low thud sit under it. The note of each turn is quieter.

## Fourth revision (2026-12-21)

- **Corner:** slim round stem and a wide dished foot, a rounded triangle with a hole near each tip and the magnet in the middle. Its tips point at the three neighbouring centres. **Edge:** a collar of five beads each side and a pointed oval foot that rides over the corners' feet.
- **Engraving:** fish scales on the corners' sliding faces only, one line per crescent. The numerals and MOYU are carved from a finer grid.
- **Clear plastic:** wall thickness is baked per point. Walls fade with depth, inside the piece and inside the cube, and thick or grazing plastic darkens before it brightens.
- **Edges:** up to 4.3 megapixels instead of 3.3, a smoothing pass after compositing, and resolution that comes back after a hiccup. Three graphics levels.
- **Sound:** on unless switched off. Browsers need one click, tap or key first, so the button says so until then.
