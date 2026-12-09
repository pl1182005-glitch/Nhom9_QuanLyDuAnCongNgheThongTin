'use client';

import { useCallback, useEffect, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { ChevronLeft } from 'lucide-react';
import { detectWebGLSupport } from '../engine/webglSupport';
import { StudioFallbackImage } from '../components/three/StudioFallbackImage';
import type { Asset3DCameraPreset, Asset3DDetailResponse } from '../services/apiClient';
import styles from '../components/three/Studio.module.css';

const ShowroomStage = dynamic(
  () => import('../components/three/ShowroomStage').then((m) => m.ShowroomStage),
  { ssr: false, loading: () => <div role="status" className={styles.fallback}>Đang mở khung xem 3D…</div> },
);

const directory = '/storage/models/carrera-4s-preview';
const cameras: Asset3DCameraPreset[] = [
  { code: 'FRONT', label: 'Góc trước', position: [3.8, 1.65, 4.25], target: [0, 0.6, 0], fov: 40 },
  { code: 'REAR', label: 'Góc sau', position: [3.8, 1.65, -4.25], target: [0, 0.6, 0], fov: 40 },
];
const colors = [
  { name: 'Bạc', hex: '#A3A9B1' },
  { name: 'Đỏ', hex: '#BC1326' },
  { name: 'Xanh dương', hex: '#2361B0' },
];
const asset: Asset3DDetailResponse = {
  id: 'carrera-4s-preview',
  carVariantId: '',
  version: 1,
  assetName: 'Porsche 911 Carrera 4S',
  glbPath: `${directory}/porsche-911-carrera-4s.glb`,
  fileSizeBytes: 5_668_252,
  sha256Checksum: 'c0b85456cd6e7b3e7d7dec516768a628572460de582f9b4bec1d684d2e5793da',
  fallbackImageUrl: `${directory}/poster.png`,
  isPlaceholder: false,
  materialMappings: [{ semanticRole: 'BODY_PAINT', targetMaterialPattern: 'paint', useRegex: false, defaultHexColor: colors[0].hex }],
  meshMappings: [],
  cameraPresets: cameras,
};
const selectedOptions = new Set<string>();
const controlClass = `${styles.control} inline-flex min-h-11 items-center gap-2 px-3 py-2 text-sm hover:border-racing-red`;

export default function PorschePreviewPage() {
  const [color, setColor] = useState(colors[0]);
  const [camera, setCamera] = useState(cameras[0]);
  const [modelState, setModelState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [webglSupported, setWebglSupported] = useState<boolean>();
  const reducedMotion = useReducedMotion() ?? false;
  const markReady = useCallback(() => setModelState('ready'), []);
  const markFailed = useCallback(() => setModelState('error'), []);
  useEffect(() => setWebglSupported(detectWebGLSupport()), []);

  return (
    <section className={`${styles.page} ${styles.preview}`}>
      <Link className={styles.breadcrumb} href="/configurator/porsche-911-carrera">
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        Quay lại cấu hình 911 Carrera
      </Link>
      <h1 className={`${styles.title} mt-3 font-display`}>Porsche 911 Carrera 4S</h1>
      <p className="mt-2 text-sm text-titanium">Bản xem trước 3D. Kéo để xoay xe và cuộn để phóng to.</p>
      <div className={`${styles.previewGrid} mt-6 grid min-w-0 items-start gap-4`}>
        <div role="region" aria-label="Khung xem xe 3D" className={styles.previewStage}>
          {webglSupported === undefined ? (
            <div className={styles.fallback}><StudioFallbackImage src={asset.fallbackImageUrl} alt={asset.assetName} /></div>
          ) : <ShowroomStage
            asset={asset}
            paintTarget={{ hexColor: color.hex, finish: 'Metallic' }}
            caliperHex="#A9863F"
            rimHex="#A3A9B1"
            interiorHex="#232428"
            selectedOptionCodes={selectedOptions}
            headlightsOn={false}
            isNightMode={false}
            autoRotate={false}
            quality="Medium"
            activeCamera={camera}
            resetCounter={0}
            reducedMotion={reducedMotion}
            webglSupported={webglSupported}
            onModelLoaded={markReady}
            onModelError={markFailed}
          />}
        </div>
        <div className={styles.previewControls}>
          <p role="status" className="mb-4 text-sm text-titanium">
            {modelState === 'ready' ? 'Mô hình 3D đã tải' : webglSupported === false || modelState === 'error' ? 'Đang hiển thị ảnh xem trước' : 'Đang chuẩn bị mô hình 3D'}
          </p>
          <fieldset disabled={modelState !== 'ready'} className="space-y-2 disabled:opacity-50">
            <legend className="mb-2 font-semibold">Màu sơn</legend>
            <div className="flex flex-wrap gap-2">
              {colors.map((choice) => (
                <button key={choice.hex} type="button" aria-pressed={choice === color} onClick={() => setColor(choice)} className={controlClass}>
                  <span aria-hidden="true" className="h-4 w-4 rounded-full" style={{ backgroundColor: choice.hex }} />
                  {choice.name}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset disabled={modelState !== 'ready'} className="mt-5 space-y-2 disabled:opacity-50">
            <legend className="mb-2 font-semibold">Góc nhìn</legend>
            <div className="flex flex-wrap gap-2">
              {cameras.map((preset) => (
                <button key={preset.code} type="button" aria-pressed={preset === camera} onClick={() => setCamera(preset)} className={controlClass}>
                  {preset.label}
                </button>
              ))}
            </div>
          </fieldset>
        </div>
      </div>
      <p className="mt-4 text-xs text-titanium">
        Mô hình của <a className="underline" href="https://sketchfab.com/3d-models/free-porsche-911-carrera-4s-d01b254483794de3819786d93e0e1ebf">Karol Miklas / Lionsharp Studios</a>,
        {' '}giấy phép <a className="underline" href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>. AUTO360 căn lại trục, vật liệu và nén cho web.
      </p>
    </section>
  );
}
