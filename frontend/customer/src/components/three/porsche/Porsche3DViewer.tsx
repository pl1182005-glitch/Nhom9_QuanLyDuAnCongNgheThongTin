'use client';

import {
  Component,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type MutableRefObject,
  type ReactNode,
} from 'react';
import Link from 'next/link';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer, useProgress } from '@react-three/drei';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import * as THREE from 'three';
import {
  ArrowLeft,
  ArrowUpRight,
  Crosshair,
  Maximize2,
  Minimize2,
  MousePointerClick,
  RotateCcw,
  RotateCw,
  Sparkles,
  X,
} from 'lucide-react';
import { detectWebGLSupport } from '../../../engine/webglSupport';
import type { MaterialMappingRule, PaintFinishType } from '../../../engine/paintEngine';
import {
  SPEC_SWAP_MOTION,
  TAP_BUTTON,
  TRANSITION_SPRING_TACTILE,
} from '../../../lib/motionTokens';
import {
  CameraRig,
  PORSCHE_CAMERA_PRESETS,
  type CameraFocusTarget,
  type PorscheCameraPresetId,
} from './CameraRig';
import { PorscheModel } from './PorscheModel';
import { PorscheDoorToggle } from './PorscheDoorToggle';
import type { ResolvedShowroomHotspot } from './showroomHotspots';
import { StudioFallbackImage } from '../StudioFallbackImage';
import {
  DEFAULT_DETAIL_BACKDROP_ID,
  getStageBackdropById,
  type StageBackdropId,
} from '../stageBackdrop';
import { StageBackdropLayer } from '../StageBackdropLayer';
import { StageBackdropPicker } from '../StageBackdropPicker';
import styles from '../Studio.module.css';

export interface StudioSwatch {
  id: string;
  label: string;
  hex: string | null;
  previewHex: string;
  finish: PaintFinishType;
  secondaryHex?: string | null;
  secondaryPreviewHex?: string | null;
  secondaryFinish?: PaintFinishType | null;
}

export interface ExternalCameraFocusRequest {
  id: string;
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  seq: number;
}

export interface ExternalDoorsRequest {
  open: boolean;
  seq: number;
}

export interface ExternalSwatchRequest {
  swatchId: string;
  seq: number;
}

export interface Porsche3DViewerProps {
  /** Path to `.glb` (recommended for Draco production builds) or `.usdz`/`.usdc` asset */
  modelUrl?: string;
  /** Optional Catalog material mappings for metadata-driven vehicles (e.g. BMW M4 Competition) */
  materialMappings?: MaterialMappingRule[];
  /** Optional verified interactive exploration hotspots for Showroom 3D */
  hotspots?: readonly ResolvedShowroomHotspot[];
  /** Optional vehicle-specific quick studio swatches */
  swatches?: readonly StudioSwatch[];
  /** Optional deep link for the configurator CTA button */
  configuratorHref?: string;
  /** High-res 2D studio image rendered when WebGL is unavailable or model loading fails */
  fallbackImageUrl?: string;
  title?: string;
  subtitle?: string;
  className?: string;
  initialAutoRotate?: boolean;
  showConfiguratorLink?: boolean;
  backdropId?: StageBackdropId;
  defaultBackdropId?: StageBackdropId;
  onBackdropChange?: (next: StageBackdropId) => void;
  enableBackdrop?: boolean;
  /** Optional opening overview camera aligned with gallery hero still */
  initialOverviewCamera?: {
    position: [number, number, number];
    target: [number, number, number];
    fov: number;
  };
  /** Imperative camera focus request from detail highlights section */
  externalFocusRequest?: ExternalCameraFocusRequest | null;
  /** Imperative door state request from detail highlights section */
  externalDoorsRequest?: ExternalDoorsRequest | null;
  /** Imperative studio paint swatch request from detail highlights section */
  externalSwatchRequest?: ExternalSwatchRequest | null;
}

const STUDIO_SWATCHES: readonly StudioSwatch[] = [
  { id: 'chalk', label: 'Chalk nguyên bản', hex: null, previewHex: '#9C9A8A', finish: 'Metallic' },
  { id: 'guards-red', label: 'Guards Red', hex: '#C8102E', previewHex: '#C8102E', finish: 'Metallic' },
  { id: 'gt-silver', label: 'GT Silver Metallic', hex: '#AEB5BE', previewHex: '#AEB5BE', finish: 'Metallic' },
  { id: 'gentian-blue', label: 'Gentian Blue', hex: '#183768', previewHex: '#183768', finish: 'Metallic' },
  { id: 'stealth-matte', label: 'Obsidian Matte', hex: '#262930', previewHex: '#262930', finish: 'Matte' },
] as const;

class ViewerErrorBoundary extends Component<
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

function ViewerRendererSync({ transparentBg }: { transparentBg: boolean }) {
  const { gl } = useThree();
  useEffect(() => {
    if (transparentBg) {
      gl.setClearColor(0x000000, 0);
    } else {
      gl.setClearColor('#101112', 1);
    }
  }, [gl, transparentBg]);
  return null;
}

const BACKDROP_LIGHT_PROFILES = {
  bright: {
    hemiSky: new THREE.Color('#f4f7fc'),
    hemiGround: new THREE.Color('#4a5260'),
    hemiIntensity: 0.78,
    keyColor: new THREE.Color('#ffffff'),
    keyIntensity: 1.24,
    fillColor: new THREE.Color('#e9f0fa'),
    fillIntensity: 1.08,
    exposure: 1.04,
  },
  track: {
    hemiSky: new THREE.Color('#dce6f5'),
    hemiGround: new THREE.Color('#1a1e26'),
    hemiIntensity: 0.44,
    keyColor: new THREE.Color('#fffcf7'),
    keyIntensity: 1.02,
    fillColor: new THREE.Color('#d7e2f5'),
    fillIntensity: 0.82,
    exposure: 0.92,
  },
  neutral: {
    hemiSky: new THREE.Color('#e2e9f5'),
    hemiGround: new THREE.Color('#1d2129'),
    hemiIntensity: 0.46,
    keyColor: new THREE.Color('#fffdf9'),
    keyIntensity: 1.05,
    fillColor: new THREE.Color('#dfe8f7'),
    fillIntensity: 0.85,
    exposure: 0.94,
  },
} as const;

