import type { WorldId } from '../data/worlds';

/**
 * Procedural planet surfaces for the orbit backdrop (M26): seeded value noise that tiles in x, thresholded
 * into a small palette per world. Pure: no DOM, no Pixi; the view turns the buffers into textures.
 */

export interface RgbaTile {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray<ArrayBuffer>;
}

export const TILE_W = 128;
export const TILE_H = 64;

/** mulberry32: small, fast, deterministic. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (t: number): number => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/**
 * Value noise on a `cellsX × cellsY` lattice, bilinear with a smoothstep. Wraps in x (so the field tiles
 * horizontally when `cellsX` divides nothing in particular: the lattice itself is periodic), clamps in y.
 */
export function valueNoise(w: number, h: number, cellsX: number, cellsY: number, rng: () => number): Float32Array {
  const lattice = new Float32Array(cellsX * (cellsY + 1));
  for (let i = 0; i < lattice.length; i++) lattice[i] = rng();
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const fy = (y / h) * cellsY;
    const y0 = Math.min(cellsY - 1, Math.floor(fy));
    const y1 = y0 + 1;
    const ty = smooth(fy - y0);
    for (let x = 0; x < w; x++) {
      const fx = (x / w) * cellsX;
      const ix = Math.floor(fx);
      const x0 = ix % cellsX;
      const x1 = (x0 + 1) % cellsX;
      const tx = smooth(fx - ix);
      const top = lerp(lattice[y0 * cellsX + x0]!, lattice[y0 * cellsX + x1]!, tx);
      const bottom = lerp(lattice[y1 * cellsX + x0]!, lattice[y1 * cellsX + x1]!, tx);
      out[y * w + x] = lerp(top, bottom, ty);
    }
  }
  return out;
}

interface Octave {
  cellsX: number;
  cellsY: number;
  amp: number;
}

const SURFACE_OCTAVES: readonly Octave[] = [
  { cellsX: 4, cellsY: 2, amp: 1 },
  { cellsX: 8, cellsY: 4, amp: 0.5 },
  { cellsX: 16, cellsY: 8, amp: 0.25 },
  { cellsX: 32, cellsY: 16, amp: 0.125 },
];
const CLOUD_OCTAVES: readonly Octave[] = [
  { cellsX: 6, cellsY: 3, amp: 1 },
  { cellsX: 12, cellsY: 6, amp: 0.5 },
  { cellsX: 24, cellsY: 12, amp: 0.25 },
];

/** Fractal sum of value-noise octaves, normalised to 0..1, then domain-warped by one more octave. */
export function noiseField(
  w: number,
  h: number,
  rng: () => number,
  octaves: readonly Octave[] = SURFACE_OCTAVES,
  warp = 8,
): Float32Array {
  const sum = new Float32Array(w * h);
  let total = 0;
  for (const o of octaves) {
    const n = valueNoise(w, h, o.cellsX, o.cellsY, rng);
    for (let i = 0; i < sum.length; i++) sum[i]! += n[i]! * o.amp;
    total += o.amp;
  }
  for (let i = 0; i < sum.length; i++) sum[i]! /= total;
  if (warp === 0) return sum;
  // Warp: shift each sample by a second noise so continents stop looking like round blobs.
  const wx = valueNoise(w, h, 8, 4, rng);
  const wy = valueNoise(w, h, 8, 4, rng);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const sx = (((x + Math.round((wx[i]! - 0.5) * warp)) % w) + w) % w;
      const sy = Math.max(0, Math.min(h - 1, y + Math.round((wy[i]! - 0.5) * warp * 0.6)));
      out[i] = sum[sy * w + sx]!;
    }
  }
  return out;
}

/** 2×2 ordered dither offset in −0.02..0.02, so palette bands meet in a checker instead of a hard line. */
const bayer = (x: number, y: number): number => ([0, 2, 3, 1][(y & 1) * 2 + (x & 1)]! / 4 - 0.5) * 0.04;

interface Band {
  upTo: number;
  color: number;
}

const SURFACE: Record<WorldId, readonly Band[]> = {
  // Deep ocean, shallows, lowland, upland. ~35 % land.
  earth: [
    { upTo: 0.5, color: 0x0a2d66 },
    { upTo: 0.56, color: 0x1c5fb0 },
    { upTo: 0.72, color: 0x2f6b35 },
    { upTo: 1.01, color: 0x8c7a46 },
  ],
  moon: [
    { upTo: 0.42, color: 0x3e4150 },
    { upTo: 0.68, color: 0x5f6474 },
    { upTo: 1.01, color: 0x8d93a3 },
  ],
  // Basalt plains, rust, pale dust.
  mars: [
    { upTo: 0.36, color: 0x4a1f16 },
    { upTo: 0.7, color: 0x9c3f27 },
    { upTo: 1.01, color: 0xc9775a },
  ],
};

