'use client';

import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { CameraViewTuple } from '../../../lib/vehicleShowroomCatalog';

export type PorscheCameraPresetId = 'overview' | 'front' | 'side' | 'rear' | 'top';

export interface PorscheCameraPreset {
  id: PorscheCameraPresetId;
  label: string;
  shortLabel: string;
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}

export const PORSCHE_CAMERA_PRESETS: readonly PorscheCameraPreset[] = [
  {
    id: 'overview',
    label: 'Toàn cảnh',
    shortLabel: 'Overview',
    position: [4.35, 1.8, 4.55],
    target: [0, 0.52, 0],
    fov: 38,
  },
  {
    id: 'front',
    label: 'Đầu xe',
    shortLabel: 'Front',
    position: [0, 1.28, 5.15],
    target: [0, 0.52, 0],
    fov: 36,
  },
  {
    id: 'side',
    label: 'Thân xe',
    shortLabel: 'Side',
    position: [5.45, 1.32, 0.08],
    target: [0, 0.52, 0],
    fov: 35,
  },
  {
    id: 'rear',
    label: 'Đuôi xe',
    shortLabel: 'Rear',
    position: [0, 1.38, -5.2],
    target: [0, 0.55, 0],
    fov: 36,
  },
  {
    id: 'top',
    label: 'Trên cao',
    shortLabel: 'Top',
    position: [0.01, 6.25, 0.85],
    target: [0, 0.35, 0],
    fov: 38,
  },
] as const;

export interface CameraFocusTarget {
  id: string;
  seq?: number;
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}

export interface CameraRigProps {
  activePresetId: PorscheCameraPresetId;
  initialOverviewCamera?: CameraViewTuple;
  focusTarget?: CameraFocusTarget | null;
  restoreCounter?: number;
  autoRotate: boolean;
  resetCounter: number;
  reducedMotion: boolean;
}

function getResponsiveFov(baseFov: number, viewportWidth: number): number {
  if (viewportWidth < 640) return baseFov + 10;
  if (viewportWidth < 1024) return baseFov + 5;
  return baseFov;
}