function ViewerBackdropLighting({
  backdropId,
  showPhotoBackdrop,
  reducedMotion,
}: {
  backdropId: StageBackdropId;
  showPhotoBackdrop: boolean;
  reducedMotion: boolean;
}) {
  const { gl } = useThree();
  const hemiRef = useRef<THREE.HemisphereLight | null>(null);
  const keyRef = useRef<THREE.DirectionalLight | null>(null);
  const fillRef = useRef<THREE.DirectionalLight | null>(null);

  const target = !showPhotoBackdrop
    ? BACKDROP_LIGHT_PROFILES.neutral
    : backdropId === 'bright-studio'
      ? BACKDROP_LIGHT_PROFILES.bright
      : BACKDROP_LIGHT_PROFILES.track;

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
        args={['#e2e9f5', '#1d2129', target.hemiIntensity]}
      />
      <directionalLight
        ref={keyRef}
        position={[5.5, 8.5, 5.5]}
        intensity={target.keyIntensity}
        color="#fffdf9"
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-near={1}
        shadow-camera-far={25}
        shadow-camera-left={-5}
        shadow-camera-right={5}
        shadow-camera-top={5}
        shadow-camera-bottom={-5}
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

function FirstFrameDetector({
  active,
  onFirstFrame,
}: {
  active: boolean;
  onFirstFrame: () => void;
}) {
  const firedRef = useRef(false);
  useEffect(() => {
    if (!active) {
      firedRef.current = false;
    }
  }, [active]);

  useFrame(() => {
    if (!active || firedRef.current) return;
    firedRef.current = true;
    onFirstFrame();
  });

  return null;
}

const COMPACT_VIEWPORT_QUERY = '(max-width: 639px)';

function subscribeCompactViewport(cb: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {};
  const mql = window.matchMedia(COMPACT_VIEWPORT_QUERY);
  mql.addEventListener('change', cb);
  return () => mql.removeEventListener('change', cb);
}

function getCompactViewportSnapshot(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(COMPACT_VIEWPORT_QUERY).matches;
}

function HotspotProjector({
  hotspots,
  pinRefs,
}: {
  hotspots: readonly ResolvedShowroomHotspot[];
  pinRefs: MutableRefObject<Record<string, HTMLButtonElement | null>>;
}) {
  const projVec = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ camera, size }) => {
    if (hotspots.length === 0) return;
    for (const spot of hotspots) {
      const btn = pinRefs.current[spot.id];
      if (!btn) continue;
      projVec.set(spot.anchor[0], spot.anchor[1], spot.anchor[2]);
      projVec.project(camera);

      const x = (projVec.x * 0.5 + 0.5) * size.width;
      const y = (-projVec.y * 0.5 + 0.5) * size.height;
      const inFront = projVec.z >= -1 && projVec.z <= 1;
      const topSafe = size.width < 640 ? 74 : 68;
      const bottomSafe = size.width < 640 ? 92 : 76;
      const insideBounds =
        x >= 20 && x <= size.width - 20 && y >= topSafe && y <= size.height - bottomSafe;
      const visible = inFront && insideBounds;

      btn.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
      btn.dataset.visible = visible ? 'true' : 'false';
      btn.tabIndex = visible ? 0 : -1;
      btn.setAttribute('aria-hidden', visible ? 'false' : 'true');
    }
  });

  return null;
}

function HotspotDetailCard({
  hotspot,
  onClose,
  compact,
}: {
  hotspot: ResolvedShowroomHotspot;
  onClose: () => void;
  compact: boolean;
}) {
  return (
    <aside
      data-testid="hotspot-detail-card"
      role="region"
      aria-label={`Chi tiết ${hotspot.label}`}
      className={
        compact
          ? 'w-full border-x border-b border-white/16 border-t-2 border-t-[#D71920] bg-[#121419] p-3.5 text-platinum'
          : 'pointer-events-auto flex max-h-full w-[308px] flex-col overflow-y-auto rounded-[4px] border border-white/18 border-t-2 border-t-[#D71920] bg-[#0D0F13]/92 p-3 text-platinum shadow-[0_14px_34px_rgb(0_0_0/52%)] backdrop-blur-md'
      }
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.16em] text-racing-red uppercase">
            <span className="h-1.5 w-1.5 rounded-full bg-[#D71920]" aria-hidden="true" />
            Điểm khám phá
          </span>
          <h4 className="font-display mt-0.5 text-sm font-bold text-platinum sm:text-base">
            {hotspot.title}
          </h4>
        </div>
        <button
          type="button"
          data-testid="hotspot-close-btn"
          aria-label="Đóng chi tiết và quay lại góc nhìn trước"
          onClick={onClose}
          className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[4px] border border-white/16 bg-white/5 text-titanium transition-colors hover:border-racing-red hover:text-platinum focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-platinum"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {hotspot.imageUrl && (
        <div className="mt-2.5 overflow-hidden rounded-[3px] border border-white/12 bg-[#08090B]">
          <img
            src={hotspot.imageUrl}
            alt={hotspot.imageAlt || hotspot.title}
            loading="lazy"
            className="aspect-[16/9] w-full object-cover object-center"
          />
        </div>
      )}

      <p className="mt-2.5 text-xs leading-relaxed text-[#D2D6DC]">{hotspot.description}</p>

      {hotspot.specs.length > 0 && (
        <dl className="mt-3 grid grid-cols-1 gap-1.5 border-t border-white/12 pt-2.5 text-xs">
          {hotspot.specs.map((spec) => (
            <div key={spec.label} className="flex items-baseline justify-between gap-3">
              <dt className="text-[11px] text-[#9EA5AE]">{spec.label}</dt>
              <dd className="font-mono-tabular text-right font-semibold text-platinum">
                {spec.value}
              </dd>
            </div>
          ))}
        </dl>
      )}

      <div className="mt-3 flex items-center justify-end border-t border-white/12 pt-2.5">
        <button
          type="button"
          data-testid="hotspot-restore-btn"
          onClick={onClose}
          className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-[4px] border border-white/20 bg-white/8 px-3 py-1.5 text-[11px] font-semibold tracking-[0.06em] text-platinum uppercase transition-colors hover:border-racing-red hover:bg-[#bc0d23] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-platinum"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Quay lại góc trước
        </button>
      </div>
    </aside>
  );
}

