import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BACKDROP_SAFETY_TIMEOUT_MS,
  createBackdropSwapCoordinator,
  DEFAULT_CONFIGURATOR_BACKDROP_ID,
  DEFAULT_DETAIL_BACKDROP_ID,
  getStageBackdropById,
  preloadAndDecodeBackdrop,
  STAGE_BACKDROPS,
  type BackdropTransitionState,
} from './stageBackdrop';

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

describe('stageBackdrop catalog, preloader, and transition coordinator', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('exposes expected defaults and catalog entries', () => {
    expect(DEFAULT_DETAIL_BACKDROP_ID).toBe('track-garage');
    expect(DEFAULT_CONFIGURATOR_BACKDROP_ID).toBe('bright-studio');
    expect(STAGE_BACKDROPS).toHaveLength(2);

    const track = getStageBackdropById('track-garage');
    expect(track.label).toBe('Garage đường đua');
    expect(track.imageUrl).toBe('/backdrops/track-garage.webp');
    expect(track.tone).toBe('dark');

    const studio = getStageBackdropById('bright-studio');
    expect(studio.label).toBe('Studio sáng');
    expect(studio.imageUrl).toBe('/backdrops/bright-studio.webp');
    expect(studio.tone).toBe('light');
  });

  it('preloadAndDecodeBackdrop resolves true only after load + decode with naturalWidth > 0', async () => {
    class MockImageSuccess {
      decoding = '';
      complete = false;
      naturalWidth = 0;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      private _src = '';
      set src(val: string) {
        this._src = val;
        queueMicrotask(() => {
          this.naturalWidth = 1600;
          this.complete = true;
          this.onload?.();
        });
      }
      get src() {
        return this._src;
      }
      decode() {
        return Promise.resolve();
      }
    }

    vi.stubGlobal('Image', MockImageSuccess);
    await expect(preloadAndDecodeBackdrop('/backdrops/track-garage.webp')).resolves.toBe(true);
  });

  it('preloadAndDecodeBackdrop resolves false on error, zero naturalWidth, or decode failure', async () => {
    class MockImageError {
      decoding = '';
      complete = false;
      naturalWidth = 0;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_val: string) {
        queueMicrotask(() => {
          this.onerror?.();
        });
      }
    }
    vi.stubGlobal('Image', MockImageError);
    await expect(preloadAndDecodeBackdrop('/backdrops/missing.webp')).resolves.toBe(false);

    class MockImageZeroWidth {
      decoding = '';
      complete = false;
      naturalWidth = 0;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_val: string) {
        queueMicrotask(() => {
          this.naturalWidth = 0;
          this.onload?.();
        });
      }
      decode() {
        return Promise.resolve();
      }
    }
    vi.stubGlobal('Image', MockImageZeroWidth);
    await expect(preloadAndDecodeBackdrop('/backdrops/empty.webp')).resolves.toBe(false);

    class MockImageDecodeReject {
      decoding = '';
      complete = false;
      naturalWidth = 1600;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_val: string) {
        queueMicrotask(() => {
          this.onload?.();
        });
      }
      decode() {
        return Promise.reject(new Error('decode failed'));
      }
    }
    vi.stubGlobal('Image', MockImageDecodeReject);
    await expect(preloadAndDecodeBackdrop('/backdrops/corrupt.webp')).resolves.toBe(false);
  });

  it('rapid-switch latest-wins ignores stale resolves and settles on latest selection', async () => {
    vi.useFakeTimers();

    const firstDeferred = createDeferred<boolean>();
    const secondDeferred = createDeferred<boolean>();
    const thirdDeferred = createDeferred<boolean>();

    const preload = vi.fn((url: string) => {
      if (preload.mock.calls.length === 1) return firstDeferred.promise;
      if (preload.mock.calls.length === 2) return secondDeferred.promise;
      return thirdDeferred.promise;
    });

    const states: BackdropTransitionState[] = [];
    const availability: boolean[] = [];

    const coordinator = createBackdropSwapCoordinator({
      preload,
      onState: (s) => states.push(s),
      onAvailabilityChange: (ok) => availability.push(ok),
      scheduleFrame: (cb) => {
        cb();
        return 1;
      },
      cancelFrame: () => {},
    });

    // Rapid sequence: track-garage -> bright-studio -> track-garage (third is latest)
    const p1 = coordinator.request('track-garage', false);
    const p2 = coordinator.request('bright-studio', false);
    const p3 = coordinator.request('track-garage', false);

    // Resolve latest first, then older stale ones out of order
    thirdDeferred.resolve(true);
    await p3;
    firstDeferred.resolve(true);
    await p1;
    secondDeferred.resolve(true);
    await p2;

    vi.advanceTimersByTime(BACKDROP_SAFETY_TIMEOUT_MS + 10);

    expect(coordinator.getState()).toEqual({
      displayedId: 'track-garage',
      incomingId: null,
      incomingVisible: false,
      status: 'ready',
    });
    expect(availability.at(-1)).toBe(true);
    expect(states.some((s) => s.displayedId === 'bright-studio' || s.incomingId === 'bright-studio')).toBe(false);
  });

  it('swaps immediately when reducedMotion is true without crossfade delay', async () => {
    const preload = vi.fn(async () => true);
    const availability: boolean[] = [];
    let latestState: BackdropTransitionState | null = null;

    const coordinator = createBackdropSwapCoordinator({
      preload,
      onState: (s) => {
        latestState = s;
      },
      onAvailabilityChange: (ok) => availability.push(ok),
    });

    await coordinator.request('bright-studio', true);

    expect(latestState).toEqual({
      displayedId: 'bright-studio',
      incomingId: null,
      incomingVisible: false,
      status: 'ready',
    });
    expect(availability).toEqual([true]);
  });

  it('transitions cleanly to error fallback when image preload fails', async () => {
    const preload = vi.fn(async () => false);
    const availability: boolean[] = [];

    const coordinator = createBackdropSwapCoordinator({
      preload,
      onState: () => {},
      onAvailabilityChange: (ok) => availability.push(ok),
    });

    await coordinator.request('track-garage', false);

    expect(coordinator.getState()).toEqual({
      displayedId: null,
      incomingId: null,
      incomingVisible: false,
      status: 'error',
    });
    expect(availability).toEqual([false]);
  });

  it('keeps rapid-switch sequence monotonic when a request transitions cleanly through crossfade completion', () => {
    vi.useFakeTimers();
    const preload = vi.fn(async () => true);
    const states: BackdropTransitionState[] = [];
    const coordinator = createBackdropSwapCoordinator({
      preload,
      onState: (s) => states.push(s),
      scheduleFrame: (cb) => {
        cb();
        return 1;
      },
      cancelFrame: () => {},
    });

    const req = coordinator.request('track-garage', false);
    return req.then(() => {
      // During crossfade, incomingId is set and incomingVisible becomes true via rAF
      expect(coordinator.getState()).toEqual({
        displayedId: null,
        incomingId: 'track-garage',
        incomingVisible: true,
        status: 'loading',
      });

      coordinator.notifyTransitionEnd('track-garage');
      expect(coordinator.getState()).toEqual({
        displayedId: 'track-garage',
        incomingId: null,
        incomingVisible: false,
        status: 'ready',
      });
    });
  });
});
