'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  createBackdropSwapCoordinator,
  getStageBackdropById,
  type BackdropTransitionState,
  type StageBackdropId,
} from './stageBackdrop';
import styles from './StageBackdrop.module.css';

export interface StageBackdropLayerProps {
  backdropId: StageBackdropId;
  reducedMotion: boolean;
  fallbackBackground?: string;
  onAvailabilityChange?: (hasActiveImage: boolean) => void;
}

function getImageStyle(backdropId: StageBackdropId): CSSProperties {
  const scene = getStageBackdropById(backdropId);
  return {
    '--backdrop-pos-desktop': scene.objectPositionDesktop,
    '--backdrop-pos-mobile': scene.objectPositionMobile,
  } as CSSProperties;
}

export function StageBackdropLayer({
  backdropId,
  reducedMotion,
  fallbackBackground,
  onAvailabilityChange,
}: StageBackdropLayerProps) {
  const [transition, setTransition] = useState<BackdropTransitionState>({
    displayedId: null,
    incomingId: null,
    incomingVisible: false,
    status: 'loading',
  });

  const availabilityCallbackRef = useRef(onAvailabilityChange);
  availabilityCallbackRef.current = onAvailabilityChange;

  const requestSeqRef = useRef(0);
  const coordinatorRef = useRef<ReturnType<typeof createBackdropSwapCoordinator> | null>(null);

  if (!coordinatorRef.current) {
    coordinatorRef.current = createBackdropSwapCoordinator({
      onState: setTransition,
      onAvailabilityChange: (hasActive) => availabilityCallbackRef.current?.(hasActive),
    });
  }

  useEffect(() => {
    const coordinator = coordinatorRef.current!;
    return () => {
      coordinator.dispose();
    };
  }, []);

  useEffect(() => {
    const coordinator = coordinatorRef.current!;
    requestSeqRef.current = coordinator.getCurrentSeq() + 1;
    void coordinator.request(backdropId, reducedMotion);
  }, [backdropId, reducedMotion]);

  const requestedScene = getStageBackdropById(backdropId);
  const displayedScene = transition.displayedId ? getStageBackdropById(transition.displayedId) : null;
  const incomingScene = transition.incomingId ? getStageBackdropById(transition.incomingId) : null;

  const containerStyle: CSSProperties = {
    backgroundColor: fallbackBackground ?? requestedScene.fallbackColor,
  };

  return (
    <div
      aria-hidden="true"
      data-testid="stage-backdrop-layer"
      data-backdrop-active={transition.displayedId ?? 'fallback'}
      data-backdrop-requested={backdropId}
      data-backdrop-status={transition.status}
      className={styles.layer}
      style={containerStyle}
    >
      {displayedScene && (
        <img
          key={`active-${displayedScene.id}`}
          src={displayedScene.imageUrl}
          alt=""
          draggable={false}
          decoding="async"
          className={styles.image}
          style={getImageStyle(displayedScene.id)}
          onError={() => coordinatorRef.current?.notifyRenderError()}
        />
      )}

      {incomingScene && (
        <img
          key={`incoming-${incomingScene.id}`}
          src={incomingScene.imageUrl}
          alt=""
          draggable={false}
          decoding="async"
          className={`${styles.image} ${styles.incoming} ${
            transition.incomingVisible ? styles.incomingVisible : ''
          }`}
          style={getImageStyle(incomingScene.id)}
          onTransitionEnd={(event) => {
            if (event.propertyName === 'opacity') {
              coordinatorRef.current?.notifyTransitionEnd(incomingScene.id);
            }
          }}
          onError={() => coordinatorRef.current?.notifyRenderError()}
        />
      )}
    </div>
  );
}
