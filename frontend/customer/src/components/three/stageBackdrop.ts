export type StageBackdropId = 'track-garage' | 'bright-studio';

export interface StageBackdropScene {
  id: StageBackdropId;
  label: string;
  imageUrl: string;
  objectPositionDesktop: string;
  objectPositionMobile: string;
  tone: 'dark' | 'light';
  shadowOpacity: number;
  contactShadowOpacity: number;
  fallbackColor: string;
  sourceNote: string;
}

export const STAGE_BACKDROPS: readonly StageBackdropScene[] = [
  {
    id: 'track-garage',
    label: 'Garage đường đua',
    imageUrl: '/backdrops/track-garage.webp',
    objectPositionDesktop: '50% 54%',
    objectPositionMobile: '50% 56%',
    tone: 'dark',
    shadowOpacity: 0.42,
    contactShadowOpacity: 0.82,
    fallbackColor: '#101112',
    sourceNote:
      'Empty concrete motorsport pit-box garage interior looking toward twilight racetrack horizon (1600x900 WebP).',
  },
  {
    id: 'bright-studio',
    label: 'Studio sáng',
    imageUrl: '/backdrops/bright-studio.webp',
    objectPositionDesktop: '50% 62%',
    objectPositionMobile: '50% 58%',
    tone: 'light',
    shadowOpacity: 0.24,
    contactShadowOpacity: 0.64,
    fallbackColor: '#e4e8ee',
    sourceNote:
      'Empty neutral light-grey automotive photography cyclorama studio with overhead softbox lighting (1600x900 WebP).',
  },
] as const;

export const DEFAULT_DETAIL_BACKDROP_ID: StageBackdropId = 'track-garage';
export const DEFAULT_CONFIGURATOR_BACKDROP_ID: StageBackdropId = 'bright-studio';

export function getStageBackdropById(id: StageBackdropId): StageBackdropScene {
  return STAGE_BACKDROPS.find((scene) => scene.id === id) ?? STAGE_BACKDROPS[0];
}

/**
 * Preload and decode a backdrop image off-DOM before swapping layers.
 * Resolves `true` only after load + decode with `naturalWidth > 0`; `false` on any error.
 */
export function preloadAndDecodeBackdrop(url: string): Promise<boolean> {
  if (!url || typeof Image === 'undefined') {
    return Promise.resolve(false);
  }

  return new Promise<boolean>((resolve) => {
    let settled = false;
    const img = new Image();
    img.decoding = 'async';

    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      img.onload = null;
      img.onerror = null;
      resolve(ok);
    };

    const verifyAndDecode = () => {
      if (img.naturalWidth <= 0) {
        finish(false);
        return;
      }
      if (typeof img.decode === 'function') {
        img
          .decode()
          .then(() => finish(img.naturalWidth > 0))
          .catch(() => finish(false));
      } else {
        finish(true);
      }
    };

    img.onload = verifyAndDecode;
    img.onerror = () => finish(false);
    img.src = url;

    if (img.complete && img.naturalWidth > 0) {
      verifyAndDecode();
    }
  });
}

export type StageBackdropStatus = 'ready' | 'loading' | 'error';

export interface BackdropTransitionState {
  displayedId: StageBackdropId | null;
  incomingId: StageBackdropId | null;
  incomingVisible: boolean;
  status: StageBackdropStatus;
}

export const BACKDROP_CROSSFADE_MS = 240;
export const BACKDROP_SAFETY_TIMEOUT_MS = 320;

