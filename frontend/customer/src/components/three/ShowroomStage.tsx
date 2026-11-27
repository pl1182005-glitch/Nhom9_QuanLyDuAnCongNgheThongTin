import { Component, Suspense, useEffect, useState, type ReactNode } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Html, Lightformer, useProgress } from '@react-three/drei';
import * as THREE from 'three';
import type { Asset3DCameraPreset, Asset3DDetailResponse } from '../../services/apiClient';
import type { PaintTargetState } from '../../engine/paintEngine';
import { CarModelRig } from './CarModelRig';
import { CameraDirector } from './CameraDirector';

export type QualityTier = 'Low' | 'Medium' | 'High';

interface ShowroomStageProps {
  asset: Asset3DDetailResponse;
  paintTarget: PaintTargetState;
  caliperHex: string;
  rimHex: string;
  interiorHex: string;
  selectedOptionCodes: Set<string>;
  headlightsOn: boolean;
  isNightMode: boolean;
  autoRotate: boolean;
  quality: QualityTier;
  activeCamera: Asset3DCameraPreset;
  resetCounter: number;
  reducedMotion: boolean;
  webglSupported: boolean;
  onModelLoaded?: () => void;
}

class ModelErrorBoundary extends Component<
  { children: ReactNode; onError: () => void },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    return this.state.hasError ? null : this.props.children;
  }
}

function StudioRendererSync({ exposure }: { exposure: number }) {
  const { gl } = useThree();
  useEffect(() => {
    gl.toneMappingExposure = exposure;
  }, [gl, exposure]);
  return null;
}

function LoaderOverlay() {
  const { progress } = useProgress();
  return (
    <Html center>
      <div className="flex flex-col items-center gap-2 rounded border border-[#BFC3C9]/20 bg-[#141518]/92 px-5 py-3 text-xs tracking-widest text-[#F5F5F5] uppercase backdrop-blur">
        <span>Đang tải mô hình 3D Studio...</span>
        <span className="font-mono-tabular text-[#D71920]">{Math.round(progress)}%</span>
      </div>
    </Html>
  );
}

