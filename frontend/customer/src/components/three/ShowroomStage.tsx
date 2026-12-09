'use client';

import { Component, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer, useProgress } from '@react-three/drei';
import { AnimatePresence, motion } from 'motion/react';
import * as THREE from 'three';
import type { Asset3DCameraPreset, Asset3DDetailResponse } from '../../services/apiClient';
import type { PaintTargetState } from '../../engine/paintEngine';
import { SPEC_SWAP_MOTION } from '../../lib/motionTokens';
import { CarModelRig, type Car3DRuntimeCapabilities } from './CarModelRig';
import { CameraDirector } from './CameraDirector';
import { PorscheDoorToggle } from './porsche/PorscheDoorToggle';
import { StageBackdropLayer } from './StageBackdropLayer';
import {
  DEFAULT_CONFIGURATOR_BACKDROP_ID,
  getStageBackdropById,
  type StageBackdropId,
} from './stageBackdrop';
import { StudioFallbackImage } from './StudioFallbackImage';
import styles from './Studio.module.css';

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
  backdropId?: StageBackdropId;
  enableBackdrop?: boolean;
  autoRotate: boolean;
  quality: QualityTier;
  activeCamera: Asset3DCameraPreset;
  resetCounter: number;
  reducedMotion: boolean;
  webglSupported: boolean;
  activePaintName?: string;
  activePaintFinishLabel?: string;
  activeCameraLabel?: string;
  onModelLoaded?: () => void;
  onCapabilitiesChange?: (capabilities: Car3DRuntimeCapabilities | null) => void;
  onModelError?: () => void;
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

function StudioRendererSync({
  transparentBg,
}: {
  transparentBg: boolean;
}) {
  const { gl } = useThree();
  useEffect(() => {
    gl.setClearColor(0x000000, transparentBg ? 0 : 1);
  }, [gl, transparentBg]);
  return null;
}

const STAGE_LIGHT_PROFILES = {
  bright: {
    hemiSky: new THREE.Color('#f7f9fc'),
    hemiGround: new THREE.Color('#48505c'),
    hemiIntensity: 0.78,
    keyColor: new THREE.Color('#ffffff'),
    keyIntensity: 1.28,
    fillColor: new THREE.Color('#e9f0fa'),
    fillIntensity: 0.96,
    exposure: 1.04,
  },
  track: {
    hemiSky: new THREE.Color('#dce4f2'),
    hemiGround: new THREE.Color('#1a1e26'),
    hemiIntensity: 0.44,
    keyColor: new THREE.Color('#fffdf9'),
    keyIntensity: 0.98,
    fillColor: new THREE.Color('#dfe8f7'),
    fillIntensity: 0.88,
    exposure: 0.92,
  },
} as const;

