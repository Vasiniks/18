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
