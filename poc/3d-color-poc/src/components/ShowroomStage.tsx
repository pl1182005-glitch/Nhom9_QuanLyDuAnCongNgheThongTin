import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { ContactShadows, Environment, Html, Lightformer, useProgress } from '@react-three/drei';
import * as THREE from 'three';
import type { Asset3DMetadata, CameraPresetConfig } from '../data/pocOptions';
import type { PaintTargetState } from '../engine/paintEngine';
import { CarModelRig } from './CarModelRig';
import { CameraDirector } from './CameraDirector';

export type QualityTier = 'Low' | 'Medium' | 'High';

interface ShowroomStageProps {
  metadata: Asset3DMetadata;
  paintTarget: PaintTargetState;
  caliperHex: string;
  rimHex: string;
  interiorHex: string;
  showRearWing: boolean;
  headlightsOn: boolean;
  isNightMode: boolean;
  autoRotate: boolean;
  quality: QualityTier;
  activeCamera: CameraPresetConfig;
  resetCounter: number;
  reducedMotion: boolean;
  webglSupported: boolean;
  onModelLoaded: () => void;
}

function LoaderOverlay() {
  const { progress } = useProgress();
  return (
    <Html center>
      <div className="flex flex-col items-center gap-2 rounded border border-[#BFC3C9]/20 bg-[#141518]/90 px-5 py-3 text-xs tracking-widest text-[#F5F5F5] uppercase backdrop-blur">
        <span>Đang tải mô hình 3D...</span>
        <span className="font-mono text-[#D71920]">{Math.round(progress)}%</span>
      </div>
    </Html>
  );
}

export function ShowroomStage({
  metadata,
  paintTarget,
  caliperHex,
  rimHex,
  interiorHex,
  showRearWing,
  headlightsOn,
  isNightMode,
  autoRotate,
  quality,
  activeCamera,
  resetCounter,
  reducedMotion,
  webglSupported,
  onModelLoaded,
}: ShowroomStageProps) {
  if (!webglSupported) {
    return (
      <div className="relative flex h-full w-full items-center justify-center bg-[#08090B]">
        <img
          src={metadata.fallbackImageUrl}
          alt="AUTO360 2D Studio Fallback"
          className="max-h-full max-w-full object-contain"
        />
      </div>
    );
  }

  const dpr: [number, number] =
    quality === 'Low' ? [1, 1] : quality === 'Medium' ? [1, 1.5] : [1, 2];
  const envResolution = quality === 'Low' ? 128 : quality === 'Medium' ? 256 : 512;
  const bgColor = isNightMode ? '#08090B' : '#1E2127';
  const floorColor = isNightMode ? '#0D0E12' : '#262A31';

  return (
    <Canvas
      shadows={quality !== 'Low'}
      dpr={dpr}
      camera={{ position: activeCamera.position, fov: activeCamera.fov, near: 0.1, far: 80 }}
      gl={{
        antialias: quality !== 'Low',
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: isNightMode ? 1.05 : 1.28,
      }}
    >
      <color attach="background" args={[bgColor]} />
      <fog attach="fog" args={[bgColor, 10, 26]} />

      <ambientLight intensity={isNightMode ? 0.25 : 0.55} />
      <directionalLight
        position={[6, 9, 6]}
        intensity={isNightMode ? 1.35 : 2.2}
        castShadow={quality !== 'Low'}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />
      <spotLight
        position={[-6, 7, -5]}
        angle={0.45}
        penumbra={0.8}
        intensity={isNightMode ? 1.1 : 0.7}
        color="#d7e4ff"
      />

      {/* Self-contained procedural Studio HDRI Lightformers (zero external CDN dependency) */}
      <Environment resolution={envResolution} frames={1}>
        <Lightformer
          form="rect"
          intensity={isNightMode ? 2.6 : 4.2}
          position={[0, 6, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[10, 4, 1]}
          color="#ffffff"
        />
        <Lightformer
          form="rect"
          intensity={isNightMode ? 1.8 : 2.8}
          position={[7, 2.5, 2]}
          rotation={[0, -Math.PI / 2, 0]}
          scale={[8, 2.2, 1]}
          color="#f4f7ff"
        />
        <Lightformer
          form="rect"
          intensity={isNightMode ? 1.4 : 2.2}
          position={[-7, 2.5, -2]}
          rotation={[0, Math.PI / 2, 0]}
          scale={[8, 2.2, 1]}
          color="#ffe6e6"
        />
        <Lightformer
          form="ring"
          intensity={1.5}
          position={[0, 4, -8]}
          scale={4}
          color="#D71920"
        />
      </Environment>

      {/* Luxury Showroom Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, 0]} receiveShadow>
        <circleGeometry args={[18, 64]} />
        <meshStandardMaterial color={floorColor} roughness={0.35} metalness={0.25} />
      </mesh>

      {quality !== 'Low' && (
        <ContactShadows
          position={[0, 0.001, 0]}
          opacity={isNightMode ? 0.85 : 0.6}
          scale={12}
          blur={2.1}
          far={3.5}
          frames={quality === 'High' ? Infinity : 1}
        />
      )}

      <Suspense fallback={<LoaderOverlay />}>
        <CarModelRig
          metadata={metadata}
          paintTarget={paintTarget}
          caliperHex={caliperHex}
          rimHex={rimHex}
          interiorHex={interiorHex}
          showRearWing={showRearWing}
          headlightsOn={headlightsOn}
          reducedMotion={reducedMotion}
          onModelLoaded={onModelLoaded}
        />
      </Suspense>

      <CameraDirector
        activePreset={activeCamera}
        autoRotate={autoRotate}
        reducedMotion={reducedMotion}
        resetCounter={resetCounter}
      />
    </Canvas>
  );
}
