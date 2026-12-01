import { Container, FillGradient, Graphics, Sprite, Texture, TilingSprite } from 'pixi.js';
import { FIELD_H } from '../data/balance';
import type { WorldId } from '../data/worlds';
import { cloudTile, seededRandom, surfaceTile, TILE_W, WORLD_SEED } from './planetTexture';
import { textureFromRGBA } from './textures';

/**
 * Orbit backdrop (M26): the limb of the planet we defend fills the lower field, seen from low orbit. A
 * companion body rises behind it, the atmosphere and limb line breathe with the beat, the surface slides by.
 */
export interface Backdrop {
  readonly root: Container;
  /** `pulse` 0..1 from the beat brightens the atmosphere; `scrollMul` speeds the surface (gauntlet stages). */
  update(dt: number, pulse: number, scrollMul?: number): void;
}

interface Theme {
  /** Atmosphere colour and how strong the glow is (the Moon barely has one). */
  glow: number;
  glowAlpha: number;
  /** The 1-px bright edge. */
  limb: number;
  /** How dark the night side gets. */
  nightAlpha: number;
  /** City lights on the night side, or none. */
  lights: number | null;
  /** The body that rises behind the limb: Moon over Earth, Earth over the Moon, Phobos over Mars. */
  companion: { lit: number; shade: number; r: number; squash: number };
}

const THEMES: Record<WorldId, Theme> = {
  earth: {
    glow: 0x4af2ff,
    glowAlpha: 1,
    limb: 0xa8fbff,
    nightAlpha: 0.72,
    lights: 0xffa070,
    companion: { lit: 0x9aa0ad, shade: 0x2a2d3a, r: 7, squash: 1 },
  },
  moon: {
    glow: 0xb46bff,
    glowAlpha: 0.35,
    limb: 0xd9c8ff,
    nightAlpha: 0.85,
    lights: null,
    companion: { lit: 0x3d7fe0, shade: 0x0b1e4a, r: 9, squash: 1 },
  },
  mars: {
    glow: 0xff7a5a,
    glowAlpha: 0.6,
    limb: 0xffb8a4,
    nightAlpha: 0.75,
    lights: null,
    companion: { lit: 0x7a6a62, shade: 0x2a2320, r: 3, squash: 0.7 },
  },
};

/** The limb's highest point; the old horizon sat at 196, so the ship's lane keeps its brightness. */
const APEX_Y = 212;
const LAYER_ALPHA = 0.6;
const MIN_RADIUS = 300;
const RADIUS_PER_WIDTH = 0.6;
const TILE_SCALE = 2;
/** Surface drift in field px/s; clouds move a little faster than the ground under them. */
const SCROLL = 4;
const CLOUD_MUL = 1.5;
const CLOUD_ALPHA = 0.5;
/** Seconds for the companion to rise clear of the limb. */
const RISE_TIME = 40;
/** Night begins this far right of centre (fraction of the bottom chord's half-width) and ramps over this much. */
const NIGHT_START = 0.3;
const NIGHT_RAMP = 0.3;
const NIGHT_COLOR = { r: 2, g: 3, b: 10 } as const;
const LIGHTS = { clusters: 5, perCluster: 8, spread: 7 } as const;
const GLOW_RINGS: readonly (readonly [number, number])[] = [
  [14, 0.05],
  [8, 0.1],
  [3, 0.2],
];

const textureCache = new Map<string, Texture>();

function cachedTexture(key: string, make: () => Texture): Texture {
  let t = textureCache.get(key);
  if (!t) {
    t = make();
    textureCache.set(key, t);
  }
  return t;
}

/** y of the limb at `x`, or +∞ beyond the planet's edge. */
function limbY(cx: number, cy: number, r: number, x: number): number {
  const dx = x - cx;
  const d = r * r - dx * dx;
  return d <= 0 ? Infinity : cy - Math.sqrt(d);
}

function companion(theme: Theme): Graphics {
  const { lit, shade, r, squash } = theme.companion;
  // Sunlit from the left (the night side is on the right), so the shadow hugs the right edge.
  const g = new Graphics()
    .circle(0, 0, r)
    .fill(shade)
    .circle(-r * 0.25, -r * 0.1, r * 0.8)
    .fill(lit);
  g.scale.y = squash;
  return g;
}

