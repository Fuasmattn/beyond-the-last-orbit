# M26 — Orbit backdrop

Date: 2026-12-01 · Status: implemented · Research: `docs/research/2026-12-01-orbit-backdrop.md`

## Owner input

"draft a new background for the game loop. this 'sun' is old and outworn."

## Goal

Replace the synthwave sun and floor grid with a backdrop that tells the game's story: you are in low orbit above
the planet you defend. Three worlds get three planets. Same cost or cheaper than today, same readability budget.

## Design

Layers, back to front, all inside the existing `planetLayer` (parallax `PLANET_PARALLAX`, fades during warp):

1. **Companion body.** A small shaded disc that rises from behind the limb over the first ~40 s of a stage and
   then holds: the Moon over Earth, Earth over the Moon (an "Earthrise"), Phobos over Mars. Dim, filled, no
   outline, so it never reads as an enemy; it sits low, in the band the ship flies in front of.
2. **Atmosphere glow.** Three concentric arcs above the limb in the world's neon colour, alpha falling outward.
   Alpha scales with the beat pulse: this takes over the job of the old grid flash. The Moon has a faint violet
   band only (artistic licence; it keeps the purple world palette).
3. **Surface.** A seeded, horizontally tiling 128×48 noise texture per world, scaled ×2 and shown as a
   `TilingSprite` behind a circular mask (the limb). It scrolls sideways at 4 px/s (orbit motion), ×3 during a
   gauntlet, matching the starfield. Palettes:
   - Earth: deep ocean, shallow water, lowland green, upland tan; ~35 % land.
   - Moon: three greys plus crater rings (dark floor, bright rim) stamped from the noise maxima.
   - Mars: rust, dark basalt, pale dust, a small white polar cap strip at the top of the tile (far latitude).
4. **Clouds / dust.** A second, sparser tile at alpha 0.5 scrolling at 1.5× the surface speed. Earth: white
   cloud bands. Mars: a tan dust haze. Moon: none.
5. **Terminator.** A static night gradient over the right 30 % of the visible arc, diffuse edge, alpha up to
   0.7. On Earth, ~40 warm 1-px city lights in clusters under the night side; each twinkles on its own phase
   plus a lift on the downbeat.
6. **Limb line.** A 1-px bright arc on the edge, alpha pulsing with the beat.

Geometry: the limb is a circle of radius `R = max(300, 0.6 × width)` whose apex sits at y = 212 (just below the
old horizon so the ship's lane keeps the same brightness). With a 240 field the arc drops ~25 px at the walls;
wide phone views see a rounder body that still spans most of the view.

Readability: whole layer alpha 0.55 as today; no amber or cyan-white in the surface palettes; features ≥ 6 px;
horizontal parallax unchanged. Nothing new above y ≈ 150 except the companion, which stays below 190.

Performance: textures are generated once per world/width (same cache key as today). Per frame: two
`tilePosition` writes, four alpha writes, the companion's y. No `Graphics` redraw.

## Interface

`Backdrop.update(dt, pulse, scrollMul = 1)`. The renderer passes `GAUNTLET.scrollMul` during gauntlet stages;
menus pass nothing. `createBackdrop(world, width)` is unchanged, so menus keep working. `HORIZON_Y` goes away
(only the old backdrop used it).

New pure module `src/view/planetTexture.ts`: seeded value noise that tiles in x, palette thresholding, crater
stamps; returns RGBA buffers. Unit-tested without a DOM: determinism, exact x-tiling, world palettes distinct,
cap strip present on Mars only.

## Open questions

- Should the surface scroll *down* during a gauntlet (we fly forward) instead of sideways faster? Sideways
  keeps one texture path; down would need the mask to move. Try it if the gauntlet feels static.
- Boss stages: a slow red alert tint over the night side? Left out; bosses already own the screen.
- Daily run: a fixed seed per day for the surface, so everyone sees the same planet? Trivial to add if wanted.
- Title screen still uses the Earth backdrop. A slow rotation of the companion through all three bodies could
  replace that later.
