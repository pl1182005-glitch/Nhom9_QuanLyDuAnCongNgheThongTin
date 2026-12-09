'use client';

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type TouchEvent } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, Box, Calendar, ChevronLeft, ChevronRight, GitCompareArrows, Images, Layers, Maximize, X } from 'lucide-react';
import { LazyPorsche3DShowcase } from '../components/three/porsche/LazyPorsche3DShowcase';
import type { StudioSwatch } from '../components/three/porsche/Porsche3DViewer';
import { resolveShowroomHotspots } from '../components/three/porsche/showroomHotspots';
import { DEFAULT_DETAIL_BACKDROP_ID, type StageBackdropId } from '../components/three/stageBackdrop';
import { ErrorPanel, VehicleStudioVisual } from '../components/ui/ShowroomPrimitives';
import { fetchAsset3DByVariant, fetchCarBySlug, type CarGalleryItem } from '../services/apiClient';
import { useCompareStore } from '../stores/compareStore';
import { formatPriceOrContact, formatVnd, hasConfirmedPricing } from '../utils/formatters';
import styles from './VehiclePages.module.css';
import motionStyles from './CarDetailMotion.module.css';

const LIGHTBOX_EXIT_MS = 220;
const GALLERY_COMMIT_FALLBACK_MS = 380;
const COMPARE_NOTICE_TIMEOUT_MS = 3200;

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function preloadAndDecodeImage(url: string): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') {
      resolve();
      return;
    }
    const img = new window.Image();
    img.decoding = 'async';
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      if (typeof img.decode === 'function') {
        img.decode().then(resolve, resolve);
      } else {
        resolve();
      }
    };
    img.onload = finish;
    img.onerror = () => {
      if (!settled) {
        settled = true;
        resolve();
      }
    };
    img.src = url;
    if (img.complete) {
      finish();
    }
  });
}

const BMW_M4_STUDIO_SWATCHES: readonly StudioSwatch[] = [
  { id: 'portimao-blue', label: 'Portimao Blue', hex: '#15428B', previewHex: '#15428B', finish: 'Metallic' },
  { id: 'brooklyn-grey', label: 'Brooklyn Grey nguyên bản', hex: null, previewHex: '#9DA4AE', finish: 'Metallic' },
  { id: 'toronto-red', label: 'Đỏ Đua Ánh Kim', hex: '#D71920', previewHex: '#D71920', finish: 'Metallic' },
  { id: 'frozen-carbon', label: 'Xám Carbon Nhám Satin', hex: '#2D3138', previewHex: '#2D3138', finish: 'Matte' },
  { id: 'alpine-pearl', label: 'Trắng Ngọc Trai', hex: '#ECEEF1', previewHex: '#ECEEF1', finish: 'Pearl' },
];

const MAYBACH_S680_STUDIO_SWATCHES: readonly StudioSwatch[] = [
  { id: 'maybach-two-tone', label: 'Two-Tone Maybach nguyên bản', hex: null, previewHex: '#6B2A1A', finish: 'Metallic' },
  { id: 'rubellite-red', label: 'Đỏ Rubellite Ánh Kim', hex: '#8E1322', previewHex: '#8E1322', finish: 'Metallic' },
  { id: 'obsidian-black', label: 'Đen Obsidian Ánh Kim', hex: '#181A1F', previewHex: '#181A1F', finish: 'Metallic' },
  { id: 'hightech-silver', label: 'Bạc High-Tech', hex: '#B4BCC6', previewHex: '#B4BCC6', finish: 'Metallic' },
  { id: 'diamond-pearl', label: 'Trắng Ngọc Trai', hex: '#ECEEF1', previewHex: '#ECEEF1', finish: 'Pearl' },
];

const AUDI_RS_ETRON_GT_STUDIO_SWATCHES: readonly StudioSwatch[] = [
  { id: 'ascari-blue', label: 'Xanh Ascari nguyên bản', hex: null, previewHex: '#122C60', finish: 'Metallic' },
  { id: 'tango-red', label: 'Đỏ Tango Ánh Kim', hex: '#C4161C', previewHex: '#C4161C', finish: 'Metallic' },
  { id: 'kemora-grey', label: 'Xám Kemora Ánh Kim', hex: '#7A8491', previewHex: '#7A8491', finish: 'Metallic' },
  { id: 'mythos-black', label: 'Đen Mythos Ánh Kim', hex: '#191C22', previewHex: '#191C22', finish: 'Metallic' },
  { id: 'suzuka-pearl', label: 'Trắng Ngọc Trai Suzuka', hex: '#ECEEF1', previewHex: '#ECEEF1', finish: 'Pearl' },
];

const FERRARI_296_GTB_STUDIO_SWATCHES: readonly StudioSwatch[] = [
  { id: 'rosso-corsa', label: 'Rosso Corsa nguyên bản', hex: null, previewHex: '#CE0000', finish: 'Metallic' },
  { id: 'rosso-imola', label: 'Đỏ Rosso Imola', hex: '#8E1019', previewHex: '#8E1019', finish: 'Metallic' },
  { id: 'giallo-modena', label: 'Vàng Giallo Modena', hex: '#F2C200', previewHex: '#F2C200', finish: 'Glossy' },
  { id: 'grigio-scuro', label: 'Xám Grigio Scuro', hex: '#4E535B', previewHex: '#4E535B', finish: 'Metallic' },
  { id: 'bianco-cervino', label: 'Trắng Bianco Cervino', hex: '#ECEEF1', previewHex: '#ECEEF1', finish: 'Pearl' },
];

const FERRARI_12CILINDRI_SPIDER_STUDIO_SWATCHES: readonly StudioSwatch[] = [
  { id: 'grigio-factory', label: 'Grigio nguyên bản', hex: null, previewHex: '#464F5F', finish: 'Metallic' },
  { id: 'verde-toscana', label: 'Xanh Verde Toscana', hex: '#4B5B4E', previewHex: '#4B5B4E', finish: 'Metallic' },
  { id: 'rosso-imola', label: 'Đỏ Rosso Imola', hex: '#A80F19', previewHex: '#A80F19', finish: 'Metallic' },
  { id: 'giallo-montecarlo', label: 'Vàng Giallo Montecarlo', hex: '#EAB800', previewHex: '#EAB800', finish: 'Metallic' },
  { id: 'bianco-artico', label: 'Trắng Bianco Artico', hex: '#ECEEF1', previewHex: '#ECEEF1', finish: 'Pearl' },
];

