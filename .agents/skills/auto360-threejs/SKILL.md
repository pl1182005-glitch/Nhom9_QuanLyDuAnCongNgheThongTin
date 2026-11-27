---
name: auto360-threejs
description: Use when building, debugging, or optimizing Three.js, React Three Fiber, Drei, GLB loading, PBR car paint interpolation, camera presets, or 3D asset mapping in AUTO360
---

# AUTO360 Three.js & 3D Showroom

## Overview
AUTO360 renders real binary glTF 2.0 (`.glb`) vehicle models in WebGL via **Three.js + React Three Fiber + Drei**, driven by SQL Server asset metadata (`MaterialMappings`, `MeshMappings`, `CameraPresets`).

**Core principle:** Never reload a GLB to change paint or trim, never mutate shared `useGLTF` cached materials, and never assume two GLB files share identical mesh/material names.

## Required Runtime Pipeline
1. **Metadata-Driven Resolution:** Read `materialMappings` (`BODY_PAINT`, `BRAKE_CALIPER`, `WHEEL_RIM`, `SEAT_LEATHER`, `HEADLIGHT`, `TAILLIGHT`) and `meshMappings` (`ToggleVisibility` / `SwapGroup`) from `/api/v1/assets3d/variant/{id}` instead of hardcoding node names.
2. **Clone Before Mutate:** Clone `gltf.scene` and clone/upgrade matched materials to `THREE.MeshPhysicalMaterial` inside `useMemo` once per asset load.
3. **Frame-by-Frame Smooth Paint Interpolation:** Inside `useFrame((_, delta))`, damp `material.color` (`Color.lerp`) and PBR scalars (`metalness`, `roughness`, `clearcoat`, `clearcoatRoughness`, `sheen`) with `dt = Math.min(delta, 0.1)` and `alpha = 1 - Math.exp(-lambda * dt)`. Snap immediately when `prefers-reduced-motion` is true.
4. **Explicit GPU Cleanup:** On unmount or vehicle switch, dispose cloned materials, textures, and geometries (`disposeResources`) to protect 4GB VRAM GPUs (RTX 3050).
5. **Graceful 2D Fallback:** Detect WebGL support before mounting `<Canvas>` and handle `webglcontextlost`; render `fallbackImageUrl` if unavailable.

## Automotive PBR Finish Reference
| PaintFinish | `metalness` | `roughness` | `clearcoat` | `clearcoatRoughness` | `sheen` |
|---|---:|---:|---:|---:|---:|
| `Glossy` | `0.15` | `0.22` | `1.00` | `0.06` | `0.00` |
| `Metallic` | `0.78` | `0.24` | `1.00` | `0.08` | `0.00` |
| `Matte` | `0.45` | `0.62` | `0.12` | `0.45` | `0.15` |
| `Pearl` | `0.62` | `0.18` | `1.00` | `0.04` | `0.45` |

## Lighting & Quality Tiers
- Use self-contained `<Environment>` + `<Lightformer>` studio softboxes (or local `/storage/hdri/*.hdr` files) — avoid fragile external CDN HDRIs.
- Support `Low` (`dpr={[1,1]}`, no live ContactShadows), `Medium` (`dpr={[1,1.5]}`, baked `frames={1}` ContactShadows), and `High` (`dpr={[1,2]}`, `ACESFilmicToneMapping`).

## Common Mistakes & Red Flags
- **Re-creating `<Canvas>` or changing `key` on color change:** Causes flicker and reloads geometry.
- **Calling `setState` inside `useFrame`:** Triggers 60Hz React re-renders; store animation targets in `useRef`.
- **Presenting 2D images as 3D:** Every placeholder GLB must be a real glTF 2.0 binary explicitly flagged `isPlaceholder: true`.
- **Skipping Draco/Meshopt or oversized textures (>2K):** Bloats VRAM and load times.
