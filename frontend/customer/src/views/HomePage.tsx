'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play, Repeat, RotateCcw, Search, Volume2, VolumeX } from 'lucide-react';
import { LazyPorsche3DShowcase } from '../components/three/porsche/LazyPorsche3DShowcase';
import { VehicleStudioVisual } from '../components/ui/ShowroomPrimitives';
import { resolveBrandLogoUrl } from '../lib/brandArtwork';
import { fetchBrands, fetchCarBySlug, fetchCars, fetchCmsBanners, type BrandItem } from '../services/apiClient';
import { formatPriceOrContact } from '../utils/formatters';
import {
  HERO_VIDEO_SRC,
  getHeroAutoButtonMeta,
  getHeroMuteButtonMeta,
  getHeroPlayButtonMeta,
  shouldMountHeroVideo,
  shouldPlayHeroVideo,
  shouldRestartFromZeroOnPlayToggle,
  shouldRestartOnAutoEnable,
  shouldShowHeroVideoControls,
} from './heroVideoLogic';
import styles from './HomeMotion.module.css';

const artwork = '/duong-dua/';
const showroomSlug = 'porsche-911-carrera';
const displayOrder = ['bmw', 'porsche', 'mercedes-benz', 'mercedes-amg', 'audi', 'lexus', 'ford'];
const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

let scrollTriggerRegistered = false;
function ensureScrollTrigger() {
  if (typeof window === 'undefined' || scrollTriggerRegistered) return;
  gsap.registerPlugin(ScrollTrigger);
  scrollTriggerRegistered = true;
}

function BackdropPicture() {
  return (
    <picture>
      <img src={`${artwork}showroom-lineup.jpg`} alt="" fetchPriority="high" />
    </picture>
  );
}

function BrandLogo({ brand }: { brand: BrandItem }) {
  const [failed, setFailed] = useState(false);
  const logo = resolveBrandLogoUrl(brand.slug, brand.logoUrl);
  return logo && !failed ? (
    <img src={logo} alt="" className={brand.slug === 'mercedes-benz' ? 'race-logo-mercedes' : undefined}
      onError={() => setFailed(true)} decoding="async" />
  ) : (
    <span className="race-brand-initial" aria-hidden="true">{brand.name.slice(0, 2)}</span>
  );
}

