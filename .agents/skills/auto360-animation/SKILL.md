---
name: auto360-animation
description: Use when implementing cinematic scroll choreography, GSAP ScrollTrigger sequences, Motion page transitions, micro-interactions, or reduced-motion accessibility in AUTO360 Customer Portal
---

# AUTO360 Cinematic Animation

## Overview
AUTO360 motion language reflects German/Italian luxury automotive engineering: weighted, deliberate deceleration, crisp transitions, and restrained parallax that showcases vehicles without hurting usability.

**Core principle:** Motion must serve spatial orientation and storytelling, run on GPU-composited properties (`transform`, `opacity`), and cleanly degrade under `prefers-reduced-motion`.

## Library Division of Responsibility
| Tool | Use For | Avoid Using For |
|---|---|---|
| **GSAP + ScrollTrigger** | Scroll-scrubbed hero reveals, pinned storytelling sections, coordinated multi-element timelines, camera-scroll linkage | Simple React mount/unmount modal fades |
| **Motion (Framer Motion)** | Route transitions, Mega Drawer slide-in, Option conflict modal, Configurator tab panel crossfade, tabular price transitions | Heavy scroll-scrubbed timelines |
| **Three.js `useFrame`** | 3D camera glides and PBR material interpolation | DOM element layout animations |

## Motion Tokens (Match `docs/DESIGN_SYSTEM.md`)
| Token | Duration | Easing | Usage |
|---|---|---|---|
| Fast | `180ms` | `cubic-bezier(0.25, 0.1, 0.25, 1)` | Button hover, swatch focus ring, border accent |
| Moderate | `320ms` | `cubic-bezier(0.16, 1, 0.3, 1)` | Navigation drawer, modals, filter accordions |
| Cinematic | `650ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | Section reveal, hero typography entrance, page transition |

## React + GSAP Strict Cleanup Pattern
Always scope GSAP animations inside `gsap.context()` (or `@gsap/react`'s `useGSAP`) and revert on unmount so React 19 StrictMode double-effects never leave orphaned ScrollTriggers:
```ts
useEffect(() => {
  const mm = gsap.matchMedia();
  mm.add('(prefers-reduced-motion: no-preference)', () => {
    const ctx = gsap.context(() => {
      gsap.from('.reveal-item', { y: 24, opacity: 0, duration: 0.65, ease: 'power3.out', stagger: 0.08 });
    }, containerRef);
    return () => ctx.revert();
  });
  return () => mm.revert();
}, []);
```

## Common Mistakes & Red Flags
- **Animating `width`, `height`, `top`, `left`, or heavy `box-shadow`:** Triggers layout thrashing; stick to `transform` and `opacity`.
- **Bouncy/springy cartoon easing:** Never use excessive bounce (`elastic`, `back.out(3)`) on a luxury automotive brand.
- **Ignoring `prefers-reduced-motion`:** Disable parallax, auto-rotate, and scrub pins when reduced motion is requested.
- **Scroll-jacking native scrollbars:** Never override native wheel physics with fragile smooth-scroll hacks that break accessibility or sticky 3D stages.
