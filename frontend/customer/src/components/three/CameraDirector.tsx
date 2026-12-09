'use client';

import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { Asset3DCameraPreset } from '../../services/apiClient';

interface CameraDirectorProps {
  activePreset: Asset3DCameraPreset;
  autoRotate: boolean;
  reducedMotion: boolean;
  resetCounter: number;
}

function getResponsiveStudioFov(preset: Asset3DCameraPreset, viewportWidth: number): number {
  // Keep interior view true to preset; widen exterior framing slightly on compact mobile canvases
  if (preset.code === 'INTERIOR') return preset.fov;
  if (viewportWidth < 520) return Math.min(preset.fov + 7, 50);
  if (viewportWidth < 900) return Math.min(preset.fov + 3, 46);
  return preset.fov;
}

export function CameraDirector({
  activePreset,
  autoRotate,
  reducedMotion,
  resetCounter,
}: CameraDirectorProps) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const { camera, gl, size } = useThree();
  const desiredPos = useRef(new THREE.Vector3(...activePreset.position));
  const desiredTarget = useRef(new THREE.Vector3(...activePreset.target));
  const desiredFov = useRef(getResponsiveStudioFov(activePreset, size.width));
  const initialized = useRef(false);
  const isTransitioning = useRef(false);
  const lastPresetKeyRef = useRef<string>('');

  const presetKey = `${activePreset.code}|${activePreset.position.join(',')}|${activePreset.target.join(',')}|${activePreset.fov}|${resetCounter}`;

  // Only start a camera glide when the preset coordinates or explicit resetCounter actually change.
  // Re-renders from paint/option updates or door toggles never disturb the user's current camera angle.
  useEffect(() => {
    if (initialized.current && lastPresetKeyRef.current === presetKey) {
      return;
    }
    lastPresetKeyRef.current = presetKey;

    desiredPos.current.set(...activePreset.position);
    desiredTarget.current.set(...activePreset.target);
    desiredFov.current = getResponsiveStudioFov(activePreset, size.width);

    if (!initialized.current && controlsRef.current) {
      camera.position.copy(desiredPos.current);
      controlsRef.current.target.copy(desiredTarget.current);
      if (camera instanceof THREE.PerspectiveCamera) {
        camera.fov = desiredFov.current;
        camera.updateProjectionMatrix();
      }
      controlsRef.current.update();
      initialized.current = true;
      return;
    }

    isTransitioning.current = true;
  }, [presetKey, activePreset, camera, size.width]);

  // Yield camera control back to the user the instant pointer drag or zoom wheel starts
  useEffect(() => {
    const dom = gl.domElement;
    if (!dom) return;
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

  // Adjust FOV smoothly on viewport width change without overriding user orbit position/target
  useEffect(() => {
    const nextFov = getResponsiveStudioFov(activePreset, size.width);
    desiredFov.current = nextFov;
    if (!isTransitioning.current && camera instanceof THREE.PerspectiveCamera) {
      camera.fov = nextFov;
      camera.updateProjectionMatrix();
    }
  }, [activePreset, size.width, camera]);

  useFrame((_, delta) => {
    if (!isTransitioning.current || !controlsRef.current) return;

    if (reducedMotion) {
      camera.position.copy(desiredPos.current);
      controlsRef.current.target.copy(desiredTarget.current);
      if (camera instanceof THREE.PerspectiveCamera) {
        camera.fov = desiredFov.current;
        camera.updateProjectionMatrix();
      }
      controlsRef.current.update();
      isTransitioning.current = false;
      return;
    }

    const alpha = 1 - Math.exp(-6.8 * Math.min(delta, 0.1));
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
      target={activePreset.target}
      enableDamping
      dampingFactor={0.07}
      autoRotate={autoRotate && !reducedMotion}
      autoRotateSpeed={0.8}
      minDistance={2.1}
      maxDistance={9.5}
      minPolarAngle={0.18}
      maxPolarAngle={Math.PI / 2 - 0.03}
      onStart={() => {
        isTransitioning.current = false;
      }}
    />
  );
}
