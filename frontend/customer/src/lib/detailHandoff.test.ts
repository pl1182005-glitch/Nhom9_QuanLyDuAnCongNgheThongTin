import { beforeEach, describe, expect, it } from 'vitest';
import {
  captureCarDetailHandoff,
  clearCarDetailHandoff,
  consumeCarDetailHandoff,
  matchesHandoffImage,
  normalizeMediaPath,
} from './detailHandoff';

describe('detailHandoff', () => {
  beforeEach(() => {
    clearCarDetailHandoff();
  });

  it('captures and consumes matching slug handoff once inside TTL', () => {
    captureCarDetailHandoff({
      slug: 'bmw-m4-competition',
      imageUrl: '/storage/images/bmw/m4-competition/front-three-quarter.webp',
      rect: { left: 120, top: 200, width: 420, height: 240 },
      timestamp: 10_000,
    });

    const consumed = consumeCarDetailHandoff('bmw-m4-competition', 10_500);
    expect(consumed).not.toBeNull();
    expect(consumed?.rect.width).toBe(420);

    // One-shot consumption clears subsequent reads
    expect(consumeCarDetailHandoff('bmw-m4-competition', 10_600)).toBeNull();
  });

  it('returns null for mismatched slug or expired TTL', () => {
    captureCarDetailHandoff({
      slug: 'bmw-m4-competition',
      imageUrl: '/storage/images/bmw/m4-competition/hero.webp',
      rect: { left: 10, top: 20, width: 300, height: 180 },
      timestamp: 1_000,
    });
    expect(consumeCarDetailHandoff('lamborghini-revuelto', 1_200)).toBeNull();

    captureCarDetailHandoff({
      slug: 'bmw-m4-competition',
      imageUrl: '/storage/images/bmw/m4-competition/hero.webp',
      rect: { left: 10, top: 20, width: 300, height: 180 },
      timestamp: 1_000,
    });
    expect(consumeCarDetailHandoff('bmw-m4-competition', 4_500)).toBeNull();
  });

  it('normalizes relative, absolute, and thumb paths when matching images', () => {
    expect(normalizeMediaPath('http://localhost:5173/storage/images/bmw/m4-competition/thumbs/side.webp?v=2')).toBe(
      '/storage/images/bmw/m4-competition/side.webp',
    );
    expect(
      matchesHandoffImage(
        '/storage/images/bmw/m4-competition/thumbs/side.webp',
        'http://localhost:5173/storage/images/bmw/m4-competition/side.webp',
      ),
    ).toBe(true);
    expect(
      matchesHandoffImage(
        '/storage/images/bmw/m4-competition/side.webp',
        '/storage/images/bmw/m4-competition/rear.webp',
      ),
    ).toBe(false);
  });
});
