import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { CameraPresetConfig } from '../data/pocOptions';

interface CameraDirectorProps {
  activePreset: CameraPresetConfig;
  autoRotate: boolean;
  reducedMotion: boolean;
  resetCounter: number;
}

export function CameraDirector({
  activePreset,
  autoRotate,
  reducedMotion,
  resetCounter,
}: CameraDirectorProps) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const { camera } = useThree();
  const desiredPos = useRef(new THREE.Vector3(...activePreset.position));
  const desiredTarget = useRef(new THREE.Vector3(...activePreset.target));
  const isTransitioning = useRef(false);

  useEffect(() => {
    desiredPos.current.set(...activePreset.position);
    desiredTarget.current.set(...activePreset.target);
    isTransitioning.current = true;
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = activePreset.fov;
      camera.updateProjectionMatrix();
    }
  }, [activePreset, resetCounter, camera]);

  useFrame((_, delta) => {
    if (!isTransitioning.current || !controlsRef.current) return;

    if (reducedMotion) {
      camera.position.copy(desiredPos.current);
      controlsRef.current.target.copy(desiredTarget.current);
      controlsRef.current.update();
      isTransitioning.current = false;
      return;
    }

    const alpha = 1 - Math.exp(-5.5 * Math.min(delta, 0.1));
    camera.position.lerp(desiredPos.current, alpha);
    controlsRef.current.target.lerp(desiredTarget.current, alpha);
    controlsRef.current.update();

    if (
      camera.position.distanceTo(desiredPos.current) < 0.02 &&
      controlsRef.current.target.distanceTo(desiredTarget.current) < 0.02
    ) {
      isTransitioning.current = false;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.07}
      autoRotate={autoRotate && !reducedMotion}
      autoRotateSpeed={0.85}
      minDistance={2.2}
      maxDistance={9.5}
      minPolarAngle={0.18}
      maxPolarAngle={Math.PI / 2 - 0.03}
      onStart={() => {
        isTransitioning.current = false;
      }}
    />
  );
}