export interface BackdropSwapCallbacks {
  onState: (next: BackdropTransitionState) => void;
  onAvailabilityChange?: (hasActiveImage: boolean) => void;
  preload?: (url: string) => Promise<boolean>;
  scheduleFrame?: (cb: () => void) => number;
  cancelFrame?: (id: number) => void;
  setTimer?: (cb: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimer?: (id: ReturnType<typeof setTimeout>) => void;
}

/**
 * Coordinates monotonic preloaded backdrop swaps so rapid switches always settle
 * on the latest requested scene and `reducedMotion` swaps immediately.
 */
export function createBackdropSwapCoordinator(callbacks: BackdropSwapCallbacks) {
  let latestSeq = 0;
  let frameA: number | null = null;
  let frameB: number | null = null;
  let safetyTimer: ReturnType<typeof setTimeout> | null = null;
  let current: BackdropTransitionState = {
    displayedId: null,
    incomingId: null,
    incomingVisible: false,
    status: 'loading',
  };

  const preload = callbacks.preload ?? preloadAndDecodeBackdrop;
  const scheduleFrame =
    callbacks.scheduleFrame ??
    ((cb: () => void) =>
      typeof requestAnimationFrame === 'function'
        ? requestAnimationFrame(cb)
        : (setTimeout(cb, 0) as unknown as number));
  const cancelFrame =
    callbacks.cancelFrame ??
    ((id: number) => {
      if (typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(id);
      } else {
        clearTimeout(id as unknown as ReturnType<typeof setTimeout>);
      }
    });
  const setTimer = callbacks.setTimer ?? setTimeout;
  const clearTimer = callbacks.clearTimer ?? clearTimeout;

  const clearPendingAnimations = () => {
    if (frameA !== null) {
      cancelFrame(frameA);
      frameA = null;
    }
    if (frameB !== null) {
      cancelFrame(frameB);
      frameB = null;
    }
    if (safetyTimer !== null) {
      clearTimer(safetyTimer);
      safetyTimer = null;
    }
  };

  const emit = (next: BackdropTransitionState) => {
    current = next;
    callbacks.onState(next);
  };

  const commitIncoming = (reqSeq: number, targetId: StageBackdropId) => {
    if (reqSeq !== latestSeq) return;
    clearPendingAnimations();
    emit({
      displayedId: targetId,
      incomingId: null,
      incomingVisible: false,
      status: 'ready',
    });
    callbacks.onAvailabilityChange?.(true);
  };

  const request = async (targetId: StageBackdropId, reducedMotion: boolean): Promise<void> => {
    const reqSeq = ++latestSeq;
    clearPendingAnimations();

    if (current.displayedId === targetId && current.status === 'ready') {
      if (current.incomingId !== null || current.incomingVisible) {
        emit({
          displayedId: targetId,
          incomingId: null,
          incomingVisible: false,
          status: 'ready',
        });
      }
      callbacks.onAvailabilityChange?.(true);
      return;
    }

    emit({
      displayedId: current.displayedId,
      incomingId: null,
      incomingVisible: false,
      status: 'loading',
    });

    const scene = getStageBackdropById(targetId);
    const loaded = await preload(scene.imageUrl);
    if (reqSeq !== latestSeq) return;

    if (!loaded) {
      emit({
        displayedId: null,
        incomingId: null,
        incomingVisible: false,
        status: 'error',
      });
      callbacks.onAvailabilityChange?.(false);
      return;
    }

    if (reducedMotion) {
      commitIncoming(reqSeq, targetId);
      return;
    }

    emit({
      displayedId: current.displayedId,
      incomingId: targetId,
      incomingVisible: false,
      status: 'loading',
    });
    callbacks.onAvailabilityChange?.(true);

    frameA = scheduleFrame(() => {
      if (reqSeq !== latestSeq) return;
      frameB = scheduleFrame(() => {
        if (reqSeq !== latestSeq) return;
        emit({
          displayedId: current.displayedId,
          incomingId: targetId,
          incomingVisible: true,
          status: 'loading',
        });
      });
    });

    safetyTimer = setTimer(() => {
      commitIncoming(reqSeq, targetId);
    }, BACKDROP_SAFETY_TIMEOUT_MS);
  };

  const notifyTransitionEnd = (targetId: StageBackdropId) => {
    if (current.incomingId === targetId && current.incomingVisible) {
      commitIncoming(latestSeq, targetId);
    }
  };

  const notifyRenderError = () => {
    latestSeq += 1;
    clearPendingAnimations();
    emit({
      displayedId: null,
      incomingId: null,
      incomingVisible: false,
      status: 'error',
    });
    callbacks.onAvailabilityChange?.(false);
  };

  const dispose = () => {
    latestSeq += 1;
    clearPendingAnimations();
  };

  return {
    request,
    notifyTransitionEnd,
    notifyRenderError,
    dispose,
    getCurrentSeq: () => latestSeq,
    getState: () => current,
  };
}
