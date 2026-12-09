'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import {
  AlertTriangle,
  Bookmark,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Copy,
  Eye,
  Lightbulb,
  Moon,
  RotateCcw,
  RotateCw,
  Share2,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  SPEC_SWAP_MOTION,
  STATUS_FEEDBACK_MOTION,
  STEP_SLIDE_VARIANTS,
  TAP_BUTTON,
  TRANSITION_FAST,
  TRANSITION_SPRING_TACTILE,
} from '../lib/motionTokens';
import {
  evaluateConfigurationApi,
  fetchAsset3DByVariant,
  fetchCarBySlug,
  fetchCars,
  fetchConfigurationByShareCode,
  fetchOptionCatalog,
  saveConfigurationApi,
  type Asset3DCameraPreset,
  type Asset3DDetailResponse,
  type CompatibilityEvaluationResult,
  type OptionItemDto,
  type SavedConfigurationDto,
} from '../services/apiClient';
import { detectWebGLSupport } from '../engine/webglSupport';
import type { PaintFinishType, PaintTargetState } from '../engine/paintEngine';
import type { QualityTier } from '../components/three/ShowroomStage';
import type { Car3DRuntimeCapabilities } from '../components/three/CarModelRig';
import {
  DEFAULT_CONFIGURATOR_BACKDROP_ID,
  type StageBackdropId,
} from '../components/three/stageBackdrop';
import { StageBackdropPicker } from '../components/three/StageBackdropPicker';
import { StudioFallbackImage } from '../components/three/StudioFallbackImage';
import styles from '../components/three/Studio.module.css';
import { useAuthStore } from '../stores/authStore';
import {
  CONTACT_PRICE_LABEL,
  formatPriceOrContact,
  formatVnd,
  hasConfirmedPricing,
} from '../utils/formatters';
import { CheckoutDrawerModal } from '../components/sales/CheckoutDrawerModal';
import { ConfigurationReviewModal } from '../components/configurator/ConfigurationReviewModal';
import { PhotoConfiguratorStage } from '../components/configurator/PhotoConfiguratorStage';
import {
  MAYBACH_TWO_TONE_LOWER_COLORS,
  MAYBACH_TWO_TONE_UPPER_COLORS,
  getVehicleShowroomProfile,
  sortBackendPaintOptions,
} from '../lib/vehicleShowroomCatalog';
import {
  applyOptionSelection,
  describeOption3DImpact,
  extractUserOwnedOptionCodes,
  getOptionExclusivitySlot,
  reconcileSelectionWithCatalog,
  type Option3DImpactDescriptor,
} from './configuratorOptionLogic';

const ShowroomStage = dynamic(
  () => import('../components/three/ShowroomStage').then((m) => m.ShowroomStage),
  {
    ssr: false,
    loading: () => (
      <div role="status" className={styles.fallback}>
        Đang mở khung xem 3D…
      </div>
    ),
  },
);

const RACE_EASE = [0.18, 0.76, 0.18, 1] as const;
const RACE_FEEDBACK_TRANSITION = { duration: 0.22, ease: RACE_EASE } as const;

const CAPABILITY_BADGE_STYLES: Record<Option3DImpactDescriptor['kind'], string> = {
  'live-material': 'border-[#16A34A]/45 bg-[#16A34A]/12 text-[#79DBAC]',
  'live-mesh': 'border-[#16A34A]/45 bg-[#16A34A]/12 text-[#79DBAC]',
  'live-rim-color': 'border-[#16A34A]/45 bg-[#16A34A]/12 text-[#79DBAC]',
  'live-rim-geometry': 'border-[#16A34A]/45 bg-[#16A34A]/12 text-[#79DBAC]',
  'bundle-3d': 'border-[#16A34A]/45 bg-[#16A34A]/12 text-[#79DBAC]',
  'asset-limited': 'border-[#D97706]/45 bg-[#D97706]/12 text-[#FCD34D]',
  'rule-linked': 'border-sky-400/35 bg-sky-400/10 text-sky-200',
  'business-only': 'border-titanium/25 bg-white/5 text-titanium',
};

const PAINT_FINISH_LABELS: Record<string, string> = {
  Glossy: 'Bóng · Glossy',
  Metallic: 'Ánh kim · Metallic',
  Matte: 'Nhám Satin · Matte',
  Pearl: 'Ngọc trai · Pearl',
};

function buildSelectionKey(variantId: string | undefined, codes: readonly string[]): string {
  return `${variantId ?? ''}::${[...codes].sort().join(',')}`;
}

const DEFAULT_FALLBACK_ASSET: Asset3DDetailResponse = {
  id: 'studio-placeholder-fallback',
  carVariantId: '',
  version: 1,
  assetName: 'AUTO360 Technical 3D Studio Coupe (Placeholder)',
  glbPath: '/storage/models/poc-coupe.glb',
  fileSizeBytes: 590280,
  sha256Checksum: '',
  fallbackImageUrl: '/storage/images/poc-coupe-fallback.svg',
  isPlaceholder: true,
  materialMappings: [
    { semanticRole: 'BodyPaint', targetMaterialPattern: 'Mat_BodyPaint', useRegex: false, defaultHexColor: '#D71920' },
    { semanticRole: 'BrakeCaliper', targetMaterialPattern: 'Mat_BrakeCaliper', useRegex: false, defaultHexColor: '#D71920' },
    { semanticRole: 'WheelRim', targetMaterialPattern: 'Mat_RimMetal', useRegex: false, defaultHexColor: '#C2C6CD' },
    { semanticRole: 'SeatLeather', targetMaterialPattern: 'Mat_InteriorLeather', useRegex: false, defaultHexColor: '#232428' },
    { semanticRole: 'Headlight', targetMaterialPattern: 'Mat_Headlight', useRegex: false, defaultHexColor: null },
    { semanticRole: 'Taillight', targetMaterialPattern: 'Mat_Taillight', useRegex: false, defaultHexColor: null },
  ],
  meshMappings: [
    { optionCode: 'EXT_REAR_WING_CARBON', targetMeshPattern: 'Rear_Wing', actionType: 'ToggleVisibility', defaultVisible: false },
  ],
  cameraPresets: [
    { code: 'CINEMATIC', label: 'Điện ảnh', position: [4.5, 1.75, 4.6], target: [0, 0.55, 0], fov: 38 },
    { code: 'FRONT', label: 'Phía trước', position: [0, 1.35, 5.4], target: [0, 0.55, 0], fov: 38 },
    { code: 'REAR', label: 'Phía sau', position: [0, 1.45, -5.4], target: [0, 0.55, 0], fov: 38 },
    { code: 'WHEELS', label: 'Mâm & Phanh', position: [2.7, 0.72, 2.25], target: [0.85, 0.36, 1.35], fov: 34 },
    { code: 'INTERIOR', label: 'Nội thất', position: [0.35, 1.25, -0.35], target: [0, 0.76, 0.65], fov: 50 },
  ],
};