const FERRARI_PUROSANGUE_STUDIO_SWATCHES: readonly StudioSwatch[] = [
  { id: 'rosso-factory', label: 'Đỏ Rosso nguyên bản', hex: null, previewHex: '#B90000', finish: 'Metallic' },
  { id: 'grigio-titanio', label: 'Xám Grigio Titanio', hex: '#7E8C99', previewHex: '#7E8C99', finish: 'Metallic' },
  { id: 'nero-purosangue', label: 'Đen Nero Purosangue', hex: '#1B1D22', previewHex: '#1B1D22', finish: 'Metallic' },
  { id: 'blu-corsa', label: 'Xanh Blu Corsa', hex: '#16458C', previewHex: '#16458C', finish: 'Metallic' },
  { id: 'bianco-cervino', label: 'Trắng Bianco Cervino', hex: '#ECEEF1', previewHex: '#ECEEF1', finish: 'Pearl' },
];

const LAMBORGHINI_REVUELTO_STUDIO_SWATCHES: readonly StudioSwatch[] = [
  { id: 'grigio-factory', label: 'Xám Grigio nguyên bản', hex: null, previewHex: '#BEBEBE', finish: 'Metallic' },
  { id: 'arancio-apodis', label: 'Cam Arancio Apodis', hex: '#E8561A', previewHex: '#E8561A', finish: 'Metallic' },
  { id: 'verde-selvans', label: 'Xanh Verde Selvans', hex: '#4B6342', previewHex: '#4B6342', finish: 'Metallic' },
  { id: 'giallo-inti', label: 'Vàng Giallo Inti', hex: '#E8B500', previewHex: '#E8B500', finish: 'Pearl' },
  { id: 'nero-nemesis', label: 'Đen Nero Nemesis', hex: '#1B1E24', previewHex: '#1B1E24', finish: 'Matte' },
];

const LAMBORGHINI_TEMERARIO_STUDIO_SWATCHES: readonly StudioSwatch[] = [
  { id: 'verde-factory', label: 'Xanh Verde Mantis nguyên bản', hex: null, previewHex: '#2FF100', finish: 'Metallic' },
  { id: 'blu-marinus', label: 'Xanh Blu Marinus', hex: '#007FA3', previewHex: '#007FA3', finish: 'Metallic' },
  { id: 'giallo-inti', label: 'Vàng Giallo Inti', hex: '#F2C200', previewHex: '#F2C200', finish: 'Pearl' },
  { id: 'verde-mercurius', label: 'Xanh Verde Mercurius', hex: '#7C9A2E', previewHex: '#7C9A2E', finish: 'Metallic' },
  { id: 'bianco-monocerus', label: 'Trắng Bianco Monocerus', hex: '#ECEEF1', previewHex: '#ECEEF1', finish: 'Pearl' },
];

const LAMBORGHINI_URUS_SE_STUDIO_SWATCHES: readonly StudioSwatch[] = [
  { id: 'arancio-egon-factory', label: 'Cam Arancio Egon nguyên bản', hex: null, previewHex: '#FF6600', finish: 'Metallic' },
  { id: 'giallo-auge', label: 'Vàng Giallo Auge', hex: '#F2B705', previewHex: '#F2B705', finish: 'Pearl' },
  { id: 'blu-eleos', label: 'Xanh Blu Eleos', hex: '#184A8C', previewHex: '#184A8C', finish: 'Metallic' },
  { id: 'nero-noctis', label: 'Đen Nero Noctis', hex: '#16181D', previewHex: '#16181D', finish: 'Glossy' },
  { id: 'bianco-sapphirus', label: 'Trắng Bianco Sapphirus', hex: '#ECEEF1', previewHex: '#ECEEF1', finish: 'Pearl' },
];

const TOYOTA_CAMRY_STUDIO_SWATCHES: readonly StudioSwatch[] = [
  { id: 'heavy-metal-factory', label: 'Bạc Heavy Metal nguyên bản', hex: null, previewHex: '#949EA2', finish: 'Metallic' },
  { id: 'supersonic-red', label: 'Đỏ Supersonic', hex: '#B31622', previewHex: '#B31622', finish: 'Metallic' },
  { id: 'underground-grey', label: 'Xám Underground', hex: '#4C5258', previewHex: '#4C5258', finish: 'Metallic' },
  { id: 'ocean-gem', label: 'Xanh Ocean Gem', hex: '#1E6F78', previewHex: '#1E6F78', finish: 'Pearl' },
  { id: 'wind-chill-pearl', label: 'Trắng Ngọc Trai', hex: '#ECEEF1', previewHex: '#ECEEF1', finish: 'Pearl' },
];

const TOYOTA_GR_SUPRA_STUDIO_SWATCHES: readonly StudioSwatch[] = [
  { id: 'renaissance-red-factory', label: 'Đỏ Renaissance nguyên bản', hex: null, previewHex: '#C31F1F', finish: 'Metallic' },
  { id: 'absolute-zero', label: 'Trắng Absolute Zero', hex: '#ECEEF1', previewHex: '#ECEEF1', finish: 'Pearl' },
  { id: 'nocturnal-black', label: 'Đen Nocturnal', hex: '#17191E', previewHex: '#17191E', finish: 'Glossy' },
  { id: 'nitro-yellow', label: 'Vàng Nitro', hex: '#E5B80B', previewHex: '#E5B80B', finish: 'Pearl' },
  { id: 'phantom-matte-grey', label: 'Xám Phantom Nhám', hex: '#484D54', previewHex: '#484D54', finish: 'Matte' },
];

const TOYOTA_LAND_CRUISER_300_STUDIO_SWATCHES: readonly StudioSwatch[] = [
  { id: 'precious-white-factory', label: 'Trắng Ngọc Trai nguyên bản', hex: null, previewHex: '#F1EFE8', finish: 'Pearl' },
  { id: 'attitude-black', label: 'Đen Attitude Black', hex: '#16181D', previewHex: '#16181D', finish: 'Metallic' },
  { id: 'avant-garde-bronze', label: 'Đồng Avant-Garde Bronze', hex: '#6E6356', previewHex: '#6E6356', finish: 'Metallic' },
  { id: 'dark-blue-mica', label: 'Xanh Đen Dark Blue Mica', hex: '#182F4E', previewHex: '#182F4E', finish: 'Metallic' },
  { id: 'silver-metallic', label: 'Bạc Silver Metallic', hex: '#A8B0B8', previewHex: '#A8B0B8', finish: 'Metallic' },
];

const PORSCHE_TAYCAN_STUDIO_SWATCHES: readonly StudioSwatch[] = [
  { id: 'purple-sky-factory', label: 'Tím Purple Sky nguyên bản', hex: null, previewHex: '#36005B', finish: 'Metallic' },
  { id: 'frozen-blue', label: 'Xanh Băng Frozen Blue', hex: '#A7BDC7', previewHex: '#A7BDC7', finish: 'Metallic' },
  { id: 'carmine-red', label: 'Đỏ Carmine', hex: '#9E1B24', previewHex: '#9E1B24', finish: 'Glossy' },
  { id: 'carrara-white', label: 'Trắng Carrara', hex: '#ECEEF1', previewHex: '#ECEEF1', finish: 'Pearl' },
  { id: 'jet-black', label: 'Đen Jet Black', hex: '#16181D', previewHex: '#16181D', finish: 'Metallic' },
];

