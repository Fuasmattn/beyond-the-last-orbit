import { describe, expect, it } from 'vitest';
import { WORLDS } from '../../src/data/worlds';
import {
  cloudTile,
  MARS_CAP,
  noiseField,
  seededRandom,
  surfaceTile,
  TILE_H,
  TILE_W,
  valueNoise,
} from '../../src/view/planetTexture';

const rgb = (t: { data: Uint8ClampedArray }, x: number, y: number, w = TILE_W): number => {
  const i = (y * w + x) * 4;
  return (t.data[i]! << 16) | (t.data[i + 1]! << 8) | t.data[i + 2]!;
};
const alpha = (t: { data: Uint8ClampedArray }, x: number, y: number, w = TILE_W): number =>
  t.data[(y * w + x) * 4 + 3]!;

describe('seededRandom', () => {
  it('is deterministic and in [0, 1)', () => {
    const a = seededRandom(7);
    const b = seededRandom(7);
    for (let i = 0; i < 100; i++) {
      const v = a();
      expect(v).toBe(b());
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('valueNoise', () => {
  it('tiles in x: the last column flows into the first', () => {
    const w = 64;
    const h = 16;
    const n = valueNoise(w, h, 4, 2, seededRandom(1));
    // Between adjacent columns the field moves by at most one lattice step / (w / cells) × slope bound.
    let maxStep = 0;
    let maxWrap = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 1; x < w; x++) maxStep = Math.max(maxStep, Math.abs(n[y * w + x]! - n[y * w + x - 1]!));
      maxWrap = Math.max(maxWrap, Math.abs(n[y * w]! - n[y * w + w - 1]!));
    }
    expect(maxWrap).toBeLessThanOrEqual(maxStep + 1e-6);
  });

  it('stays within 0..1', () => {
    const n = noiseField(TILE_W, TILE_H, seededRandom(3));
    for (const v of n) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });
});

describe('surfaceTile', () => {
  it('is deterministic per world and differs between seeds', () => {
    const a = surfaceTile('earth', 5);
    const b = surfaceTile('earth', 5);
    const c = surfaceTile('earth', 6);
    expect(a.data).toEqual(b.data);
    expect(a.data).not.toEqual(c.data);
  });

  it('is fully opaque and uses at least three colours on every world', () => {
    for (const { id } of WORLDS) {
      const t = surfaceTile(id);
      const colours = new Set<number>();
      for (let y = 0; y < TILE_H; y++) {
        for (let x = 0; x < TILE_W; x++) {
          expect(alpha(t, x, y)).toBe(255);
          colours.add(rgb(t, x, y));
        }
      }
      expect(colours.size).toBeGreaterThanOrEqual(3);
    }
  });

  it('gives Earth a sea-to-land mix rather than one dominant band', () => {
    const t = surfaceTile('earth');
    let land = 0;
    for (let y = 0; y < TILE_H; y++)
      for (let x = 0; x < TILE_W; x++) if ([0x2f6b35, 0x8c7a46].includes(rgb(t, x, y))) land++;
    const share = land / (TILE_W * TILE_H);
    expect(share).toBeGreaterThan(0.15);
    expect(share).toBeLessThan(0.6);
  });

  it('puts a polar cap on Mars only, along the top rows', () => {
    const mars = surfaceTile('mars');
    const earth = surfaceTile('earth');
    let capTop = 0;
    let capLow = 0;
    for (let x = 0; x < TILE_W; x++) {
      if (rgb(mars, x, 0) === MARS_CAP) capTop++;
      if (rgb(mars, x, TILE_H - 1) === MARS_CAP) capLow++;
      expect(rgb(earth, x, 0)).not.toBe(MARS_CAP);
    }
    expect(capTop).toBe(TILE_W);
    expect(capLow).toBe(0);
  });
});

describe('cloudTile', () => {
  it('is null for the Moon and partly transparent elsewhere', () => {
    expect(cloudTile('moon')).toBeNull();
    for (const id of ['earth', 'mars'] as const) {
      const t = cloudTile(id)!;
      let clear = 0;
      let cloud = 0;
      for (let y = 0; y < TILE_H; y++) for (let x = 0; x < TILE_W; x++) alpha(t, x, y) === 0 ? clear++ : cloud++;
      expect(clear).toBeGreaterThan(cloud);
      expect(cloud).toBeGreaterThan(0);
    }
  });
});