function StageBackdropLighting({
  backdropId,
  showPhotoBackdrop,
  isNightMode,
  quality,
  reducedMotion,
}: {
  backdropId: StageBackdropId;
  showPhotoBackdrop: boolean;
  isNightMode: boolean;
  quality: QualityTier;
  reducedMotion: boolean;
}) {
  const { gl } = useThree();
  const hemiRef = useRef<THREE.HemisphereLight | null>(null);
  const keyRef = useRef<THREE.DirectionalLight | null>(null);
  const fillRef = useRef<THREE.DirectionalLight | null>(null);

  const isBright = showPhotoBackdrop ? backdropId === 'bright-studio' : !isNightMode;
  const target = isBright ? STAGE_LIGHT_PROFILES.bright : STAGE_LIGHT_PROFILES.track;

  useEffect(() => {
    if (!reducedMotion) return;
    if (hemiRef.current) {
      hemiRef.current.color.copy(target.hemiSky);
      hemiRef.current.groundColor.copy(target.hemiGround);
      hemiRef.current.intensity = target.hemiIntensity;
    }
    if (keyRef.current) {
      keyRef.current.color.copy(target.keyColor);
      keyRef.current.intensity = target.keyIntensity;
    }
    if (fillRef.current) {
      fillRef.current.color.copy(target.fillColor);
      fillRef.current.intensity = target.fillIntensity;
    }
    gl.toneMappingExposure = target.exposure;
  }, [gl, reducedMotion, target]);

  useFrame((_, delta) => {
    if (reducedMotion) return;
    const t = Math.min(1, delta * 8);
    if (hemiRef.current) {
      hemiRef.current.color.lerp(target.hemiSky, t);
      hemiRef.current.groundColor.lerp(target.hemiGround, t);
      hemiRef.current.intensity += (target.hemiIntensity - hemiRef.current.intensity) * t;
    }
    if (keyRef.current) {
      keyRef.current.color.lerp(target.keyColor, t);
      keyRef.current.intensity += (target.keyIntensity - keyRef.current.intensity) * t;
    }
    if (fillRef.current) {
      fillRef.current.color.lerp(target.fillColor, t);
      fillRef.current.intensity += (target.fillIntensity - fillRef.current.intensity) * t;
    }
    gl.toneMappingExposure += (target.exposure - gl.toneMappingExposure) * t;
  });

  return (
    <>
      <hemisphereLight
        ref={hemiRef}
        args={['#dce4f2', '#1a1e26', target.hemiIntensity]}
      />
      <directionalLight
        ref={keyRef}
        position={[5.5, 8.5, 5.5]}
        intensity={target.keyIntensity}
        color="#fffdf9"
        castShadow={quality !== 'Low'}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      />
      <directionalLight
        ref={fillRef}
        position={[-5.5, 4.8, -6.5]}
        intensity={target.fillIntensity}
        color="#dfe8f7"
      />
    </>
  );
}

/**
 * Strictly rendered OUTSIDE <Canvas> so Drei's useProgress never triggers React warnings
 * during Suspense unmounts.
 */