const AUDI_RS7_STUDIO_SWATCHES: readonly StudioSwatch[] = [
  { id: 'tango-red-factory', label: 'Đỏ Tango nguyên bản', hex: null, previewHex: '#C10000', finish: 'Metallic' },
  { id: 'ascari-blue-matte', label: 'Xanh Ascari Nhám', hex: '#1B3E78', previewHex: '#1B3E78', finish: 'Matte' },
  { id: 'nardo-grey', label: 'Xám Nardo', hex: '#6C727A', previewHex: '#6C727A', finish: 'Glossy' },
  { id: 'dew-silver-matte', label: 'Bạc Dew Nhám', hex: '#A8AEB4', previewHex: '#A8AEB4', finish: 'Matte' },
  { id: 'mythos-black', label: 'Đen Mythos', hex: '#16181D', previewHex: '#16181D', finish: 'Metallic' },
];

const BMW_M5_G90_STUDIO_SWATCHES: readonly StudioSwatch[] = [
  { id: 'isle-of-man-green-factory', label: 'Xanh Isle of Man Green nguyên bản', hex: null, previewHex: '#00704F', finish: 'Metallic' },
  { id: 'frozen-deep-grey', label: 'Xám Frozen Deep Grey Nhám', hex: '#363A40', previewHex: '#363A40', finish: 'Matte' },
  { id: 'speed-yellow', label: 'Vàng Individual Speed Yellow', hex: '#E6B800', previewHex: '#E6B800', finish: 'Glossy' },
  { id: 'marina-bay-blue', label: 'Xanh Marina Bay Blue', hex: '#10448A', previewHex: '#10448A', finish: 'Metallic' },
  { id: 'black-sapphire', label: 'Đen Black Sapphire', hex: '#16191F', previewHex: '#16191F', finish: 'Metallic' },
];

const BMW_M2_STUDIO_SWATCHES: readonly StudioSwatch[] = [
  { id: 'zandvoort-blue-factory', label: 'Xanh Zandvoort Blue nguyên bản', hex: '#74B5E6', previewHex: '#74B5E6', finish: 'Glossy' },
  { id: 'java-green', label: 'Xanh Individual Java Green', hex: '#4E8C22', previewHex: '#4E8C22', finish: 'Metallic' },
  { id: 'toronto-red', label: 'Đỏ Toronto Red Ánh Kim', hex: '#C8191E', previewHex: '#C8191E', finish: 'Metallic' },
  { id: 'brooklyn-grey', label: 'Xám Brooklyn Grey', hex: '#8C959E', previewHex: '#8C959E', finish: 'Metallic' },
  { id: 'black-sapphire', label: 'Đen Black Sapphire', hex: '#171A20', previewHex: '#171A20', finish: 'Metallic' },
];

const MERCEDES_AMG_G63_STUDIO_SWATCHES: readonly StudioSwatch[] = [
  { id: 'hyper-blue-factory', label: 'Xanh Hyper Blue nguyên bản', hex: null, previewHex: '#0095E4', finish: 'Metallic' },
  { id: 'olive-magno', label: 'Xanh Olive Nhám MANUFAKTUR', hex: '#4F5448', previewHex: '#4F5448', finish: 'Matte' },
  { id: 'obsidian-black', label: 'Đen Obsidian Ánh Kim', hex: '#15171C', previewHex: '#15171C', finish: 'Metallic' },
  { id: 'selenite-grey-magno', label: 'Xám Selenite Nhám', hex: '#5C636B', previewHex: '#5C636B', finish: 'Matte' },
  { id: 'opalite-white', label: 'Trắng Opalite Ngọc Trai', hex: '#ECEEF1', previewHex: '#ECEEF1', finish: 'Pearl' },
];

const MERCEDES_AMG_SL63_STUDIO_SWATCHES: readonly StudioSwatch[] = [
  { id: 'selenite-grey-factory', label: 'Xám Selenite nguyên bản', hex: null, previewHex: '#7D7D7D', finish: 'Metallic' },
  { id: 'hyper-blue-metallic', label: 'Xanh Hyper Blue Ánh Kim', hex: '#0077C8', previewHex: '#0077C8', finish: 'Metallic' },
  { id: 'obsidian-black', label: 'Đen Obsidian Ánh Kim', hex: '#14171D', previewHex: '#14171D', finish: 'Metallic' },
  { id: 'alpine-grey', label: 'Xám Alpine Cổ Điển', hex: '#686E74', previewHex: '#686E74', finish: 'Glossy' },
  { id: 'patagonia-red', label: 'Đỏ Patagonia MANUFAKTUR', hex: '#A61724', previewHex: '#A61724', finish: 'Metallic' },
];

const AUDI_R8_STUDIO_SWATCHES: readonly StudioSwatch[] = [
  { id: 'suzuka-grey-factory', label: 'Xám Suzuka nguyên bản', hex: null, previewHex: '#E7E7E7', finish: 'Metallic' },
  { id: 'tango-red', label: 'Đỏ Tango Ánh Kim', hex: '#B5161B', previewHex: '#B5161B', finish: 'Metallic' },
  { id: 'ascari-blue', label: 'Xanh Ascari Ánh Kim', hex: '#1B4188', previewHex: '#1B4188', finish: 'Metallic' },
  { id: 'kemora-grey', label: 'Xám Kemora', hex: '#7A8491', previewHex: '#7A8491', finish: 'Metallic' },
  { id: 'mythos-black', label: 'Đen Mythos', hex: '#16181D', previewHex: '#16181D', finish: 'Metallic' },
];

