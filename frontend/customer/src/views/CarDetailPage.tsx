'use client';

import { forwardRef, useEffect, useId, useImperativeHandle, useMemo, useRef, useState, type KeyboardEvent, type TouchEvent } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, Box, Calendar, ChevronLeft, ChevronRight, GitCompareArrows, Images, Layers, Maximize, X } from 'lucide-react';
import { LazyPorsche3DShowcase } from '../components/three/porsche/LazyPorsche3DShowcase';
import type {
  ExternalCameraFocusRequest,
  ExternalDoorsRequest,
  ExternalSwatchRequest,
} from '../components/three/porsche/Porsche3DViewer';
import { resolveShowroomHotspots } from '../components/three/porsche/showroomHotspots';
import { DEFAULT_DETAIL_BACKDROP_ID, type StageBackdropId } from '../components/three/stageBackdrop';
import { ErrorPanel, VehicleStudioVisual } from '../components/ui/ShowroomPrimitives';
import { consumeCarDetailHandoff, matchesHandoffImage } from '../lib/detailHandoff';
import {
  getVehicleDetailHighlights,
  getVehicleShowroomProfile,
  type VehicleDetailHighlight,
} from '../lib/vehicleShowroomCatalog';
import { fetchAsset3DByVariant, fetchCarBySlug, type CarGalleryItem } from '../services/apiClient';
import { useCompareStore } from '../stores/compareStore';
import { formatPriceOrContact, formatVnd, hasConfirmedPricing } from '../utils/formatters';
import styles from './VehiclePages.module.css';
import motionStyles from './CarDetailMotion.module.css';

interface CarImageGalleryHandle {
  selectByUrl: (url: string) => void;
}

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