export function ConfiguratorPage({
  routeSlug: propSlug,
  shareCode: propShareCode,
}: {
  routeSlug?: string;
  shareCode?: string;
} = {}) {
  const params = useParams<{ slug?: string; shareCode?: string }>();
  const routeSlug = propSlug ?? params?.slug;
  const shareCode = propShareCode ?? params?.shareCode;
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user, openAuthModal } = useAuthStore();

  // Defer client-only Three.js stage mounting until after hydration so Next.js 15 <Suspense> never stalls
  const [stageMounted, setStageMounted] = useState(false);
  const [webglSupported, setWebglSupported] = useState(true);
  const [failedStagePath, setFailedStagePath] = useState<string>();
  const [reducedMotion, setReducedMotion] = useState(false);

  const [selectedCodes, setSelectedCodes] = useState<string[]>([]);
  const [stageCapabilities, setStageCapabilities] = useState<Car3DRuntimeCapabilities | null>(null);
  const [activeGroupCode, setActiveGroupCode] = useState<string>('EXTERIOR');
  const [tabDirection, setTabDirection] = useState<number>(1);
  const [activeCameraCode, setActiveCameraCode] = useState<string>('CINEMATIC');
  const [backdropId, setBackdropId] = useState<StageBackdropId>(DEFAULT_CONFIGURATOR_BACKDROP_ID);
  const [isNightMode, setIsNightMode] = useState<boolean>(true);
  const [previewPaintId, setPreviewPaintId] = useState<string | null>(null);
  const [twoToneState, setTwoToneState] = useState<{
    active: boolean;
    upperId: string;
    lowerId: string;
  }>({
    active: false,
    upperId: MAYBACH_TWO_TONE_UPPER_COLORS[0].id,
    lowerId: MAYBACH_TWO_TONE_LOWER_COLORS[0].id,
  });
  const [headlightsOn, setHeadlightsOn] = useState<boolean>(true);
  const [autoRotate, setAutoRotate] = useState<boolean>(false);
  const [quality, setQuality] = useState<QualityTier>('Medium');
  const [resetCounter, setResetCounter] = useState<number>(0);
  const [evaluation, setEvaluation] = useState<CompatibilityEvaluationResult | null>(null);
  const [isEvaluating, setIsEvaluating] = useState<boolean>(false);
  const [evaluatedKey, setEvaluatedKey] = useState<string>('');
  const [evalError, setEvalError] = useState<string | null>(null);
  const [priceDeltaFeedback, setPriceDeltaFeedback] = useState<{ delta: number; seq: number } | null>(null);
  const [optionFeedback, setOptionFeedback] = useState<{ text: string; seq: number } | null>(null);
  const [configName, setConfigName] = useState<string>('');
  const [savedResult, setSavedResult] = useState<SavedConfigurationDto | null>(null);
  const [lastShareCode, setLastShareCode] = useState<string | null>(null);
  const [savePanelOpen, setSavePanelOpen] = useState<boolean>(false);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [copyError, setCopyError] = useState<boolean>(false);
  const [checkoutOpen, setCheckoutOpen] = useState<boolean>(false);
  const [reviewOpen, setReviewOpen] = useState<boolean>(false);
  const [evalRetryCounter, setEvalRetryCounter] = useState<number>(0);
  const [isDirtySinceShare, setIsDirtySinceShare] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [hydratedShareCode, setHydratedShareCode] = useState<string | null>(null);
  const [tabScrollState, setTabScrollState] = useState<{ canLeft: boolean; canRight: boolean }>({
    canLeft: false,
    canRight: false,
  });

  const evalSeqRef = useRef(0);
  const selectedCodesRef = useRef<string[]>(selectedCodes);
  selectedCodesRef.current = selectedCodes;
  const skipAutoEvalKeyRef = useRef<string | null>(null);
  const autoResolveAbortRef = useRef<AbortController | null>(null);
  const lastSlugAssetRef = useRef<{ slug: string; asset: Asset3DDetailResponse } | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const deltaTimerRef = useRef<number | null>(null);
  const optionTimerRef = useRef<number | null>(null);
  const prevServerTotalRef = useRef<number | null>(null);
  const prevVariantForPriceRef = useRef<string | undefined>(undefined);
  const tabRailRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setWebglSupported(detectWebGLSupport());
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener?.('change', onChange);
    setStageMounted(true);
    return () => {
      mq.removeEventListener?.('change', onChange);
      autoResolveAbortRef.current?.abort();
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      if (deltaTimerRef.current !== null) window.clearTimeout(deltaTimerRef.current);
      if (optionTimerRef.current !== null) window.clearTimeout(optionTimerRef.current);
    };
  }, []);

  const sharedConfigQuery = useQuery({
    queryKey: ['configurator', 'share', shareCode],
    queryFn: () => fetchConfigurationByShareCode(shareCode!),
    enabled: Boolean(shareCode),
    retry: false,
  });

  const canLoadCar = !shareCode || sharedConfigQuery.isSuccess;
  const activeSlug = sharedConfigQuery.data?.modelSlug ?? routeSlug ?? 'porsche-911-carrera';
  const showroomProfile = useMemo(() => getVehicleShowroomProfile(activeSlug), [activeSlug]);

  useEffect(() => {
    if (shareCode) {
      setPreviewPaintId(null);
      setTwoToneState((prev) => ({ ...prev, active: false }));
      return;
    }
    setPreviewPaintId(showroomProfile?.signaturePaints[0]?.id ?? null);
    setTwoToneState({
      active: Boolean(showroomProfile?.supportsTwoTonePaint),
      upperId: MAYBACH_TWO_TONE_UPPER_COLORS[0].id,
      lowerId: MAYBACH_TWO_TONE_LOWER_COLORS[0].id,
    });
  }, [activeSlug, shareCode, showroomProfile]);

  const allCarsQuery = useQuery({
    queryKey: ['catalog', 'cars', 'switcher'],
    queryFn: () => fetchCars({ page: 1, pageSize: 24 }),
  });

  const carQuery = useQuery({
    queryKey: ['catalog', 'detail', activeSlug],
    queryFn: () => fetchCarBySlug(activeSlug),
    enabled: canLoadCar,
  });

  const requestedVariantId = sharedConfigQuery.data?.carVariantId ?? searchParams.get('variant');
  const activeVariant = useMemo(() => {
    const variants = carQuery.data?.variants ?? [];
    if (requestedVariantId) {
      const found = variants.find((v) => v.id === requestedVariantId);
      if (found) return found;
    }
    return variants.find((v) => v.isDefaultVariant) ?? variants[0] ?? null;
  }, [carQuery.data, requestedVariantId]);

  useEffect(() => {
    if (sharedConfigQuery.data && hydratedShareCode !== sharedConfigQuery.data.shareCode) {
      const userOwnedCodes = extractUserOwnedOptionCodes(sharedConfigQuery.data.items);
      selectedCodesRef.current = userOwnedCodes;
      setSelectedCodes(userOwnedCodes);
      setConfigName(sharedConfigQuery.data.name);
      setHydratedShareCode(sharedConfigQuery.data.shareCode);
      setLastShareCode(null);
      setIsDirtySinceShare(false);
    }
  }, [sharedConfigQuery.data, hydratedShareCode]);

  const asset3DQuery = useQuery({
    queryKey: ['catalog', 'asset3d', activeVariant?.id],
    queryFn: () => fetchAsset3DByVariant(activeVariant!.id),
    enabled: Boolean(activeVariant?.id && activeVariant.has3DAsset),
    retry: false,
  });

  if (asset3DQuery.data) {
    lastSlugAssetRef.current = { slug: activeSlug, asset: asset3DQuery.data };
  }

  const resolvedVariantAsset =
    asset3DQuery.data ??
    (activeVariant?.has3DAsset && lastSlugAssetRef.current?.slug === activeSlug
      ? lastSlugAssetRef.current.asset
      : undefined);

  const carImage = carQuery.data?.gallery?.[0]?.url ?? carQuery.data?.images[0];
  const activeAsset = useMemo(
    () =>
      resolvedVariantAsset ?? {
        ...DEFAULT_FALLBACK_ASSET,
        assetName: carQuery.data?.name ?? DEFAULT_FALLBACK_ASSET.assetName,
        fallbackImageUrl: carImage ?? DEFAULT_FALLBACK_ASSET.fallbackImageUrl,
      },
    [resolvedVariantAsset, carImage, carQuery.data?.name],
  );
  const hasReal3DAsset = !activeAsset.isPlaceholder;
  const stagePending =
    !stageMounted ||
    Boolean(activeVariant?.has3DAsset && asset3DQuery.isPending && !resolvedVariantAsset);
  const stageError = Boolean(activeVariant?.has3DAsset && asset3DQuery.isError);
  const stageControlsVisible =
    hasReal3DAsset && !stagePending && !stageError && webglSupported && failedStagePath !== activeAsset.glbPath;
  const markStageFailed = useCallback(() => setFailedStagePath(activeAsset.glbPath), [activeAsset.glbPath]);

  useEffect(() => {
    setStageCapabilities(null);
  }, [activeAsset.glbPath]);

  const optionsQuery = useQuery({
    queryKey: ['configurator', 'options', activeVariant?.id],
    queryFn: () => fetchOptionCatalog(activeVariant?.id),
    enabled: Boolean(activeVariant?.id),
  });

  // Hydrate variant defaults & strip options unavailable on newly selected variants
  useEffect(() => {
    if (!optionsQuery.data || !activeVariant?.id) return;
    if (shareCode && hydratedShareCode !== shareCode) return;
    const reconciled = reconcileSelectionWithCatalog(
      selectedCodesRef.current,
      optionsQuery.data.groups,
    );
    const unchanged =
      reconciled.length === selectedCodesRef.current.length &&
      reconciled.every((code, idx) => code === selectedCodesRef.current[idx]);
    if (!unchanged) {
      selectedCodesRef.current = reconciled;
      setSelectedCodes(reconciled);
    }
  }, [optionsQuery.data, activeVariant?.id, shareCode, hydratedShareCode]);

  const allOptionsByCode = useMemo(() => {
    const map = new Map<string, OptionItemDto>();
    for (const grp of optionsQuery.data?.groups ?? []) {
      for (const opt of grp.options) map.set(opt.code, opt);
    }
    return map;
  }, [optionsQuery.data]);

  // Track horizontal overflow on the 6-group tab rail so desktop & mobile show clear scroll cues
  const syncTabScrollState = useCallback(() => {
    const rail = tabRailRef.current;
    if (!rail) return;
    const canLeft = rail.scrollLeft > 4;
    const canRight = rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 4;
    setTabScrollState((prev) =>
      prev.canLeft === canLeft && prev.canRight === canRight ? prev : { canLeft, canRight },
    );
  }, []);

  useEffect(() => {
    syncTabScrollState();
    const rail = tabRailRef.current;
    if (!rail) return;
    rail.addEventListener('scroll', syncTabScrollState, { passive: true });
    window.addEventListener('resize', syncTabScrollState);
    return () => {
      rail.removeEventListener('scroll', syncTabScrollState);
      window.removeEventListener('resize', syncTabScrollState);
    };
  }, [syncTabScrollState, optionsQuery.data?.groups.length]);

  const scrollTabRailBy = (dx: number) => {
    tabRailRef.current?.scrollBy({ left: dx, behavior: reducedMotion ? 'auto' : 'smooth' });
  };

  useEffect(() => {
    evalSeqRef.current += 1;
    autoResolveAbortRef.current?.abort();
    autoResolveAbortRef.current = null;
    skipAutoEvalKeyRef.current = null;
    setEvaluation(null);
    setEvaluatedKey('');
    setEvalError(null);
    setSavedResult(null);
    setPriceDeltaFeedback(null);
    prevServerTotalRef.current = null;
    prevVariantForPriceRef.current = activeVariant?.id;
  }, [activeVariant?.id]);

  // Trigger authoritative backend-confirmed price delta cue whenever server grandTotal changes
  useEffect(() => {
    if (!evaluation || prevVariantForPriceRef.current !== activeVariant?.id) return;
    if (!hasConfirmedPricing(evaluation.basePrice, evaluation.depositAmount)) {
      prevServerTotalRef.current = null;
      setPriceDeltaFeedback(null);
      return;
    }
    const nextTotal = evaluation.grandTotal;
    const prevTotal = prevServerTotalRef.current;
    prevServerTotalRef.current = nextTotal;

    if (prevTotal !== null && prevTotal !== nextTotal) {
      const delta = nextTotal - prevTotal;
      setPriceDeltaFeedback((prev) => ({ delta, seq: (prev?.seq ?? 0) + 1 }));
      if (deltaTimerRef.current !== null) window.clearTimeout(deltaTimerRef.current);
      deltaTimerRef.current = window.setTimeout(() => {
        setPriceDeltaFeedback(null);
      }, 2800);
    }
  }, [evaluation, activeVariant?.id]);

  // Abortable, sequence-guarded live server-side Evaluate (backend remains 100% authoritative)
  useEffect(() => {
    if (!activeVariant?.id || !canLoadCar) return;
    if (shareCode && hydratedShareCode !== shareCode) return;
    if (optionsQuery.isPending) return;

    const reqKey = buildSelectionKey(activeVariant.id, selectedCodes);
    if (skipAutoEvalKeyRef.current === reqKey) {
      skipAutoEvalKeyRef.current = null;
      return;
    }

    const seq = ++evalSeqRef.current;
    const controller = new AbortController();
    setIsEvaluating(true);

    void evaluateConfigurationApi(
      {
        carVariantId: activeVariant.id,
        selectedOptionCodes: selectedCodes,
        autoResolve: false,
      },
      controller.signal,
    )
      .then((res) => {
        if (evalSeqRef.current === seq) {
          setEvaluation(res);
          setEvaluatedKey(reqKey);
          setEvalError(null);
          setIsEvaluating(false);
        }
      })
      .catch((err: { name?: string; code?: string }) => {
        if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') return;
        if (evalSeqRef.current === seq) {
          setEvalError('Không thể đồng bộ định giá từ Configurator Service.');
          setIsEvaluating(false);
        }
      });

    return () => controller.abort();
  }, [activeVariant?.id, canLoadCar, shareCode, hydratedShareCode, optionsQuery.isPending, selectedCodes, evalRetryCounter]);

  const saveMutation = useMutation({
    mutationFn: saveConfigurationApi,
    onSuccess: (saved) => {
      setSavedResult(saved);
      setLastShareCode(saved.shareCode);
      setIsDirtySinceShare(false);
      setSaveError(null);
    },
    onError: () => {
      setSaveError('Không thể lưu cấu hình. Vui lòng kiểm tra xung đột tùy chọn và thử lại.');
    },
  });

  const currentSelectionKey = useMemo(
    () => buildSelectionKey(activeVariant?.id, selectedCodes),
    [activeVariant?.id, selectedCodes],
  );

  const effectiveCodeSet = useMemo(() => {
    if (evaluation && evaluatedKey === currentSelectionKey) {
      return new Set(evaluation.resolvedOptionCodes);
    }
    return new Set(selectedCodes);
  }, [evaluation, evaluatedKey, currentSelectionKey, selectedCodes]);

  const evaluatedLineByCode = useMemo(
    () => new Map(evaluation?.items.map((i) => [i.code, i]) ?? []),
    [evaluation],
  );

  const activePaintOption = useMemo(() => {
    for (const code of effectiveCodeSet) {
      const opt = allOptionsByCode.get(code);
      if (opt?.subCategory === 'Paint' && opt.hexColor) {
        return opt;
      }
    }
    return null;
  }, [effectiveCodeSet, allOptionsByCode]);

  const activePreviewPaint = useMemo(
    () =>
      previewPaintId
        ? showroomProfile?.signaturePaints.find((item) => item.id === previewPaintId) ?? null
        : null,
    [previewPaintId, showroomProfile],
  );

  const supportsTwoTone = Boolean(
    showroomProfile?.supportsTwoTonePaint || stageCapabilities?.supportsTwoTonePaint,
  );
  const activeUpperTwoTone =
    MAYBACH_TWO_TONE_UPPER_COLORS.find((c) => c.id === twoToneState.upperId) ??
    MAYBACH_TWO_TONE_UPPER_COLORS[0];
  const activeLowerTwoTone =
    MAYBACH_TWO_TONE_LOWER_COLORS.find((c) => c.id === twoToneState.lowerId) ??
    MAYBACH_TWO_TONE_LOWER_COLORS[0];

  const paintTarget: PaintTargetState = useMemo(() => {
    if (twoToneState.active && supportsTwoTone) {
      return {
        hexColor: activeLowerTwoTone.hex,
        finish: activeLowerTwoTone.finish,
        secondaryHexColor: activeUpperTwoTone.hex,
        secondaryFinish: activeUpperTwoTone.finish,
      };
    }
    if (activePreviewPaint) {
      return {
        hexColor: activePreviewPaint.hex,
        finish: activePreviewPaint.finish,
        secondaryHexColor: activePreviewPaint.secondaryHex ?? null,
        secondaryFinish: activePreviewPaint.secondaryFinish ?? null,
      };
    }
    if (activePaintOption?.hexColor) {
      return {
        hexColor: activePaintOption.hexColor,
        finish: (activePaintOption.paintFinish ?? 'Metallic') as PaintFinishType,
        secondaryHexColor: null,
        secondaryFinish: null,
      };
    }
    return { hexColor: '#D71920', finish: 'Metallic', secondaryHexColor: null, secondaryFinish: null };
  }, [
    twoToneState.active,
    supportsTwoTone,
    activeLowerTwoTone,
    activeUpperTwoTone,
    activePreviewPaint,
    activePaintOption,
  ]);

  const isPreviewPaintActive = Boolean((twoToneState.active && supportsTwoTone) || activePreviewPaint);

  const displayPaintName = useMemo(() => {
    if (twoToneState.active && supportsTwoTone) {
      return `Hai tông · ${activeLowerTwoTone.label} / ${activeUpperTwoTone.label}`;
    }
    if (activePreviewPaint) return activePreviewPaint.label;
    return activePaintOption?.name ?? 'Racing Red Metallic';
  }, [
    twoToneState.active,
    supportsTwoTone,
    activeLowerTwoTone.label,
    activeUpperTwoTone.label,
    activePreviewPaint,
    activePaintOption?.name,
  ]);

  const displayPaintFinishLabel = useMemo(() => {
    const raw =
      twoToneState.active && supportsTwoTone
        ? activeLowerTwoTone.finish
        : activePreviewPaint?.finish ?? activePaintOption?.paintFinish ?? paintTarget.finish;
    return PAINT_FINISH_LABELS[raw] ?? raw;
  }, [
    twoToneState.active,
    supportsTwoTone,
    activeLowerTwoTone.finish,
    activePreviewPaint?.finish,
    activePaintOption?.paintFinish,
    paintTarget.finish,
  ]);

  const activePaintFinishLabel = useMemo(() => {
    const raw = activePaintOption?.paintFinish ?? 'Metallic';
    return PAINT_FINISH_LABELS[raw] ?? raw;
  }, [activePaintOption?.paintFinish]);

  const handleBackdropChange = useCallback((next: StageBackdropId) => {
    setBackdropId(next);
    setIsNightMode(next !== 'bright-studio');
  }, []);

  const caliperHex = useMemo(() => {
    for (const code of effectiveCodeSet) {
      const opt = allOptionsByCode.get(code);
      if (opt?.subCategory === 'BrakeCaliper' && opt.hexColor) return opt.hexColor;
    }
    return '#D71920';
  }, [effectiveCodeSet, allOptionsByCode]);

  const rimHex = useMemo(() => {
    for (const code of effectiveCodeSet) {
      const opt = allOptionsByCode.get(code);
      if (opt?.subCategory === 'RimDesign' && opt.hexColor) return opt.hexColor;
    }
    return '#C2C6CD';
  }, [effectiveCodeSet, allOptionsByCode]);

  const interiorHex = useMemo(() => {
    for (const code of effectiveCodeSet) {
      const opt = allOptionsByCode.get(code);
      if (opt?.subCategory === 'SeatColor' && opt.hexColor) return opt.hexColor;
    }
    return '#232428';
  }, [effectiveCodeSet, allOptionsByCode]);

  const cameraPresets = useMemo(
    () =>
      activeAsset.cameraPresets.length > 0
        ? activeAsset.cameraPresets
        : DEFAULT_FALLBACK_ASSET.cameraPresets,
    [activeAsset.cameraPresets],
  );

  const activeCamera: Asset3DCameraPreset = useMemo(() => {
    return cameraPresets.find((p) => p.code === activeCameraCode) ?? cameraPresets[0];
  }, [cameraPresets, activeCameraCode]);

  const handleSelectOption = useCallback(
    (opt: OptionItemDto) => {
      if (opt.subCategory === 'Paint') {
        setPreviewPaintId(null);
        setTwoToneState((prev) => ({ ...prev, active: false }));
      }

      const includedFreeCodes = new Set<string>();
      for (const line of evaluatedLineByCode.values()) {
        if (line.isIncludedFree) includedFreeCodes.add(line.code);
      }

      const outcome = applyOptionSelection(
        selectedCodesRef.current,
        opt,
        optionsQuery.data?.groups ?? [],
        optionsQuery.data?.rules ?? [],
        includedFreeCodes,
      );

      if (hasReal3DAsset) {
        const impact = describeOption3DImpact({
          option: opt,
          capabilities: stageCapabilities,
          materialMappings: activeAsset.materialMappings,
          meshMappings: activeAsset.meshMappings,
          rules: optionsQuery.data?.rules ?? [],
          hasReal3DAsset,
        });
        if (
          ((opt.subCategory === 'BrakeCaliper' && impact.kind === 'live-material') ||
            (opt.subCategory === 'RimDesign' &&
              (impact.kind === 'live-rim-color' || impact.kind === 'live-rim-geometry'))) &&
          cameraPresets.some((p) => p.code === 'WHEELS')
        ) {
          setActiveCameraCode('WHEELS');
        } else if (
          opt.subCategory === 'SeatColor' &&
          impact.kind === 'live-material' &&
          cameraPresets.some((p) => p.code === 'INTERIOR')
        ) {
          setActiveCameraCode('INTERIOR');
        } else if (
          opt.subCategory === 'Paint' &&
          (activeCameraCode === 'WHEELS' || activeCameraCode === 'INTERIOR')
        ) {
          setActiveCameraCode('CINEMATIC');
        }
      }

      if (!outcome.changed) return;

      autoResolveAbortRef.current?.abort();
      autoResolveAbortRef.current = null;
      selectedCodesRef.current = outcome.nextCodes;

      const nextActionLabel =
        outcome.action === 'deselected' ? `Đã bỏ: ${opt.name}` : `Đã chọn: ${opt.name}`;

      setSavedResult(null);
      setCopiedCode(false);
      setCopyError(false);
      setIsDirtySinceShare(true);
      setOptionFeedback((prev) => ({ text: nextActionLabel, seq: (prev?.seq ?? 0) + 1 }));
      if (optionTimerRef.current !== null) window.clearTimeout(optionTimerRef.current);
      optionTimerRef.current = window.setTimeout(() => {
        setOptionFeedback(null);
      }, 2000);

      setSelectedCodes(outcome.nextCodes);
    },
    [
      optionsQuery.data?.groups,
      optionsQuery.data?.rules,
      evaluatedLineByCode,
      hasReal3DAsset,
      stageCapabilities,
      activeAsset.materialMappings,
      activeAsset.meshMappings,
      cameraPresets,
      activeCameraCode,
    ],
  );

  const handleAutoResolve = () => {
    if (!activeVariant?.id) return;
    autoResolveAbortRef.current?.abort();
    const controller = new AbortController();
    autoResolveAbortRef.current = controller;
    const seq = ++evalSeqRef.current;
    setIsEvaluating(true);
    void evaluateConfigurationApi(
      {
        carVariantId: activeVariant.id,
        selectedOptionCodes: selectedCodesRef.current,
        autoResolve: true,
      },
      controller.signal,
    )
      .then((res) => {
        if (evalSeqRef.current === seq) {
          const userOwnedCodes = extractUserOwnedOptionCodes(res.items);
          const resolvedKey = buildSelectionKey(activeVariant.id, userOwnedCodes);
          skipAutoEvalKeyRef.current = resolvedKey;
          selectedCodesRef.current = userOwnedCodes;
          setEvaluation(res);
          setEvaluatedKey(resolvedKey);
          setEvalError(null);
          setIsEvaluating(false);
          setSavedResult(null);
          setIsDirtySinceShare(true);
          setSelectedCodes(userOwnedCodes);
        }
      })
      .catch((err: { name?: string; code?: string }) => {
        if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') return;
        if (evalSeqRef.current === seq) {
          setEvalError('Không thể tự động điều chỉnh cấu hình. Vui lòng thử lại.');
          setIsEvaluating(false);
        }
      });
  };

  const handleSave = () => {
    if (!activeVariant?.id) return;
    const defaultName = `${carQuery.data?.brandName ?? 'AUTO360'} ${carQuery.data?.name ?? ''} – ${activeVariant.name}`;
    saveMutation.mutate({
      carVariantId: activeVariant.id,
      car3DAssetId: asset3DQuery.data?.id ?? null,
      name: (configName.trim() || defaultName).slice(0, 150),
      selectedOptionCodes: selectedCodes,
      autoResolve: false,
      isPublic: true,
    });
  };

  const handleCopyShareLink = async (code: string) => {
    const url = `${window.location.origin}/configurator/share/${code}`;
    let copied = false;
    try {
      await navigator.clipboard.writeText(url);
      copied = true;
    } catch {
      try {
        const input = document.createElement('textarea');
        input.value = url;
        input.setAttribute('readonly', '');
        input.style.position = 'fixed';
        input.style.opacity = '0';
        document.body.appendChild(input);
        input.select();
        copied = document.execCommand('copy');
        document.body.removeChild(input);
      } catch {
        copied = false;
      }
    }

    setCopyError(!copied);
    setCopiedCode(copied);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedCode(false);
      setCopyError(false);
    }, 2200);
  };

  if (carQuery.isPending && !sharedConfigQuery.isError) {
    return <div role="status" className={`${styles.page} ${styles.notice}`}>Đang tải cấu hình xe…</div>;
  }

  if (sharedConfigQuery.isError || carQuery.isError || !activeVariant) {
    const shareError = sharedConfigQuery.isError;
    const requestError = shareError ? sharedConfigQuery.error : carQuery.error;
    const notFound = isAxiosError(requestError) && requestError.response?.status === 404;
    return (
      <div className={`${styles.page} ${styles.notice}`}>
        <AlertTriangle className="h-8 w-8 text-racing-red" aria-hidden="true" />
        <h1>{notFound ? (shareError ? 'Không tìm thấy mã cấu hình' : 'Không tìm thấy mẫu xe') : 'Không thể mở cấu hình xe'}</h1>
        <p>
          {notFound && shareError
            ? `Mã ${shareCode} có thể đã bị xóa hoặc đang ở chế độ riêng tư.`
            : !requestError ? 'Mẫu xe chưa có phiên bản để cấu hình.' : 'Hãy thử tải lại hoặc chọn một mẫu xe từ danh mục.'}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          {requestError && !notFound && (
            <button className={`${styles.primary} min-h-11 px-5 text-sm font-semibold`} type="button" onClick={() => void (shareError ? sharedConfigQuery.refetch() : carQuery.refetch())}>
              Thử tải lại
            </button>
          )}
          <Link href="/cars" className={`${styles.control} inline-flex min-h-11 items-center px-5 text-sm font-semibold`}>
            Về danh mục xe
          </Link>
        </div>
      </div>
    );
  }

  const groups = optionsQuery.data?.groups ?? [];
  const activeGroupIndex = Math.max(
    0,
    groups.findIndex((g) => g.code === activeGroupCode),
  );
  const activeGroup = groups[activeGroupIndex] ?? groups[0];
  const selectGroup = (index: number) => {
    const group = groups[index];
    if (group.code !== activeGroupCode) {
      setTabDirection(index >= activeGroupIndex ? 1 : -1);
      setActiveGroupCode(group.code);
    }
    if (group.linkedCameraPresetCode) setActiveCameraCode(group.linkedCameraPresetCode);
  };
  const currentEvaluation = evaluatedKey === currentSelectionKey ? evaluation : null;
  const lastVariantEvaluation = evaluatedKey.startsWith(`${activeVariant.id}::`) ? evaluation : null;
  const effectiveEvaluation = currentEvaluation ?? lastVariantEvaluation;
  const evaluatedBasePrice = effectiveEvaluation?.basePrice ?? activeVariant.basePrice;
  const displayGrandTotal = effectiveEvaluation?.grandTotal ?? activeVariant.basePrice;
  const displayOptionsTotal = effectiveEvaluation?.optionsTotal ?? 0;
  const displayDeposit = effectiveEvaluation?.depositAmount ?? activeVariant.depositAmount;
  const hasConfirmedPrice = hasConfirmedPricing(evaluatedBasePrice, displayDeposit);
  const rules = optionsQuery.data?.rules ?? [];

  return (
    <LayoutGroup id="configurator-studio">
      <div className={styles.page}>
        <nav className={styles.toolbar} aria-label="Chọn xe cấu hình">
          <Link href={`/cars/${activeSlug}`} className={styles.breadcrumb}>
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            Xem chi tiết xe
          </Link>
          <div className={styles.switcher}>
            <label>
              Mẫu xe
            <select
              value={activeSlug}
              onChange={(e) => {
                setSavedResult(null);
                setLastShareCode(null);
                setConfigName('');
                router.push(`/configurator/${e.target.value}`);
              }}
              aria-label="Chọn mẫu xe"
            >
              {!allCarsQuery.data?.items.some((car) => car.slug === activeSlug) && (
                <option value={activeSlug}>{carQuery.data?.brandName} {carQuery.data?.name}</option>
              )}
              {allCarsQuery.data?.items.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.brandName} {c.name}
                </option>
              ))}
            </select>
            </label>
            {carQuery.data && carQuery.data.variants.length > 1 && (
              <label>
                Phiên bản
              <select
                value={activeVariant.id}
                onChange={(e) => {
                  setSavedResult(null);
                  setIsDirtySinceShare(true);
                  router.push(`/configurator/${activeSlug}?variant=${e.target.value}`);
                }}
                aria-label="Chọn phiên bản"
              >
                {carQuery.data.variants.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({formatPriceOrContact(v.basePrice)})
                  </option>
                ))}
              </select>
              </label>
            )}
          </div>
        </nav>

        <div className={styles.workspace}>
          <section className={styles.stage} aria-label="Khung xem xe">
            {/* Top Floating Controls: Backdrop Picker / Placeholder Badge + Lighting/Quality Rail */}
            {stageControlsVisible && <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-wrap items-start justify-between gap-2 p-2.5 sm:p-4">
              {hasReal3DAsset ? (
                <StageBackdropPicker
                  value={backdropId}
                  onChange={handleBackdropChange}
                  className="pointer-events-auto"
                />
              ) : (
                activeAsset.isPlaceholder && (
                  <span className={`${styles.toolbarControls} hidden px-2.5 py-1 text-xs sm:inline`}>
                    Mô hình minh họa
                  </span>
                )
              )}
              <div className={`${styles.toolbarControls} pointer-events-auto ml-auto flex items-center gap-1 p-1`}>
                <motion.button
                  type="button"
                  whileTap={TAP_BUTTON}
                  onClick={() => {
                    const nextNight = !isNightMode;
                    setIsNightMode(nextNight);
                    setBackdropId(nextNight ? 'track-garage' : 'bright-studio');
                  }}
                  aria-label="Đổi ánh sáng Studio Ngày / Đêm"
                  title="Đổi ánh sáng Studio Ngày / Đêm"
                  className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-[4px] text-titanium transition-colors hover:bg-graphite hover:text-platinum sm:h-8 sm:w-8"
                >
                  {isNightMode ? (
                    <Sun className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Moon className="h-4 w-4" aria-hidden="true" />
                  )}
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={TAP_BUTTON}
                  onClick={() => setHeadlightsOn((h) => !h)}
                  aria-label="Bật / Tắt đèn xe"
                  aria-pressed={headlightsOn}
                  title="Bật / Tắt đèn pha & đèn hậu"
                  className={`inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-[4px] transition-colors sm:h-8 sm:w-8 ${
                    headlightsOn ? 'bg-[#bc0d23]/25 text-platinum' : 'text-titanium hover:text-platinum'
                  }`}
                >
                  <Lightbulb className="h-4 w-4" aria-hidden="true" />
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={TAP_BUTTON}
                  onClick={() => setAutoRotate((r) => !r)}
                  aria-label="Tự động xoay 360 độ"
                  aria-pressed={autoRotate}
                  title="Tự động xoay 360°"
                  className={`inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-[4px] transition-colors sm:h-8 sm:w-8 ${
                    autoRotate ? 'bg-[#bc0d23]/25 text-platinum' : 'text-titanium hover:text-platinum'
                  }`}
                >
                  <RotateCw className="h-4 w-4" aria-hidden="true" />
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={TAP_BUTTON}
                  onClick={() => setResetCounter((c) => c + 1)}
                  aria-label="Đặt lại góc máy"
                  title="Đặt lại góc máy"
                  className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-[4px] text-titanium transition-colors hover:bg-graphite hover:text-platinum sm:h-8 sm:w-8"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                </motion.button>
                <select
                  value={quality}
                  onChange={(e) => setQuality(e.target.value as QualityTier)}
                  aria-label="Chất lượng đồ họa 3D"
                  className="hidden h-8 rounded-[4px] bg-obsidian px-2 font-mono-tabular text-[10px] text-titanium uppercase sm:block"
                >
                  <option value="Low">Low</option>
                  <option value="Medium">Medium</option>
                  <option value="High">High</option>
                </select>
              </div>
            </div>}

            <div className="h-full w-full">
              {stagePending || stageError ? (
                <div role="status" className={styles.fallback}>
                  <StudioFallbackImage src={carImage ?? activeAsset.fallbackImageUrl} alt={carQuery.data?.name ?? 'AUTO360'} />
                  <p>{stageError ? 'Không thể tải dữ liệu 3D. Đang hiển thị ảnh xe.' : 'Đang mở khung xem 3D…'}</p>
                  {stageError && (
                    <button className={`${styles.control} px-3 text-sm`} type="button" onClick={() => void asset3DQuery.refetch()}>
                      Thử tải lại
                    </button>
                  )}
                </div>
              ) : !hasReal3DAsset ? (
                <PhotoConfiguratorStage
                  carName={carQuery.data ? `${carQuery.data.brandName} ${carQuery.data.name}` : 'AUTO360'}
                  gallery={carQuery.data?.gallery ?? []}
                  activePhotoOverride={activePreviewPaint?.photoUrl ?? null}
                  fallbackImageUrl={carImage ?? activeAsset.fallbackImageUrl}
                  paintLabel={displayPaintName}
                  paintHex={paintTarget.hexColor}
                  paintFinishLabel={displayPaintFinishLabel}
                  isPreviewOnly={isPreviewPaintActive}
                  reducedMotion={reducedMotion}
                />
              ) : (
                <Suspense
                  fallback={
                    <div role="status" className={styles.fallback}>Đang mở khung xem 3D…</div>
                  }
                >
                  <ShowroomStage
                    asset={activeAsset}
                    paintTarget={paintTarget}
                    caliperHex={caliperHex}
                    rimHex={rimHex}
                    interiorHex={interiorHex}
                    selectedOptionCodes={effectiveCodeSet}
                    headlightsOn={headlightsOn}
                    isNightMode={isNightMode}
                    backdropId={backdropId}
                    enableBackdrop={hasReal3DAsset}
                    autoRotate={autoRotate}
                    quality={quality}
                    activeCamera={activeCamera}
                    resetCounter={resetCounter}
                    reducedMotion={reducedMotion}
                    webglSupported={webglSupported}
                    activePaintName={displayPaintName}
                    activePaintFinishLabel={displayPaintFinishLabel}
                    activeCameraLabel={activeCamera.label}
                    onCapabilitiesChange={setStageCapabilities}
                    onModelError={markStageFailed}
                  />
                </Suspense>
              )}
            </div>

            {/* Single-Row Scrollable Bottom Camera Dock with gliding layoutId active pill */}
            {stageControlsVisible && <div className="pointer-events-none absolute inset-x-0 bottom-2 z-10 flex justify-center px-2.5 sm:bottom-3.5 sm:px-3">
              <div
                role="group"
                aria-label="Góc máy studio"
                className={`${styles.cameraRail} no-scrollbar pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto p-1`}
              >
                {cameraPresets.map((preset) => {
                  const isActive = activeCamera.code === preset.code;
                  return (
                    <motion.button
                      key={preset.code}
                      type="button"
                      whileTap={TAP_BUTTON}
                      aria-pressed={isActive}
                      onClick={() => setActiveCameraCode(preset.code)}
                      className={`relative min-h-10 shrink-0 cursor-pointer rounded-[4px] px-3 text-[11px] font-semibold tracking-[0.06em] whitespace-nowrap uppercase transition-colors sm:min-h-8 ${
                        isActive ? 'text-white' : 'text-titanium hover:text-platinum'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="config-camera-pill"
                          transition={TRANSITION_SPRING_TACTILE}
                          className={`${styles.activePill} absolute inset-0 rounded-[2px]`}
                        />
                      )}
                      <span className="relative z-10">{preset.label}</span>
                    </motion.button>
                  );
                })}
              </div>
            </div>}
          </section>

          {/* RIGHT 33%: Streamlined Atelier Option Panel & Opaque Sticky Price Bar */}
          <section className={styles.panel} aria-label="Trang bị và báo giá">
            <div className="px-4 pt-3 pb-6 sm:p-6 sm:pb-8">
              <div className={`${styles.heading} border-b border-white/16 pb-2.5 sm:pb-4`}>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium text-racing-red">
                    Cấu hình 3D
                  </p>
                  {shareCode && (
                    <span className="bg-graphite px-2 py-0.5 text-xs text-titanium">
                      Mã chia sẻ {shareCode}
                    </span>
                  )}
                </div>
                <h1 className={`${styles.title} font-display mt-1`}>
                  {carQuery.data?.brandName} {carQuery.data?.name}
                </h1>
                {activeVariant && (
                  <p className="font-mono-tabular mt-0.5 text-[11px] text-titanium sm:mt-1 sm:text-xs">
                    {activeVariant.name} · {activeVariant.horsepower} HP · {activeVariant.torqueNm} Nm · {activeVariant.drivetrain}
                  </p>
                )}
              </div>

              {evalError && (
                <div role="alert" className="mt-4 rounded-[4px] border border-[#D97706]/50 bg-[#D97706]/10 p-3 text-xs text-[#FCD34D]">
                  {evalError}
                </div>
              )}

              <AnimatePresence>
                {evaluation && !evaluation.isValid && evaluation.conflicts.length > 0 && (
                  <motion.div
                    {...STATUS_FEEDBACK_MOTION}
                    className="mt-4 rounded-[6px] border border-racing-red/60 bg-[#bc0d23]/12 p-4"
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-racing-red" aria-hidden="true" />
                      <div className="flex-1">
                        <p className="text-xs font-semibold text-platinum">
                          Phát hiện xung đột hoặc thiếu trang bị đi kèm
                        </p>
                        <ul className="mt-1.5 space-y-1 text-xs text-platinum/90">
                          {evaluation.conflicts.map((c, idx) => (
                            <li key={idx}>• {c.message}</li>
                          ))}
                        </ul>
                        <motion.button
                          type="button"
                          whileTap={TAP_BUTTON}
                          onClick={handleAutoResolve}
                          className="mt-3 inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-[4px] bg-[#bc0d23] px-3.5 text-[11px] font-semibold tracking-[0.08em] text-white uppercase transition-colors hover:bg-[#b8141a]"
                        >
                          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                          Tự động điều chỉnh hợp lệ
                        </motion.button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {optionsQuery.isPending && <p role="status" className="mt-4 text-sm text-titanium">Đang tải trang bị…</p>}
              {optionsQuery.isError && (
                <div role="alert" className="mt-4 flex flex-wrap items-center gap-2 text-sm text-titanium">
                  Không thể tải danh sách trang bị.
                  <button type="button" className={`${styles.control} px-3`} onClick={() => void optionsQuery.refetch()}>Thử tải lại</button>
                </div>
              )}
              {optionsQuery.isSuccess && !activeGroup && <p className="mt-4 text-sm text-titanium">Phiên bản này chưa có trang bị tùy chọn.</p>}
              {activeGroup && <div className="relative mt-2.5 border-b border-white/12 pb-2.5 sm:mt-4 sm:pb-3">
                <div className="mb-1.5 flex items-center justify-between text-[10px] text-titanium">
                  <span className="font-mono-tabular uppercase">
                    Nhóm trang bị
                  </span>
                  {(tabScrollState.canLeft || tabScrollState.canRight) && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label="Cuộn nhóm tùy chọn sang trái"
                        disabled={!tabScrollState.canLeft}
                        onClick={() => scrollTabRailBy(-160)}
                        className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-[4px] border border-titanium/20 bg-carbon text-platinum transition-colors hover:border-white disabled:cursor-default disabled:opacity-30"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label="Cuộn nhóm tùy chọn sang phải"
                        disabled={!tabScrollState.canRight}
                        onClick={() => scrollTabRailBy(160)}
                        className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-[4px] border border-titanium/20 bg-carbon text-platinum transition-colors hover:border-white disabled:cursor-default disabled:opacity-30"
                      >
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="relative">
                  <div
                    ref={tabRailRef}
                    role="tablist"
                    aria-label="Nhóm tùy chọn xe"
                    onKeyDown={(event) => {
                      const nextByKey: Record<string, number> = {
                        ArrowLeft: (activeGroupIndex + groups.length - 1) % groups.length,
                        ArrowRight: (activeGroupIndex + 1) % groups.length,
                        Home: 0,
                        End: groups.length - 1,
                      };
                      const next = nextByKey[event.key];
                      if (next === undefined) return;
                      event.preventDefault();
                      selectGroup(next);
                      event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
                    }}
                    className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pr-4"
                  >
                    {groups.map((grp, idx) => {
                      const isActive = activeGroup?.code === grp.code;
                      const selectedCount = grp.options.filter((opt) =>
                        effectiveCodeSet.has(opt.code),
                      ).length;

                      return (
                        <button
                          key={grp.id}
                          type="button"
                          role="tab"
                          id={`studio-group-${grp.code}`}
                          aria-selected={isActive}
                          aria-controls={isActive ? 'studio-option-panel' : undefined}
                          tabIndex={isActive ? 0 : -1}
                          onClick={() => selectGroup(idx)}
                          className={`relative inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-[2px] border px-3 text-xs font-semibold whitespace-nowrap transition-colors sm:min-h-9 ${
                            isActive
                              ? 'border-racing-red text-white'
                              : 'border-white/16 bg-graphite text-titanium hover:border-racing-red hover:text-platinum'
                          }`}
                        >
                          {isActive && (
                            <motion.span
                              layoutId="config-group-tab-pill"
                              transition={TRANSITION_SPRING_TACTILE}
                              className={`${styles.activePill} absolute inset-0 rounded-[2px]`}
                            />
                          )}
                          <span className="relative z-10">{grp.name}</span>
                          {selectedCount > 0 && (
                            <span
                              className={`relative z-10 rounded-[3px] px-1 font-mono-tabular text-[10px] ${
                                isActive
                                  ? 'bg-black/20 text-white'
                                  : 'bg-[#bc0d23]/20 text-platinum'
                              }`}
                            >
                              {selectedCount}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Subtle gradient edge fade cues when horizontally scrollable */}
                  {tabScrollState.canLeft && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 left-0 w-6 bg-gradient-to-r from-carbon to-transparent"
                    />
                  )}
                  {tabScrollState.canRight && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-carbon to-transparent"
                    />
                  )}
                </div>
              </div>}

              {/* Crisp Directional Group Panel Swap */}
              {activeGroup && <div id="studio-option-panel" role="tabpanel" aria-labelledby={`studio-group-${activeGroup.code}`} className="relative mt-5 overflow-x-clip">
                <AnimatePresence mode="popLayout" initial={false} custom={tabDirection}>
                  {activeGroup && (() => {
                    const paintOptions = activeGroup.options.filter((opt) => opt.subCategory === 'Paint');
                    const orderedPaintOptions = sortBackendPaintOptions(paintOptions, activeSlug);
                    const otherOptions = activeGroup.options.filter((opt) => opt.subCategory !== 'Paint');
                    const paintImpact =
                      orderedPaintOptions[0] != null
                        ? describeOption3DImpact({
                            option: orderedPaintOptions[0],
                            capabilities: stageCapabilities,
                            materialMappings: activeAsset.materialMappings,
                            meshMappings: activeAsset.meshMappings,
                            rules,
                            hasReal3DAsset,
                          })
                        : null;

                    return (
                      <motion.div
                        key={activeGroup.code}
                        custom={tabDirection}
                        variants={STEP_SLIDE_VARIANTS}
                        initial="enter"
                        animate="center"
                        exit="exit"
                      >
                        <p className="text-xs text-titanium">{activeGroup.description}</p>

                        {orderedPaintOptions.length > 0 && (
                          <div className="mt-4">
                            {/* Live Active Exterior Paint Readout Strip */}
                            <div className="mb-3 flex items-center justify-between gap-2 rounded-[4px] border border-titanium/14 bg-graphite px-3 py-2">
                              <div className="flex min-w-0 items-center gap-2.5">
                                <span
                                  aria-hidden="true"
                                  className="h-5 w-5 shrink-0 rounded-[3px] border border-white/40 transition-colors duration-300"
                                  style={{
                                    background: paintTarget.secondaryHexColor
                                      ? `linear-gradient(135deg, ${paintTarget.hexColor} 50%, ${paintTarget.secondaryHexColor} 50%)`
                                      : paintTarget.hexColor,
                                  }}
                                />
                                <div className="min-w-0">
                                  <p className="text-[10px] font-medium text-titanium">
                                    Màu sơn đang hiển thị ({orderedPaintOptions.length} màu chuẩn cấu hình)
                                  </p>
                                  <AnimatePresence mode="popLayout" initial={false}>
                                    <motion.p
                                      key={displayPaintName}
                                      {...SPEC_SWAP_MOTION}
                                      className="truncate text-xs font-semibold text-platinum"
                                    >
                                      {displayPaintName} · {displayPaintFinishLabel}
                                    </motion.p>
                                  </AnimatePresence>
                                </div>
                              </div>
                              {isPreviewPaintActive ? (
                                <span
                                  data-testid="active-paint-preview-badge"
                                  className="inline-flex shrink-0 items-center gap-1 rounded-[3px] border border-[#D97706]/50 bg-[#D97706]/14 px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold text-[#FCD34D] uppercase"
                                >
                                  <Eye className="h-3 w-3" aria-hidden="true" />
                                  Xem thử
                                </span>
                              ) : (
                                paintImpact && (
                                  <span
                                    data-testid={`option-3d-badge-${orderedPaintOptions[0].code}`}
                                    className={`shrink-0 rounded-[3px] border px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold uppercase ${
                                      paintImpact.kind === 'asset-limited'
                                        ? CAPABILITY_BADGE_STYLES['asset-limited']
                                        : 'border-racing-red/40 bg-[#bc0d23]/12 text-racing-red'
                                    }`}
                                  >
                                    {paintImpact.kind === 'live-material' ? 'PBR Live · 3D' : paintImpact.badge}
                                  </span>
                                )
                              )}
                            </div>

                            {showroomProfile && showroomProfile.signaturePaints.length > 0 && (
                              <div className="mb-4 rounded-[4px] border border-titanium/16 bg-obsidian/70 p-3">
                                <div className="mb-2 flex items-center justify-between gap-2">
                                  <p className="text-[11px] font-semibold tracking-[0.06em] text-platinum uppercase">
                                    Màu đặc trưng mẫu xe
                                  </p>
                                  <span className="inline-flex items-center gap-1 rounded-[3px] border border-[#D97706]/45 bg-[#D97706]/12 px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold text-[#FCD34D] uppercase">
                                    <Eye className="h-3 w-3" aria-hidden="true" />
                                    Xem thử
                                  </span>
                                </div>
                                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                  {showroomProfile.signaturePaints.map((preset) => {
                                    const activePreset =
                                      activePreviewPaint?.id === preset.id &&
                                      (!twoToneState.active || Boolean(preset.secondaryHex));
                                    const finishText =
                                      PAINT_FINISH_LABELS[preset.finish] ?? preset.finish;
                                    return (
                                      <motion.button
                                        key={preset.id}
                                        type="button"
                                        data-testid={`signature-paint-${preset.id}`}
                                        whileTap={TAP_BUTTON}
                                        aria-pressed={activePreset}
                                        onClick={() => {
                                          setPreviewPaintId(preset.id);
                                          if (preset.secondaryHex && supportsTwoTone) {
                                            setTwoToneState({
                                              active: true,
                                              upperId: MAYBACH_TWO_TONE_UPPER_COLORS[0].id,
                                              lowerId: MAYBACH_TWO_TONE_LOWER_COLORS[0].id,
                                            });
                                          } else {
                                            setTwoToneState((prev) => ({ ...prev, active: false }));
                                          }
                                          if (
                                            hasReal3DAsset &&
                                            (activeCameraCode === 'WHEELS' || activeCameraCode === 'INTERIOR')
                                          ) {
                                            setActiveCameraCode('CINEMATIC');
                                          }
                                          setOptionFeedback((prev) => ({
                                            text: `Đang xem thử màu: ${preset.label}`,
                                            seq: (prev?.seq ?? 0) + 1,
                                          }));
                                          if (optionTimerRef.current !== null) {
                                            window.clearTimeout(optionTimerRef.current);
                                          }
                                          optionTimerRef.current = window.setTimeout(() => {
                                            setOptionFeedback(null);
                                          }, 2000);
                                        }}
                                        className={`flex cursor-pointer items-center gap-2.5 rounded-[4px] border p-2.5 text-left transition-colors ${
                                          activePreset
                                            ? 'border-racing-red bg-graphite'
                                            : 'border-titanium/16 bg-carbon hover:border-titanium/45'
                                        }`}
                                      >
                                        <span
                                          aria-hidden="true"
                                          className="h-8 w-8 shrink-0 rounded-[4px] border border-white/35"
                                          style={{
                                            background: preset.secondaryHex
                                              ? `linear-gradient(135deg, ${preset.hex} 50%, ${preset.secondaryHex} 50%)`
                                              : preset.hex,
                                          }}
                                        />
                                        <div className="min-w-0 flex-1">
                                          <p className="truncate text-xs font-semibold text-platinum">
                                            {preset.label}
                                          </p>
                                          <div className="mt-0.5 flex items-center gap-1.5">
                                            <span className="truncate font-mono-tabular text-[10px] text-titanium">
                                              {finishText}
                                            </span>
                                            <span className="shrink-0 font-mono-tabular text-[10px] font-semibold text-[#FCD34D]">
                                              · Xem thử
                                            </span>
                                          </div>
                                        </div>
                                      </motion.button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            {supportsTwoTone && (
                              <div
                                data-testid="maybach-two-tone-controls"
                                className="mb-4 rounded-[4px] border border-titanium/16 bg-obsidian/70 p-3"
                              >
                                <div className="mb-2 flex items-center justify-between gap-2">
                                  <p className="text-[11px] font-semibold tracking-[0.06em] text-platinum uppercase">
                                    Phối hai tông Maybach
                                  </p>
                                  <span className="inline-flex items-center gap-1 rounded-[3px] border border-[#D97706]/45 bg-[#D97706]/12 px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold text-[#FCD34D] uppercase">
                                    <Eye className="h-3 w-3" aria-hidden="true" />
                                    Xem thử
                                  </span>
                                </div>
                                <div className="space-y-2.5">
                                  <div>
                                    <p className="mb-1.5 text-[10px] font-semibold text-titanium">
                                      Thân trên (mui &amp; nắp ca-pô):{' '}
                                      <span className="text-platinum">{activeUpperTwoTone.label}</span>
                                    </p>
                                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Chọn màu thân trên Maybach">
                                      {MAYBACH_TWO_TONE_UPPER_COLORS.map((zoneColor) => {
                                        const selected =
                                          twoToneState.active && twoToneState.upperId === zoneColor.id;
                                        return (
                                          <button
                                            key={zoneColor.id}
                                            type="button"
                                            data-testid={`maybach-upper-${zoneColor.id}`}
                                            aria-pressed={selected}
                                            title={zoneColor.label}
                                            onClick={() => {
                                              setPreviewPaintId(null);
                                              setTwoToneState((prev) => ({
                                                ...prev,
                                                active: true,
                                                upperId: zoneColor.id,
                                              }));
                                            }}
                                            className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[4px] border px-2 text-[10px] font-semibold transition-colors ${
                                              selected
                                                ? 'border-racing-red bg-graphite text-platinum'
                                                : 'border-titanium/20 bg-carbon text-titanium hover:border-titanium/50 hover:text-platinum'
                                            }`}
                                          >
                                            <span
                                              aria-hidden="true"
                                              className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/40"
                                              style={{ backgroundColor: zoneColor.hex }}
                                            />
                                            <span className="max-w-[110px] truncate">{zoneColor.label}</span>
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                  <div>
                                    <p className="mb-1.5 text-[10px] font-semibold text-titanium">
                                      Thân dưới:{' '}
                                      <span className="text-platinum">{activeLowerTwoTone.label}</span>
                                    </p>
                                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Chọn màu thân dưới Maybach">
                                      {MAYBACH_TWO_TONE_LOWER_COLORS.map((zoneColor) => {
                                        const selected =
                                          twoToneState.active && twoToneState.lowerId === zoneColor.id;
                                        return (
                                          <button
                                            key={zoneColor.id}
                                            type="button"
                                            data-testid={`maybach-lower-${zoneColor.id}`}
                                            aria-pressed={selected}
                                            title={zoneColor.label}
                                            onClick={() => {
                                              setPreviewPaintId(null);
                                              setTwoToneState((prev) => ({
                                                ...prev,
                                                active: true,
                                                lowerId: zoneColor.id,
                                              }));
                                            }}
                                            className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[4px] border px-2 text-[10px] font-semibold transition-colors ${
                                              selected
                                                ? 'border-racing-red bg-graphite text-platinum'
                                                : 'border-titanium/20 bg-carbon text-titanium hover:border-titanium/50 hover:text-platinum'
                                            }`}
                                          >
                                            <span
                                              aria-hidden="true"
                                              className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/40"
                                              style={{ backgroundColor: zoneColor.hex }}
                                            />
                                            <span className="max-w-[110px] truncate">{zoneColor.label}</span>
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            )}

                            <p className="mb-2 text-[10px] font-semibold tracking-[0.06em] text-titanium uppercase">
                              Màu sơn cấu hình · xác thực giá &amp; lưu
                            </p>

                            <div
                              role="radiogroup"
                              aria-label="Chọn màu sơn ngoại thất"
                              className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
                            >
                              {orderedPaintOptions.map((opt) => {
                                const isSelected = effectiveCodeSet.has(opt.code);
                                const finishLabel =
                                  (opt.paintFinish && PAINT_FINISH_LABELS[opt.paintFinish]) ||
                                  opt.paintFinish ||
                                  'Metallic';

                                return (
                                  <motion.button
                                    key={opt.id}
                                    type="button"
                                    role="radio"
                                    whileTap={TAP_BUTTON}
                                    aria-checked={isSelected}
                                    onClick={() => handleSelectOption(opt)}
                                    className={`${styles.choice} group relative flex min-h-[108px] cursor-pointer flex-col justify-between border p-3 text-left transition-colors ${
                                      isSelected
                                        ? 'border-racing-red bg-graphite'
                                        : 'border-titanium/16 bg-carbon hover:border-titanium/45'
                                    }`}
                                  >
                                    <div className="flex items-start gap-3">
                                      <span className="relative flex h-11 w-11 shrink-0 items-center justify-center">
                                        {isSelected && (
                                          <motion.span
                                            layoutId="config-paint-ring"
                                            transition={TRANSITION_SPRING_TACTILE}
                                            aria-hidden="true"
                                            className="absolute -inset-1 rounded-[5px] border-2 border-racing-red"
                                          />
                                        )}
                                        <span
                                          aria-hidden="true"
                                          className={`relative h-11 w-11 rounded-[4px] border ${
                                            isSelected
                                              ? 'border-platinum'
                                              : 'border-titanium/35 group-hover:border-platinum/70'
                                          }`}
                                          style={{ backgroundColor: opt.hexColor ?? '#9EA5AE' }}
                                        >
                                          <AnimatePresence>
                                            {isSelected && (
                                              <motion.span
                                                key="paint-check"
                                                initial={{ opacity: 0, scale: 0.6 }}
                                                animate={{ opacity: 1, scale: 1, transition: TRANSITION_FAST }}
                                                exit={{ opacity: 0, scale: 0.6, transition: { duration: 0.1 } }}
                                                className="absolute -right-1.5 -bottom-1.5 flex h-4 w-4 items-center justify-center rounded-sm bg-[#bc0d23] text-white"
                                              >
                                                <Check className="h-3 w-3 stroke-[2.5]" />
                                              </motion.span>
                                            )}
                                          </AnimatePresence>
                                        </span>
                                      </span>
                                      <div className="min-w-0 flex-1">
                                        <p className="text-xs font-semibold leading-snug text-platinum">
                                          {opt.name}
                                        </p>
                                        <span className="mt-1 inline-block rounded-sm border border-titanium/18 bg-carbon px-1.5 py-0.5 font-mono-tabular text-[10px] text-titanium">
                                          {finishLabel}
                                        </span>
                                      </div>
                                    </div>

                                    <div className="mt-3 flex items-center justify-between border-t border-titanium/10 pt-2">
                                      <span className="font-mono-tabular text-[11px] font-semibold text-platinum">
                                        {opt.priceDelta === 0 ? 'Tiêu chuẩn' : `+${formatVnd(opt.priceDelta)}`}
                                      </span>
                                      <AnimatePresence>
                                        {isSelected && (
                                          <motion.span
                                            {...SPEC_SWAP_MOTION}
                                            className="text-[10px] font-semibold tracking-[0.1em] text-racing-red uppercase"
                                          >
                                            Đang chọn
                                          </motion.span>
                                        )}
                                      </AnimatePresence>
                                    </div>
                                  </motion.button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {otherOptions.length > 0 && (() => {
                          const renderOptionCard = (opt: OptionItemDto) => {
                            const isSelected = effectiveCodeSet.has(opt.code);
                            const evalLine = evaluatedLineByCode.get(opt.code);
                            const isFreeByPackage = evalLine?.isIncludedFree ?? false;
                            const isExclusive =
                              getOptionExclusivitySlot(opt, activeGroup.selectionMode) !== null;
                            const impact = describeOption3DImpact({
                              option: opt,
                              capabilities: stageCapabilities,
                              materialMappings: activeAsset.materialMappings,
                              meshMappings: activeAsset.meshMappings,
                              rules,
                              hasReal3DAsset,
                            });

                            return (
                              <motion.button
                                key={opt.id}
                                type="button"
                                data-option-code={opt.code}
                                whileTap={isFreeByPackage ? undefined : TAP_BUTTON}
                                disabled={isFreeByPackage}
                                aria-pressed={isExclusive ? undefined : isSelected}
                                aria-checked={isExclusive ? isSelected : undefined}
                                role={isExclusive ? 'radio' : undefined}
                                title={
                                  isFreeByPackage
                                    ? `Đã bao gồm trong ${evalLine?.includedByPackageCode}. Bỏ chọn gói để thay đổi riêng mục này.`
                                    : undefined
                                }
                                onClick={() => handleSelectOption(opt)}
                                className={`${styles.choice} flex min-h-[60px] w-full cursor-pointer items-center justify-between gap-3 border p-3.5 text-left transition-colors ${
                                  isFreeByPackage
                                    ? 'cursor-default border-[#16A34A]/50 bg-[#16A34A]/8'
                                    : isSelected
                                      ? 'border-racing-red bg-graphite'
                                      : 'border-titanium/14 bg-carbon hover:border-titanium/40'
                                }`}
                              >
                                <div className="flex items-center gap-3.5">
                                  {opt.hexColor ? (
                                    <span
                                      aria-hidden="true"
                                      className={`relative h-10 w-10 shrink-0 rounded-sm border ${
                                        isSelected
                                          ? 'border-platinum ring-2 ring-[#D71920] ring-offset-2 ring-offset-[#1E2025]'
                                          : 'border-titanium/35'
                                      }`}
                                      style={{ backgroundColor: opt.hexColor }}
                                    >
                                      <AnimatePresence>
                                        {isSelected && (
                                          <motion.span
                                            initial={{ opacity: 0, scale: 0.6 }}
                                            animate={{ opacity: 1, scale: 1, transition: TRANSITION_FAST }}
                                            exit={{ opacity: 0, scale: 0.6, transition: { duration: 0.1 } }}
                                            className="absolute -right-1 -bottom-1 flex h-4 w-4 items-center justify-center rounded-sm bg-[#bc0d23] text-white"
                                          >
                                            <Check className="h-3 w-3 stroke-[2.5]" />
                                          </motion.span>
                                        )}
                                      </AnimatePresence>
                                    </span>
                                  ) : (
                                    <span
                                      aria-hidden="true"
                                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-sm border transition-colors ${
                                        isFreeByPackage
                                          ? 'border-[#16A34A] bg-[#16A34A] text-white'
                                          : isSelected
                                            ? 'border-racing-red bg-[#bc0d23] text-white'
                                            : 'border-titanium/30'
                                      }`}
                                    >
                                      <AnimatePresence>
                                        {isSelected && (
                                          <motion.span
                                            initial={{ opacity: 0, scale: 0.6 }}
                                            animate={{ opacity: 1, scale: 1, transition: TRANSITION_FAST }}
                                            exit={{ opacity: 0, scale: 0.6, transition: { duration: 0.1 } }}
                                            className="inline-flex"
                                          >
                                            <Check className="h-3.5 w-3.5" />
                                          </motion.span>
                                        )}
                                      </AnimatePresence>
                                    </span>
                                  )}
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="text-xs font-semibold text-platinum">{opt.name}</span>
                                      <AnimatePresence>
                                        {isSelected && !isFreeByPackage && (
                                          <motion.span
                                            {...SPEC_SWAP_MOTION}
                                            className="rounded-sm bg-[#bc0d23]/20 px-1.5 py-0.5 text-[9px] font-semibold tracking-[0.08em] text-platinum uppercase"
                                          >
                                            Đang chọn
                                          </motion.span>
                                        )}
                                      </AnimatePresence>
                                    </div>
                                    {impact.cleanDescription && (
                                      <p className="mt-0.5 text-[11px] text-titanium">{impact.cleanDescription}</p>
                                    )}
                                    <span
                                      data-testid={`option-3d-badge-${opt.code}`}
                                      className={`mt-1.5 inline-block rounded-[3px] border px-1.5 py-0.5 text-[10px] font-medium ${CAPABILITY_BADGE_STYLES[impact.kind]}`}
                                    >
                                      {impact.badge}
                                    </span>
                                    {isFreeByPackage && (
                                      <p className="mt-1 text-[10px] font-semibold text-[#16A34A]">
                                        Đã bao gồm trong gói ({evalLine?.includedByPackageCode}) — 0 ₫
                                      </p>
                                    )}
                                  </div>
                                </div>

                                <div className="shrink-0 text-right">
                                  {isFreeByPackage ? (
                                    <div>
                                      <p className="font-mono-tabular text-[10px] text-titanium line-through">
                                        +{formatVnd(opt.priceDelta)}
                                      </p>
                                      <p className="font-mono-tabular text-xs font-semibold text-[#16A34A]">
                                        0 ₫
                                      </p>
                                    </div>
                                  ) : (
                                    <p className="font-mono-tabular text-xs font-semibold text-platinum">
                                      {opt.priceDelta === 0 ? 'Tiêu chuẩn' : `+${formatVnd(opt.priceDelta)}`}
                                    </p>
                                  )}
                                </div>
                              </motion.button>
                            );
                          };

                          const exclusiveItems = otherOptions.filter(
                            (o) => getOptionExclusivitySlot(o, activeGroup.selectionMode) !== null,
                          );
                          const multiItems = otherOptions.filter(
                            (o) => getOptionExclusivitySlot(o, activeGroup.selectionMode) === null,
                          );

                          return (
                            <div className={paintOptions.length > 0 ? 'mt-5 space-y-4' : 'mt-4 space-y-4'}>
                              {exclusiveItems.length > 0 && (
                                <div
                                  role="radiogroup"
                                  aria-label={paintOptions.length > 0 ? 'Kẹp phanh hiệu năng' : activeGroup.name}
                                  className="space-y-2.5"
                                >
                                  {paintOptions.length > 0 && (
                                    <p className="text-[11px] font-semibold text-titanium">Kẹp phanh</p>
                                  )}
                                  {exclusiveItems.map(renderOptionCard)}
                                </div>
                              )}
                              {multiItems.length > 0 && (
                                <div className="space-y-2.5">
                                  {(paintOptions.length > 0 || exclusiveItems.length > 0) && (
                                    <p className="text-[11px] font-semibold text-titanium">
                                      {paintOptions.length > 0 ? 'Khí động học' : 'Ốp & Trang bị bổ sung'}
                                    </p>
                                  )}
                                  {multiItems.map(renderOptionCard)}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </motion.div>
                    );
                  })()}
                </AnimatePresence>
              </div>}
            </div>

            {/* Compact Opaque Sticky Server-Verified Pricing & Conversion Bar (slim 1-row actions on mobile) */}
            <div className={`${styles.priceBar} px-3.5 py-2.5 sm:p-5`}>
              <div className="flex items-end justify-between gap-2.5">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-1.5 text-[10px] text-titanium sm:text-[11px]">
                    <span>
                      {hasConfirmedPrice
                        ? currentEvaluation
                          ? `Tổng giá · ${currentEvaluation.items.length} tùy chọn`
                          : 'Giá cơ sở'
                        : `Giá bán chính thức · ${activeVariant.name}`}
                    </span>
                    {isEvaluating && (
                      <span className="font-mono-tabular text-[10px] text-titanium">
                        · Đang đồng bộ...
                      </span>
                    )}
                    {hasConfirmedPrice && currentEvaluation && currentEvaluation.packageSavings > 0 && (
                      <span className="font-mono-tabular font-semibold text-[#16A34A]">
                        (Tiết kiệm {formatVnd(currentEvaluation.packageSavings)})
                      </span>
                    )}
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-baseline gap-1.5" aria-live="polite" role="status">
                    <AnimatePresence mode="popLayout" initial={false}>
                      <motion.p
                        key={hasConfirmedPrice ? displayGrandTotal : 'contact-price'}
                        {...SPEC_SWAP_MOTION}
                        transition={reducedMotion ? { duration: 0 } : { duration: 0.2, ease: RACE_EASE }}
                        className="font-mono-tabular text-lg font-semibold text-platinum sm:text-xl"
                      >
                        {hasConfirmedPrice ? formatVnd(displayGrandTotal) : CONTACT_PRICE_LABEL}
                      </motion.p>
                    </AnimatePresence>

                    <AnimatePresence>
                      {hasConfirmedPrice && priceDeltaFeedback && (
                        <motion.span
                          key={priceDeltaFeedback.seq}
                          {...STATUS_FEEDBACK_MOTION}
                          transition={reducedMotion ? { duration: 0 } : RACE_FEEDBACK_TRANSITION}
                          data-testid="config-price-delta-badge"
                          className={`rounded-[4px] px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold sm:text-[11px] ${
                            priceDeltaFeedback.delta > 0
                              ? 'border border-racing-red/45 bg-[#bc0d23]/16 text-[#FF8A8E]'
                              : 'border border-[#16A34A]/45 bg-[#16A34A]/16 text-[#79DBAC]'
                          }`}
                        >
                          {priceDeltaFeedback.delta > 0 ? '+' : '−'}
                          {formatVnd(Math.abs(priceDeltaFeedback.delta))}
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </div>
                  {!hasConfirmedPrice && (
                    <p className="mt-0.5 text-[10px] text-titanium">
                      {displayOptionsTotal > 0
                        ? `Tùy chọn tham khảo: +${formatVnd(displayOptionsTotal)} · chưa gồm giá xe`
                        : 'Liên hệ showroom để nhận báo giá & đặt cọc'}
                    </p>
                  )}
                  <div className="min-h-4" role="status" aria-live="polite">
                    <AnimatePresence mode="wait">
                      {optionFeedback && (
                        <motion.p
                          key={optionFeedback.seq}
                          initial={reducedMotion ? false : { opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -3 }}
                          transition={reducedMotion ? { duration: 0 } : { duration: 0.18, ease: RACE_EASE }}
                          className="truncate text-[10px] font-medium text-[#79DBAC]"
                        >
                          {optionFeedback.text}
                        </motion.p>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-[10px] text-titanium sm:text-[11px]">Đặt cọc</p>
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.p
                      key={hasConfirmedPrice ? displayDeposit : 'contact-deposit'}
                      {...SPEC_SWAP_MOTION}
                      className="font-mono-tabular text-xs font-semibold text-platinum"
                    >
                      {hasConfirmedPrice ? formatVnd(displayDeposit) : CONTACT_PRICE_LABEL}
                    </motion.p>
                  </AnimatePresence>
                </div>
              </div>

              {/* Expandable Save & Share Panel (keeps main option canvas spacious!) */}
              <AnimatePresence initial={false}>
                {(savePanelOpen || savedResult || saveError) && (
                  <motion.div
                    initial={reducedMotion ? false : { opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                    transition={reducedMotion ? { duration: 0 } : { duration: 0.22, ease: RACE_EASE }}
                    className="overflow-hidden"
                  >
                    <div className="mt-3 space-y-2 border-t border-titanium/12 pt-3">
                      {saveError && (
                        <p role="alert" className="text-xs text-[#FF686E]">
                          {saveError}
                        </p>
                      )}

                      {savedResult ? (
                        <motion.div
                          {...STATUS_FEEDBACK_MOTION}
                          transition={reducedMotion ? { duration: 0 } : RACE_FEEDBACK_TRANSITION}
                          role="status"
                          aria-live="polite"
                          className="rounded-[4px] border border-[#16A34A]/50 bg-[#16A34A]/10 p-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-platinum">
                              <Check className="h-3.5 w-3.5 text-[#79DBAC]" aria-hidden="true" />
                              Đã lưu cấu hình
                            </span>
                            <span className="font-mono-tabular text-xs font-bold text-[#79DBAC]">
                              {savedResult.shareCode}
                            </span>
                          </div>
                          <div className="mt-2 flex gap-2">
                            <motion.button
                              type="button"
                              whileTap={reducedMotion ? undefined : TAP_BUTTON}
                              onClick={() => void handleCopyShareLink(savedResult.shareCode)}
                              className={`inline-flex min-h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[4px] text-[11px] font-semibold uppercase transition-colors ${
                                copiedCode
                                  ? 'border border-[#16A34A]/55 bg-[#16A34A]/20 text-[#79DBAC]'
                                  : 'bg-graphite text-platinum hover:bg-[#2a2d34]'
                              }`}
                            >
                              {copiedCode ? (
                                <Check className="h-3.5 w-3.5 text-[#79DBAC]" aria-hidden="true" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              <span>
                                {copiedCode
                                  ? 'Đã sao chép link'
                                  : copyError
                                    ? 'Không thể tự sao chép'
                                    : 'Sao chép link'}
                              </span>
                            </motion.button>
                            {user && (
                              <Link
                                href="/garage"
                                className="inline-flex min-h-10 items-center rounded-[4px] border border-titanium/25 px-3 text-[11px] font-semibold text-platinum uppercase transition-colors hover:border-platinum"
                              >
                                Mở Garage
                              </Link>
                            )}
                          </div>
                        </motion.div>
                      ) : (
                        <div className="flex flex-col gap-2">
                          <input
                            type="text"
                            aria-label="Đặt tên bản cấu hình"
                            value={configName}
                            onChange={(e) => setConfigName(e.target.value)}
                            placeholder="Đặt tên bản cấu hình (vd: 911 Stealth Edition)..."
                            className="h-11 w-full rounded-[4px] border border-titanium/20 bg-obsidian px-3 text-xs text-platinum placeholder:text-titanium focus:border-racing-red sm:h-10"
                          />
                          <div className="flex gap-2">
                            <motion.button
                              type="button"
                              whileTap={TAP_BUTTON}
                              disabled={saveMutation.isPending || !currentEvaluation?.isValid}
                              onClick={handleSave}
                              className="inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-[4px] bg-graphite px-4 text-xs font-semibold text-platinum transition-colors hover:bg-[#bc0d23] disabled:opacity-45 sm:min-h-10"
                            >
                              {user ? (
                                <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              {saveMutation.isPending
                                ? 'Đang lưu...'
                                : user
                                  ? 'Lưu vào Garage'
                                  : 'Tạo mã chia sẻ'}
                            </motion.button>
                            {!user && (
                              <button
                                type="button"
                                onClick={() => openAuthModal('login')}
                                className="min-h-11 cursor-pointer rounded-[4px] border border-titanium/25 px-3 text-xs font-semibold text-titanium hover:text-white sm:min-h-10"
                              >
                                Đăng nhập
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Primary & Secondary Action Row — single compact row on mobile & desktop (>=44px touch targets) */}
              <div className="mt-2.5 flex items-center gap-2 sm:mt-3.5 sm:grid sm:grid-cols-12">
                <motion.button
                  type="button"
                  data-testid="open-config-review"
                  whileTap={TAP_BUTTON}
                  onClick={() => setReviewOpen(true)}
                  className={`${styles.primary} inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 px-2 text-xs font-semibold text-white uppercase transition-colors sm:col-span-6 sm:gap-2 sm:px-3`}
                >
                  <ClipboardCheck className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
                  <span>Xem lại cấu hình</span>
                </motion.button>

                <motion.button
                  type="button"
                  whileTap={reducedMotion ? undefined : TAP_BUTTON}
                  aria-expanded={savePanelOpen}
                  onClick={() => setSavePanelOpen((v) => !v)}
                  className={`inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-[4px] border px-3 text-[11px] font-semibold whitespace-nowrap transition-colors sm:col-span-3 ${
                    savedResult
                      ? 'border-[#16A34A]/55 bg-[#16A34A]/15 text-[#79DBAC] hover:border-[#16A34A]'
                      : 'border-titanium/24 bg-graphite text-platinum hover:border-platinum'
                  }`}
                >
                  {savedResult ? (
                    <Check className="h-3.5 w-3.5 text-[#79DBAC]" aria-hidden="true" />
                  ) : user ? (
                    <Bookmark className="h-3.5 w-3.5 text-racing-red" aria-hidden="true" />
                  ) : (
                    <Share2 className="h-3.5 w-3.5 text-racing-red" aria-hidden="true" />
                  )}
                  <span>{savedResult ? 'Mã lưu' : 'Lưu'}</span>
                </motion.button>

                <Link
                  href={`/test-drive?model=${encodeURIComponent(activeSlug)}`}
                  className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-[4px] border border-titanium/24 bg-graphite px-3 text-[11px] font-semibold whitespace-nowrap text-platinum transition-colors hover:border-racing-red sm:col-span-3"
                >
                  <Calendar className="h-3.5 w-3.5 text-racing-red" aria-hidden="true" />
                  <span>Lái thử</span>
                </Link>
              </div>
            </div>
          </section>
        </div>

        {carQuery.data && activeVariant && (
          <ConfigurationReviewModal
            isOpen={reviewOpen}
            onClose={() => setReviewOpen(false)}
            car={carQuery.data}
            activeVariant={activeVariant}
            groups={groups}
            selectedCodes={selectedCodes}
            activePaintOption={activePaintOption}
            paintHex={activePaintOption?.hexColor ?? paintTarget.hexColor}
            activePaintFinishLabel={activePaintFinishLabel}
            previewPaintLabel={isPreviewPaintActive ? `${displayPaintName} · ${displayPaintFinishLabel}` : null}
            previewPaintHex={isPreviewPaintActive ? paintTarget.hexColor : null}
            previewPaintSecondaryHex={isPreviewPaintActive ? (paintTarget.secondaryHexColor ?? null) : null}
            carImage={carImage ?? activeAsset.fallbackImageUrl}
            currentEvaluation={currentEvaluation}
            isEvaluating={isEvaluating}
            evalError={evalError}
            savedResult={savedResult}
            initialShareCode={lastShareCode ?? shareCode}
            isDirtySinceShare={isDirtySinceShare}
            configName={configName}
            onConfigNameChange={setConfigName}
            isSaving={saveMutation.isPending}
            saveError={saveError}
            copiedCode={copiedCode}
            copyError={copyError}
            user={user}
            onAutoResolve={handleAutoResolve}
            onRetryEvaluate={() => setEvalRetryCounter((c) => c + 1)}
            onSave={handleSave}
            onCopyShareLink={handleCopyShareLink}
            onOpenLogin={() => openAuthModal('login')}
            onProceedToCheckout={() => {
              if (!currentEvaluation?.isValid || !hasConfirmedPrice) return;
              setReviewOpen(false);
              if (!user) {
                openAuthModal('login');
                return;
              }
              setCheckoutOpen(true);
            }}
          />
        )}

        {currentEvaluation?.isValid && hasConfirmedPrice && carQuery.data && (
          <CheckoutDrawerModal
            isOpen={checkoutOpen}
            onClose={() => setCheckoutOpen(false)}
            brandName={carQuery.data.brandName}
            modelName={carQuery.data.name}
            modelSlug={carQuery.data.slug}
            variantName={activeVariant.name}
            carVariantId={activeVariant.id}
            shareCode={savedResult?.shareCode ?? (!isDirtySinceShare ? (shareCode ?? null) : null)}
            selectedOptionCodes={currentEvaluation.resolvedOptionCodes}
            basePrice={currentEvaluation.basePrice}
            optionsTotal={currentEvaluation.optionsTotal}
            packageSavings={currentEvaluation.packageSavings}
            grandTotal={currentEvaluation.grandTotal}
            depositAmount={currentEvaluation.depositAmount}
          />
        )}
      </div>
    </LayoutGroup>
  );
}