export function CameraRig({
  activePresetId,
  initialOverviewCamera,
  focusTarget = null,
  restoreCounter = 0,
  autoRotate,
  resetCounter,
  reducedMotion,
}: CameraRigProps) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const { camera, gl, size } = useThree();

  const rawPreset =
    PORSCHE_CAMERA_PRESETS.find((item) => item.id === activePresetId) ?? PORSCHE_CAMERA_PRESETS[0];
  const preset =
    activePresetId === 'overview' && initialOverviewCamera
      ? {
          ...rawPreset,
          position: initialOverviewCamera.position,
          target: initialOverviewCamera.target,
          fov: initialOverviewCamera.fov,
        }
      : rawPreset;

  const desiredPos = useRef(new THREE.Vector3(...preset.position));
  const desiredTarget = useRef(new THREE.Vector3(...preset.target));
  const desiredFov = useRef(getResponsiveFov(preset.fov, size.width));
  const initialized = useRef(false);
  const isTransitioning = useRef(false);

  const savedViewRef = useRef<{
    position: THREE.Vector3;
    target: THREE.Vector3;
    fov: number;
  } | null>(null);
  const prevPresetIdRef = useRef<PorscheCameraPresetId>(activePresetId);
  const prevResetCounterRef = useRef<number>(resetCounter);
  const prevRestoreCounterRef = useRef<number>(restoreCounter);
  const prevFocusKeyRef = useRef<string | null>(
    focusTarget ? `${focusTarget.id}::${focusTarget.seq ?? 0}` : null,
  );

  // Immediately yield control back to the user on any pointer drag or wheel interaction
  useEffect(() => {
    const dom = gl.domElement;
    const cancelTransition = () => {
      isTransitioning.current = false;
    };
    dom.addEventListener('pointerdown', cancelTransition, { passive: true });
    dom.addEventListener('wheel', cancelTransition, { passive: true });
    return () => {
      dom.removeEventListener('pointerdown', cancelTransition);
      dom.removeEventListener('wheel', cancelTransition);
    };
  }, [gl]);

  const snapImmediate = () => {
    if (!controlsRef.current) return;
    camera.position.copy(desiredPos.current);
    controlsRef.current.target.copy(desiredTarget.current);
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = desiredFov.current;
      camera.updateProjectionMatrix();
    }
    controlsRef.current.update();
    isTransitioning.current = false;
  };

  // Trigger smooth camera transition for preset, reset, hotspot focus, or previous-view restore
  useEffect(() => {
    const presetChanged = prevPresetIdRef.current !== activePresetId;
    const resetTriggered = prevResetCounterRef.current !== resetCounter;
    const restoreTriggered = prevRestoreCounterRef.current !== restoreCounter;
    const nextFocusKey = focusTarget ? `${focusTarget.id}::${focusTarget.seq ?? 0}` : null;
    const enteringHotspot = prevFocusKeyRef.current === null && nextFocusKey !== null;
    const hotspotChanged = prevFocusKeyRef.current !== nextFocusKey;

    prevPresetIdRef.current = activePresetId;
    prevResetCounterRef.current = resetCounter;
    prevRestoreCounterRef.current = restoreCounter;
    prevFocusKeyRef.current = nextFocusKey;

    if (!initialized.current && controlsRef.current) {
      if (focusTarget) {
        desiredPos.current.set(...focusTarget.position);
        desiredTarget.current.set(...focusTarget.target);
        desiredFov.current = getResponsiveFov(focusTarget.fov, size.width);
      } else {
        desiredPos.current.set(...preset.position);
        desiredTarget.current.set(...preset.target);
        desiredFov.current = getResponsiveFov(preset.fov, size.width);
      }
      snapImmediate();
      initialized.current = true;
      return;
    }

    if (focusTarget && (enteringHotspot || hotspotChanged)) {
      if (enteringHotspot) {
        const currentFov =
          camera instanceof THREE.PerspectiveCamera ? camera.fov : getResponsiveFov(preset.fov, size.width);
        savedViewRef.current = {
          position: camera.position.clone(),
          target: controlsRef.current
            ? controlsRef.current.target.clone()
            : new THREE.Vector3(...preset.target),
          fov: currentFov,
        };
      }
      desiredPos.current.set(...focusTarget.position);
      desiredTarget.current.set(...focusTarget.target);
      desiredFov.current = getResponsiveFov(focusTarget.fov, size.width);
      isTransitioning.current = true;
      if (reducedMotion) snapImmediate();
      return;
    }

    if (!focusTarget && restoreTriggered && savedViewRef.current) {
      const restored = savedViewRef.current;
      savedViewRef.current = null;
      desiredPos.current.copy(restored.position);
      desiredTarget.current.copy(restored.target);
      desiredFov.current = restored.fov;
      isTransitioning.current = true;
      if (reducedMotion) snapImmediate();
      return;
    }

    if (presetChanged || resetTriggered) {
      savedViewRef.current = null;
      desiredPos.current.set(...preset.position);
      desiredTarget.current.set(...preset.target);
      desiredFov.current = getResponsiveFov(preset.fov, size.width);
      isTransitioning.current = true;
      if (reducedMotion) snapImmediate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset, activePresetId, resetCounter, focusTarget, restoreCounter, reducedMotion, camera]);

  // Keep responsive FOV balanced when resizing across Desktop / Tablet / Mobile
  useEffect(() => {
    const baseFov = focusTarget ? focusTarget.fov : preset.fov;
    const nextFov = getResponsiveFov(baseFov, size.width);
    desiredFov.current = nextFov;
    if (!isTransitioning.current && camera instanceof THREE.PerspectiveCamera) {
      camera.fov = nextFov;
      camera.updateProjectionMatrix();
    }
  }, [preset.fov, focusTarget, size.width, camera]);

  useFrame((_, delta) => {
    if (!isTransitioning.current || !controlsRef.current) return;

    if (reducedMotion) {
      snapImmediate();
      return;
    }

    const alpha = 1 - Math.exp(-6.5 * Math.min(delta, 0.1));
    camera.position.lerp(desiredPos.current, alpha);
    controlsRef.current.target.lerp(desiredTarget.current, alpha);

    if (camera instanceof THREE.PerspectiveCamera && Math.abs(camera.fov - desiredFov.current) > 0.05) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, desiredFov.current, alpha);
      camera.updateProjectionMatrix();
    }

    controlsRef.current.update();

    const fovSettled =
      !(camera instanceof THREE.PerspectiveCamera) || Math.abs(camera.fov - desiredFov.current) < 0.1;

    if (
      camera.position.distanceTo(desiredPos.current) < 0.02 &&
      controlsRef.current.target.distanceTo(desiredTarget.current) < 0.02 &&
      fovSettled
    ) {
      isTransitioning.current = false;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      target={preset.target}
      enableDamping
      dampingFactor={0.08}
      enablePan={false}
      autoRotate={autoRotate && !reducedMotion && !focusTarget}
      autoRotateSpeed={0.65}
      minDistance={focusTarget ? 1.35 : 2.35}
      maxDistance={9.5}
      minPolarAngle={0.12}
      maxPolarAngle={Math.PI / 2 - 0.04}
      onStart={() => {
        isTransitioning.current = false;
      }}
    />
  );
}
