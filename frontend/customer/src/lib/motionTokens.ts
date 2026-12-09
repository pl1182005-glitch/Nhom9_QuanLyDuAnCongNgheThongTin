import type { Transition, Variants } from 'motion/react';

/**
 * Shared Motion tokens aligned with AUTO360 DESIGN_SYSTEM.md & Animate UI restraint:
 * - Weighted luxury automotive ease-out curves (zero cartoon bounce)
 * - Tactile press scales only on interactive controls; never combined with GSAP on the same element
 */
export const EASE_OUT_LUXURY = [0.16, 1, 0.3, 1] as const;
export const EASE_FAST = [0.25, 0.1, 0.25, 1] as const;
export const EASE_CINEMATIC = [0.22, 1, 0.36, 1] as const;

export const TRANSITION_FAST: Transition = {
  duration: 0.18,
  ease: EASE_FAST,
};

export const TRANSITION_MODERATE: Transition = {
  duration: 0.26,
  ease: EASE_OUT_LUXURY,
};

export const TRANSITION_CINEMATIC: Transition = {
  duration: 0.62,
  ease: EASE_CINEMATIC,
};

export const TRANSITION_SPRING_TACTILE: Transition = {
  type: 'spring',
  stiffness: 480,
  damping: 36,
  mass: 0.75,
};

/**
 * Critically-damped GPU spring + opacity/scale timing for catalog grid reflow
 * (`layout="position"` + `AnimatePresence mode="popLayout"` inside `LayoutGroup`).
 */
export const LAYOUT_GRID_TRANSITION: Transition = {
  layout: {
    type: 'spring',
    stiffness: 420,
    damping: 38,
    mass: 0.85,
  },
  opacity: {
    duration: 0.2,
    ease: EASE_FAST,
  },
  scale: {
    duration: 0.22,
    ease: EASE_OUT_LUXURY,
  },
};

export const TAP_BUTTON = { scale: 0.975 };
export const TAP_CARD = { scale: 0.988 };

export const POPOVER_MOTION = {
  initial: { opacity: 0, scale: 0.96, y: -6 },
  animate: { opacity: 1, scale: 1, y: 0, transition: TRANSITION_FAST },
  exit: { opacity: 0, scale: 0.97, y: -4, transition: { duration: 0.13, ease: EASE_FAST } },
};

export const MODAL_BACKDROP_MOTION = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: 0.18 } },
  exit: { opacity: 0, transition: { duration: 0.14 } },
};

export const MODAL_SURFACE_MOTION = {
  initial: { opacity: 0, y: 12, scale: 0.975 },
  animate: { opacity: 1, y: 0, scale: 1, transition: TRANSITION_MODERATE },
  exit: { opacity: 0, y: 8, scale: 0.985, transition: { duration: 0.15, ease: EASE_FAST } },
};

export const SHEET_RIGHT_MOTION = {
  initial: { x: '100%' },
  animate: { x: 0, transition: { duration: 0.28, ease: EASE_OUT_LUXURY } },
  exit: { x: '100%', transition: { duration: 0.2, ease: EASE_FAST } },
};

/**
 * Directional panel/step swap with subtle opacity + horizontal shift.
 * Use with `custom={direction}` (positive = forward, negative = backward),
 * `initial="enter"`, `animate="center"`, `exit="exit"`.
 */
export const STEP_SLIDE_VARIANTS: Variants = {
  enter: (direction: number = 1) => ({
    opacity: 0,
    x: direction >= 0 ? 16 : -16,
  }),
  center: {
    opacity: 1,
    x: 0,
    transition: { duration: 0.24, ease: EASE_OUT_LUXURY },
  },
  exit: (direction: number = 1) => ({
    opacity: 0,
    x: direction >= 0 ? -14 : 14,
    transition: { duration: 0.16, ease: EASE_FAST },
  }),
};

/**
 * Crisp fade + vertical shift for variant/price/spec value swaps.
 */
export const SPEC_SWAP_MOTION = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.2, ease: EASE_OUT_LUXURY } },
  exit: { opacity: 0, y: -5, transition: { duration: 0.13, ease: EASE_FAST } },
};

/**
 * Short tactile confirmation entrance for backend-confirmed status/action feedback.
 */
export const STATUS_FEEDBACK_MOTION = {
  initial: { opacity: 0, y: 6, scale: 0.97 },
  animate: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.24, ease: EASE_OUT_LUXURY } },
  exit: { opacity: 0, y: -4, scale: 0.985, transition: { duration: 0.15, ease: EASE_FAST } },
};

/**
 * Clean gallery media crossfade with subtle luxury studio settle.
 */
export const MEDIA_CROSSFADE_MOTION = {
  initial: { opacity: 0, scale: 1.018 },
  animate: { opacity: 1, scale: 1, transition: { duration: 0.32, ease: EASE_OUT_LUXURY } },
  exit: { opacity: 0, scale: 0.992, transition: { duration: 0.18, ease: EASE_FAST } },
};

export const VIEWPORT_ONCE = { once: true, amount: 0.2 } as const;