export function ShowroomStage({
  asset,
  paintTarget,
  caliperHex,
  rimHex,
  interiorHex,
  selectedOptionCodes,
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
  const [canvasEl, setCanvasEl] = useState<HTMLCanvasElement | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [modelLoadFailed, setModelLoadFailed] = useState(false);
  const [remountKey, setRemountKey] = useState(0);

  // Reset error flag if switching to a different GLB asset
  useEffect(() => {
    setModelLoadFailed(false);
  }, [asset.glbPath]);

  // Properly attach and clean up WebGL context-loss listeners without leaking
  useEffect(() => {
    if (!canvasEl) return;
    const handleLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleRestored = () => {
      setContextLost(false);
    };
    canvasEl.addEventListener('webglcontextlost', handleLost);
    canvasEl.addEventListener('webglcontextrestored', handleRestored);
    return () => {
      canvasEl.removeEventListener('webglcontextlost', handleLost);
      canvasEl.removeEventListener('webglcontextrestored', handleRestored);
    };
  }, [canvasEl]);

  if (!webglSupported || modelLoadFailed) {
    return (
      <div className="relative flex h-full w-full flex-col items-center justify-center bg-[#08090B] p-6 text-center">
        <img
          src={asset.fallbackImageUrl}
          alt={asset.assetName}
          className="max-h-[70%] max-w-full object-contain"
        />
        <p className="mt-4 text-xs tracking-[0.14em] text-[#BFC3C9] uppercase">
          {modelLoadFailed
            ? 'Không thể tải tệp mô hình 3D — hiển thị ảnh studio 2D dự phòng.'
            : 'Thiết bị không hỗ trợ WebGL — hiển thị ảnh studio 2D dự phòng.'}
        </p>
      </div>
    );
  }

  const dpr: [number, number] =
    quality === 'Low' ? [1, 1] : quality === 'Medium' ? [1, 1.5] : [1, 2];
  const envResolution = quality === 'Low' ? 128 : quality === 'Medium' ? 256 : 512;
  const bgColor = isNightMode ? '#08090B' : '#1E2127';
  const floorColor = isNightMode ? '#0D0E12' : '#262A31';
  const exposure = isNightMode ? 1.05 : 1.28;
  const wingActive =
    selectedOptionCodes.has('EXT_REAR_WING_CARBON') || selectedOptionCodes.has('PKG_CARBON_SPORT');

  return (
    <div className="relative h-full w-full">
      <Canvas
        key={remountKey}
        shadows={quality !== 'Low'}
        dpr={dpr}
        camera={{ position: activeCamera.position, fov: activeCamera.fov, near: 0.1, far: 80 }}
        gl={{
          antialias: quality !== 'Low',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: exposure,
        }}
        onCreated={({ gl }) => {
          setCanvasEl(gl.domElement);
        }}
      >
        <StudioRendererSync exposure={exposure} />
        <color attach="background" args={[bgColor]} />
        <fog attach="fog" args={[bgColor, 10, 26]} />

        <ambientLight intensity={isNightMode ? 0.28 : 0.58} />
        <directionalLight
          position={[6, 9, 6]}
          intensity={isNightMode ? 1.4 : 2.25}
          castShadow={quality !== 'Low'}
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
        />
        <spotLight
          position={[-6, 7, -5]}
          angle={0.45}
          penumbra={0.8}
          intensity={isNightMode ? 1.15 : 0.72}
          color="#d7e4ff"
        />

        {/* Keyed by lighting & resolution so Day/Night mode re-bakes studio reflections accurately */}
        <Environment key={`${isNightMode ? 'night' : 'day'}-${envResolution}`} resolution={envResolution} frames={1}>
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

        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, 0]} receiveShadow>
          <circleGeometry args={[18, 64]} />
          <meshStandardMaterial color={floorColor} roughness={0.35} metalness={0.25} />
        </mesh>

        {/* Single baked ContactShadow pass re-baked only when lighting or spoiler state changes (RTX 3050 friendly!) */}
        {quality !== 'Low' && (
          <ContactShadows
            key={`${isNightMode ? 'n' : 'd'}-${wingActive ? 'w' : 'nw'}-${quality}`}
            position={[0, 0.001, 0]}
            opacity={isNightMode ? 0.85 : 0.6}
            scale={12}
            blur={2.1}
            far={3.5}
            frames={1}
          />
        )}

        <ModelErrorBoundary key={asset.glbPath} onError={() => setModelLoadFailed(true)}>
          <Suspense fallback={<LoaderOverlay />}>
            <CarModelRig
              asset={asset}
              paintTarget={paintTarget}
              caliperHex={caliperHex}
              rimHex={rimHex}
              interiorHex={interiorHex}
              selectedOptionCodes={selectedOptionCodes}
              headlightsOn={headlightsOn}
              reducedMotion={reducedMotion}
              onModelLoaded={onModelLoaded}
            />
          </Suspense>
        </ModelErrorBoundary>

        <CameraDirector
          activePreset={activeCamera}
          autoRotate={autoRotate}
          reducedMotion={reducedMotion}
          resetCounter={resetCounter}
        />
      </Canvas>

      {/* Keep <Canvas> mounted during webglcontextlost so webglcontextrestored can fire + offer manual remount */}
      {contextLost && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#08090B]/95 p-6 text-center">
          <img
            src={asset.fallbackImageUrl}
            alt={asset.assetName}
            className="max-h-[60%] max-w-full object-contain"
          />
          <p className="mt-4 text-xs tracking-[0.14em] text-[#BFC3C9] uppercase">
            Ngữ cảnh WebGL tạm gián đoạn — đang chờ khôi phục GPU.
          </p>
          <button
            type="button"
            onClick={() => {
              setContextLost(false);
              setRemountKey((k) => k + 1);
            }}
            className="mt-4 rounded bg-[#D71920] px-4 py-2 text-xs font-semibold tracking-[0.14em] text-[#F5F5F5] uppercase"
          >
            Khôi phục 3D Studio
          </button>
        </div>
      )}
    </div>
  );
}
