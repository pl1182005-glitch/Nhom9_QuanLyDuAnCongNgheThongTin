import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  POC_CALIPER_OPTIONS,
  POC_INTERIOR_OPTIONS,
  POC_PAINT_OPTIONS,
  POC_RIM_OPTIONS,
  formatVnd,
  type Asset3DMetadata,
} from './data/pocOptions';
import { ShowroomStage, type QualityTier } from './components/ShowroomStage';
import { detectWebGLSupport } from './engine/webglSupport';

const BASE_PRICE_VND = 6_890_000_000;
const REAR_WING_PRICE_VND = 135_000_000;

export function App() {
  const [metadata, setMetadata] = useState<Asset3DMetadata | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedPaint, setSelectedPaint] = useState(POC_PAINT_OPTIONS[0]);
  const [selectedCaliper, setSelectedCaliper] = useState(POC_CALIPER_OPTIONS[0]);
  const [selectedRim, setSelectedRim] = useState(POC_RIM_OPTIONS[0]);
  const [selectedInterior, setSelectedInterior] = useState(POC_INTERIOR_OPTIONS[0]);
  const [showRearWing, setShowRearWing] = useState(true);
  const [headlightsOn, setHeadlightsOn] = useState(true);
  const [isNightMode, setIsNightMode] = useState(true);
  const [autoRotate, setAutoRotate] = useState(false);
  const [quality, setQuality] = useState<QualityTier>('High');
  const [activeCameraCode, setActiveCameraCode] = useState('CINEMATIC');
  const [resetCounter, setResetCounter] = useState(0);
  const [glbLoadCount, setGlbLoadCount] = useState(0);
  const [paintSwitchCount, setPaintSwitchCount] = useState(0);

  const webglSupported = useMemo(() => detectWebGLSupport(), []);
  const reducedMotion = useMemo(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    [],
  );

  useEffect(() => {
    fetch('/models/poc-coupe.metadata.json')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<Asset3DMetadata>;
      })
      .then((data) => setMetadata(data))
      .catch((err: unknown) =>
        setLoadError(err instanceof Error ? err.message : 'Không thể tải metadata 3D'),
      );
  }, []);

  const handleModelLoaded = useCallback(() => {
    setGlbLoadCount((c) => c + 1);
  }, []);

  const activeCamera = useMemo(() => {
    if (!metadata || metadata.cameraPresets.length === 0) {
      return {
        code: 'CINEMATIC',
        label: 'Điện ảnh',
        position: [4.5, 1.75, 4.6] as [number, number, number],
        target: [0, 0.55, 0] as [number, number, number],
        fov: 38,
      };
    }
    return (
      metadata.cameraPresets.find((c) => c.code === activeCameraCode) ?? metadata.cameraPresets[0]
    );
  }, [metadata, activeCameraCode]);

  const optionsTotal =
    selectedPaint.priceDeltaVnd +
    selectedCaliper.priceDeltaVnd +
    selectedRim.priceDeltaVnd +
    selectedInterior.priceDeltaVnd +
    (showRearWing ? REAR_WING_PRICE_VND : 0);
  const grandTotal = BASE_PRICE_VND + optionsTotal;

  return (
    <div className="flex h-screen flex-col bg-[#08090B] text-[#F5F5F5]">
      {/* Top Bar */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-[#BFC3C9]/15 bg-[#141518] px-5">
        <div className="flex items-center gap-3">
          <span className="text-sm font-semibold tracking-[0.28em] text-[#F5F5F5]">AUTO360</span>
          <span className="h-4 w-px bg-[#BFC3C9]/20" />
          <span className="text-xs tracking-wider text-[#BFC3C9] uppercase">
            Phase 0 · 3D GLB Color Interpolation POC
          </span>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <span className="rounded border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 font-mono text-[11px] text-amber-300">
            PLACEHOLDER GLB 2.0 (TECHNICAL VALIDATION)
          </span>
          <span className="hidden font-mono text-[#BFC3C9] md:inline">
            GLB Loads: <strong className="text-emerald-400">{glbLoadCount}</strong> · Paint Swaps:{' '}
            <strong className="text-[#F5F5F5]">{paintSwitchCount}</strong>
          </span>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[1fr_410px]">
        {/* 3D Viewport */}
        <section className="relative min-h-[45vh] bg-[#08090B]">
          {loadError ? (
            <div className="flex h-full items-center justify-center p-6 text-sm text-[#D71920]">
              Lỗi tải metadata 3D: {loadError}
            </div>
          ) : !metadata ? (
            <div className="flex h-full items-center justify-center text-xs tracking-widest text-[#727780] uppercase">
              Đang khởi tạo 3D Showroom Engine...
            </div>
          ) : (
            <ShowroomStage
              metadata={metadata}
              paintTarget={{ hexColor: selectedPaint.hexColor, finish: selectedPaint.finish }}
              caliperHex={selectedCaliper.hexColor}
              rimHex={selectedRim.hexColor}
              interiorHex={selectedInterior.hexColor}
              showRearWing={showRearWing}
              headlightsOn={headlightsOn}
              isNightMode={isNightMode}
              autoRotate={autoRotate}
              quality={quality}
              activeCamera={activeCamera}
              resetCounter={resetCounter}
              reducedMotion={reducedMotion}
              webglSupported={webglSupported}
              onModelLoaded={handleModelLoaded}
            />
          )}

          {/* Top-Right Studio Controls */}
          <div className="absolute top-4 right-4 flex flex-wrap items-center gap-2">
            {(['Low', 'Medium', 'High'] as QualityTier[]).map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => setQuality(tier)}
                className={`rounded border px-2.5 py-1 text-[11px] font-medium transition ${
                  quality === tier
                    ? 'border-[#F5F5F5] bg-[#F5F5F5] text-[#08090B]'
                    : 'border-[#BFC3C9]/20 bg-[#141518]/80 text-[#BFC3C9] hover:border-[#BFC3C9]/50'
                }`}
              >
                {tier}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setIsNightMode((v) => !v)}
              className="rounded border border-[#BFC3C9]/20 bg-[#141518]/80 px-2.5 py-1 text-[11px] text-[#F5F5F5] hover:border-[#BFC3C9]/50"
            >
              {isNightMode ? 'Ban đêm' : 'Ban ngày'}
            </button>
            <button
              type="button"
              onClick={() => setHeadlightsOn((v) => !v)}
              className={`rounded border px-2.5 py-1 text-[11px] transition ${
                headlightsOn
                  ? 'border-[#D71920] bg-[#D71920]/20 text-[#F5F5F5]'
                  : 'border-[#BFC3C9]/20 bg-[#141518]/80 text-[#727780]'
              }`}
            >
              Đèn xe: {headlightsOn ? 'Bật' : 'Tắt'}
            </button>
            <button
              type="button"
              onClick={() => setAutoRotate((v) => !v)}
              className="rounded border border-[#BFC3C9]/20 bg-[#141518]/80 px-2.5 py-1 text-[11px] text-[#F5F5F5] hover:border-[#BFC3C9]/50"
            >
              {autoRotate ? 'Dừng xoay' : 'Tự xoay'}
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveCameraCode('CINEMATIC');
                setResetCounter((c) => c + 1);
              }}
              className="rounded border border-[#BFC3C9]/20 bg-[#141518]/80 px-2.5 py-1 text-[11px] text-[#BFC3C9] hover:text-[#F5F5F5]"
            >
              Reset Camera
            </button>
          </div>

          {/* Bottom Floating Camera Preset Dock */}
          {metadata && (
            <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 flex-wrap justify-center gap-1.5 rounded border border-[#BFC3C9]/15 bg-[#141518]/85 p-1.5 backdrop-blur">
              {metadata.cameraPresets.map((preset) => (
                <button
                  key={preset.code}
                  type="button"
                  onClick={() => setActiveCameraCode(preset.code)}
                  className={`rounded px-3 py-1.5 text-xs transition ${
                    activeCameraCode === preset.code
                      ? 'bg-[#D71920] font-medium text-white'
                      : 'text-[#BFC3C9] hover:bg-white/5 hover:text-white'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Right Configurator Sidebar */}
        <aside className="flex min-h-0 flex-col border-l border-[#BFC3C9]/15 bg-[#141518]">
          <div className="flex-1 space-y-6 overflow-y-auto p-5">
            <div>
              <p className="text-[11px] tracking-[0.2em] text-[#727780] uppercase">
                AUTO360 GT-S Coupe (POC Placeholder)
              </p>
              <h1 className="mt-1 text-xl font-semibold text-[#F5F5F5]">
                Kiểm chứng đổi màu PBR 3D
              </h1>
              <p className="mt-1 text-xs text-[#BFC3C9]">
                Mỗi lần chọn màu nội suy mượt theo từng frame trên MeshPhysicalMaterial — không tải
                lại tệp GLB.
              </p>
            </div>

            {/* Exterior Paint Swatches */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-xs font-semibold tracking-wider text-[#BFC3C9] uppercase">
                  Màu sơn ngoại thất
                </h2>
                <span className="font-mono text-[11px] text-[#D71920]">{selectedPaint.finish}</span>
              </div>
              <div className="grid grid-cols-4 gap-2.5">
                {POC_PAINT_OPTIONS.map((opt) => {
                  const active = opt.code === selectedPaint.code;
                  return (
                    <button
                      key={opt.code}
                      type="button"
                      title={`${opt.name} (${opt.finish})`}
                      onClick={() => {
                        setSelectedPaint(opt);
                        setPaintSwitchCount((c) => c + 1);
                      }}
                      className={`group flex flex-col items-center gap-1.5 rounded border p-2 transition ${
                        active
                          ? 'border-[#F5F5F5] bg-white/5'
                          : 'border-[#BFC3C9]/15 hover:border-[#BFC3C9]/45'
                      }`}
                    >
                      <span
                        className="h-8 w-full rounded-sm border border-white/15"
                        style={{ backgroundColor: opt.hexColor }}
                      />
                      <span className="text-[10px] text-[#BFC3C9]">{opt.finish}</span>
                    </button>
                  );
                })}
              </div>
              <div className="mt-2 flex items-center justify-between text-xs">
                <span className="text-[#F5F5F5]">{selectedPaint.name}</span>
                <span className="font-mono text-[#BFC3C9]">
                  {selectedPaint.priceDeltaVnd === 0
                    ? 'Tiêu chuẩn'
                    : `+${formatVnd(selectedPaint.priceDeltaVnd)}`}
                </span>
              </div>
            </div>

            {/* Rims & Calipers */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <h2 className="mb-2 text-xs font-semibold tracking-wider text-[#BFC3C9] uppercase">
                  Màu mâm xe
                </h2>
                <div className="space-y-1.5">
                  {POC_RIM_OPTIONS.map((opt) => (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() => {
                        setSelectedRim(opt);
                        setActiveCameraCode('WHEELS');
                      }}
                      className={`flex w-full items-center gap-2 rounded border px-2.5 py-2 text-left text-xs transition ${
                        selectedRim.code === opt.code
                          ? 'border-[#F5F5F5] bg-white/5 text-[#F5F5F5]'
                          : 'border-[#BFC3C9]/15 text-[#BFC3C9] hover:border-[#BFC3C9]/40'
                      }`}
                    >
                      <span
                        className="h-3.5 w-3.5 shrink-0 rounded-sm border border-white/20"
                        style={{ backgroundColor: opt.hexColor }}
                      />
                      <span className="truncate">{opt.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h2 className="mb-2 text-xs font-semibold tracking-wider text-[#BFC3C9] uppercase">
                  Kẹp phanh
                </h2>
                <div className="space-y-1.5">
                  {POC_CALIPER_OPTIONS.map((opt) => (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() => {
                        setSelectedCaliper(opt);
                        setActiveCameraCode('WHEELS');
                      }}
                      className={`flex w-full items-center gap-2 rounded border px-2.5 py-2 text-left text-xs transition ${
                        selectedCaliper.code === opt.code
                          ? 'border-[#F5F5F5] bg-white/5 text-[#F5F5F5]'
                          : 'border-[#BFC3C9]/15 text-[#BFC3C9] hover:border-[#BFC3C9]/40'
                      }`}
                    >
                      <span
                        className="h-3.5 w-3.5 shrink-0 rounded-sm border border-white/20"
                        style={{ backgroundColor: opt.hexColor }}
                      />
                      <span className="truncate">{opt.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Interior Leather & Rear Wing Toggle */}
            <div>
              <h2 className="mb-2 text-xs font-semibold tracking-wider text-[#BFC3C9] uppercase">
                Da ghế nội thất
              </h2>
              <div className="grid grid-cols-3 gap-2">
                {POC_INTERIOR_OPTIONS.map((opt) => (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => {
                      setSelectedInterior(opt);
                      setActiveCameraCode('INTERIOR');
                    }}
                    className={`flex items-center gap-2 rounded border px-2.5 py-2 text-xs transition ${
                      selectedInterior.code === opt.code
                        ? 'border-[#F5F5F5] bg-white/5 text-[#F5F5F5]'
                        : 'border-[#BFC3C9]/15 text-[#BFC3C9] hover:border-[#BFC3C9]/40'
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-sm border border-white/20"
                      style={{ backgroundColor: opt.hexColor }}
                    />
                    <span className="truncate">{opt.name.replace('Da ', '')}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between rounded border border-[#BFC3C9]/15 bg-[#08090B]/60 p-3">
              <div>
                <p className="text-xs font-medium text-[#F5F5F5]">Cánh gió Carbon GT (Mesh Toggle)</p>
                <p className="text-[11px] text-[#727780]">+{formatVnd(REAR_WING_PRICE_VND)}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowRearWing((v) => !v)}
                className={`rounded px-3 py-1 text-xs font-medium transition ${
                  showRearWing
                    ? 'bg-[#D71920] text-white'
                    : 'border border-[#BFC3C9]/25 text-[#BFC3C9]'
                }`}
              >
                {showRearWing ? 'Đang lắp' : 'Đã tháo'}
              </button>
            </div>
          </div>

          {/* Sticky Price Summary Footer */}
          <div className="border-t border-[#BFC3C9]/15 bg-[#08090B] p-5">
            <div className="space-y-1 text-xs text-[#BFC3C9]">
              <div className="flex justify-between">
                <span>Giá cơ bản (minh họa POC)</span>
                <span className="font-mono">{formatVnd(BASE_PRICE_VND)}</span>
              </div>
              <div className="flex justify-between">
                <span>Trang bị tùy chọn</span>
                <span className="font-mono">+{formatVnd(optionsTotal)}</span>
              </div>
            </div>
            <div className="mt-3 flex items-baseline justify-between border-t border-[#BFC3C9]/15 pt-3">
              <span className="text-xs font-semibold tracking-wider text-[#F5F5F5] uppercase">
                Tổng ước tính
              </span>
              <span className="font-mono text-lg font-semibold text-[#F5F5F5]">
                {formatVnd(grandTotal)}
              </span>
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}

export default App;