function runFlipRectAnimation(
  el: HTMLElement | null,
  fromRect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
  durationMs: number,
  reverse = false,
): Animation | null {
  if (!el || typeof el.animate !== 'function') return null;
  const toRect = el.getBoundingClientRect();
  if (fromRect.width < 12 || fromRect.height < 12 || toRect.width < 12 || toRect.height < 12) {
    return null;
  }
  const fromCx = fromRect.left + fromRect.width / 2;
  const fromCy = fromRect.top + fromRect.height / 2;
  const toCx = toRect.left + toRect.width / 2;
  const toCy = toRect.top + toRect.height / 2;
  const dx = fromCx - toCx;
  const dy = fromCy - toCy;
  const sx = Math.max(0.18, Math.min(4.5, fromRect.width / toRect.width));
  const sy = Math.max(0.18, Math.min(4.5, fromRect.height / toRect.height));
  const fromFrame: Keyframe = {
    transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`,
    opacity: reverse ? 0.85 : 0.92,
  };
  const restFrame: Keyframe = {
    transform: 'translate3d(0px, 0px, 0) scale(1, 1)',
    opacity: 1,
  };
  return el.animate(reverse ? [restFrame, fromFrame] : [fromFrame, restFrame], {
    duration: durationMs,
    easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
    fill: reverse ? 'forwards' : 'none',
  });
}

const CarImageGallery = forwardRef<
  CarImageGalleryHandle,
  {
    slug: string;
    items: CarGalleryItem[];
    brandName: string;
    name: string;
    bodyTypeName: string;
    horsepower: number;
    modelYear: number;
    price?: number;
  }
>(function CarImageGallery(
  {
    slug,
    items,
    brandName,
    name,
    bodyTypeName,
    horsepower,
    modelYear,
    price,
  },
  ref,
) {
  const [targetIndex, setTargetIndex] = useState(0);
  const [stage, setStage] = useState<{
    displayedIndex: number;
    incoming: { index: number; seq: number } | null;
  }>({ displayedIndex: 0, incoming: null });
  const [isClosing, setIsClosing] = useState(false);
  const [entryFade, setEntryFade] = useState(false);

  const dialogRef = useRef<HTMLDialogElement>(null);
  const returnFocus = useRef<HTMLButtonElement>(null);
  const stageMediaRef = useRef<HTMLSpanElement>(null);
  const lightboxStageRef = useRef<HTMLDivElement>(null);
  const previewStripRef = useRef<HTMLDivElement>(null);
  const triggerRectRef = useRef<DOMRect | null>(null);
  const activeFlipAnimRef = useRef<Animation | null>(null);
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
    const strip = previewStripRef.current;
    const activeBtn = strip?.querySelectorAll('button')?.[index];
    if (strip && activeBtn && strip.scrollHeight > strip.clientHeight + 8) {
      activeBtn.scrollIntoView({
        block: 'nearest',
        inline: 'nearest',
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      });
    }
  }, [index]);

  useEffect(() => {
    const handoff = consumeCarDetailHandoff(slug);
    if (!handoff || !items.length) return;
    const matchedIdx = items.findIndex((entry) => matchesHandoffImage(handoff.imageUrl, entry.url));
    if (matchedIdx >= 0) {
      targetIndexRef.current = matchedIdx;
      setTargetIndex(matchedIdx);
      setStage({ displayedIndex: matchedIdx, incoming: null });
    }
    if (prefersReducedMotion()) return;
    if (matchedIdx >= 0 && handoff.rect) {
      const raf = window.requestAnimationFrame(() => {
        runFlipRectAnimation(stageMediaRef.current, handoff.rect, 340);
      });
      return () => window.cancelAnimationFrame(raf);
    }
    setEntryFade(true);
  }, [slug, items]);

  useEffect(() => {
    return () => {
      if (incomingTimerRef.current !== null) window.clearTimeout(incomingTimerRef.current);
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
      activeFlipAnimRef.current?.cancel();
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

  useImperativeHandle(
    ref,
    () => ({
      selectByUrl(url: string) {
        const idx = items.findIndex((entry) => matchesHandoffImage(url, entry.url));
        if (idx >= 0) {
          selectAngle(idx);
        }
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items],
  );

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
    const sourceRect = (stageMediaRef.current ?? button).getBoundingClientRect();
    triggerRectRef.current = sourceRect;
    clearCloseTimer();
    activeFlipAnimRef.current?.cancel();
    isClosingRef.current = false;
    setIsClosing(false);
    if (dialogRef.current && !dialogRef.current.open) {
      dialogRef.current.showModal();
      if (!prefersReducedMotion()) {
        window.requestAnimationFrame(() => {
          activeFlipAnimRef.current = runFlipRectAnimation(
            lightboxStageRef.current,
            sourceRect,
            260,
            false,
          );
        });
      }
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
    const returnRect = stageMediaRef.current?.getBoundingClientRect() ?? triggerRectRef.current;
    if (returnRect) {
      activeFlipAnimRef.current?.cancel();
      activeFlipAnimRef.current = runFlipRectAnimation(
        lightboxStageRef.current,
        returnRect,
        LIGHTBOX_EXIT_MS,
        true,
      );
    }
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
                <span
                  ref={stageMediaRef}
                  className={motionStyles.galleryMedia + (entryFade ? ' ' + motionStyles.galleryEntryFade : '')}
                >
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
            <div ref={previewStripRef} className={styles.galleryPreviews} role="group" aria-label="Góc nhìn xe">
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
            activeFlipAnimRef.current?.cancel();
            activeFlipAnimRef.current = null;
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
                <div ref={lightboxStageRef} className={motionStyles.lightboxStage}>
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
});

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
  const galleryRef = useRef<CarImageGalleryHandle>(null);
  const highlightSeqRef = useRef(0);
  const [activeHighlightId, setActiveHighlightId] = useState<string | null>(null);
  const [externalFocusRequest, setExternalFocusRequest] = useState<ExternalCameraFocusRequest | null>(null);
  const [externalDoorsRequest, setExternalDoorsRequest] = useState<ExternalDoorsRequest | null>(null);
  const [externalSwatchRequest, setExternalSwatchRequest] = useState<ExternalSwatchRequest | null>(null);
  const compareTimerRef = useRef<number | null>(null);
  const { compareSlugs, toggleCompare } = useCompareStore();

  useEffect(() => {
    setSelectedVariantId(null);
    setShowcaseMode('gallery');
    setBackdropId(DEFAULT_DETAIL_BACKDROP_ID);
    setHasMounted3D(false);
    setHasToggledView(false);
    setHasSwitchedVariant(false);
    setActiveHighlightId(null);
    setExternalFocusRequest(null);
    setExternalDoorsRequest(null);
    setExternalSwatchRequest(null);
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
  const showroomProfile = getVehicleShowroomProfile(car.slug);
  const detailHighlights = getVehicleDetailHighlights(car.slug).map((spot) =>
    spot.targetMode === '3d' && !supports3DShowcase
      ? {
          ...spot,
          targetMode: 'gallery' as const,
          galleryImageUrl: spot.galleryImageUrl ?? galleryItems[0]?.url,
          badgeLabel: 'Ảnh cận cảnh',
        }
      : spot,
  );
  const showcaseFallbackUrl = activeAsset?.fallbackImageUrl || galleryItems[0]?.url || '/storage/images/poc-coupe-fallback.svg';
  const showcaseTitle = isPorsche ? carName + ' · 911 Turbo S 3D' : carName + (activeVariant ? ' · ' + activeVariant.name : '') + ' 3D';
  const configuratorHref = '/configurator/' + car.slug + (activeVariant ? '?variant=' + encodeURIComponent(activeVariant.id) : '');
  const show3D = supports3DShowcase && showcaseMode === '3d';

  function handleActivateHighlight(highlight: VehicleDetailHighlight) {
    const seq = ++highlightSeqRef.current;
    setActiveHighlightId(highlight.id);
    setHasToggledView(true);
    if (highlight.targetMode === '3d' && supports3DShowcase) {
      setHasMounted3D(true);
      setShowcaseMode('3d');
      if (highlight.camera) {
        setExternalFocusRequest({
          id: highlight.id,
          position: highlight.camera.position,
          target: highlight.camera.target,
          fov: highlight.camera.fov,
          seq,
        });
      }
      if (typeof highlight.openDoors === 'boolean') {
        setExternalDoorsRequest({ open: highlight.openDoors, seq });
      }
      if (highlight.swatchId) {
        setExternalSwatchRequest({ swatchId: highlight.swatchId, seq });
      }
    } else {
      setShowcaseMode('gallery');
      if (highlight.galleryImageUrl) {
        galleryRef.current?.selectByUrl(highlight.galleryImageUrl);
      }
    }
    const showcaseEl = document.getElementById('vehicle-showcase');
    if (showcaseEl) {
      const rect = showcaseEl.getBoundingClientRect();
      if (rect.top < 0 || rect.bottom > window.innerHeight + 60) {
        showcaseEl.scrollIntoView({
          behavior: prefersReducedMotion() ? 'auto' : 'smooth',
          block: 'start',
        });
      }
    }
  }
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
                ref={galleryRef}
                key={slug}
                slug={car.slug}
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
                  swatches={showroomProfile?.studioSwatches}
                  configuratorHref={configuratorHref}
                  fallbackImageUrl={showcaseFallbackUrl}
                  title={showcaseTitle}
                  subtitle="Showroom 3D tương tác"
                  initialAutoRotate={false}
                  showConfiguratorLink={false}
                  backdropId={backdropId}
                  onBackdropChange={setBackdropId}
                  initialOverviewCamera={showroomProfile?.initial3DOverviewCamera}
                  externalFocusRequest={externalFocusRequest}
                  externalDoorsRequest={externalDoorsRequest}
                  externalSwatchRequest={externalSwatchRequest}
                  className="h-[380px] sm:h-[480px] lg:h-[520px]"
                />
              </div>
            )}
          </div>

          {detailHighlights.length > 0 && (
            <div className={styles.highlightsBand} aria-label="Chi tiết nổi bật">
              <div className={styles.highlightsHeader}>
                <h2>Chi tiết nổi bật</h2>
                <p>
                  Chọn điểm nhấn của {car.name} để{' '}
                  {supports3DShowcase ? 'chuyển góc cận cảnh Showroom 3D hoặc ảnh thực tế' : 'xem ảnh cận cảnh'}{' '}
                  ({detailHighlights.length} góc quan sát)
                </p>
              </div>
              <div className={styles.highlightsGrid}>
                {detailHighlights.map((spot) => {
                  const active = activeHighlightId === spot.id;
                  const thumbUrl = spot.thumbnailUrl || spot.galleryImageUrl;
                  return (
                    <button
                      key={spot.id}
                      type="button"
                      aria-pressed={active}
                      data-highlight-id={spot.id}
                      data-has-thumb={thumbUrl ? 'true' : 'false'}
                      className={styles.highlightCard}
                      onClick={() => handleActivateHighlight(spot)}
                    >
                      {thumbUrl && (
                        <span className={styles.highlightThumb}>
                          <img src={thumbUrl} alt="" loading="lazy" decoding="async" />
                        </span>
                      )}
                      <span className={styles.highlightBody}>
                        <span className={styles.highlightBadge}>
                          {spot.badgeLabel}
                          <ArrowUpRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                        </span>
                        <strong>{spot.title}</strong>
                        <span className={styles.highlightCaption}>{spot.caption}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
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