function orbit(world: WorldId, width: number): Backdrop {
  const theme = THEMES[world];
  const radius = Math.max(MIN_RADIUS, width * RADIUS_PER_WIDTH);
  const cx = width / 2;
  const cy = APEX_Y + radius;
  const capH = FIELD_H - APEX_Y;
  // Half the chord where the limb meets the bottom of the field: the widest the planet gets on screen.
  const half = Math.sqrt(radius * radius - (cy - FIELD_H) ** 2);
  const root = new Container();
  root.alpha = LAYER_ALPHA;

  const moon = companion(theme);
  const moonX = cx + radius * 0.3;
  const moonLimb = limbY(cx, cy, radius, moonX);
  const moonHidden = moonLimb + theme.companion.r + 2;
  const moonShown = moonLimb - theme.companion.r - 8;
  moon.position.set(moonX, moonHidden);

  const glow = new Graphics();
  for (const [extra, alpha] of GLOW_RINGS) glow.circle(cx, cy, radius + extra).fill({ color: theme.glow, alpha });

  const disc = new Container();
  const mask = new Graphics().circle(cx, cy, radius).fill(0xffffff);
  disc.mask = mask;
  const surface = new TilingSprite({
    texture: cachedTexture(`surface:${world}`, () => textureFromRGBA(surfaceTile(world))),
    width: 2 * half + 8,
    height: capH,
  });
  surface.tileScale.set(TILE_SCALE);
  surface.position.set(cx - half - 4, APEX_Y);
  disc.addChild(mask, surface);

  let clouds: TilingSprite | null = null;
  const cloudPixels = cloudTile(world);
  if (cloudPixels) {
    clouds = new TilingSprite({
      texture: cachedTexture(`clouds:${world}`, () => textureFromRGBA(cloudPixels)),
      width: surface.width,
      height: capH,
    });
    clouds.tileScale.set(TILE_SCALE);
    clouds.position.copyFrom(surface.position);
    clouds.alpha = CLOUD_ALPHA;
    disc.addChild(clouds);
  }

  // The terminator: a diffuse ramp into night over the right of the disc, then full night to the edge.
  const nightX = cx + half * NIGHT_START;
  const ramp = half * NIGHT_RAMP;
  const nightW = cx + half + 8 - nightX;
  const dusk = new FillGradient({
    start: { x: 0, y: 0 },
    end: { x: 1, y: 0 },
    colorStops: [
      { offset: 0, color: { ...NIGHT_COLOR, a: 0 } },
      { offset: ramp / nightW, color: { ...NIGHT_COLOR, a: theme.nightAlpha } },
      { offset: 1, color: { ...NIGHT_COLOR, a: theme.nightAlpha } },
    ],
  });
  const night = new Graphics().rect(nightX, APEX_Y, nightW, capH).fill(dusk);
  disc.addChild(night);

  const lights: { sprite: Sprite; phase: number; rate: number }[] = [];
  if (theme.lights !== null) {
    const rng = seededRandom(WORLD_SEED[world] + 7);
    const x0 = nightX + ramp * 0.5;
    const x1 = cx + half - LIGHTS.spread;
    for (let c = 0; c < LIGHTS.clusters; c++) {
      const lx = x0 + rng() * (x1 - x0);
      const top = limbY(cx, cy, radius, lx) + 4;
      const ly = top + rng() * (FIELD_H - 4 - top);
      for (let j = 0; j < LIGHTS.perCluster; j++) {
        const x = Math.round(lx + (rng() + rng() - 1) * LIGHTS.spread);
        const y = Math.round(ly + (rng() + rng() - 1) * LIGHTS.spread * 0.6);
        if (y < limbY(cx, cy, radius, x) + 2 || y > FIELD_H - 2) continue;
        const sprite = new Sprite(Texture.WHITE);
        sprite.tint = theme.lights;
        sprite.width = sprite.height = 1;
        sprite.position.set(x, y);
        disc.addChild(sprite);
        lights.push({
          sprite,
          phase: rng() * Math.PI * 2,
          rate: 1.5 + rng() * 2,
        });
      }
    }
  }

  const limb = new Graphics().circle(cx, cy, radius).stroke({ color: theme.limb, width: 1 });
  root.addChild(moon, glow, disc, limb);

  const period = TILE_W * TILE_SCALE;
  let time = 0;
  let scroll = 0;
  return {
    root,
    update(dt, pulse, scrollMul = 1) {
      time += dt;
      scroll += SCROLL * scrollMul * dt;
      surface.tilePosition.x = -(scroll % period);
      if (clouds) clouds.tilePosition.x = -((scroll * CLOUD_MUL) % period);
      glow.alpha = theme.glowAlpha * (0.55 + 0.45 * pulse);
      limb.alpha = 0.45 + 0.55 * pulse;
      const rise = 1 - (1 - Math.min(1, time / RISE_TIME)) ** 3;
      moon.y = moonHidden + (moonShown - moonHidden) * rise;
      for (const l of lights) {
        l.sprite.alpha = Math.min(1, 0.5 + 0.3 * Math.sin(time * l.rate + l.phase) + 0.4 * pulse);
      }
    },
  };
}

export function createBackdrop(world: WorldId, width: number): Backdrop {
  return orbit(world, width);
}
