'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { motion, useScroll, useTransform } from 'motion/react';
import { ArrowDown, ArrowUpRight, Calendar, Layers } from 'lucide-react';
import { detectWebGLSupport } from '../../engine/webglSupport';
import {
  EASE_CINEMATIC,
  TAP_BUTTON,
  TRANSITION_CINEMATIC,
} from '../../lib/motionTokens';
import { formatVnd } from '../../utils/formatters';

const ThreeUIRibbonBackdrop = dynamic(
  () =>
    import('@designcodeio/threeui/components/RibbonFieldBackground').then(
      (mod) => mod.RibbonFieldBackground,
    ),
  { ssr: false },
);

const GUIDE_COLUMNS = [12, 31, 50, 69, 88] as const;

interface HeroAtelierStageProps {
  featuredPrice?: number;
  featuredPower?: number;
  featuredModelSlug?: string;
}

/**
 * Full-bleed Architectural Showroom Hero:
 * - Single motion owner: Motion + @designcodeio/threeui RibbonFieldBackground own the hero
 *   (GSAP ScrollTrigger is scoped strictly to sections below this hero).
 * - First-paint guarantee: H1 headline and primary "Khám phá xe" CTA render at opacity 1
 *   immediately on first paint without waiting for hydration.
 * - ThreeUI RibbonFieldBackground blends cleanly over dark studio depth on capable desktops,
 *   pauses when off-screen or hidden, and disables automatically on mobile, reduced-motion, or WebGL-off.
 */
