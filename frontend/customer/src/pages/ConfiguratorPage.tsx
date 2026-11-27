import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Bookmark,
  Check,
  Copy,
  Lightbulb,
  Moon,
  RotateCcw,
  RotateCw,
  Share2,
  Sparkles,
  Sun,
} from 'lucide-react';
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
import { useAuthStore } from '../stores/authStore';
import { formatVnd } from '../utils/formatters';

const ShowroomStage = lazy(() =>
  import('../components/three/ShowroomStage').then((m) => ({ default: m.ShowroomStage })),
);

const EXCLUSIVE_SUBCATEGORIES = new Set(['Paint', 'BrakeCaliper', 'RimDesign', 'SeatColor']);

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

export function ConfiguratorPage() {
  const { slug: routeSlug, shareCode } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, openAuthModal } = useAuthStore();

  const [selectedCodes, setSelectedCodes] = useState<string[]>([
    'PAINT_RACING_RED_MET',
    'CALIPER_RED',
    'WHEEL_20_TITANIUM',
    'INT_OBSIDIAN_LEATHER',
  ]);
  const [activeGroupCode, setActiveGroupCode] = useState<string>('EXTERIOR');
  const [activeCameraCode, setActiveCameraCode] = useState<string>('CINEMATIC');
  const [isNightMode, setIsNightMode] = useState<boolean>(true);
  const [headlightsOn, setHeadlightsOn] = useState<boolean>(true);
  const [autoRotate, setAutoRotate] = useState<boolean>(false);
  const [quality, setQuality] = useState<QualityTier>('Medium');
  const [resetCounter, setResetCounter] = useState<number>(0);
  const [evaluation, setEvaluation] = useState<CompatibilityEvaluationResult | null>(null);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [configName, setConfigName] = useState<string>('');
  const [savedResult, setSavedResult] = useState<SavedConfigurationDto | null>(null);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [hydratedShareCode, setHydratedShareCode] = useState<string | null>(null);

  const evalSeqRef = useRef(0);
  const skipNextAutoEvalRef = useRef(false);
  const copyTimerRef = useRef<number | null>(null);

  const webglSupported = useMemo(() => detectWebGLSupport(), []);
  const reducedMotion = useMemo(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    [],
  );

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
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
      setSelectedCodes(sharedConfigQuery.data.items.map((i) => i.code));
      setConfigName(sharedConfigQuery.data.name);
      setHydratedShareCode(sharedConfigQuery.data.shareCode);
    }
  }, [sharedConfigQuery.data, hydratedShareCode]);

  const asset3DQuery = useQuery({
    queryKey: ['catalog', 'asset3d', activeVariant?.id],
    queryFn: () => fetchAsset3DByVariant(activeVariant!.id),
    enabled: Boolean(activeVariant?.id && activeVariant.has3DAsset),
    retry: false,
  });

  const activeAsset: Asset3DDetailResponse = asset3DQuery.data ?? DEFAULT_FALLBACK_ASSET;

  const optionsQuery = useQuery({
    queryKey: ['configurator', 'options', activeVariant?.id],
    queryFn: () => fetchOptionCatalog(activeVariant?.id),
  });

  const allOptionsByCode = useMemo(() => {
    const map = new Map<string, OptionItemDto>();
    for (const grp of optionsQuery.data?.groups ?? []) {
      for (const opt of grp.options) map.set(opt.code, opt);
    }
    return map;
  }, [optionsQuery.data]);

  // Clear stale evaluation whenever switching vehicles/variants
  useEffect(() => {
    setEvaluation(null);
    setEvalError(null);
  }, [activeVariant?.id]);

  // Abortable, sequence-guarded live server-side Evaluate (zero stale-response overwrites!)
  useEffect(() => {
    if (!activeVariant?.id) return;
    if (skipNextAutoEvalRef.current) {
      skipNextAutoEvalRef.current = false;
      return;
    }

    const seq = ++evalSeqRef.current;
    const controller = new AbortController();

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
          setEvalError(null);
        }
      })
      .catch((err: { name?: string; code?: string }) => {
        if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') return;
        if (evalSeqRef.current === seq) {
          setEvalError('Không thể đồng bộ định giá từ Configurator Service.');
        }
      });

    return () => controller.abort();
  }, [activeVariant?.id, selectedCodes]);

  const saveMutation = useMutation({
    mutationFn: saveConfigurationApi,
    onSuccess: (saved) => {
      setSavedResult(saved);
      setSaveError(null);
    },
    onError: () => {
      setSaveError('Không thể lưu cấu hình. Vui lòng kiểm tra xung đột tùy chọn và thử lại.');
    },
  });

  const effectiveCodeSet = useMemo(
    () => new Set(evaluation?.resolvedOptionCodes ?? selectedCodes),
    [evaluation, selectedCodes],
  );

  const evaluatedLineByCode = useMemo(
    () => new Map(evaluation?.items.map((i) => [i.code, i]) ?? []),
    [evaluation],
  );

  // Use DB-driven PBR material values when provided on OptionItemDto
  const paintTarget: PaintTargetState = useMemo(() => {
    for (const code of effectiveCodeSet) {
      const opt = allOptionsByCode.get(code);
      if (opt?.subCategory === 'Paint' && opt.hexColor) {
        return {
          hexColor: opt.hexColor,
          finish: (opt.paintFinish ?? 'Metallic') as PaintFinishType,
          metalness: opt.metalness,
          roughness: opt.roughness,
          clearcoat: opt.clearcoat,
          clearcoatRoughness: opt.clearcoatRoughness,
        };
      }
    }
    return { hexColor: '#D71920', finish: 'Metallic' };
  }, [effectiveCodeSet, allOptionsByCode]);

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

  const activeCamera: Asset3DCameraPreset = useMemo(() => {
    const presets = activeAsset.cameraPresets.length > 0 ? activeAsset.cameraPresets : DEFAULT_FALLBACK_ASSET.cameraPresets;
    return presets.find((p) => p.code === activeCameraCode) ?? presets[0];
  }, [activeAsset.cameraPresets, activeCameraCode]);

  const handleSelectOption = useCallback(
    (opt: OptionItemDto) => {
      // Do NOT add/toggle items currently bundled free by an active package (prevents hidden charges when package is later unchecked!)
      if (evaluatedLineByCode.get(opt.code)?.isIncludedFree) {
        return;
      }

      setSavedResult(null);
      setSelectedCodes((prev) => {
        const isExclusive =
          EXCLUSIVE_SUBCATEGORIES.has(opt.subCategory) || opt.groupCode === 'WHEELS';

        if (isExclusive) {
          const filtered = prev.filter((code) => {
            const existing = allOptionsByCode.get(code);
            if (!existing) return true;
            if (opt.groupCode === 'WHEELS') return existing.groupCode !== 'WHEELS';
            return existing.subCategory !== opt.subCategory;
          });
          return [...filtered, opt.code];
        }

        if (prev.includes(opt.code)) {
          return prev.filter((c) => c !== opt.code);
        }
        return [...prev, opt.code];
      });
    },
    [allOptionsByCode, evaluatedLineByCode],
  );

  const handleAutoResolve = () => {
    if (!activeVariant?.id) return;
    const seq = ++evalSeqRef.current;
    void evaluateConfigurationApi({
      carVariantId: activeVariant.id,
      selectedOptionCodes: selectedCodes,
      autoResolve: true,
    })
      .then((res) => {
        if (evalSeqRef.current === seq) {
          setEvaluation(res);
          setEvalError(null);
          skipNextAutoEvalRef.current = true;
          // Exclude package-included child codes from user-selected codes so unchecking the package cleanly removes them
          const userOwnedCodes = res.items.filter((i) => !i.isIncludedFree).map((i) => i.code);
          setSelectedCodes(userOwnedCodes);
        }
      })
      .catch(() => {
        if (evalSeqRef.current === seq) {
          setEvalError('Không thể tự động điều chỉnh cấu hình. Vui lòng thử lại.');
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
    try {
      await navigator.clipboard.writeText(url);
      setCopiedCode(true);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedCode(false), 2200);
    } catch {
      // ignore clipboard denial
    }
  };

  if (shareCode && sharedConfigQuery.isError) {
    return (
      <div className="min-h-[70vh] bg-[#08090B] px-6 py-24 text-center text-[#F5F5F5]">
        <AlertTriangle className="mx-auto h-10 w-10 text-[#D71920]" />
        <h1 className="font-display mt-4 text-2xl font-semibold">Không tìm thấy mã cấu hình {shareCode}</h1>
        <p className="mt-2 text-sm text-[#BFC3C9]">
          Mã cấu hình có thể không tồn tại, đã bị xóa hoặc đang ở chế độ riêng tư.
        </p>
        <Link
          to="/configurator/porsche-911-carrera"
          className="mt-6 inline-block rounded bg-[#D71920] px-6 py-3 text-xs font-semibold tracking-[0.16em] uppercase"
        >
          Mở Studio 3D mới
        </Link>
      </div>
    );
  }

  const activeGroup = optionsQuery.data?.groups.find((g) => g.code === activeGroupCode) ?? optionsQuery.data?.groups[0];

  return (
    <div className="min-h-screen bg-[#08090B] text-[#F5F5F5]">
      <div className="mx-auto grid max-w-[1600px] grid-cols-1 lg:grid-cols-12">
        {/* LEFT 65%: Sticky Interactive 3D Showroom Stage */}
        <section className="relative flex h-[54vh] flex-col border-b border-[#BFC3C9]/14 bg-[#08090B] lg:sticky lg:top-[72px] lg:col-span-7 lg:h-[calc(100vh-72px)] lg:border-r lg:border-b-0 xl:col-span-8">
          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-wrap items-start justify-between gap-3 p-4">
            <div className="pointer-events-auto flex flex-wrap items-center gap-2.5">
              <select
                value={activeSlug}
                onChange={(e) => {
                  setSavedResult(null);
                  setConfigName('');
                  navigate(`/configurator/${e.target.value}`);
                }}
                aria-label="Chọn mẫu xe"
                className="rounded border border-[#BFC3C9]/25 bg-[#141518]/90 px-3 py-1.5 text-xs font-semibold text-[#F5F5F5] backdrop-blur outline-none focus:border-[#D71920]"
              >
                {allCarsQuery.data?.items.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.brandName} {c.name} {c.has3DModel ? '★ 3D' : ''}
                  </option>
                ))}
              </select>

              {carQuery.data && carQuery.data.variants.length > 1 && activeVariant && (
                <select
                  value={activeVariant.id}
                  onChange={(e) => navigate(`/configurator/${activeSlug}?variant=${e.target.value}`)}
                  aria-label="Chọn phiên bản"
                  className="rounded border border-[#BFC3C9]/25 bg-[#141518]/90 px-3 py-1.5 text-xs text-[#BFC3C9] backdrop-blur outline-none focus:border-[#D71920]"
                >
                  {carQuery.data.variants.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} ({formatVnd(v.basePrice)})
                    </option>
                  ))}
                </select>
              )}

              {activeAsset.isPlaceholder && (
                <span className="rounded border border-[#D97706]/50 bg-[#141518]/90 px-2.5 py-1 text-[10px] tracking-[0.12em] text-[#F59E0B] uppercase backdrop-blur">
                  Technical 3D Studio GLB
                </span>
              )}
            </div>

            <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 rounded border border-[#BFC3C9]/20 bg-[#141518]/88 p-1 backdrop-blur">
              <button
                type="button"
                onClick={() => setIsNightMode((n) => !n)}
                title="Đổi ánh sáng Studio Ngày / Đêm"
                className="rounded p-1.5 text-[#BFC3C9] transition hover:bg-[#1E2025] hover:text-[#F5F5F5]"
              >
                {isNightMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => setHeadlightsOn((h) => !h)}
                title="Bật / Tắt đèn pha & đèn hậu"
                className={`rounded p-1.5 transition ${
                  headlightsOn ? 'bg-[#D71920]/25 text-[#F5F5F5]' : 'text-[#727780] hover:text-[#F5F5F5]'
                }`}
              >
                <Lightbulb className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setAutoRotate((r) => !r)}
                title="Tự động xoay 360°"
                className={`rounded p-1.5 transition ${
                  autoRotate ? 'bg-[#D71920]/25 text-[#F5F5F5]' : 'text-[#727780] hover:text-[#F5F5F5]'
                }`}
              >
                <RotateCw className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setResetCounter((c) => c + 1)}
                title="Đặt lại góc máy"
                className="rounded p-1.5 text-[#BFC3C9] transition hover:bg-[#1E2025] hover:text-[#F5F5F5]"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
              <select
                value={quality}
                onChange={(e) => setQuality(e.target.value as QualityTier)}
                aria-label="Chất lượng đồ họa 3D"
                className="rounded bg-[#08090B] px-2 py-1 text-[10px] font-mono-tabular text-[#BFC3C9] uppercase outline-none"
              >
                <option value="Low">Low (Tiết kiệm VRAM)</option>
                <option value="Medium">Medium (RTX 3050)</option>
                <option value="High">High (Studio)</option>
              </select>
            </div>
          </div>

          <div className="h-full w-full">
            <Suspense
              fallback={
                <div className="flex h-full items-center justify-center bg-[#08090B] text-xs tracking-[0.2em] text-[#BFC3C9] uppercase">
                  Đang khởi tạo WebGL Showroom Engine...
                </div>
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
                autoRotate={autoRotate}
                quality={quality}
                activeCamera={activeCamera}
                resetCounter={resetCounter}
                reducedMotion={reducedMotion}
                webglSupported={webglSupported}
              />
            </Suspense>
          </div>

          <div className="pointer-events-none absolute inset-x-0 bottom-4 z-10 flex justify-center px-4">
            <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 rounded border border-[#BFC3C9]/20 bg-[#141518]/90 p-1.5 backdrop-blur">
              {(activeAsset.cameraPresets.length > 0 ? activeAsset.cameraPresets : DEFAULT_FALLBACK_ASSET.cameraPresets).map(
                (preset) => (
                  <button
                    key={preset.code}
                    type="button"
                    onClick={() => setActiveCameraCode(preset.code)}
                    className={`rounded px-3 py-1.5 text-[11px] font-medium tracking-[0.12em] uppercase transition ${
                      activeCameraCode === preset.code
                        ? 'bg-[#D71920] text-[#F5F5F5]'
                        : 'text-[#BFC3C9] hover:bg-[#1E2025] hover:text-[#F5F5F5]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ),
              )}
            </div>
          </div>
        </section>

        {/* RIGHT 35%: Configurator Options, Compatibility Engine & Pricing */}
        <aside className="flex flex-col justify-between bg-[#0D0F13] lg:col-span-5 xl:col-span-4">
          <div className="p-6">
            <div className="border-b border-[#BFC3C9]/14 pb-5">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold tracking-[0.2em] text-[#D71920] uppercase">
                  {carQuery.data?.brandName ?? 'AUTO360'} · Car Configurator
                </p>
                {shareCode && (
                  <span className="rounded bg-[#1E2025] px-2 py-0.5 font-mono-tabular text-[10px] text-[#BFC3C9]">
                    SHARE: {shareCode}
                  </span>
                )}
              </div>
              <h1 className="font-display mt-1.5 text-2xl font-semibold text-[#F5F5F5]">
                {carQuery.data?.name ?? 'Đang tải...'} {activeVariant ? `— ${activeVariant.name}` : ''}
              </h1>
              {activeVariant && (
                <p className="font-mono-tabular mt-1 text-xs text-[#BFC3C9]">
                  {activeVariant.horsepower} HP · {activeVariant.torqueNm} Nm · {activeVariant.drivetrain}
                </p>
              )}
            </div>

            {evalError && (
              <div className="mt-4 rounded border border-[#D97706]/50 bg-[#D97706]/10 p-3 text-xs text-[#F59E0B]">
                {evalError}
              </div>
            )}

            <AnimatePresence>
              {evaluation && !evaluation.isValid && evaluation.conflicts.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  className="mt-5 rounded border border-[#D71920]/60 bg-[#D71920]/12 p-4"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D71920]" />
                    <div className="flex-1">
                      <p className="text-xs font-semibold tracking-[0.12em] text-[#F5F5F5] uppercase">
                        Phát hiện xung đột / thiếu trang bị bắt buộc
                      </p>
                      <ul className="mt-1.5 space-y-1 text-xs text-[#F5F5F5]/90">
                        {evaluation.conflicts.map((c, idx) => (
                          <li key={idx}>• {c.message}</li>
                        ))}
                      </ul>
                      <button
                        type="button"
                        onClick={handleAutoResolve}
                        className="mt-3 inline-flex items-center gap-1.5 rounded bg-[#D71920] px-3.5 py-1.5 text-[11px] font-semibold tracking-[0.14em] text-[#F5F5F5] uppercase transition hover:bg-[#b8141a]"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        Tự động điều chỉnh hợp lệ
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="mt-5 flex flex-wrap gap-1.5">
              {optionsQuery.data?.groups.map((grp) => (
                <button
                  key={grp.id}
                  type="button"
                  onClick={() => {
                    setActiveGroupCode(grp.code);
                    if (grp.linkedCameraPresetCode) {
                      setActiveCameraCode(grp.linkedCameraPresetCode);
                    }
                  }}
                  className={`rounded px-3 py-2 text-[11px] font-semibold tracking-[0.12em] uppercase transition ${
                    activeGroup?.code === grp.code
                      ? 'bg-[#F5F5F5] text-[#08090B]'
                      : 'border border-[#BFC3C9]/18 bg-[#141518] text-[#BFC3C9] hover:text-[#F5F5F5]'
                  }`}
                >
                  {grp.name}
                </button>
              ))}
            </div>

            {activeGroup && (
              <div className="mt-6">
                <p className="text-xs text-[#727780]">{activeGroup.description}</p>
                <div className="mt-4 space-y-2.5">
                  {activeGroup.options.map((opt) => {
                    const isSelected = effectiveCodeSet.has(opt.code);
                    const evalLine = evaluatedLineByCode.get(opt.code);
                    const isFreeByPackage = evalLine?.isIncludedFree ?? false;

                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={isFreeByPackage}
                        title={
                          isFreeByPackage
                            ? `Đã bao gồm trong ${evalLine?.includedByPackageCode}. Bỏ chọn gói để thay đổi riêng mục này.`
                            : undefined
                        }
                        onClick={() => handleSelectOption(opt)}
                        className={`flex w-full items-center justify-between gap-3 rounded border p-3.5 text-left transition ${
                          isFreeByPackage
                            ? 'cursor-default border-[#16A34A]/50 bg-[#16A34A]/8'
                            : isSelected
                              ? 'border-[#D71920] bg-[#1E2025]'
                              : 'border-[#BFC3C9]/14 bg-[#141518] hover:border-[#BFC3C9]/40'
                        }`}
                      >
                        <div className="flex items-center gap-3.5">
                          {opt.hexColor ? (
                            <span
                              className="h-8 w-8 shrink-0 rounded-full border-2 border-white/25 shadow-inner"
                              style={{ backgroundColor: opt.hexColor }}
                            />
                          ) : (
                            <span
                              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded border ${
                                isFreeByPackage
                                  ? 'border-[#16A34A] bg-[#16A34A] text-white'
                                  : isSelected
                                    ? 'border-[#D71920] bg-[#D71920] text-white'
                                    : 'border-[#BFC3C9]/30'
                              }`}
                            >
                              {isSelected && <Check className="h-3.5 w-3.5" />}
                            </span>
                          )}
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-semibold text-[#F5F5F5]">{opt.name}</span>
                              {opt.paintFinish && (
                                <span className="rounded bg-[#08090B] px-1.5 py-0.5 font-mono-tabular text-[9px] text-[#BFC3C9] uppercase">
                                  {opt.paintFinish}
                                </span>
                              )}
                            </div>
                            {opt.description && (
                              <p className="mt-0.5 text-[11px] text-[#727780]">{opt.description}</p>
                            )}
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
                              <p className="font-mono-tabular text-[10px] text-[#727780] line-through">
                                +{formatVnd(opt.priceDelta)}
                              </p>
                              <p className="font-mono-tabular text-xs font-semibold text-[#16A34A]">
                                0 ₫
                              </p>
                            </div>
                          ) : (
                            <p className="font-mono-tabular text-xs font-semibold text-[#F5F5F5]">
                              {opt.priceDelta === 0 ? 'Tiêu chuẩn' : `+${formatVnd(opt.priceDelta)}`}
                            </p>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="sticky bottom-0 border-t border-[#BFC3C9]/18 bg-[#141518] p-6">
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-[#BFC3C9]">
                <span>Giá cơ bản phiên bản</span>
                <span className="font-mono-tabular text-[#F5F5F5]">
                  {formatVnd(evaluation?.basePrice ?? activeVariant?.basePrice ?? 0)}
                </span>
              </div>
              <div className="flex justify-between text-[#BFC3C9]">
                <span>Tùy chọn bổ sung ({evaluation?.items.length ?? selectedCodes.length} mục)</span>
                <span className="font-mono-tabular text-[#F5F5F5]">
                  +{formatVnd(evaluation?.optionsTotal ?? 0)}
                </span>
              </div>
              {(evaluation?.packageSavings ?? 0) > 0 && (
                <div className="flex justify-between text-[#16A34A]">
                  <span>Tiết kiệm ròng từ Gói trang bị</span>
                  <span className="font-mono-tabular font-semibold">
                    −{formatVnd(evaluation!.packageSavings)}
                  </span>
                </div>
              )}
              <div className="flex items-end justify-between border-t border-[#BFC3C9]/14 pt-3">
                <div>
                  <p className="text-[10px] tracking-[0.16em] text-[#727780] uppercase">
                    Tổng cộng ước tính (Server-Verified)
                  </p>
                  <p className="font-mono-tabular mt-0.5 text-xl font-semibold text-[#F5F5F5]">
                    {formatVnd(evaluation?.grandTotal ?? activeVariant?.basePrice ?? 0)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] text-[#727780] uppercase">Đặt cọc dự kiến</p>
                  <p className="font-mono-tabular text-xs text-[#BFC3C9]">
                    {formatVnd(evaluation?.depositAmount ?? activeVariant?.depositAmount ?? 0)}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-2.5">
              <input
                type="text"
                value={configName}
                onChange={(e) => setConfigName(e.target.value)}
                placeholder="Đặt tên bản cấu hình (vd: 911 Stealth Edition của tôi)..."
                className="w-full rounded border border-[#BFC3C9]/20 bg-[#08090B] px-3 py-2 text-xs text-[#F5F5F5] outline-none focus:border-[#D71920]"
              />

              {saveError && <p className="text-xs text-[#D71920]">{saveError}</p>}

              {savedResult ? (
                <div className="rounded border border-[#16A34A]/50 bg-[#16A34A]/10 p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#F5F5F5]">
                      Đã lưu cấu hình thành công!
                    </span>
                    <span className="font-mono-tabular text-xs font-bold text-[#16A34A]">
                      {savedResult.shareCode}
                    </span>
                  </div>
                  <div className="mt-2.5 flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyShareLink(savedResult.shareCode)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded bg-[#1E2025] py-2 text-[11px] font-semibold text-[#F5F5F5] uppercase hover:bg-[#2a2d34]"
                    >
                      {copiedCode ? <Check className="h-3.5 w-3.5 text-[#16A34A]" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedCode ? 'Đã sao chép link!' : 'Sao chép link chia sẻ'}
                    </button>
                    {user && (
                      <Link
                        to="/garage"
                        className="rounded border border-[#BFC3C9]/25 px-3 py-2 text-[11px] font-semibold text-[#F5F5F5] uppercase"
                      >
                        Mở Garage
                      </Link>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={saveMutation.isPending || (evaluation !== null && !evaluation.isValid)}
                    onClick={handleSave}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded bg-[#D71920] py-3 text-xs font-semibold tracking-[0.16em] text-[#F5F5F5] uppercase transition hover:bg-[#b8141a] disabled:opacity-45"
                  >
                    {user ? <Bookmark className="h-4 w-4" /> : <Share2 className="h-4 w-4" />}
                    {saveMutation.isPending
                      ? 'Đang lưu...'
                      : user
                        ? 'Lưu vào Garage & Tạo ShareCode'
                        : 'Lưu & Nhận Mã Chia Sẻ'}
                  </button>
                  {!user && (
                    <button
                      type="button"
                      onClick={() => openAuthModal('login')}
                      title="Đăng nhập để lưu vào My Garage cá nhân"
                      className="rounded border border-[#BFC3C9]/25 px-3 text-[11px] text-[#BFC3C9] uppercase hover:text-[#F5F5F5]"
                    >
                      Đăng nhập
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