function CarImageGallery({
  items,
  brandName,
  name,
  bodyTypeName,
  horsepower,
  modelYear,
  price,
}: {
  items: CarGalleryItem[];
  brandName: string;
  name: string;
  bodyTypeName: string;
  horsepower: number;
  modelYear: number;
  price?: number;
}) {
  const [targetIndex, setTargetIndex] = useState(0);
  const [stage, setStage] = useState<{
    displayedIndex: number;
    incoming: { index: number; seq: number } | null;
  }>({ displayedIndex: 0, incoming: null });
  const [isClosing, setIsClosing] = useState(false);

  const dialogRef = useRef<HTMLDialogElement>(null);
  const returnFocus = useRef<HTMLButtonElement>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const lastSwipe = useRef(0);
  const targetIndexRef = useRef(0);
  const decodeSeqRef = useRef(0);
  const incomingTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const isClosingRef = useRef(false);
  const titleId = useId();

  const index = items.length ? targetIndex % items.length : 0;
  const displayedIdx = items.length ? stage.displayedIndex % items.length : 0;
  const incomingIdx = stage.incoming && items.length ? stage.incoming.index % items.length : null;
  const item = items[index];
  const displayedItem = items[displayedIdx];
  const incomingItem = incomingIdx !== null ? items[incomingIdx] : undefined;
  const hasAngles = items.length > 1;
  const carName = brandName + ' ' + name;

  useEffect(() => {
    targetIndexRef.current = index;
  }, [index]);

  useEffect(() => {
    return () => {
      if (incomingTimerRef.current !== null) window.clearTimeout(incomingTimerRef.current);
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  function clearIncomingTimer() {
    if (incomingTimerRef.current !== null) {
      window.clearTimeout(incomingTimerRef.current);
      incomingTimerRef.current = null;
    }
  }

  function clearCloseTimer() {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }

  function commitIncoming(seq: number) {
    clearIncomingTimer();
    setStage((prev) => {
      if (!prev.incoming || prev.incoming.seq !== seq) return prev;
      return { displayedIndex: prev.incoming.index, incoming: null };
    });
  }

  function selectAngle(nextIndex: number) {
    if (!items.length) return;
    const normalized = ((nextIndex % items.length) + items.length) % items.length;
    targetIndexRef.current = normalized;
    setTargetIndex(normalized);

    const requestSeq = ++decodeSeqRef.current;
    const nextItem = items[normalized];
    if (!nextItem) return;

    if (prefersReducedMotion()) {
      clearIncomingTimer();
      setStage({ displayedIndex: normalized, incoming: null });
      return;
    }

    void preloadAndDecodeImage(nextItem.url).then(() => {
      if (decodeSeqRef.current !== requestSeq) return;
      clearIncomingTimer();
      setStage((prev) => {
        const baseIndex = prev.incoming ? prev.incoming.index : prev.displayedIndex;
        if (baseIndex === normalized) {
          return prev.incoming ? { displayedIndex: normalized, incoming: null } : prev;
        }
        return {
          displayedIndex: baseIndex,
          incoming: { index: normalized, seq: requestSeq },
        };
      });
      incomingTimerRef.current = window.setTimeout(() => {
        commitIncoming(requestSeq);
      }, GALLERY_COMMIT_FALLBACK_MS);
    });
  }

  function step(direction: number) {
    if (!hasAngles) return;
    const next = (targetIndexRef.current + direction + items.length) % items.length;
    selectAngle(next);
  }

  function onGalleryKey(event: KeyboardEvent<HTMLElement>) {
    if (!hasAngles || (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft')) return;
    event.preventDefault();
    step(event.key === 'ArrowRight' ? 1 : -1);
  }

  function onTouchEnd(event: TouchEvent<HTMLElement>) {
    const start = touchStart.current;
    touchStart.current = null;
    const end = event.changedTouches[0];
    if (!start || !end || !hasAngles) return;
    const deltaX = end.clientX - start.x;
    const deltaY = end.clientY - start.y;
    if (Math.abs(deltaX) >= 42 && Math.abs(deltaX) > Math.abs(deltaY) * 1.2) {
      lastSwipe.current = Date.now();
      step(deltaX < 0 ? 1 : -1);
    }
  }

  function openLightbox(button: HTMLButtonElement) {
    if (Date.now() - lastSwipe.current < 450) return;
    returnFocus.current = button;
    clearCloseTimer();
    isClosingRef.current = false;
    setIsClosing(false);
    if (dialogRef.current && !dialogRef.current.open) {
      dialogRef.current.showModal();
    }
  }

  function requestCloseLightbox() {
    const dialog = dialogRef.current;
    if (!dialog || !dialog.open || isClosingRef.current) return;
    if (prefersReducedMotion()) {
      dialog.close();
      return;
    }
    isClosingRef.current = true;
    setIsClosing(true);
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      if (dialogRef.current?.open) {
        dialogRef.current.close();
      }
    }, LIGHTBOX_EXIT_MS);
  }

  const previewButtons = items.map((photo, photoIndex) => (
    <button
      key={photo.url + photoIndex}
      type="button"
      className={motionStyles.previewButton}
      aria-label={photo.alt || 'Góc ảnh ' + (photoIndex + 1)}
      aria-pressed={photoIndex === index}
      onClick={() => selectAngle(photoIndex)}
    >
      <img src={photo.thumbnailUrl} alt="" loading={photoIndex < 3 ? 'eager' : 'lazy'} decoding="async" />
      <span>{photo.alt || 'Ảnh ' + (photoIndex + 1)}</span>
    </button>
  ));

  return (
    <>
      <figure className={styles.vehicleGallery}>
        <div
          className={styles.galleryGrid}
          data-has-previews={hasAngles}
          onKeyDown={onGalleryKey}
          onTouchStart={(event) => {
            if (event.touches.length === 1) touchStart.current = { x: event.touches[0].clientX, y: event.touches[0].clientY };
          }}
          onTouchEnd={onTouchEnd}
          onTouchCancel={() => { touchStart.current = null; }}
        >
          <div className={styles.galleryStage}>
            {displayedItem ? (
              <button type="button" className={styles.galleryDisplay} aria-label={'Phóng to ảnh ' + carName} aria-haspopup="dialog" onClick={(event) => openLightbox(event.currentTarget)}>
                <span className={motionStyles.galleryMedia}>
                  <img
                    className={motionStyles.galleryImgBase}
                    src={displayedItem.url}
                    alt={incomingItem ? '' : displayedItem.alt || carName}
                    fetchPriority="high"
                    decoding="async"
                  />
                  {incomingItem && stage.incoming && (
                    <img
                      key={'stage-' + stage.incoming.seq}
                      className={motionStyles.galleryImgIncoming}
                      src={incomingItem.url}
                      alt={incomingItem.alt || carName}
                      decoding="async"
                      onAnimationEnd={(event) => {
                        if (event.target === event.currentTarget && stage.incoming) {
                          commitIncoming(stage.incoming.seq);
                        }
                      }}
                    />
                  )}
                </span>
                <span className={styles.galleryZoom + ' ' + motionStyles.galleryZoomLayer}><Maximize aria-hidden="true" /></span>
              </button>
            ) : (
              <div className={styles.galleryDisplay}>
                <VehicleStudioVisual brandName={brandName} name={name} bodyTypeName={bodyTypeName} horsepower={horsepower} />
              </div>
            )}
            {hasAngles && (
              <div className={styles.gallerySteps}>
                <button type="button" className={styles.iconButton} aria-label="Ảnh trước" onClick={() => step(-1)}><ChevronLeft aria-hidden="true" /></button>
                <button type="button" className={styles.iconButton} aria-label="Ảnh tiếp theo" onClick={() => step(1)}><ChevronRight aria-hidden="true" /></button>
              </div>
            )}
          </div>
          {hasAngles && (
            <div className={styles.galleryPreviews} role="group" aria-label="Góc nhìn xe">
              {previewButtons}
            </div>
          )}
        </div>
        <figcaption className={styles.galleryCaption}>
          <span aria-live="polite">{item?.alt || (item ? 'Ảnh minh họa theo mẫu xe' : 'Mẫu xe chưa có ảnh')}</span>
          {item && (
            <button type="button" aria-haspopup="dialog" className={styles.textButton} onClick={(event) => openLightbox(event.currentTarget)}>
              {hasAngles ? 'Bộ ảnh (' + items.length + ')' : 'Xem ảnh'}
              <Maximize aria-hidden="true" />
            </button>
          )}
        </figcaption>
      </figure>

      {item && (
        <dialog
          ref={dialogRef}
          className={styles.galleryDialog + ' ' + motionStyles.galleryDialogMotion}
          data-closing={isClosing ? 'true' : undefined}
          aria-labelledby={titleId}
          onCancel={(event) => {
            event.preventDefault();
            requestCloseLightbox();
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget) requestCloseLightbox();
          }}
          onClose={() => {
            clearCloseTimer();
            isClosingRef.current = false;
            setIsClosing(false);
            if (returnFocus.current?.isConnected) {
              returnFocus.current.focus();
            }
          }}
          onKeyDown={onGalleryKey}
        >
          <div className={styles.dialogPanel}>
            <header className={styles.dialogHeading}>
              <h2 id={titleId}>{carName}</h2>
              <button type="button" className={styles.iconButton} aria-label="Đóng hộp thoại ảnh" onClick={requestCloseLightbox}><X aria-hidden="true" /></button>
            </header>
            <div className={styles.lightboxLayout}>
              <figure>
                <div className={motionStyles.lightboxStage}>
                  {displayedItem && (
                    <img
                      className={styles.lightboxImage + ' ' + motionStyles.lightboxImgBase}
                      src={displayedItem.url}
                      alt={incomingItem ? '' : displayedItem.alt || carName}
                    />
                  )}
                  {incomingItem && stage.incoming && (
                    <img
                      key={'lightbox-' + stage.incoming.seq}
                      className={styles.lightboxImage + ' ' + motionStyles.lightboxImgIncoming}
                      src={incomingItem.url}
                      alt={incomingItem.alt || carName}
                      onAnimationEnd={(event) => {
                        if (event.target === event.currentTarget && stage.incoming) {
                          commitIncoming(stage.incoming.seq);
                        }
                      }}
                    />
                  )}
                </div>
                <figcaption className={styles.galleryCaption} aria-live="polite">
                  <span>{item.alt || carName}</span>
                  <span>{index + 1} / {items.length}</span>
                </figcaption>
              </figure>
              <aside className={styles.lightboxSidebar} aria-label="Bộ ảnh và thông tin xe">
                <h3>Bộ ảnh ({items.length})</h3>
                {hasAngles && (
                  <>
                    <div className={styles.lightboxPreviews} role="group" aria-label="Góc ảnh trong hộp thoại">{previewButtons}</div>
                    <div className={styles.lightboxSteps}>
                      <button type="button" className={styles.iconButton} aria-label="Ảnh trước" onClick={() => step(-1)}><ChevronLeft aria-hidden="true" /></button>
                      <button type="button" className={styles.iconButton} aria-label="Ảnh tiếp theo" onClick={() => step(1)}><ChevronRight aria-hidden="true" /></button>
                    </div>
                  </>
                )}
                <dl className={styles.lightboxFacts}>
                  <div><dt>Đời xe</dt><dd>{modelYear}</dd></div>
                  <div><dt>Công suất</dt><dd>{horsepower > 0 ? horsepower + ' HP' : '—'}</dd></div>
                  {price !== undefined && <div><dt>Giá cơ bản</dt><dd>{formatPriceOrContact(price)}</dd></div>}
                </dl>
              </aside>
            </div>
          </div>
        </dialog>
      )}
    </>
  );
}

function DetailSectionNav({ has3D, hasSpecs, hasVariants, hasDescription }: {
  has3D: boolean;
  hasSpecs: boolean;
  hasVariants: boolean;
  hasDescription: boolean;
}) {
  const navRef = useRef<HTMLElement>(null);
  const restoredAnchor = useRef(false);
  const [activeSection, setActiveSection] = useState('vehicle-showcase');
  const sections = useMemo(() => [
    { id: 'vehicle-showcase', label: has3D ? 'Hình ảnh & 3D' : 'Hình ảnh' },
    ...(hasSpecs ? [{ id: 'vehicle-specifications', label: 'Thông số' }] : []),
    ...(hasVariants ? [{ id: 'vehicle-variants', label: 'Phiên bản' }] : []),
    ...(hasDescription ? [{ id: 'vehicle-about', label: 'Về mẫu xe' }] : []),
  ], [has3D, hasSpecs, hasVariants, hasDescription]);

  useEffect(() => {
    const nav = navRef.current;
    const article = nav?.parentElement;
    if (!nav || !article) return;

    const targets = sections.flatMap(({ id }) => {
      const target = article.querySelector<HTMLElement>(`#${id}`);
      return target ? [target] : [];
    });
    const reverseTargets = [...targets].reverse();
    const header = document.querySelector<HTMLElement>('.race-header');
    let offset = 0;
    let frame = 0;

    const syncPosition = () => {
      frame = 0;
      const atPageEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
      const hashTarget = targets.find(({ id }) => window.location.hash === `#${id}`);
      const current = (atPageEnd && hashTarget)
        || reverseTargets.find((target) => target.getBoundingClientRect().top <= offset + 16)
        || targets[0];
      if (current) setActiveSection(current.id);
    };
    const queuePosition = () => {
      if (!frame) frame = window.requestAnimationFrame(syncPosition);
    };
    const measure = () => {
      const headerHeight = header?.offsetHeight ?? 0;
      offset = headerHeight + nav.offsetHeight;
      article.style.setProperty('--detail-sticky-top', `${headerHeight}px`);
      article.style.setProperty('--detail-anchor-offset', `${offset + 12}px`);
      queuePosition();
    };

    measure();
    const initialTarget = !restoredAnchor.current && targets.find(({ id }) => window.location.hash === `#${id}`);
    if (!initialTarget) restoredAnchor.current = true;
    const initialFrame = initialTarget ? window.requestAnimationFrame(() => {
      restoredAnchor.current = true;
      initialTarget.scrollIntoView();
    }) : 0;
    const resize = new ResizeObserver(measure);
    resize.observe(nav);
    if (header) resize.observe(header);
    window.addEventListener('scroll', queuePosition, { passive: true });
    window.addEventListener('hashchange', queuePosition);
    return () => {
      resize.disconnect();
      window.removeEventListener('scroll', queuePosition);
      window.removeEventListener('hashchange', queuePosition);
      window.cancelAnimationFrame(frame);
      window.cancelAnimationFrame(initialFrame);
      article.style.removeProperty('--detail-sticky-top');
      article.style.removeProperty('--detail-anchor-offset');
    };
  }, [sections]);

  return (
    <nav ref={navRef} className={motionStyles.sectionNav} aria-label="Nội dung xe">
      {sections.map(({ id, label }) => (
        <a key={id} href={`#${id}`} aria-current={activeSection === id ? 'location' : undefined}>{label}</a>
      ))}
    </nav>
  );
}

export function CarDetailPage({ slug: propSlug }: { slug?: string } = {}) {
  const params = useParams<{ slug?: string }>();
  const slug = propSlug ?? params?.slug ?? 'porsche-911-carrera';
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [showcaseMode, setShowcaseMode] = useState<'gallery' | '3d'>('gallery');
  const [backdropId, setBackdropId] = useState<StageBackdropId>(DEFAULT_DETAIL_BACKDROP_ID);
  const [hasMounted3D, setHasMounted3D] = useState(false);
  const [hasToggledView, setHasToggledView] = useState(false);
  const [hasSwitchedVariant, setHasSwitchedVariant] = useState(false);
  const [compareNotice, setCompareNotice] = useState<{
    id: number;
    text: string;
    tone: 'added' | 'removed' | 'limit';
  } | null>(null);
  const compareTimerRef = useRef<number | null>(null);
  const { compareSlugs, toggleCompare } = useCompareStore();

  useEffect(() => {
    setSelectedVariantId(null);
    setShowcaseMode('gallery');
    setBackdropId(DEFAULT_DETAIL_BACKDROP_ID);
    setHasMounted3D(false);
    setHasToggledView(false);
    setHasSwitchedVariant(false);
    setCompareNotice(null);
    if (compareTimerRef.current !== null) {
      window.clearTimeout(compareTimerRef.current);
      compareTimerRef.current = null;
    }
  }, [slug]);

  useEffect(() => {
    return () => {
      if (compareTimerRef.current !== null) {
        window.clearTimeout(compareTimerRef.current);
      }
    };
  }, []);

  const carQuery = useQuery({
    queryKey: ['catalog', 'detail', slug],
    queryFn: () => fetchCarBySlug(slug),
  });
  const activeVariant =
    carQuery.data?.variants.find((variant) => variant.id === selectedVariantId) ??
    carQuery.data?.variants.find((variant) => variant.isDefaultVariant) ??
    carQuery.data?.variants[0];

  const asset3DQuery = useQuery({
    queryKey: ['catalog', 'asset3d', activeVariant?.id],
    queryFn: () => fetchAsset3DByVariant(activeVariant!.id),
    enabled: Boolean(activeVariant?.id && activeVariant.has3DAsset),
    retry: false,
  });

  const car = carQuery.data;
  const activeAsset = asset3DQuery.data;
  const isPorsche = car?.slug === 'porsche-911-carrera';
  const supports3DShowcase = Boolean((activeAsset && !activeAsset.isPlaceholder) || isPorsche);
  const showcaseModelUrl =
    activeAsset && !activeAsset.isPlaceholder
      ? activeAsset.glbPath
      : '/storage/models/porsche-911-turbo-s.usdz';
  const galleryItems = useMemo(() => {
    if (!car) return [];
    const carName = car.brandName + ' ' + car.name;
    return car.gallery?.length
      ? car.gallery
      : car.images.map((url, index) => ({
          url,
          thumbnailUrl: url,
          alt: carName + ' – góc nhìn ' + (index + 1),
          imageType: index === 0 ? 'Hero' : 'Exterior',
        }));
  }, [car]);

  const showroomHotspots = useMemo(
    () =>
      supports3DShowcase
        ? resolveShowroomHotspots({
            modelUrl: showcaseModelUrl,
            car,
            variant: activeVariant,
            gallery: galleryItems,
          })
        : [],
    [supports3DShowcase, showcaseModelUrl, car, activeVariant, galleryItems],
  );

  if (carQuery.isLoading) {
    return (
      <div className={styles.scene}>
        <div className={styles.panel} role="status">
          <span className="sr-only">Đang tải thông tin mẫu xe…</span>
          <div className={styles.skeleton} aria-hidden="true" />
        </div>
      </div>
    );
  }

  if (carQuery.isError || !car) {
    return (
      <div className={styles.scene}>
        <div className={styles.panel}>
          <ErrorPanel
            title="Không thể tải thông tin mẫu xe"
            detail="Mẫu xe có thể tạm ngừng hiển thị. Hãy thử tải lại hoặc chọn xe khác trong danh mục."
            onRetry={() => void carQuery.refetch()}
            retrying={carQuery.isFetching}
            asPageHeading
          />
          <Link href="/cars" className={styles.button}>Quay lại danh mục xe</Link>
        </div>
      </div>
    );
  }

  const inCompare = compareSlugs.includes(car.slug);
  const carName = car.brandName + ' ' + car.name;
  const isBmwM4 = car.slug === 'bmw-m4-competition';
  const isMaybach = car.slug === 'mercedes-maybach-s680';
  const isAudiRsEtronGt = car.slug === 'audi-rs-etron-gt';
  const isFerrari296Gtb = car.slug === 'ferrari-296-gtb';
  const isFerrari12Cilindri = car.slug === 'ferrari-12cilindri-spider';
  const isFerrariPurosangue = car.slug === 'ferrari-purosangue';
  const isLamborghiniRevuelto = car.slug === 'lamborghini-revuelto';
  const isLamborghiniTemerario = car.slug === 'lamborghini-temerario';
  const isLamborghiniUrusSe = car.slug === 'lamborghini-urus-se';
  const isToyotaCamry = car.slug === 'toyota-camry-hev';
  const isToyotaGrSupra = car.slug === 'toyota-gr-supra';
  const isToyotaLandCruiser300 = car.slug === 'toyota-land-cruiser-300';
  const isPorscheTaycan = car.slug === 'porsche-taycan';
  const isAudiRs7 = car.slug === 'audi-rs7';
  const isBmwM2 = car.slug === 'bmw-m2';
  const isBmwM5G90 = car.slug === 'bmw-m5-g90';
  const isAudiR8 = car.slug === 'audi-r8';
  const isMercedesAmgG63 = car.slug === 'mercedes-amg-g63';
  const isMercedesAmgSl63 = car.slug === 'mercedes-amg-sl63';
  const showcaseFallbackUrl = activeAsset?.fallbackImageUrl || galleryItems[0]?.url || '/storage/images/poc-coupe-fallback.svg';
  const showcaseTitle = isPorsche ? carName + ' · 911 Turbo S 3D' : carName + (activeVariant ? ' · ' + activeVariant.name : '') + ' 3D';
  const configuratorHref = '/configurator/' + car.slug + (activeVariant ? '?variant=' + encodeURIComponent(activeVariant.id) : '');
  const show3D = supports3DShowcase && showcaseMode === '3d';
  const summarySpecs: [string, string][] = activeVariant ? [
    ['Phiên bản', activeVariant.name],
    ['Mã phiên bản', activeVariant.trimCode],
    ['Năm sản xuất', String(activeVariant.modelYear)],
    ['Dáng xe', car.bodyTypeName],
    ['Nhiên liệu', activeVariant.fuelTypeName],
    ['Hộp số', activeVariant.transmission],
    ['Dẫn động', activeVariant.drivetrain],
    ['Công suất cực đại', activeVariant.horsepower + ' HP'],
    ['Mô-men xoắn', activeVariant.torqueNm + ' Nm'],
    ['0–100 km/h', activeVariant.accelerationZeroToHundred ? activeVariant.accelerationZeroToHundred + ' giây' : '—'],
    ['Vận tốc tối đa', activeVariant.topSpeedKmh ? activeVariant.topSpeedKmh + ' km/h' : '—'],
    ['Chỗ ngồi / cửa', activeVariant.seats + ' chỗ · ' + activeVariant.doors + ' cửa'],
  ] : [];
  const summarySpecKeys = new Set(['power', 'torque', 'accel', 'top_speed', 'drivetrain', 'transmission']);
  const seenLabels = new Set(summarySpecs.map(([label]) => label.toLowerCase()));
  const extraSpecs: [string, string][] = [];
  for (const item of activeVariant?.specifications ?? []) {
    if (summarySpecKeys.has(item.specKey.toLowerCase())) continue;
    const labelKey = item.specLabel.trim().toLowerCase();
    if (seenLabels.has(labelKey)) continue;
    seenLabels.add(labelKey);
    extraSpecs.push([
      item.specLabel,
      item.unit ? `${item.specValue} ${item.unit}` : item.specValue,
    ]);
  }
  const specs = [...summarySpecs, ...extraSpecs];

  return (
    <div className={styles.scene}>
      <article className={styles.panel + ' ' + styles.detailPanel}>
        <div className={styles.detailToolbar}>
          <nav className={styles.crumbs} aria-label="Đường dẫn">
            <Link href="/cars">Kho xe</Link>
            <Link href={'/cars?brand=' + encodeURIComponent(car.brandSlug)}>{car.brandName}</Link>
            <span aria-current="page">{car.name}</span>
          </nav>
          <button
            type="button"
            className={styles.button}
            aria-pressed={inCompare}
            onClick={() => {
              const result = toggleCompare(car.slug);
              if (compareTimerRef.current !== null) {
                window.clearTimeout(compareTimerRef.current);
              }
              const nextNotice = result.limitReached
                ? { id: Date.now(), text: 'Bạn chỉ có thể so sánh tối đa 4 mẫu xe.', tone: 'limit' as const }
                : result.added
                  ? { id: Date.now(), text: 'Đã thêm ' + carName + ' vào danh sách so sánh.', tone: 'added' as const }
                  : { id: Date.now(), text: 'Đã bỏ ' + carName + ' khỏi danh sách so sánh.', tone: 'removed' as const };
              setCompareNotice(nextNotice);
              compareTimerRef.current = window.setTimeout(() => {
                compareTimerRef.current = null;
                setCompareNotice(null);
              }, COMPARE_NOTICE_TIMEOUT_MS);
            }}
          >
            <GitCompareArrows aria-hidden="true" /> {inCompare ? 'Đã so sánh' : 'So sánh'}
          </button>
        </div>
        {compareNotice && (
          <p
            key={compareNotice.id}
            className={styles.notice + ' ' + motionStyles.compareNotice}
            data-tone={compareNotice.tone}
            role="status"
            aria-live="polite"
          >
            {compareNotice.text}
          </p>
        )}

        <header className={styles.detailHeading}>
          <div>
            <p
              key={'head-' + (activeVariant?.id ?? 'base')}
              className={hasSwitchedVariant ? motionStyles.variantSwapActive : undefined}
            >
              {activeVariant?.modelYear ?? car.launchYear}{activeVariant ? ' · ' + activeVariant.trimCode : ''}
            </p>
            <h1>{carName}</h1>
          </div>
          <ul
            key={'facts-' + (activeVariant?.id ?? 'base')}
            className={styles.facts + (hasSwitchedVariant ? ' ' + motionStyles.variantSwapActive : '')}
          >
            <li>{car.bodyTypeName}</li>
            {activeVariant && <li>{activeVariant.horsepower} HP</li>}
            {activeVariant && <li>{activeVariant.transmission}</li>}
          </ul>
        </header>

        <DetailSectionNav
          key={slug}
          has3D={supports3DShowcase}
          hasSpecs={Boolean(activeVariant)}
          hasVariants={car.variants.length > 0}
          hasDescription={Boolean(car.description)}
        />

        <section id="vehicle-showcase" className={motionStyles.sectionAnchor} aria-label={supports3DShowcase ? 'Hình ảnh và Showroom 3D' : 'Hình ảnh'} tabIndex={-1}>
          {supports3DShowcase && (
            <div className={styles.viewSwitcher} role="group" aria-label="Chế độ xem mẫu xe">
              <button
                type="button"
                className={styles.button + ' ' + motionStyles.viewSwitcherButton}
                aria-pressed={!show3D}
                onClick={() => {
                  setHasToggledView(true);
                  setShowcaseMode('gallery');
                }}
              >
                <Images aria-hidden="true" /> Thư viện ảnh ({galleryItems.length})
              </button>
              <button
                type="button"
                className={styles.button + ' ' + motionStyles.viewSwitcherButton}
                aria-pressed={show3D}
                onClick={() => {
                  setHasToggledView(true);
                  setHasMounted3D(true);
                  setShowcaseMode('3d');
                }}
              >
                <Box aria-hidden="true" /> Showroom 3D
              </button>
            </div>
          )}

          <div className={motionStyles.showcaseStage}>
            <div
              className={motionStyles.viewPanel}
              data-active={show3D ? 'false' : 'true'}
              data-animate={hasToggledView ? 'true' : 'false'}
              aria-hidden={show3D}
              inert={show3D || undefined}
            >
              <CarImageGallery
                key={slug}
                items={galleryItems}
                brandName={car.brandName}
                name={car.name}
                bodyTypeName={car.bodyTypeName}
                horsepower={activeVariant?.horsepower ?? 0}
                modelYear={activeVariant?.modelYear ?? car.launchYear}
                price={activeVariant?.basePrice}
              />
            </div>
            {supports3DShowcase && hasMounted3D && (
              <div
                className={motionStyles.viewPanel}
                data-active={show3D ? 'true' : 'false'}
                data-animate={hasToggledView ? 'true' : 'false'}
                aria-hidden={!show3D}
                inert={!show3D || undefined}
              >
                <LazyPorsche3DShowcase
                  eager
                  modelUrl={showcaseModelUrl}
                  materialMappings={activeAsset?.materialMappings}
                  hotspots={showroomHotspots}
                  swatches={isBmwM4 ? BMW_M4_STUDIO_SWATCHES : isBmwM2 ? BMW_M2_STUDIO_SWATCHES : isBmwM5G90 ? BMW_M5_G90_STUDIO_SWATCHES : isMaybach ? MAYBACH_S680_STUDIO_SWATCHES : isMercedesAmgG63 ? MERCEDES_AMG_G63_STUDIO_SWATCHES : isMercedesAmgSl63 ? MERCEDES_AMG_SL63_STUDIO_SWATCHES : isAudiRsEtronGt ? AUDI_RS_ETRON_GT_STUDIO_SWATCHES : isAudiRs7 ? AUDI_RS7_STUDIO_SWATCHES : isAudiR8 ? AUDI_R8_STUDIO_SWATCHES : isFerrari296Gtb ? FERRARI_296_GTB_STUDIO_SWATCHES : isFerrari12Cilindri ? FERRARI_12CILINDRI_SPIDER_STUDIO_SWATCHES : isFerrariPurosangue ? FERRARI_PUROSANGUE_STUDIO_SWATCHES : isLamborghiniRevuelto ? LAMBORGHINI_REVUELTO_STUDIO_SWATCHES : isLamborghiniTemerario ? LAMBORGHINI_TEMERARIO_STUDIO_SWATCHES : isLamborghiniUrusSe ? LAMBORGHINI_URUS_SE_STUDIO_SWATCHES : isToyotaCamry ? TOYOTA_CAMRY_STUDIO_SWATCHES : isToyotaGrSupra ? TOYOTA_GR_SUPRA_STUDIO_SWATCHES : isToyotaLandCruiser300 ? TOYOTA_LAND_CRUISER_300_STUDIO_SWATCHES : isPorscheTaycan ? PORSCHE_TAYCAN_STUDIO_SWATCHES : undefined}
                  configuratorHref={configuratorHref}
                  fallbackImageUrl={showcaseFallbackUrl}
                  title={showcaseTitle}
                  subtitle="Showroom 3D tương tác"
                  showConfiguratorLink={false}
                  backdropId={backdropId}
                  onBackdropChange={setBackdropId}
                  className="h-[380px] sm:h-[480px] lg:h-[520px]"
                />
              </div>
            )}
          </div>
        </section>

        <div className={styles.pricebar}>
          {activeVariant && (() => {
            const priceConfirmed = hasConfirmedPricing(activeVariant.basePrice, activeVariant.depositAmount);
            return (
              <div
                key={'price-' + activeVariant.id}
                className={styles.priceInfo + (hasSwitchedVariant ? ' ' + motionStyles.variantSwapActive : '')}
              >
                <strong>{formatPriceOrContact(activeVariant.basePrice)}</strong>
                <span>
                  {activeVariant.basePrice > 0
                    ? `${car.isIllustrativeData ? 'Giá cơ bản tham khảo' : 'Giá cơ bản'} · ${activeVariant.name}`
                    : `Giá bán chưa công bố chính thức · ${activeVariant.name}`}
                </span>
                <span>
                  {priceConfirmed
                    ? `Đặt cọc dự kiến ${formatVnd(activeVariant.depositAmount)}`
                    : 'Liên hệ showroom để nhận báo giá & thông tin đặt cọc'}
                </span>
              </div>
            );
          })()}
          <div className={styles.priceActions}>
            <Link href={configuratorHref} className={styles.button}><Layers aria-hidden="true" /> Cấu hình 3D</Link>
            <Link href={'/test-drive?model=' + encodeURIComponent(car.slug)} className={styles.primary}><Calendar aria-hidden="true" /> Đặt lịch lái thử <ArrowUpRight aria-hidden="true" /></Link>
          </div>
        </div>

        <div className={`${styles.information} ${motionStyles.readingArea} surface-light`}>
          {activeVariant && (
            <section id="vehicle-specifications" className={motionStyles.sectionAnchor} aria-label="Thông số kỹ thuật" tabIndex={-1}>
              <h2>Thông số kỹ thuật</h2>
              <dl
                key={'specs-' + activeVariant.id}
                className={styles.specList + (hasSwitchedVariant ? ' ' + motionStyles.variantSwapActive : '')}
              >
                {specs.map(([label, value]) => (
                  <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
                ))}
              </dl>
            </section>
          )}

          <div className={styles.description}>
            {car.variants.length > 0 && (
              <section id="vehicle-variants" className={motionStyles.sectionAnchor} aria-label="Chọn phiên bản" tabIndex={-1}>
                <h2>Chọn phiên bản ({car.variants.length})</h2>
                <div className={`${styles.variants} ${motionStyles.readingVariants}`}>
                  {car.variants.map((variant) => (
                    <button
                      key={variant.id}
                      className={styles.variant + ' ' + motionStyles.variantButton}
                      type="button"
                      aria-pressed={activeVariant?.id === variant.id}
                      onClick={() => {
                        if (activeVariant?.id !== variant.id) {
                          setHasSwitchedVariant(true);
                          setSelectedVariantId(variant.id);
                        }
                      }}
                    >
                      <span><strong>{variant.name}</strong><small>{variant.fuelBadge} · {variant.drivetrain}</small></span>
                      <span><strong>{formatPriceOrContact(variant.basePrice)}</strong><small>{variant.horsepower} HP</small></span>
                    </button>
                  ))}
                </div>
              </section>
            )}
            {car.description && (
              <section id="vehicle-about" className={motionStyles.sectionAnchor} aria-label="Về mẫu xe" tabIndex={-1}>
                <h2>Về mẫu xe</h2>
                <p>{car.description}</p>
              </section>
            )}
          </div>
        </div>
      </article>
    </div>
  );
}
