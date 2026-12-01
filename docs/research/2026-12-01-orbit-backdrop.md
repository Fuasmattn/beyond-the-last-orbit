# Replacing the synthwave sun — orbit backdrop references (2026-12-01)

Owner note: "draft a new background for the game loop. this 'sun' is old and outworn."

## What is there today

`src/view/backdrops.ts` draws a striped synthwave disc on a horizon at y = 196 and a perspective floor grid that
scrolls toward the viewer and brightens on the beat. The same backdrop (Earth theme) sits behind every menu. The
grid is redrawn with `Graphics` every frame. It is the stock 2016 vaporwave card and says nothing about the game:
three *orbits*, a planet to defend, a ship that flies forward.

## Direction: the planet below

Show what the title promises. The lower part of the field is the limb of the planet we orbit, seen from low orbit:
a wide shallow arc, a surface that slides slowly past, a thin atmosphere band, a diffuse day/night terminator, and
on Earth city lights on the night side. One companion body (Moon, Earth, Phobos) rises behind the limb.

## Reference notes

- **Limb and atmosphere.** From orbit the sunlit limb is a stack of thin coloured bands: orange/yellow low
  (troposphere), pink–white, then blue fading to black ([NASA SVS, Pettit limb photos](https://svs.gsfc.nasa.gov/31347/),
  [NASA JSC ISS027-E-12224](https://esrs.jsc.nasa.gov/Collections/EarthFromSpace/printinfo.pl?PHOTO=ISS027-E-12224)).
  On the night side the limb is a thin green airglow line above darkness
  ([Earth Observatory, city lights along moonlit waters](https://science.nasa.gov/earth/earth-observatory/city-lights-glow-along-moonlit-waters/)).
  Takeaway: a 3–4 band gradient, brightest right at the edge, is the whole "atmosphere" effect; the game's
  neon palette maps onto it (cyan limb for Earth, violet for the Moon, pink–orange for Mars).
- **Terminator.** Not a hard line; a diffuse band from scattering
  ([Earth Observatory, Earth awash in lights](https://earthobservatory.nasa.gov/images/92912/earth-awash-in-lights-of-the-night)).
  Takeaway: a gradient of dark alpha over ~25 % of the visible arc, not a cut.
- **City lights** sprawl in clusters along coasts, warm orange–yellow. Takeaway: a few dozen 1-px dots in
  clusters, warm tint, low alpha, twinkling slightly; they are the only thing on the night side.
- **Pixel-art planets.** The common recipe is multi-octave noise thresholded into ocean/shallow/land/highland
  bands with a small palette and ordered dithering between bands
  ([Pixel Planet Creator](https://plasmator-games.itch.io/pixel-planet-creator),
  [0xDEADBEEF PCG post](https://dbriemann.github.io/blog/7-making-a-game-with-go-and-pixel-2-procedural-content-generation-pcg.html)).
  Noise must tile in x so the surface can loop; value noise on a lattice whose width divides the tile tiles
  exactly, no seam tricks needed. Continents from low-frequency noise; a second noise warps the sample position
  to break the blobby look ([Procedural-planet-generator notes](https://github.com/adrianlachtara/Procedural-planet-generator)).
- **Readability in a shmup.** Forum consensus: the background must never read as a foreground object; keep it
  muted and fogged, avoid detail at the enemy/bullet scale, avoid colours shared with shots, and keep horizontal
  parallax of far layers small so bullets don't "wobble" against the ground
  ([Background design question](https://shmups.system11.org/viewtopic.php?f=9&t=51491),
  [Parallax scrolling backgrounds](https://shmups.system11.org/viewtopic.php?t=35759)).
  Takeaway: surface features ≥ 6 px, no yellow/amber (enemy bullets) or cyan-white specks (player bolts) on the
  surface, overall layer alpha ≈ 0.55 like the current disc, keep `PLANET_PARALLAX` as is.

## Cost

Everything heavy is built once per world: two tiling textures (surface, clouds/dust) from a seeded noise pass on
a 128×48 tile, one static mask, one static glow. Per frame: two `tilePosition` updates and a few alpha writes.
That is cheaper than today's per-frame grid redraw, which matters on the phone target.
