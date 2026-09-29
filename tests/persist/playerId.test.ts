import { describe, expect, it } from 'vitest';
import { isPlayerId, newPlayerId } from '../../src/persist/playerId';

describe('newPlayerId', () => {
  it('makes a v4 UUID', () => {
    const id = newPlayerId();
    expect(isPlayerId(id)).toBe(true);
    expect(newPlayerId()).not.toBe(id);
  });

  it('falls back to getRandomValues outside secure contexts', () => {
    const c = { getRandomValues: <T extends ArrayBufferView | null>(a: T) => (new Uint8Array((a as Uint8Array).buffer).fill(0xff), a) };
    const id = newPlayerId(c as unknown as Crypto);
    expect(id).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff');
    expect(isPlayerId(id)).toBe(true);
  });
});

describe('isPlayerId', () => {
  it('rejects anything that is not a lowercase v4 UUID', () => {
    expect(isPlayerId(null)).toBe(false);
    expect(isPlayerId('')).toBe(false);
    expect(isPlayerId('not-a-uuid')).toBe(false);
    expect(isPlayerId('FFFFFFFF-FFFF-4FFF-BFFF-FFFFFFFFFFFF')).toBe(false);
  });
});