export function HomePage() {
  const router = useRouter();
  const heroScopeRef = useRef<HTMLDivElement>(null);
  const heroArtRef = useRef<HTMLDivElement>(null);
  const moreScopeRef = useRef<HTMLDivElement>(null);
  const copyRef = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const prevCopyTopRef = useRef<number | null>(null);
  const playPendingRef = useRef(false);

  const [keyword, setKeyword] = useState('');
  const [selectedBrand, setSelectedBrand] = useState<string>();
  // Default true during SSR/initial render so reduced-motion environments never trigger video requests before media query check.
  const [reducedMotion, setReducedMotion] = useState(true);
  const [inViewport, setInViewport] = useState(true);
  const [documentHidden, setDocumentHidden] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const isMutedRef = useRef(true);
  const [autoLoop, setAutoLoop] = useState(false);
  const autoLoopRef = useRef(false);
  const [userPaused, setUserPaused] = useState(false);
  const [hasEnded, setHasEnded] = useState(false);
  const hasEndedRef = useRef(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [playbackBlocked, setPlaybackBlocked] = useState(false);
  const brands = useQuery({ queryKey: ['catalog', 'brands'], queryFn: fetchBrands });
  const showroomCar = useQuery({
    queryKey: ['catalog', 'detail', showroomSlug],
    queryFn: () => fetchCarBySlug(showroomSlug),
    retry: false,
  });
  const banners = useQuery({ queryKey: ['cms', 'banners', 'HomeSpotlight'], queryFn: () => fetchCmsBanners('HomeSpotlight') });
  const models = useQuery({
    queryKey: ['catalog', 'home-brand', selectedBrand],
    queryFn: () => fetchCars({ brand: selectedBrand, pageSize: 6 }),
    enabled: Boolean(selectedBrand),
  });
  const allBrands = (brands.data ?? []).filter((brand) => brand.isActive);
  const brandsOnRail = [
    ...displayOrder.flatMap((slug) => allBrands.filter((brand) => brand.slug === slug)),
    ...allBrands.filter((brand) => !displayOrder.includes(brand.slug)),
  ];
  const activeBrand = allBrands.find((brand) => brand.slug === selectedBrand);
  const activeModels = models.data?.items ?? [];
  const activeModelsKey = activeBrand ? activeModels.map((car) => car.id).join(',') : '';
  const bannersKey = (banners.data ?? []).map((banner) => banner.id).join(',');

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncPreference = () => {
      const reduced = mq.matches;
      setReducedMotion(reduced);
      if (reduced) {
        videoRef.current?.pause();
        hasEndedRef.current = false;
        setHasEnded(false);
        setIsPlaying(false);
        setVideoReady(false);
        setPlaybackBlocked(false);
      }
    };
    syncPreference();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', syncPreference);
      return () => mq.removeEventListener('change', syncPreference);
    }
    mq.addListener(syncPreference);
    return () => mq.removeListener(syncPreference);
  }, []);

  useEffect(() => {
    const heroEl = heroScopeRef.current;
    if (!heroEl || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setInViewport(entry.isIntersecting && entry.intersectionRatio >= 0.25);
        }
      },
      { threshold: [0, 0.25, 0.5] },
    );
    observer.observe(heroEl);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const syncVisibility = () => {
      setDocumentHidden(document.visibilityState === 'hidden' || Boolean(document.hidden));
    };
    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () => document.removeEventListener('visibilitychange', syncVisibility);
  }, []);

  const canMountVideo = shouldMountHeroVideo(reducedMotion, videoFailed);
  const wantPlaying = shouldPlayHeroVideo({
    reducedMotion,
    videoFailed,
    inViewport,
    documentHidden,
    userPaused,
    hasEnded,
  });

  const attemptVideoPlay = useCallback((video: HTMLVideoElement, cancelledRef?: { current: boolean }) => {
    video.muted = isMutedRef.current;
    video.loop = autoLoopRef.current;
    if (!video.paused && !video.ended) return;
    if (playPendingRef.current) return;
    playPendingRef.current = true;
    try {
      const result = video.play();
      if (result && typeof result.then === 'function') {
        result
          .then(() => {
            playPendingRef.current = false;
          })
          .catch(() => {
            playPendingRef.current = false;
            if (cancelledRef?.current) return;
            setIsPlaying(false);
            setPlaybackBlocked(true);
          });
      } else {
        playPendingRef.current = false;
      }
    } catch {
      playPendingRef.current = false;
      if (!cancelledRef?.current) {
        setIsPlaying(false);
        setPlaybackBlocked(true);
      }
    }
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !canMountVideo) return;
    video.defaultMuted = true;
    video.muted = isMutedRef.current;
    video.loop = autoLoopRef.current;
    return () => {
      video.pause();
    };
  }, [canMountVideo]);

  useEffect(() => {
    isMutedRef.current = isMuted;
    const video = videoRef.current;
    if (video) {
      video.muted = isMuted;
    }
  }, [isMuted]);

  useEffect(() => {
    autoLoopRef.current = autoLoop;
    const video = videoRef.current;
    if (video) {
      video.loop = autoLoop;
    }
  }, [autoLoop]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !canMountVideo) return;

    const cancelledRef = { current: false };
    if (!wantPlaying) {
      playPendingRef.current = false;
      if (!video.paused) {
        video.pause();
      }
      setPlaybackBlocked(false);
      return () => {
        cancelledRef.current = true;
      };
    }

    if (!playbackBlocked) {
      attemptVideoPlay(video, cancelledRef);
    }

    return () => {
      cancelledRef.current = true;
    };
  }, [canMountVideo, wantPlaying, playbackBlocked, attemptVideoPlay]);

  useIsomorphicLayoutEffect(() => {
    const scope = heroScopeRef.current;
    if (!scope) return;

    const prevTop = prevCopyTopRef.current;
    prevCopyTopRef.current = null;

    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const ctx = gsap.context(() => {
        const copyEl = copyRef.current;
        if (copyEl && prevTop !== null) {
          const nextTop = copyEl.getBoundingClientRect().top;
          const deltaY = prevTop - nextTop;
          if (Math.abs(deltaY) > 1) {
            gsap.fromTo(
              copyEl,
              { y: deltaY },
              {
                y: 0,
                duration: 0.4,
                ease: 'power3.out',
                overwrite: 'auto',
                clearProps: 'transform',
              },
            );
          }
        }

        const summaryEl = scope.querySelector<HTMLElement>('.race-brand-summary');
        if (summaryEl && selectedBrand) {
          gsap.fromTo(
            summaryEl,
            { y: 10, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              duration: 0.28,
              ease: 'power3.out',
              overwrite: 'auto',
              clearProps: 'transform,opacity',
            },
          );
        }
      }, scope);

      return () => ctx.revert();
    });

    mm.add('(prefers-reduced-motion: reduce)', () => {
      const ctx = gsap.context(() => {
        if (copyRef.current) gsap.set(copyRef.current, { clearProps: 'transform' });
        const summaryEl = scope.querySelector<HTMLElement>('.race-brand-summary');
        if (summaryEl) gsap.set(summaryEl, { clearProps: 'transform,opacity' });
      }, scope);
      return () => ctx.revert();
    });

    let refreshRaf = 0;
    if (scrollTriggerRegistered) {
      refreshRaf = window.requestAnimationFrame(() => ScrollTrigger.refresh());
    }

    return () => {
      if (refreshRaf) window.cancelAnimationFrame(refreshRaf);
      mm.revert();
    };
  }, [selectedBrand]);

  useIsomorphicLayoutEffect(() => {
    const scope = heroScopeRef.current;
    if (!scope || !selectedBrand || !activeModelsKey) return;

    const cards = Array.from(scope.querySelectorAll<HTMLElement>('.race-brand-model'));
    if (!cards.length) return;

    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const ctx = gsap.context(() => {
        cards.forEach((card) => {
          delete card.dataset.settled;
        });
        gsap.killTweensOf(cards);
        gsap.fromTo(
          cards,
          { y: 12, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.28,
            stagger: 0.04,
            ease: 'power3.out',
            overwrite: 'auto',
            clearProps: 'transform,opacity',
            onComplete: () => {
              cards.forEach((card) => {
                card.dataset.settled = 'true';
              });
            },
          },
        );
      }, scope);

      return () => ctx.revert();
    });

    mm.add('(prefers-reduced-motion: reduce)', () => {
      const ctx = gsap.context(() => {
        cards.forEach((card) => {
          card.dataset.settled = 'true';
        });
        gsap.set(cards, { clearProps: 'transform,opacity' });
      }, scope);
      return () => ctx.revert();
    });

    return () => mm.revert();
  }, [selectedBrand, activeModelsKey]);

  useIsomorphicLayoutEffect(() => {
    const hero = heroScopeRef.current;
    const art = heroArtRef.current;
    if (!hero || !art) return;

    ensureScrollTrigger();
    const media = gsap.matchMedia();
    media.add('(min-width: 821px) and (prefers-reduced-motion: no-preference)', () => {
      gsap.fromTo(art, { yPercent: -0.65, scale: 1.045 }, {
        yPercent: 1.8,
        scale: 1.045,
        ease: 'none',
        scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true },
      });
    });
    return () => media.revert();
  }, []);

  useEffect(() => {
    const scope = moreScopeRef.current;
    if (!scope || !bannersKey) return;

    ensureScrollTrigger();

    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      let triggers: ScrollTrigger[] = [];
      const ctx = gsap.context(() => {
        const cards = Array.from(scope.querySelectorAll<HTMLElement>('.race-home-banner'));
        if (!cards.length) return;

        triggers = ScrollTrigger.batch(cards, {
          start: 'top 98%',
          once: true,
          onEnter: (batch) => {
            gsap.fromTo(
              batch,
              { y: 14, opacity: 0.85 },
              {
                y: 0,
                opacity: 1,
                duration: 0.34,
                stagger: 0.045,
                ease: 'power3.out',
                overwrite: 'auto',
                clearProps: 'transform,opacity',
              },
            );
          },
        });
        ScrollTrigger.refresh();
      }, scope);

      return () => {
        triggers.forEach((trigger) => trigger.kill());
        ctx.revert();
      };
    });

    mm.add('(prefers-reduced-motion: reduce)', () => {
      const ctx = gsap.context(() => {
        const cards = Array.from(scope.querySelectorAll<HTMLElement>('.race-home-banner'));
        if (cards.length) gsap.set(cards, { clearProps: 'transform,opacity' });
      }, scope);
      return () => ctx.revert();
    });

    return () => mm.revert();
  }, [bannersKey]);

  function handleSelectBrand(slug: string) {
    prevCopyTopRef.current = copyRef.current?.getBoundingClientRect().top ?? null;
    setSelectedBrand((current) => (current === slug ? undefined : slug));
  }

  function handleToggleMute() {
    const nextMuted = !isMuted;
    isMutedRef.current = nextMuted;
    setIsMuted(nextMuted);
    const video = videoRef.current;
    if (video) {
      video.muted = nextMuted;
    }
  }

  function handleToggleAuto() {
    const nextAutoLoop = !autoLoopRef.current;
    autoLoopRef.current = nextAutoLoop;
    setAutoLoop(nextAutoLoop);

    const video = videoRef.current;
    if (!video) return;
    video.loop = nextAutoLoop;

    if (nextAutoLoop && shouldRestartOnAutoEnable(hasEndedRef.current, video.ended)) {
      hasEndedRef.current = false;
      setHasEnded(false);
      setUserPaused(false);
      setPlaybackBlocked(false);
      playPendingRef.current = false;
      video.currentTime = 0;
      attemptVideoPlay(video);
    }
  }

  function handleTogglePlayPause() {
    const video = videoRef.current;
    if (!video) return;
    if (!video.paused && !video.ended) {
      setUserPaused(true);
      setPlaybackBlocked(false);
      playPendingRef.current = false;
      video.pause();
      setIsPlaying(false);
      return;
    }

    if (shouldRestartFromZeroOnPlayToggle(hasEndedRef.current, video.ended)) {
      hasEndedRef.current = false;
      setHasEnded(false);
      video.currentTime = 0;
    }
    setUserPaused(false);
    setPlaybackBlocked(false);
    playPendingRef.current = false;
    video.loop = autoLoopRef.current;
    attemptVideoPlay(video);
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const q = keyword.trim();
    router.push(q ? `/cars?q=${encodeURIComponent(q)}` : '/cars');
  }

  function scrollBrands(direction: number) {
    const track = rail.current;
    if (!track) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    track.scrollBy({ left: direction * track.clientWidth, behavior: reduced ? 'instant' : 'smooth' });
  }

  const isVideoDisplaying = canMountVideo && videoReady;
  const showVideoControls = shouldShowHeroVideoControls({
    reducedMotion,
    videoFailed,
  });
  const muteMeta = getHeroMuteButtonMeta(isMuted);
  const playMeta = getHeroPlayButtonMeta(isPlaying, hasEnded);
  const autoMeta = getHeroAutoButtonMeta(autoLoop);

  return (
    <>
      <div
        ref={heroScopeRef}
        className={`race-home${activeBrand ? ' has-brand' : ''}${isVideoDisplaying ? ' has-hero-video' : ''}`}
      >
        <div
          ref={heroArtRef}
          className={`race-home-art${isVideoDisplaying ? ' has-video' : ''}`}
          aria-hidden="true"
        >
          <div className={`${styles.backdropLayer} ${styles.backdropLineup}`}>
            <BackdropPicture />
            {canMountVideo && (
              <video
                ref={videoRef}
                className={`${styles.heroVideo}${videoReady ? ` ${styles.heroVideoVisible}` : ''}`}
                src={HERO_VIDEO_SRC}
                muted={isMuted}
                loop={autoLoop}
                playsInline
                preload="auto"
                disablePictureInPicture
                disableRemotePlayback
                data-testid="hero-backdrop-video"
                onPlaying={(event) => {
                  hasEndedRef.current = false;
                  setHasEnded(false);
                  setIsPlaying(true);
                  setPlaybackBlocked(false);
                  if (event.currentTarget.readyState >= 2) {
                    setVideoReady(true);
                  }
                }}
                onTimeUpdate={(event) => {
                  if (!videoReady && event.currentTarget.currentTime > 0 && event.currentTarget.readyState >= 2) {
                    setVideoReady(true);
                  }
                }}
                onPause={() => {
                  setIsPlaying(false);
                }}
                onEnded={(event) => {
                  if (autoLoopRef.current) {
                    event.currentTarget.loop = true;
                    event.currentTarget.currentTime = 0;
                    attemptVideoPlay(event.currentTarget);
                    return;
                  }
                  playPendingRef.current = false;
                  hasEndedRef.current = true;
                  setHasEnded(true);
                  setIsPlaying(false);
                  setPlaybackBlocked(false);
                  if (event.currentTarget.readyState >= 2) {
                    setVideoReady(true);
                  }
                }}
                onError={() => {
                  setVideoFailed(true);
                  hasEndedRef.current = false;
                  setHasEnded(false);
                  setIsPlaying(false);
                  setVideoReady(false);
                }}
              />
            )}
          </div>
        </div>
        <div className="race-home-shade" aria-hidden="true" />
        <section className="race-home-hero" aria-labelledby="home-title">
          <div ref={copyRef} className="race-home-copy">
            <h1 id="home-title"><span>Xe bạn chọn,</span> <span>đường bạn đi.</span></h1>
            <form role="search" aria-label="Tìm xe trong kho" onSubmit={submitSearch} className="race-hero-search">
              <label className="race-hero-field">
                <Search size={16} aria-hidden="true" />
                <span className="sr-only">Nhập hãng hoặc mẫu xe</span>
                <input type="search" value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="Nhập hãng hoặc mẫu xe" />
              </label>
              <button type="submit"><span>Tìm xe</span></button>
            </form>
          </div>
        </section>

        {showVideoControls && (
          <div className="race-hero-media-controls" role="group" aria-label="Điều khiển video nền" data-testid="hero-video-controls">
            <button
              type="button"
              className={`race-hero-media-btn${playMeta.mode === 'ended' ? ' race-hero-media-replay' : ''}`}
              data-testid="hero-video-play-btn"
              data-state={playMeta.mode}
              data-active={playMeta.mode !== 'playing' ? 'true' : 'false'}
              aria-label={playMeta.ariaLabel}
              aria-pressed={playMeta.pressed}
              title={playMeta.title}
              onClick={handleTogglePlayPause}
            >
              {playMeta.mode === 'playing' ? (
                <Pause size={18} aria-hidden="true" />
              ) : playMeta.mode === 'ended' ? (
                <>
                  <RotateCcw size={16} aria-hidden="true" />
                  <span className="race-hero-media-label">{playMeta.label}</span>
                </>
              ) : (
                <Play size={18} aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              className="race-hero-media-btn race-hero-media-auto"
              data-testid="hero-video-auto-btn"
              data-active={autoLoop ? 'true' : 'false'}
              aria-label={autoMeta.ariaLabel}
              aria-pressed={autoMeta.pressed}
              title={autoMeta.title}
              onClick={handleToggleAuto}
            >
              <span className="race-hero-media-auto-dot" aria-hidden="true" />
              <Repeat size={14} aria-hidden="true" />
              <span className="race-hero-media-label">Auto</span>
            </button>
            <button
              type="button"
              className="race-hero-media-btn race-hero-media-sound"
              data-testid="hero-video-mute-btn"
              data-active={!isMuted ? 'true' : 'false'}
              aria-label={muteMeta.ariaLabel}
              aria-pressed={muteMeta.pressed}
              title={muteMeta.title}
              onClick={handleToggleMute}
            >
              {isMuted ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
            </button>
          </div>
        )}

        <section id="brands" className="race-home-brands" aria-labelledby="brands-title">
          <h2 id="brands-title" className="sr-only">Chọn thương hiệu</h2>
          {activeBrand && (
            <div className="race-brand-preview" id="brand-preview">
              {models.isPending ? (
                <p className="race-brand-message" role="status">Đang tải mẫu xe {activeBrand.name}…</p>
              ) : models.isError ? (
                <div className="race-brand-message" role="alert">
                  Không tải được mẫu xe {activeBrand.name}. <button onClick={() => void models.refetch()}>Thử lại</button>
                </div>
              ) : activeModels.length ? (
                <div className={`race-brand-models ${styles.brandModels}`}>
                  {activeModels.map((car) => (
                    <Link href={`/cars/${car.slug}`} className={`race-brand-model ${styles.brandModelCard}`} key={car.id}>
                      <div className="race-brand-model-media">
                        <VehicleStudioVisual thumbnailUrl={car.thumbnailUrl} brandName={car.brandName} name={car.name} />
                        <span className="race-brand-model-price">{formatPriceOrContact(car.startingPrice)}</span>
                      </div>
                      <strong>{car.name} <ArrowRight size={15} aria-hidden="true" /></strong>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="race-brand-message">Hiện chưa có mẫu xe của {activeBrand.name}.</p>
              )}
              <div className="race-brand-summary">
                <div><strong>{activeBrand.name}</strong> <span>{activeBrand.modelCount} mẫu xe</span></div>
                {activeModels[0] && <p><span>Mẫu nổi bật</span> <strong>{activeModels.find((car) => car.isFeatured)?.name ?? activeModels[0].name}</strong></p>}
                <Link href={`/cars?brand=${encodeURIComponent(activeBrand.slug)}`} className="race-button race-button-primary">
                  Xem tất cả <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </div>
            </div>
          )}
          {brandsOnRail.length ? (
            <div className="race-brand-carousel">
              <button className={`race-brand-arrow ${styles.brandArrow}`} type="button" onClick={() => scrollBrands(-1)} aria-label="Nhóm hãng trước" aria-controls="brand-track"><ChevronLeft size={18} aria-hidden="true" /></button>
              <div className={`race-brand-rail ${styles.brandRail}`} id="brand-track" ref={rail}>
                {brandsOnRail.map((brand) => (
                  <button type="button" key={brand.id} className={`race-brand-tile ${styles.brandTile}`} aria-pressed={selectedBrand === brand.slug}
                    onClick={() => handleSelectBrand(brand.slug)}>
                    <span className="race-brand-tile-content"><BrandLogo brand={brand} /><strong>{brand.name}</strong></span>
                  </button>
                ))}
              </div>
              <button className={`race-brand-arrow ${styles.brandArrow}`} type="button" onClick={() => scrollBrands(1)} aria-label="Nhóm hãng tiếp theo" aria-controls="brand-track"><ChevronRight size={18} aria-hidden="true" /></button>
            </div>
          ) : (
            <div className="race-brand-message" role={brands.isError ? 'alert' : 'status'}>
              {brands.isPending ? 'Đang tải thương hiệu…' : brands.isError ? 'Không tải được danh sách hãng xe.' : 'Hiện chưa có thương hiệu.'}
              {brands.isError && <button onClick={() => void brands.refetch()}>Thử lại</button>}
            </div>
          )}
        </section>
      </div>

      <div ref={moreScopeRef} className="race-home-more">
        {showroomCar.isSuccess && (
          <section aria-labelledby="studio-showcase" className="race-home-section">
            <div className="race-section-heading">
              <h2 id="studio-showcase">Showroom 3D Porsche 911</h2>
              <Link href={`/configurator/${showroomSlug}`} className="race-button race-button-primary">Cấu hình 3D <ArrowRight size={16} aria-hidden="true" /></Link>
            </div>
            <LazyPorsche3DShowcase modelUrl="/models/porsche-911-turbo-s.usdz"
              fallbackImageUrl="/storage/images/porsche/911-carrera/front-three-quarter.webp"
              title="Porsche 911 Turbo S" className="h-[340px] sm:h-[480px] lg:h-[560px]" />
          </section>
        )}

        {!!banners.data?.length && (
          <section aria-labelledby="home-news" className="race-home-section">
            <div className="race-section-heading"><h2 id="home-news">Tin tức & ưu đãi</h2><Link href="/news" className="race-button">Xem tất cả</Link></div>
            <div className="race-banner-grid">
              {banners.data.map((banner) => (
                <article key={banner.id} className="race-home-banner">
                  <img src={banner.imageUrl} alt="" loading="lazy" />
                  <div>
                    <h3>{banner.title}</h3>
                    {banner.subtitle && <p>{banner.subtitle}</p>}
                    <Link href={banner.ctaUrl?.startsWith('/') && !banner.ctaUrl.startsWith('//') && !banner.ctaUrl.includes('\\') ? banner.ctaUrl : '/news'} className="race-button">
                      {banner.ctaLabel || 'Xem tin'}
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