function LoaderOverlay() {
  const { progress } = useProgress();
  const pct = Math.min(100, Math.max(0, Math.round(progress)));
  return (
    <div role="status" className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center px-4">
      <div className="studio-hud-glass flex w-full max-w-[260px] flex-col gap-2 rounded-[6px] px-5 py-3.5 text-xs tracking-widest text-platinum uppercase">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[10px] font-semibold text-titanium">Đang tải 3D Studio</span>
          <span className="font-mono-tabular text-[11px] font-semibold text-racing-red">{pct}%</span>
        </div>
        <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full w-full origin-left rounded-full bg-[#bc0d23] transition-transform duration-200"
            style={{ transform: `scaleX(${Math.max(pct / 100, 0.08)})` }}
          />
        </div>
      </div>
    </div>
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
  backdropId = DEFAULT_CONFIGURATOR_BACKDROP_ID,
  enableBackdrop = !asset.isPlaceholder,
  autoRotate,
  quality,
  activeCamera,
  resetCounter,
  reducedMotion,
  webglSupported,
  activePaintName,
  activePaintFinishLabel,
  activeCameraLabel,
  onModelLoaded,
  onCapabilitiesChange,
  onModelError,
}: ShowroomStageProps) {
  const [canvasEl, setCanvasEl] = useState<HTMLCanvasElement | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [modelLoadFailed, setModelLoadFailed] = useState(false);
  const [remountKey, setRemountKey] = useState(0);
  const [loadedModel, setLoadedModel] = useState<{
    path: string;
    canvasKey: number;
    capabilities: Car3DRuntimeCapabilities;
  } | null>(null);
  const [doorsOpen, setDoorsOpen] = useState(false);
  const [hasActiveBackdropImage, setHasActiveBackdropImage] = useState(true);

  useEffect(() => {
    if (!enableBackdrop) {
      setHasActiveBackdropImage(true);
    }
  }, [enableBackdrop]);

  // Reset error & doors flag when switching to a different 3D asset (doors start CLOSED by default)
  useEffect(() => {
    setModelLoadFailed(false);
    setDoorsOpen(false);
    onCapabilitiesChange?.(null);
  }, [asset.glbPath, onCapabilitiesChange]);

  const handleModelLoaded = useCallback(
    (capabilities: Car3DRuntimeCapabilities) => {
      setLoadedModel({ path: asset.glbPath, canvasKey: remountKey, capabilities });
      onCapabilitiesChange?.(capabilities);
      onModelLoaded?.();
    },
    [asset.glbPath, remountKey, onModelLoaded, onCapabilitiesChange],
  );
  const handleModelError = useCallback(() => {
    setModelLoadFailed(true);
    onModelError?.();
  }, [onModelError]);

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
      <div className={styles.fallback}>
        <StudioFallbackImage
          src={asset.fallbackImageUrl}
          alt={asset.assetName}
        />
        {activePaintName && (
          <div className="studio-hud-glass mt-3 inline-flex items-center gap-2 rounded-[4px] px-3 py-1.5 text-left">
            <span
              aria-hidden="true"
              className="h-3.5 w-3.5 shrink-0 rounded-sm border border-white/40"
              style={{ backgroundColor: paintTarget.hexColor }}
            />
            <span className="text-xs font-semibold text-platinum">{activePaintName}</span>
            {activePaintFinishLabel && (
              <span className="font-mono-tabular text-[10px] text-titanium">
                · {activePaintFinishLabel}
              </span>
            )}
          </div>
        )}
        <p role="status" className="text-sm">
          {modelLoadFailed
            ? 'Không thể tải tệp mô hình 3D. Đang hiển thị ảnh xe.'
            : 'Thiết bị không hỗ trợ WebGL. Đang hiển thị ảnh xe.'}
        </p>
      </div>
    );
  }

  const currentModel =
    loadedModel?.path === asset.glbPath && loadedModel.canvasKey === remountKey ? loadedModel : null;
  const supportsDoors = currentModel?.capabilities.supportsDoors === true;
  const hasMatchedMeshOptions = (currentModel?.capabilities.matchedMeshOptionCodes.length ?? 0) > 0;
  const dpr: [number, number] =
    quality === 'Low' ? [1, 1] : quality === 'Medium' ? [1, 1.5] : [1, 2];
  const envResolution = quality === 'Low' ? 128 : quality === 'Medium' ? 256 : 512;
  // Day Mode uses neutral slate-charcoal cyclorama for faithful paint comparison; Night Mode stays deep obsidian with crisp rim separation
  const bgColor = isNightMode ? '#101112' : '#2b2c2d';
  const floorColor = isNightMode ? '#1b1c1e' : '#363739';
  const exposure = isNightMode ? 0.92 : 0.94;
  const wingActive =
    hasMatchedMeshOptions &&
    (selectedOptionCodes.has('EXT_REAR_WING_CARBON') || selectedOptionCodes.has('PKG_CARBON_SPORT'));
  const activeScene = getStageBackdropById(backdropId);
  const showPhotoBackdrop = enableBackdrop && hasActiveBackdropImage;

  return (
    <div
      className="relative h-full w-full"
      data-matched-roles={currentModel?.capabilities.matchedRoles.join(',') ?? ''}
      data-matched-meshes={currentModel?.capabilities.matchedMeshOptionCodes.join(',') ?? ''}
    >
      {enableBackdrop && (
        <StageBackdropLayer
          backdropId={backdropId}
          reducedMotion={reducedMotion}
          fallbackBackground={bgColor}
          onAvailabilityChange={setHasActiveBackdropImage}
        />
      )}
      <div className="relative z-[1] h-full w-full">
        <Canvas
          key={remountKey}
          shadows={quality !== 'Low'}
          dpr={dpr}
          camera={{ position: activeCamera.position, fov: activeCamera.fov, near: 0.1, far: 80 }}
          gl={{
            alpha: true,
            antialias: quality !== 'Low',
            toneMapping: THREE.NeutralToneMapping,
            toneMappingExposure: exposure,
          }}
          onCreated={({ gl }) => {
            setCanvasEl(gl.domElement);
          }}
        >
          <StudioRendererSync transparentBg={showPhotoBackdrop} />
          {!showPhotoBackdrop && (
            <>
              <color attach="background" args={[bgColor]} />
              <fog attach="fog" args={[bgColor, 13, 32]} />
            </>
          )}

        {/* Synced Studio Sky-to-Floor Fill interpolating seamlessly with Track Garage ↔ Bright Studio */}
        <StageBackdropLighting
          backdropId={backdropId}
          showPhotoBackdrop={showPhotoBackdrop}
          isNightMode={isNightMode}
          quality={quality}
          reducedMotion={reducedMotion}
        />

        {/* Neutral Automotive Studio Softbox Rig (stable key prevents flicker during backdrop transitions) */}
        <Environment key={`env-${envResolution}`} resolution={envResolution} frames={1}>
          {/* Broad overhead studio softbox defining hood, roof, and shoulder creases gently */}
          <Lightformer
            form="rect"
            intensity={1.75}
            position={[0, 6.8, 0.5]}
            rotation={[Math.PI / 2, 0, 0]}
            scale={[12, 5.5, 1]}
            color="#f8f9fb"
          />
          {/* Long side strip softbox (front-right) for clean unbroken horizon line across fenders & door */}
          <Lightformer
            form="rect"
            intensity={1.28}
            position={[8.5, 2.2, 2.5]}
            rotation={[0, -Math.PI / 2.2, 0]}
            scale={[14, 1.8, 1]}
            color="#f4f6fa"
          />
          {/* Balanced opposite side softbox (left) */}
          <Lightformer
            form="rect"
            intensity={1.1}
            position={[-8.5, 2.4, -1.5]}
            rotation={[0, Math.PI / 2.2, 0]}
            scale={[14, 2.2, 1]}
            color="#f1f4f8"
          />
          {/* Neutral cyclorama rear rim strip (carves dark car rear haunches cleanly without red color bleed) */}
          <Lightformer
            form="rect"
            intensity={1.35}
            position={[0, 2.6, -8.5]}
            rotation={[0, 0, 0]}
            scale={[14, 2.2, 1]}
            color="#e3eaf4"
          />
          {/* Soft low front apron fill */}
          <Lightformer
            form="rect"
            intensity={0.9}
            position={[0, 1.4, 8.5]}
            rotation={[0, Math.PI, 0]}
            scale={[10, 1.6, 1]}
            color="#f5f6f8"
          />
          {/* Ambient studio dome bounce to prevent harsh pure-black reflection gaps */}
          <Lightformer
            form="ring"
            intensity={0.35}
            position={[0, 5.2, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            scale={16}
            color="#e7ebf2"
          />
        </Environment>

        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, 0]} receiveShadow>
          <circleGeometry args={[20, 64]} />
          {showPhotoBackdrop ? (
            <shadowMaterial transparent opacity={activeScene.shadowOpacity} color="#090b0f" />
          ) : (
            <meshStandardMaterial
              color={floorColor}
              roughness={isNightMode ? 0.5 : 0.62}
              metalness={isNightMode ? 0.1 : 0.06}
            />
          )}
        </mesh>

        {/* Single baked ContactShadow pass re-baked only when lighting or spoiler state changes (RTX 3050 friendly!) */}
        {quality !== 'Low' && (
          <ContactShadows
            key={`${isNightMode ? 'n' : 'd'}-${wingActive ? 'w' : 'nw'}-${quality}`}
            position={[0, 0.001, 0]}
            opacity={showPhotoBackdrop ? activeScene.contactShadowOpacity : isNightMode ? 0.78 : 0.56}
            scale={12}
            blur={2.2}
            far={3.5}
            frames={1}
          />
        )}

        <ModelErrorBoundary key={asset.glbPath} onError={handleModelError}>
          <Suspense fallback={null}>
            <CarModelRig
              asset={asset}
              paintTarget={paintTarget}
              caliperHex={caliperHex}
              rimHex={rimHex}
              interiorHex={interiorHex}
              selectedOptionCodes={selectedOptionCodes}
              headlightsOn={headlightsOn}
              doorsOpen={doorsOpen && supportsDoors}
              reducedMotion={reducedMotion}
              onModelLoaded={handleModelLoaded}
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
      </div>

      {/* Strictly OUTSIDE <Canvas> */}
      {!currentModel && !contextLost && <LoaderOverlay />}

      {/* Live Paint, Camera & Door Status HUD (pointer-events-none so 3D orbit stays unobstructed) */}
      {!contextLost && (activePaintName || supportsDoors) && (
        <div
          role="status"
          aria-live="polite"
          data-testid="studio-stage-hud"
          className="pointer-events-none absolute bottom-[58px] left-2.5 z-10 flex max-w-[calc(100%-175px)] flex-col gap-1.5 sm:bottom-16 sm:left-4 sm:max-w-[320px]"
        >
          {activePaintName && (
            <div className="studio-hud-glass inline-flex items-center gap-2 rounded-[4px] px-2.5 py-1.5">
              <span
                aria-hidden="true"
                className="h-3.5 w-3.5 shrink-0 rounded-[3px] border border-white/45 transition-colors duration-300"
                style={{
                  background: paintTarget.secondaryHexColor
                    ? `linear-gradient(135deg, ${paintTarget.hexColor} 50%, ${paintTarget.secondaryHexColor} 50%)`
                    : paintTarget.hexColor,
                }}
              />
              <div className="min-w-0">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.p
                    key={`${activePaintName}-${paintTarget.hexColor}`}
                    {...SPEC_SWAP_MOTION}
                    className="truncate text-[11px] font-semibold text-platinum"
                  >
                    {activePaintName}
                  </motion.p>
                </AnimatePresence>
                <p className="hidden truncate font-mono-tabular text-[10px] text-titanium sm:block">
                  {activePaintFinishLabel ?? paintTarget.finish}
                  {activeCameraLabel ? ` · ${activeCameraLabel}` : ''}
                </p>
              </div>
            </div>
          )}

          {supportsDoors && (
            <div className="studio-hud-glass hidden items-center gap-2 self-start rounded-[4px] px-2.5 py-1 sm:inline-flex">
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full transition-colors ${
                  doorsOpen ? 'bg-[#bc0d23]' : 'bg-[#79DBAC]'
                }`}
              />
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={doorsOpen ? 'hud-door-open' : 'hud-door-closed'}
                  {...SPEC_SWAP_MOTION}
                  className="font-mono-tabular text-[10px] font-semibold tracking-[0.06em] text-platinum uppercase"
                >
                  {doorsOpen ? 'Cửa đang mở · 45°' : 'Cửa đóng kín'}
                </motion.span>
              </AnimatePresence>
            </div>
          )}
        </div>
      )}

      {supportsDoors && !contextLost && (
        <div className="absolute right-2.5 bottom-[58px] z-10 sm:right-4 sm:bottom-16">
          <PorscheDoorToggle
            open={doorsOpen}
            vehicleLabel={asset.assetName}
            onToggle={() => setDoorsOpen((open) => !open)}
          />
        </div>
      )}

      {/* Keep <Canvas> mounted during webglcontextlost so webglcontextrestored can fire + offer manual remount */}
      {contextLost && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-obsidian/95 p-6 text-center">
          <StudioFallbackImage
            src={asset.fallbackImageUrl}
            alt={asset.assetName}
            className="max-h-[60%] max-w-full object-contain"
          />
          <p role="status" className="mt-4 text-sm text-titanium">
            Kết nối WebGL tạm gián đoạn. Đang hiển thị ảnh xe.
          </p>
          <button
            type="button"
            onClick={() => {
              setContextLost(false);
              setRemountKey((k) => k + 1);
            }}
            className={`${styles.primary} mt-4 min-h-11 px-4 py-2 text-sm font-semibold text-white`}
          >
            Khôi phục 3D Studio
          </button>
        </div>
      )}
    </div>
  );
}