const CLOUD: Record<WorldId, { color: number; threshold: number } | null> = {
  earth: { color: 0xeef4ff, threshold: 0.6 },
  moon: null,
  mars: { color: 0xd9a070, threshold: 0.58 },
};

export const MARS_CAP = 0xe8e6e0;
const CRATER_FLOOR = 0x33364a;
const CRATER_RIM = 0x9ea4b5;
const CRATERS = 9;

/** Per-world seeds: the same planet every run, so each orbit is recognisable. */
export const WORLD_SEED: Record<WorldId, number> = {
  earth: 11,
  moon: 23,
  mars: 37,
};

function put(tile: RgbaTile, x: number, y: number, color: number, alpha = 255): void {
  const i = (y * tile.width + x) * 4;
  tile.data[i] = (color >> 16) & 0xff;
  tile.data[i + 1] = (color >> 8) & 0xff;
  tile.data[i + 2] = color & 0xff;
  tile.data[i + 3] = alpha;
}

function blank(width: number, height: number): RgbaTile {
  return { width, height, data: new Uint8ClampedArray(width * height * 4) };
}

function stampCraters(tile: RgbaTile, rng: () => number): void {
  const { width: w, height: h } = tile;
  for (let c = 0; c < CRATERS; c++) {
    const cx = Math.floor(rng() * w);
    const cy = 6 + Math.floor(rng() * (h - 12));
    const r = 2 + Math.floor(rng() * 4);
    for (let dy = -r - 1; dy <= r + 1; dy++) {
      for (let dx = -r - 1; dx <= r + 1; dx++) {
        const d = Math.sqrt(dx * dx + dy * dy);
        const px = (((cx + dx) % w) + w) % w;
        const py = cy + dy;
        if (py < 0 || py >= h) continue;
        if (d <= r - 1) put(tile, px, py, CRATER_FLOOR);
        // Lit from the upper left: the far rim catches the light, the near rim is in shadow.
        else if (d <= r + 0.5) put(tile, px, py, dx + dy > 0 ? CRATER_RIM : CRATER_FLOOR);
      }
    }
  }
}

/** Opaque surface tile for a world; tiles seamlessly in x. */
export function surfaceTile(world: WorldId, seed: number = WORLD_SEED[world]): RgbaTile {
  const rng = seededRandom(seed);
  const tile = blank(TILE_W, TILE_H);
  const n = noiseField(TILE_W, TILE_H, rng);
  const bands = SURFACE[world];
  for (let y = 0; y < TILE_H; y++) {
    for (let x = 0; x < TILE_W; x++) {
      const v = n[y * TILE_W + x]! + bayer(x, y);
      const band = bands.find((b) => v < b.upTo) ?? bands[bands.length - 1]!;
      put(tile, x, y, band.color);
    }
  }
  if (world === 'moon') stampCraters(tile, rng);
  if (world === 'mars') {
    // A ragged polar cap along the top rows (the far latitude from this orbit).
    for (let x = 0; x < TILE_W; x++) {
      const depth = 1 + Math.round(n[x]! * 4);
      for (let y = 0; y < depth; y++) put(tile, x, y, MARS_CAP);
    }
  }
  return tile;
}

/** Sparse cloud (Earth) or dust (Mars) tile, transparent where clear; `null` for an airless world. */
export function cloudTile(world: WorldId, seed: number = WORLD_SEED[world] + 1): RgbaTile | null {
  const spec = CLOUD[world];
  if (!spec) return null;
  const rng = seededRandom(seed);
  const tile = blank(TILE_W, TILE_H);
  const n = noiseField(TILE_W, TILE_H, rng, CLOUD_OCTAVES, 6);
  for (let y = 0; y < TILE_H; y++) {
    // Latitude bands: cloud belts are denser at two latitudes, like trade-wind belts.
    const belt = 0.8 + 0.2 * Math.sin((y / TILE_H) * Math.PI * 4);
    for (let x = 0; x < TILE_W; x++) {
      const v = n[y * TILE_W + x]! * belt + bayer(x, y);
      if (v > spec.threshold) put(tile, x, y, spec.color);
    }
  }
  return tile;
}