/**
 * Strictly rendered OUTSIDE <Canvas> so Drei useProgress unmount never warns in React 19.
 * Holds fallback still photo cleanly until the first 3D frame is rendered, then fades out.
 */
function LoadingProgressOverlay({
  visible,
  title,
  fallbackImageUrl,
  reducedMotion,
}: {
  visible: boolean;
  title: string;
  fallbackImageUrl?: string;
  reducedMotion: boolean;
}) {
  const { active, progress } = useProgress();
  const isShowing = visible || active;
  const pct = Math.min(100, Math.max(0, Math.round(progress)));

  return (
    <div
      role={isShowing ? 'status' : undefined}
      aria-live={isShowing ? 'polite' : undefined}
      aria-hidden={!isShowing}
      data-testid="showroom-placeholder-hold"
      data-ready={isShowing ? 'false' : 'true'}
      className={`pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-end bg-[#08090B] ${
        reducedMotion ? '' : 'transition-opacity duration-300 ease-out'
      } ${isShowing ? 'opacity-100' : 'opacity-0'}`}
    >
      {fallbackImageUrl && (
        <img
          src={fallbackImageUrl}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-contain object-center"
        />
      )}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-[#08090B]/90 via-[#08090B]/25 to-transparent"
      />
      <div className="relative z-10 mb-6 w-full max-w-xs rounded-[6px] border border-white/14 bg-[#0D0F13]/84 px-4 py-3 text-center backdrop-blur-md">
        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold tracking-[0.16em] text-titanium uppercase">
          <span className="truncate">Đang tải {title}</span>
          <span className="font-mono-tabular shrink-0 text-racing-red">{pct}%</span>
        </div>
        <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full w-full origin-left rounded-full bg-gradient-to-r from-racing-red to-platinum transition-transform duration-200"
            style={{ transform: `scaleX(${Math.max(pct / 100, 0.06)})` }}
          />
        </div>
        <p className="mt-2 text-[11px] text-[#BFC3C9]">
          Đang giải mã hình học & vật liệu PBR chuẩn showroom...
        </p>
      </div>
    </div>
  );
}

export function Porsche3DViewer({
  modelUrl = '/models/porsche-911-turbo-s.usdz',
  materialMappings,
  hotspots = [],
  swatches = STUDIO_SWATCHES,
  configuratorHref = '/configurator/porsche-911-carrera',
  fallbackImageUrl = '/storage/images/porsche/911-carrera/front-three-quarter.webp',
  title = 'Porsche 911 Turbo S',
  subtitle = '3D Virtual Car Studio · Interactive Showroom',
  className = 'h-[480px] sm:h-[560px] lg:h-[640px]',
  initialAutoRotate = true,
  showConfiguratorLink = true,
  backdropId,
  defaultBackdropId = DEFAULT_DETAIL_BACKDROP_ID,
  onBackdropChange,
  enableBackdrop = true,
  initialOverviewCamera,
  externalFocusRequest = null,
  externalDoorsRequest = null,
  externalSwatchRequest = null,
}: Porsche3DViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pinRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const lastHotspotTriggerRef = useRef<HTMLButtonElement | null>(null);
  const savedAutoRotateRef = useRef<boolean | null>(null);
  const lastAppliedDoorsSeqRef = useRef<number | null>(null);
  const lastAppliedSwatchSeqRef = useRef<number | null>(null);
  const prevModelUrlRef = useRef<string>(modelUrl);
  const [canvasEl, setCanvasEl] = useState<HTMLCanvasElement | null>(null);
  const [internalBackdropId, setInternalBackdropId] = useState<StageBackdropId>(defaultBackdropId);
  const [hasActiveBackdropImage, setHasActiveBackdropImage] = useState<boolean>(false);
  const [activePresetId, setActivePresetId] = useState<PorscheCameraPresetId>('overview');
  const [activeHotspotId, setActiveHotspotId] = useState<string | null>(null);
  const [externalFocus, setExternalFocus] = useState<ExternalCameraFocusRequest | null>(null);
  const [restoreCounter, setRestoreCounter] = useState<number>(0);
  const [autoRotate, setAutoRotate] = useState<boolean>(initialAutoRotate);
  const [resetCounter, setResetCounter] = useState<number>(0);
  const [activeSwatch, setActiveSwatch] = useState<StudioSwatch>(swatches[0] ?? STUDIO_SWATCHES[0]);
  const [readyModel, setReadyModel] = useState<{ url: string; supportsDoors: boolean } | null>(null);
  const [firstFrameModelUrl, setFirstFrameModelUrl] = useState<string | null>(null);
  const [doorsOpen, setDoorsOpen] = useState(false);
  const [modelFailed, setModelFailed] = useState<boolean>(false);
  const [contextLost, setContextLost] = useState<boolean>(false);
  const [remountKey, setRemountKey] = useState<number>(0);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const isCompactViewport = useSyncExternalStore(
    subscribeCompactViewport,
    getCompactViewportSnapshot,
    () => false,
  );
  const modelReady = readyModel?.url === modelUrl;
  const firstFrameRendered = modelReady && firstFrameModelUrl === modelUrl;
  const canToggleDoors = modelReady && readyModel.supportsDoors && !contextLost;
  const activeBackdropId = backdropId ?? internalBackdropId;
  const activeScene = getStageBackdropById(activeBackdropId);
  const showPhotoBackdrop = enableBackdrop && hasActiveBackdropImage;
  const activeHotspot = useMemo(
    () => (activeHotspotId ? hotspots.find((h) => h.id === activeHotspotId) ?? null : null),
    [hotspots, activeHotspotId],
  );
  const cameraFocusTarget: CameraFocusTarget | null = useMemo(
    () =>
      activeHotspot
        ? {
            id: activeHotspot.id,
            position: activeHotspot.cameraPosition,
            target: activeHotspot.cameraTarget,
            fov: activeHotspot.cameraFov,
          }
        : externalFocus
          ? {
              id: externalFocus.id,
              position: externalFocus.position,
              target: externalFocus.target,
              fov: externalFocus.fov ?? 38,
              seq: externalFocus.seq,
            }
          : null,
    [activeHotspot, externalFocus],
  );

  const handleBackdropChange = useCallback(
    (next: StageBackdropId) => {
      if (backdropId === undefined) {
        setInternalBackdropId(next);
      }
      onBackdropChange?.(next);
    },
    [backdropId, onBackdropChange],
  );

  const webglSupported = useMemo(() => detectWebGLSupport(), []);
  const reducedMotion = useMemo(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    [],
  );
  const fullscreenSupported =
    typeof document !== 'undefined' && Boolean(document.fullscreenEnabled);

  useEffect(() => {
    const modelChanged = prevModelUrlRef.current !== modelUrl;
    prevModelUrlRef.current = modelUrl;
    if (modelChanged) {
      setModelFailed(false);
      setFirstFrameModelUrl(null);
      setDoorsOpen(false);
      setActiveHotspotId(null);
      setExternalFocus(null);
      savedAutoRotateRef.current = null;
      setActiveSwatch(swatches[0] ?? STUDIO_SWATCHES[0]);
      return;
    }
    setActiveSwatch((prev) => swatches.find((s) => s.id === prev.id) ?? swatches[0] ?? STUDIO_SWATCHES[0]);
  }, [modelUrl, swatches]);

  useEffect(() => {
    if (!externalFocusRequest) return;
    setActiveHotspotId(null);
    savedAutoRotateRef.current = null;
    setAutoRotate(false);
    setExternalFocus(externalFocusRequest);
  }, [externalFocusRequest]);

  useEffect(() => {
    if (!externalDoorsRequest || !modelReady || !readyModel?.supportsDoors) return;
    if (lastAppliedDoorsSeqRef.current === externalDoorsRequest.seq) return;
    lastAppliedDoorsSeqRef.current = externalDoorsRequest.seq;
    setDoorsOpen(externalDoorsRequest.open);
  }, [externalDoorsRequest, modelReady, readyModel]);

  useEffect(() => {
    if (!externalSwatchRequest) return;
    if (lastAppliedSwatchSeqRef.current === externalSwatchRequest.seq) return;
    lastAppliedSwatchSeqRef.current = externalSwatchRequest.seq;
    const match = swatches.find((s) => s.id === externalSwatchRequest.swatchId);
    if (match) {
      setActiveSwatch(match);
    }
  }, [externalSwatchRequest, swatches]);

  const closeHotspot = useCallback((restoreFocus = false) => {
    setActiveHotspotId(null);
    setExternalFocus(null);
    setRestoreCounter((c) => c + 1);
    if (savedAutoRotateRef.current !== null) {
      setAutoRotate(savedAutoRotateRef.current);
      savedAutoRotateRef.current = null;
    }
    if (restoreFocus) {
      window.requestAnimationFrame(() => {
        if (lastHotspotTriggerRef.current?.isConnected) {
          lastHotspotTriggerRef.current.focus();
        }
      });
    }
  }, []);

  const selectHotspot = useCallback(
    (id: string, triggerEl?: HTMLButtonElement | null) => {
      if (activeHotspotId === id) {
        closeHotspot(Boolean(triggerEl));
        return;
      }
      setExternalFocus(null);
      if (activeHotspotId === null) {
        savedAutoRotateRef.current = autoRotate;
        if (autoRotate) setAutoRotate(false);
      }
      if (triggerEl) lastHotspotTriggerRef.current = triggerEl;
      setActiveHotspotId(id);
    },
    [activeHotspotId, autoRotate, closeHotspot],
  );

  useEffect(() => {
    if (!canvasEl) return;
    const onLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onRestored = () => {
      setContextLost(false);
    };
    canvasEl.addEventListener('webglcontextlost', onLost);
    canvasEl.addEventListener('webglcontextrestored', onRestored);
    return () => {
      canvasEl.removeEventListener('webglcontextlost', onLost);
      canvasEl.removeEventListener('webglcontextrestored', onRestored);
    };
  }, [canvasEl]);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement && document.fullscreenElement === containerRef.current));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    if (!containerRef.current || !fullscreenSupported) return;
    try {
      if (document.fullscreenElement === containerRef.current) {
        await document.exitFullscreen();
      } else {
        await containerRef.current.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen denial on restricted browsers
    }
  }, [fullscreenSupported]);

  const handleResetView = useCallback(() => {
    setActiveHotspotId(null);
    setExternalFocus(null);
    savedAutoRotateRef.current = null;
    setActivePresetId('overview');
    setResetCounter((count) => count + 1);
  }, []);

  const handleModelLoaded = useCallback(
    (supportsDoors: boolean) => {
      setReadyModel({ url: modelUrl, supportsDoors });
    },
    [modelUrl],
  );

  const handleRetry = useCallback(() => {
    setModelFailed(false);
    setContextLost(false);
    setReadyModel(null);
    setFirstFrameModelUrl(null);
    setRemountKey((k) => k + 1);
  }, []);

  if (!webglSupported || modelFailed) {
    return (
      <div
        className={`relative w-full overflow-hidden border border-white/12 ${className}`}
      >
        <div className={styles.fallback}>
        <StudioFallbackImage src={fallbackImageUrl} alt={title} />
        <p role="status" className="text-sm">
          {modelFailed
            ? 'Không thể tải tệp mô hình 3D. Đang hiển thị ảnh xe.'
            : 'Thiết bị không hỗ trợ WebGL. Đang hiển thị ảnh xe.'}
        </p>
        {modelFailed && (
          <button
            type="button"
            onClick={handleRetry}
            className={`${styles.primary} min-h-11 px-4 py-2 text-sm font-semibold text-white`}
          >
            Thử tải lại 3D
          </button>
        )}
        </div>
      </div>
    );
  }

  return (
    <LayoutGroup id="porsche-3d-viewer">
      <div
        className="w-full"
        onKeyDown={(event) => {
          if (event.key === 'Escape' && activeHotspot) {
            event.stopPropagation();
            closeHotspot(true);
          }
        }}
      >
        <div
          ref={containerRef}
          role="region"
          aria-label={`Khu vực trưng bày 3D ${title}`}
          className={`relative w-full overflow-hidden border border-white/16 bg-obsidian select-none ${
            isFullscreen ? 'h-screen rounded-none border-0' : className
          }`}
        >
        {enableBackdrop && (
          <StageBackdropLayer
            backdropId={activeBackdropId}
            reducedMotion={reducedMotion}
            fallbackBackground="#101112"
            onAvailabilityChange={setHasActiveBackdropImage}
          />
        )}

        {/* Subtle luxury radial spotlight backdrop when photo backdrop is disabled/unavailable */}
        {!showPhotoBackdrop && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_38%,rgba(215,25,32,0.08),transparent_62%)]"
          />
        )}

        {/* Responsive HUD Overlay:
            - Mobile (<sm): compact header + backdrop picker at top; utility dock + swatches + camera at bottom (unobstructed center)
            - Tablet (sm..md): header row 1; backdrop picker + utility dock row 2
            - Desktop (lg+): header, backdrop picker, and utility dock on ONE clean top row */}
        <div className="pointer-events-none absolute inset-0 z-10 grid grid-cols-1 grid-rows-[auto_auto_minmax(0,1fr)_auto_auto] gap-1.5 p-2 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:grid-rows-[auto_auto_minmax(0,1fr)_auto] sm:items-start sm:gap-2.5 sm:p-5 lg:grid-rows-[auto_minmax(0,1fr)_auto]">
          <div className={`${styles.showcaseHeader} pointer-events-auto col-span-full row-start-1 w-full max-w-full min-w-0 justify-self-start px-2.5 py-1.5 shadow-[0_6px_20px_rgb(0_0_0/28%)] sm:w-auto sm:px-3.5 sm:py-2.5 lg:col-span-1 lg:max-w-[440px]`}>
            <div className="hidden items-center gap-2 sm:flex">
              <span className="h-2 w-2 shrink-0 rounded-full bg-[#bc0d23]" aria-hidden="true" />
              <span className="truncate text-[10px] font-semibold tracking-[0.2em] text-racing-red uppercase">
                {subtitle}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 sm:mt-1 sm:justify-start">
              <h3 className="font-display min-w-0 truncate text-[13px] font-semibold text-platinum sm:text-lg">
                {title}
              </h3>
              {canToggleDoors && (
                <span
                  role="status"
                  aria-live="polite"
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-[4px] border border-white/14 bg-[#141720] px-2 py-0.5"
                >
                  <span
                    aria-hidden="true"
                    className={`h-1.5 w-1.5 rounded-full transition-colors ${
                      doorsOpen ? 'bg-[#bc0d23]' : 'bg-[#79DBAC]'
                    }`}
                  />
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.span
                      key={doorsOpen ? 'viewer-door-open' : 'viewer-door-closed'}
                      {...SPEC_SWAP_MOTION}
                      className="font-mono-tabular text-[10px] font-semibold whitespace-nowrap text-platinum"
                    >
                      {doorsOpen ? 'Cửa mở 45°' : 'Cửa đóng'}
                    </motion.span>
                  </AnimatePresence>
                </span>
              )}
            </div>
            <p className="mt-0.5 hidden items-center gap-1.5 text-[11px] text-titanium sm:flex">
              <MousePointerClick className="h-3.5 w-3.5 text-[#727780]" aria-hidden="true" />
              Kéo để xoay 360° · Cuộn để thu phóng
            </p>
          </div>

          {enableBackdrop && (
            <StageBackdropPicker
              value={activeBackdropId}
              onChange={handleBackdropChange}
              className="pointer-events-auto row-start-2 max-w-full justify-self-start sm:col-start-2 sm:row-start-2 sm:justify-self-end lg:row-start-1"
            />
          )}

          <div className={`${styles.showcaseDock} pointer-events-auto row-start-4 flex max-w-full flex-wrap items-center gap-1 justify-self-center p-1 shadow-[0_6px_20px_rgb(0_0_0/28%)] sm:col-start-3 sm:row-start-2 sm:gap-1.5 sm:justify-self-end sm:p-1.5 lg:row-start-1`}>
            {canToggleDoors && (
              <PorscheDoorToggle
                open={doorsOpen}
                vehicleLabel={title}
                onToggle={() => setDoorsOpen((open) => !open)}
              />
            )}
            <motion.button
              type="button"
              whileTap={TAP_BUTTON}
              aria-pressed={autoRotate}
              onClick={() => setAutoRotate((prev) => !prev)}
              title={autoRotate ? 'Tạm dừng tự động xoay' : 'Bật tự động xoay 360°'}
              className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[4px] px-2.5 py-1.5 text-[11px] font-semibold tracking-[0.1em] uppercase transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-platinum sm:min-h-9 ${
                autoRotate
                  ? 'bg-[#bc0d23] text-platinum'
                  : 'text-titanium hover:bg-white/10 hover:text-platinum'
              }`}
            >
              <RotateCw
                className={`h-3.5 w-3.5 ${autoRotate && !reducedMotion ? 'animate-spin [animation-duration:7s]' : ''}`}
                aria-hidden="true"
              />
              <span className="hidden md:inline">Xoay 360°</span>
            </motion.button>

            <motion.button
              type="button"
              whileTap={TAP_BUTTON}
              onClick={handleResetView}
              title="Đặt lại góc nhìn mặc định"
              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[4px] px-2.5 py-1.5 text-[11px] font-semibold tracking-[0.1em] text-titanium uppercase transition-colors hover:bg-white/10 hover:text-platinum focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-platinum sm:min-h-9"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden md:inline">Đặt lại</span>
            </motion.button>

            {fullscreenSupported && (
              <motion.button
                type="button"
                whileTap={TAP_BUTTON}
                onClick={() => void handleToggleFullscreen()}
                aria-label={isFullscreen ? 'Thoát toàn màn hình' : 'Xem toàn màn hình'}
                title={isFullscreen ? 'Thoát toàn màn hình' : 'Xem toàn màn hình'}
                className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-[4px] p-1.5 text-titanium transition-colors hover:bg-white/10 hover:text-platinum focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-platinum sm:min-h-9 sm:min-w-9"
              >
                {isFullscreen ? (
                  <Minimize2 className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Maximize2 className="h-4 w-4" aria-hidden="true" />
                )}
              </motion.button>
            )}
          </div>

          {/* Bottom Glassmorphism Control Dock: Quick Paint Swatches + Gliding Camera Presets */}
          <div className="pointer-events-none col-span-full row-start-5 flex flex-col items-center justify-between gap-1.5 self-end sm:row-start-4 sm:flex-row sm:gap-2 lg:row-start-3">
            {/* Quick Factory Paint Preview Swatches (accessible on desktop & mobile) */}
            <div
              role="group"
              aria-label="Màu sơn trưng bày nhanh"
              className={`${styles.showcaseDock} pointer-events-auto flex items-center gap-2 px-3 py-1.5`}
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-racing-red" aria-hidden="true" />
              <div className="flex items-center gap-1.5">
                {swatches.map((swatch) => {
                  const selected = activeSwatch.id === swatch.id;
                  return (
                    <motion.button
                      key={swatch.id}
                      type="button"
                      whileTap={TAP_BUTTON}
                      title={swatch.label}
                      aria-label={`Chọn màu sơn ${swatch.label}`}
                      aria-pressed={selected}
                      onClick={() => setActiveSwatch(swatch)}
                      className="relative flex h-7 w-7 cursor-pointer items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-platinum"
                    >
                      {selected && (
                        <motion.span
                          layoutId="porsche-viewer-swatch-ring"
                          transition={TRANSITION_SPRING_TACTILE}
                          className="absolute inset-0 rounded-full border-2 border-racing-red"
                        />
                      )}
                      <span
                        aria-hidden="true"
                        className={`h-5 w-5 rounded-full border ${
                          selected ? 'border-white' : 'border-white/30'
                        }`}
                        style={{
                          background: swatch.secondaryPreviewHex
                            ? `linear-gradient(135deg, ${swatch.previewHex} 50%, ${swatch.secondaryPreviewHex} 50%)`
                            : swatch.previewHex,
                        }}
                      />
                    </motion.button>
                  );
                })}
              </div>
              <div className="ml-1 hidden min-w-[116px] overflow-hidden md:block">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={activeSwatch.id}
                    {...SPEC_SWAP_MOTION}
                    className="block truncate text-[10px] font-semibold tracking-[0.1em] text-platinum uppercase"
                  >
                    {activeSwatch.label}
                  </motion.span>
                </AnimatePresence>
              </div>
            </div>

            {/* 5 Camera Viewpoint Presets with gliding layoutId active indicator */}
            <div
              role="group"
              aria-label="Góc nhìn Camera 3D"
              className={`${styles.showcaseDock} no-scrollbar pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto p-1`}
            >
              {PORSCHE_CAMERA_PRESETS.map((preset) => {
                const active = !activeHotspot && activePresetId === preset.id;
                return (
                  <motion.button
                    key={preset.id}
                    type="button"
                    whileTap={TAP_BUTTON}
                    aria-pressed={active}
                    onClick={() => {
                      setActiveHotspotId(null);
                      setExternalFocus(null);
                      savedAutoRotateRef.current = null;
                      setActivePresetId(preset.id);
                      setAutoRotate(false);
                    }}
                    className={`relative min-h-10 shrink-0 cursor-pointer rounded-[4px] px-2.5 py-1.5 text-[11px] font-semibold tracking-[0.08em] whitespace-nowrap uppercase transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-platinum sm:min-h-8 sm:px-3 ${
                      active ? 'text-platinum' : 'text-titanium hover:text-platinum'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="porsche-viewer-cam-pill"
                        transition={TRANSITION_SPRING_TACTILE}
                        className={`${styles.activePill} absolute inset-0 rounded-[2px]`}
                      />
                    )}
                    <span className="relative z-10">{preset.label}</span>
                  </motion.button>
                );
              })}
            </div>

            {/* Optional Deep Configurator Link */}
            {showConfiguratorLink && (
              <Link
                href={configuratorHref}
                className="pointer-events-auto hidden min-h-10 items-center gap-1.5 rounded-[4px] border border-white/18 bg-[#0D0F13]/78 px-3.5 py-2 text-[11px] font-semibold tracking-[0.12em] text-platinum uppercase shadow-[0_6px_20px_rgb(0_0_0/28%)] backdrop-blur-md transition-colors hover:border-racing-red hover:bg-[#bc0d23] xl:inline-flex"
              >
                Tùy biến cấu hình
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>

        {/* Three.js Showroom Canvas */}
        <div className="relative z-[1] h-full w-full">
          <Canvas
            key={remountKey}
            shadows
            dpr={[1, 2]}
            camera={{ position: [4.35, 1.8, 4.55], fov: 38, near: 0.1, far: 80 }}
            gl={{
              alpha: true,
              antialias: true,
              powerPreference: 'high-performance',
              toneMapping: THREE.NeutralToneMapping,
              toneMappingExposure: 0.94,
            }}
            onCreated={({ gl }) => {
              setCanvasEl(gl.domElement);
            }}
          >
            <ViewerRendererSync transparentBg={showPhotoBackdrop} />
            {!showPhotoBackdrop && (
              <>
                <color attach="background" args={['#101112']} />
                <fog attach="fog" args={['#101112', 13, 32]} />
              </>
            )}

          {/* Synced Automotive Studio Lighting Rig (track-garage ↔ bright-studio) */}
          <ViewerBackdropLighting
            backdropId={activeBackdropId}
            showPhotoBackdrop={showPhotoBackdrop}
            reducedMotion={reducedMotion}
          />

          {/* Neutral Studio Environment Softboxes (zero red/pink cast onto body paint) */}
          <Environment resolution={256} frames={1}>
            <Lightformer
              form="rect"
              intensity={1.75}
              position={[0, 6.8, 0.5]}
              rotation={[Math.PI / 2, 0, 0]}
              scale={[12, 5.5, 1]}
              color="#f8f9fb"
            />
            <Lightformer
              form="rect"
              intensity={1.25}
              position={[8.5, 2.2, 2.5]}
              rotation={[0, -Math.PI / 2.2, 0]}
              scale={[14, 1.8, 1]}
              color="#f4f6fa"
            />
            <Lightformer
              form="rect"
              intensity={1.0}
              position={[-8.5, 2.4, -1.5]}
              rotation={[0, Math.PI / 2.2, 0]}
              scale={[14, 2.2, 1]}
              color="#f1f4f8"
            />
            <Lightformer
              form="rect"
              intensity={1.45}
              position={[0, 2.6, -8.5]}
              rotation={[0, 0, 0]}
              scale={[14, 2.2, 1]}
              color="#dde5f2"
            />
            <Lightformer
              form="rect"
              intensity={0.82}
              position={[0, 1.4, 8.5]}
              rotation={[0, Math.PI, 0]}
              scale={[10, 1.6, 1]}
              color="#f5f6f8"
            />
            <Lightformer
              form="ring"
              intensity={0.3}
              position={[0, 5.2, 0]}
              rotation={[Math.PI / 2, 0, 0]}
              scale={16}
              color="#e7ebf2"
            />
          </Environment>

          {/* Showroom Turntable Floor / Transparent Shadow-Catcher */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, 0]} receiveShadow>
            <circleGeometry args={[20, 64]} />
            {showPhotoBackdrop ? (
              <shadowMaterial transparent opacity={activeScene.shadowOpacity} color="#090b0f" />
            ) : (
              <meshStandardMaterial color="#1b1c1e" roughness={0.5} metalness={0.1} />
            )}
          </mesh>

          {/* Single-Pass Baked Ground Contact Shadows (RTX 3050 Friendly) */}
          <ContactShadows
            position={[0, 0.002, 0]}
            opacity={showPhotoBackdrop ? activeScene.contactShadowOpacity : 0.82}
            scale={11.5}
            blur={2.1}
            far={3.5}
            frames={1}
          />

          <ViewerErrorBoundary key={modelUrl} onError={() => setModelFailed(true)}>
            <Suspense fallback={null}>
              <PorscheModel
                modelUrl={modelUrl}
                materialMappings={materialMappings}
                paintHex={activeSwatch.hex}
                paintFinish={activeSwatch.finish}
                secondaryPaintHex={activeSwatch.secondaryHex ?? null}
                secondaryPaintFinish={activeSwatch.secondaryFinish ?? activeSwatch.finish}
                reducedMotion={reducedMotion}
                doorsOpen={doorsOpen && modelReady}
                onLoaded={handleModelLoaded}
              />
            </Suspense>
          </ViewerErrorBoundary>

          <FirstFrameDetector
            active={modelReady && !firstFrameRendered}
            onFirstFrame={() => setFirstFrameModelUrl(modelUrl)}
          />

          <CameraRig
            activePresetId={activePresetId}
            focusTarget={cameraFocusTarget}
            initialOverviewCamera={initialOverviewCamera}
            restoreCounter={restoreCounter}
            autoRotate={autoRotate}
            resetCounter={resetCounter}
            reducedMotion={reducedMotion}
          />
          {modelReady && hotspots.length > 0 && (
            <HotspotProjector hotspots={hotspots} pinRefs={pinRefs} />
          )}
          </Canvas>
        </div>

        {/* 3D Projected Hotspot Pins */}
        {modelReady && !contextLost && hotspots.length > 0 && (
          <div className="pointer-events-none absolute inset-0 z-[8] overflow-hidden">
            {hotspots.map((spot) => {
              const isSelected = activeHotspot?.id === spot.id;
              return (
                <button
                  key={spot.id}
                  ref={(el) => {
                    pinRefs.current[spot.id] = el;
                  }}
                  type="button"
                  data-testid={`hotspot-pin-${spot.id}`}
                  data-visible="false"
                  aria-hidden="true"
                  tabIndex={-1}
                  aria-pressed={isSelected}
                  aria-label={`Khám phá ${spot.label}`}
                  onClick={(e) => selectHotspot(spot.id, e.currentTarget)}
                  className={`group absolute top-0 left-0 inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[11px] font-semibold whitespace-nowrap shadow-[0_6px_18px_rgb(0_0_0/48%)] backdrop-blur-sm transition-opacity duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-platinum [&[data-visible='false']]:pointer-events-none [&[data-visible='false']]:opacity-0 [&[data-visible='true']]:pointer-events-auto [&[data-visible='true']]:opacity-100 ${
                    isSelected
                      ? 'border-white bg-[#D71920] text-white'
                      : 'border-white/70 bg-[#101112]/88 text-platinum hover:border-[#ff384e] hover:bg-[#1a1c22]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`h-2.5 w-2.5 shrink-0 rounded-full border border-white/80 ${
                      isSelected ? 'bg-white' : 'bg-[#D71920]'
                    }`}
                  />
                  <span>{spot.shortLabel}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Desktop/Tablet Floating Hotspot Detail Card */}
        {modelReady && !contextLost && activeHotspot && !isCompactViewport && (
          <div className="pointer-events-none absolute top-[66px] right-4 bottom-[66px] z-[15] hidden sm:flex sm:items-end">
            <HotspotDetailCard
              hotspot={activeHotspot}
              compact={false}
              onClose={() => closeHotspot(true)}
            />
          </div>
        )}

        {/* Real-time Asset Loading Progress + Placeholder Hold (strictly OUTSIDE <Canvas>) */}
        <LoadingProgressOverlay
          visible={!firstFrameRendered && !contextLost}
          title={title}
          fallbackImageUrl={fallbackImageUrl}
          reducedMotion={reducedMotion}
        />

        {/* WebGL Context Lost Recovery Overlay */}
        {contextLost && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-obsidian/94 p-6 text-center">
            <StudioFallbackImage
              src={fallbackImageUrl}
              alt={title}
              className="max-h-[55%] max-w-full rounded object-contain"
            />
            <p className="mt-4 text-xs tracking-[0.14em] text-titanium uppercase">
              Ngữ cảnh đồ họa WebGL tạm gián đoạn — đang chờ GPU khôi phục.
            </p>
            <button
              type="button"
              onClick={handleRetry}
              className="mt-4 min-h-11 rounded bg-[#bc0d23] px-4 py-2 text-[11px] font-semibold tracking-[0.14em] text-platinum uppercase"
            >
              Khôi phục Showroom 3D
            </button>
          </div>
        )}
        </div>

        {/* Mobile Hotspot Detail Card (rendered cleanly beneath canvas so it never obscures the 3D car) */}
        {modelReady && !contextLost && activeHotspot && isCompactViewport && (
          <HotspotDetailCard
            hotspot={activeHotspot}
            compact
            onClose={() => closeHotspot(true)}
          />
        )}

        {/* Equivalent Outside-Canvas Keyboard & Touch Hotspot Access Bar */}
        {modelReady && !contextLost && hotspots.length > 0 && (
          <div
            data-testid="hotspot-external-bar"
            role="region"
            aria-label="Khám phá chi tiết xe 3D"
            className="flex flex-wrap items-center justify-between gap-2 border-x border-b border-white/16 bg-[#13151A] px-3 py-2.5 sm:px-4"
          >
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <span className="inline-flex items-center gap-1.5 pr-1 text-[11px] font-semibold tracking-[0.12em] text-titanium uppercase">
                <Crosshair className="h-3.5 w-3.5 text-racing-red" aria-hidden="true" />
                Khám phá chi tiết:
              </span>
              {hotspots.map((spot) => {
                const selected = activeHotspot?.id === spot.id;
                return (
                  <button
                    key={spot.id}
                    type="button"
                    data-testid={`hotspot-btn-${spot.id}`}
                    aria-pressed={selected}
                    onClick={(e) => selectHotspot(spot.id, e.currentTarget)}
                    className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[4px] border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-platinum sm:min-h-9 ${
                      selected
                        ? 'border-racing-red bg-[#D71920] text-white'
                        : 'border-white/18 bg-[#1B1D24] text-platinum hover:border-racing-red/70 hover:bg-[#242730]'
                    }`}
                  >
                    {spot.label}
                  </button>
                );
              })}
            </div>
            {activeHotspot && (
              <button
                type="button"
                data-testid="hotspot-bar-restore-btn"
                onClick={() => closeHotspot(true)}
                className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[4px] border border-white/20 bg-white/6 px-3 py-1.5 text-xs font-semibold text-platinum transition-colors hover:border-racing-red hover:bg-[#bc0d23] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-platinum sm:min-h-9"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Quay lại góc trước
              </button>
            )}
          </div>
        )}
      </div>
    </LayoutGroup>
  );
}

export default Porsche3DViewer;