export function HeroAtelierStage({
  featuredPrice = 8_290_000_000,
  featuredPower = 541,
  featuredModelSlug = 'porsche-911-carrera',
}: HeroAtelierStageProps) {
  const stageRef = useRef<HTMLElement | null>(null);
  const [enableThreeUI, setEnableThreeUI] = useState(false);
  const [allowDesktopDepth, setAllowDesktopDepth] = useState(false);
  const [isStageVisible, setIsStageVisible] = useState(true);

  const { scrollYProgress } = useScroll({
    target: stageRef,
    offset: ['start start', 'end start'],
  });

  // Pure MotionValue scroll depth (zero React re-renders; neutralized cleanly when depth is disabled)
  const carScrollY = useTransform(scrollYProgress, [0, 1], [0, allowDesktopDepth ? 28 : 0]);
  const carScrollScale = useTransform(scrollYProgress, [0, 1], [1, allowDesktopDepth ? 1.04 : 1]);
  const wordmarkScrollY = useTransform(scrollYProgress, [0, 1], [0, allowDesktopDepth ? -26 : 0]);
  const plateScrollY = useTransform(scrollYProgress, [0, 1], [0, allowDesktopDepth ? -18 : 0]);

  useEffect(() => {
    const mqMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const mqDesktop = window.matchMedia('(min-width: 768px)');
    const mqFinePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    const hasWebGL = detectWebGLSupport();

    const sync = () => {
      const motionAllowed = !mqMotion.matches;
      const isDesktop = mqDesktop.matches;
      setEnableThreeUI(hasWebGL && motionAllowed && isDesktop);
      setAllowDesktopDepth(motionAllowed && isDesktop && mqFinePointer.matches);
    };
    sync();
    mqMotion.addEventListener?.('change', sync);
    mqDesktop.addEventListener?.('change', sync);
    mqFinePointer.addEventListener?.('change', sync);
    return () => {
      mqMotion.removeEventListener?.('change', sync);
      mqDesktop.removeEventListener?.('change', sync);
      mqFinePointer.removeEventListener?.('change', sync);
    };
  }, []);

  // Pause hero pointer RAF & scroll-cue loop whenever the hero leaves the viewport
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsStageVisible(entry?.isIntersecting ?? true);
      },
      { threshold: 0.02 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Lightweight GPU pointer depth on desktop fine-pointer devices while Hero is on-screen
  useEffect(() => {
    const el = stageRef.current;
    if (!el || !allowDesktopDepth || !isStageVisible) {
      el?.style.setProperty('--hx', '0px');
      el?.style.setProperty('--hy', '0px');
      return;
    }

    let raf = 0;
    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;

    const tick = () => {
      curX += (targetX - curX) * 0.085;
      curY += (targetY - curY) * 0.085;
      el.style.setProperty('--hx', `${curX.toFixed(2)}px`);
      el.style.setProperty('--hy', `${curY.toFixed(2)}px`);
      if (Math.abs(targetX - curX) > 0.05 || Math.abs(targetY - curY) > 0.05) {
        raf = requestAnimationFrame(tick);
      } else {
        raf = 0;
      }
    };

    const onMove = (e: PointerEvent) => {
      const rect = el.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / Math.max(rect.width, 1) - 0.5;
      const ny = (e.clientY - rect.top) / Math.max(rect.height, 1) - 0.5;
      targetX = nx * 16;
      targetY = ny * 11;
      if (!raf) raf = requestAnimationFrame(tick);
    };

    const onLeave = () => {
      targetX = 0;
      targetY = 0;
      if (!raf) raf = requestAnimationFrame(tick);
    };

    el.addEventListener('pointermove', onMove, { passive: true });
    el.addEventListener('pointerleave', onLeave, { passive: true });
    return () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [allowDesktopDepth, isStageVisible]);

  return (
    <section
      ref={stageRef}
      aria-label="Không gian trưng bày chính AUTO360"
      className={`relative isolate flex min-h-[600px] flex-col justify-between overflow-hidden border-b border-[#BFC3C9]/14 bg-[#08090B] lg:min-h-[calc(100svh-72px)] ${
        isStageVisible ? '' : 'hero-scroll-paused'
      }`}
      style={{ '--hx': '0px', '--hy': '0px' } as React.CSSProperties}
    >
      {/* Layer 0: Sculpted Studio Floor Light Pool + Pointer-Reactive Halo (pure GPU transform) */}
      <div aria-hidden="true" className="hero-floor-pool pointer-events-none absolute inset-0 z-0" />
      <div
        aria-hidden="true"
        className="hero-pointer-halo pointer-events-none absolute top-[18%] right-[6%] z-0 hidden h-[520px] w-[520px] rounded-full lg:block"
        style={{
          transform: 'translate3d(calc(var(--hx) * 2.1), calc(var(--hy) * 1.6), 0)',
        }}
      />

      {/* Layer 1: Architectural 5-Column Hairline Guides + Monumental Ghost Wordmark */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[1] hidden lg:block">
        {GUIDE_COLUMNS.map((leftPct, idx) => (
          <motion.span
            key={leftPct}
            style={{ left: `${leftPct}%`, transformOrigin: 'top center' }}
            initial={{ scaleY: 0.25, opacity: 0.35 }}
            animate={{ scaleY: 1, opacity: 1 }}
            transition={{ duration: 0.72, delay: 0.04 * idx, ease: EASE_CINEMATIC }}
            className="absolute inset-y-0 w-px bg-gradient-to-b from-transparent via-white/[0.065] to-transparent"
          />
        ))}
        <motion.span
          style={{ y: wordmarkScrollY }}
          className="font-display absolute -bottom-7 left-5 text-[clamp(7rem,16.5vw,16.5rem)] leading-none font-bold tracking-[0.12em] text-white/[0.036] uppercase select-none"
        >
          AUTO360
        </motion.span>
      </div>

      {/* Layer 2: ThreeUI WebGL Studio Ribbon Atmosphere (BEHIND the Porsche 911 photo so zero dots
          ever touch the car's windshield, hood, or paintwork; mirrored into the dark left/center studio field) */}
      {enableThreeUI && (
        <div
          aria-hidden="true"
          data-testid="threeui-hero-backdrop"
          className="hero-ribbon-mask pointer-events-none absolute inset-0 z-[2]"
          style={{
            transform: 'translate3d(calc(var(--hx) * 0.25), calc(var(--hy) * 0.2), 0)',
          }}
        >
          <div className="h-full w-full -scale-x-100">
            <ThreeUIRibbonBackdrop
              speed={0.68}
              pointerAmount={0.9}
              smoothing={0.04}
              brightness={0.74}
              opacity={0.38}
              hue={164}
              saturation={0.62}
            />
          </div>
        </div>
      )}

      {/* Layer 3 (Desktop): Expansive Full-Bleed Porsche 911 Stage (opacity 1 on first paint, cleanly above Layer 2) */}
      <div className="hero-car-feather pointer-events-none relative hidden lg:absolute lg:inset-y-0 lg:right-0 lg:z-[3] lg:block lg:w-[66%]">
        <motion.div
          style={{ y: carScrollY, scale: carScrollScale }}
          className="relative h-full w-full overflow-hidden"
        >
          <motion.div
            initial={{ scale: 1.045, x: 14 }}
            animate={{ scale: 1, x: 0 }}
            transition={{ duration: 0.85, ease: EASE_CINEMATIC }}
            className="h-full w-full"
          >
            <div
              className="relative h-full w-full"
              style={{
                transform: 'translate3d(calc(var(--hx) * -0.45), calc(var(--hy) * -0.32), 0)',
              }}
            >
              <img
                src="/storage/images/porsche/911-carrera/front-three-quarter.webp"
                alt="Porsche 911 trưng bày tại AUTO360 Virtual Car Studio"
                fetchPriority="high"
                onError={(e) => {
                  e.currentTarget.src = '/storage/images/poc-coupe-fallback.svg';
                }}
                className="h-full w-full object-cover object-[54%_52%]"
              />
              {/* Seamless left & bottom obsidian studio blend */}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-r from-[#08090B]/95 via-[#08090B]/40 via-28% to-transparent"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#08090B] via-transparent via-32% to-[#08090B]/40"
              />
            </div>
          </motion.div>
        </motion.div>
      </div>

      {/* Mobile Full-Bleed Car Banner (immediate above-the-fold visual protagonist) */}
      <div className="relative z-[3] aspect-[16/9] w-full overflow-hidden bg-[#0B0D11] lg:hidden">
        <img
          src="/storage/images/porsche/911-carrera/front-three-quarter.webp"
          alt="Porsche 911 trưng bày tại AUTO360 Virtual Car Studio"
          fetchPriority="high"
          onError={(e) => {
            e.currentTarget.src = '/storage/images/poc-coupe-fallback.svg';
          }}
          className="h-full w-full object-cover object-center"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#08090B] via-[#08090B]/20 to-transparent"
        />
        <div className="absolute bottom-3 left-4 flex items-center gap-2">
          <span className="rounded-[4px] bg-[#08090B]/88 px-2.5 py-1 font-mono-tabular text-[10px] font-semibold tracking-[0.1em] text-[#F5F5F5] uppercase backdrop-blur-md">
            Porsche 911 · 3D PBR
          </span>
        </div>
      </div>

      {/* Layer 4: Foreground Asymmetric Editorial Composition */}
      <div className="relative z-[4] mx-auto flex w-full max-w-[1440px] flex-1 flex-col justify-between px-5 pt-4 pb-6 sm:pt-8 sm:pb-8 lg:px-8 lg:pt-14 lg:pb-8">
        <div className="grid grid-cols-1 items-end gap-8 lg:my-auto lg:grid-cols-12">
          {/* Left Typography & Primary Buyer Actions — ALWAYS opacity 1 on first paint */}
          <div className="lg:col-span-6 xl:col-span-6">
            <div className="inline-flex items-center gap-2.5 rounded-[4px] border border-white/14 bg-[#121419]/84 px-3 py-1.5 text-xs text-[#D2D6DC] backdrop-blur-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-[#D71920]" aria-hidden="true" />
              <span>Showroom đa thương hiệu · Cấu hình 3D trực tiếp</span>
              <motion.span
                aria-hidden="true"
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.55, delay: 0.1, ease: EASE_CINEMATIC }}
                style={{ transformOrigin: 'left center' }}
                className="hidden h-px w-8 bg-[#D71920]/70 sm:inline-block"
              />
            </div>

            <h1 className="font-display mt-4 text-[32px] leading-[1.05] font-semibold tracking-[-0.03em] text-[#F5F5F5] sm:text-5xl xl:text-[62px]">
              Không gian siêu xe 3D.
              <span className="mt-1.5 block text-[#C8CDD5]">Tùy biến theo chuẩn riêng.</span>
            </h1>

            <p className="mt-4 max-w-[46ch] text-sm leading-relaxed text-[#BFC3C9] sm:text-base">
              Khám phá bộ sưu tập xe thể thao và hạng sang, phối màu sơn PBR trực tiếp trên mô hình 3D và đặt lịch lái thử tại showroom gần bạn.
            </p>

            {/* Primary & Secondary Action Bar — Immediate clickability on first paint */}
            <div className="mt-6 flex flex-wrap items-center gap-3 sm:mt-8">
              <motion.div whileTap={TAP_BUTTON} className="inline-flex">
                <Link
                  href="/cars"
                  className="inline-flex min-h-12 items-center justify-center rounded-[4px] bg-[#D71920] px-7 text-xs font-semibold tracking-[0.12em] whitespace-nowrap text-white uppercase transition-colors hover:bg-[#b8141a]"
                >
                  Khám phá xe
                </Link>
              </motion.div>
              <motion.div whileTap={TAP_BUTTON} className="inline-flex">
                <Link
                  href={`/configurator/${featuredModelSlug}`}
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[4px] border border-white/25 bg-[#111318]/88 px-6 text-xs font-semibold tracking-[0.12em] whitespace-nowrap text-[#F5F5F5] uppercase backdrop-blur-md transition-colors hover:border-white hover:bg-[#1A1D24]"
                >
                  <Layers className="h-4 w-4 text-[#D71920]" aria-hidden="true" />
                  Mở Studio 3D
                </Link>
              </motion.div>
              <motion.div whileTap={TAP_BUTTON} className="inline-flex">
                <Link
                  href="/test-drive"
                  className="inline-flex min-h-12 items-center gap-2 rounded-[4px] px-3.5 text-xs font-semibold tracking-[0.1em] whitespace-nowrap text-[#D2D6DC] uppercase transition-colors hover:bg-white/[0.06] hover:text-white"
                >
                  <Calendar className="h-4 w-4 text-[#D71920]" aria-hidden="true" />
                  Đặt lịch lái thử
                </Link>
              </motion.div>
            </div>
          </div>

          {/* Right Foreground: Contrast Platinum Editorial Spec Plate (weighted settling entrance) */}
          <div className="lg:col-span-6 lg:flex lg:justify-end">
            <motion.div
              style={{ y: plateScrollY }}
              initial={{ y: 14 }}
              animate={{ y: 0 }}
              transition={{ ...TRANSITION_CINEMATIC, delay: 0.12 }}
              className="w-full lg:max-w-[360px]"
            >
              <div
                className="surface-light w-full rounded-[6px] border border-black/10 bg-[#F4F5F7] p-5 text-[#0E1013] shadow-[0_24px_60px_rgba(0,0,0,0.52)] sm:p-6"
                style={{
                  transform: 'translate3d(calc(var(--hx) * 0.55), calc(var(--hy) * 0.42), 0)',
                }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold text-[#5A6270]">Mẫu xe tiêu điểm 3D</p>
                    <p className="font-display mt-0.5 text-lg font-semibold tracking-[-0.02em] text-[#0E1013]">
                      Porsche 911 Carrera
                    </p>
                  </div>
                  <span className="rounded-[4px] bg-[#0E1013] px-2 py-1 font-mono-tabular text-[10px] font-semibold text-white">
                    3D PBR
                  </span>
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-3 border-y border-black/10 py-3.5">
                  <div>
                    <dt className="text-[11px] text-[#5A6270]">Giá khởi điểm</dt>
                    <dd className="font-mono-tabular mt-0.5 text-sm font-semibold text-[#0E1013]">
                      {formatVnd(featuredPrice)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[#5A6270]">Công suất tối đa</dt>
                    <dd className="font-mono-tabular mt-0.5 text-sm font-semibold text-[#0E1013]">
                      {featuredPower} HP · PDK
                    </dd>
                  </div>
                </dl>

                <div className="mt-4 flex items-center justify-between gap-2">
                  <a
                    href="#porsche-3d-showcase"
                    className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-[4px] bg-[#0E1013] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#D71920] sm:min-h-10"
                  >
                    <span>Xoay xe 3D ngay</span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                  <Link
                    href={`/cars/${featuredModelSlug}`}
                    className="inline-flex min-h-11 items-center justify-center rounded-[4px] border border-black/16 bg-white px-3.5 text-xs font-semibold text-[#0E1013] transition-colors hover:border-[#0E1013] sm:min-h-10"
                  >
                    Thông số
                  </Link>
                </div>
              </div>
            </motion.div>
          </div>
        </div>

        {/* Bottom Architectural Scroll Cue leading directly into Porsche 911 Studio Showcase */}
        <div className="mt-8 flex items-center justify-between border-t border-white/[0.08] pt-4 lg:mt-6">
          <a
            href="#studio-showcase"
            className="group inline-flex min-h-10 items-center gap-3 text-xs font-medium text-[#BFC3C9] transition-colors hover:text-white"
          >
            <span
              aria-hidden="true"
              className="relative flex h-6 w-3.5 items-start justify-center overflow-hidden rounded-full border border-white/25"
            >
              <span className="hero-scroll-indicator-bar mt-1 h-2 w-0.5 rounded-full bg-[#D71920]" />
            </span>
            <span className="tracking-[0.04em]">Cuộn khám phá · Porsche 911 Studio Showcase</span>
            <ArrowDown
              className="h-3.5 w-3.5 text-[#D71920] transition-transform group-hover:translate-y-0.5"
              aria-hidden="true"
            />
          </a>
          <span className="hidden font-mono-tabular text-[11px] tracking-[0.14em] text-[#727780] uppercase md:inline">
            01 / Showroom Atelier
          </span>
        </div>
      </div>
    </section>
  );
}
