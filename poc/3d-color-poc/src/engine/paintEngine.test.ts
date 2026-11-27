import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import {
  PAINT_FINISH_PRESETS,
  cloneAndPrepareMaterials,
  disposeResources,
  stepPaintInterpolation,
  type MaterialMappingRule,
} from './paintEngine';

describe('paintEngine – PBR material cloning, smooth interpolation & disposal', () => {
  it('clones mapped materials into MeshPhysicalMaterial without mutating cached originals', () => {
    const originalBodyMat = new THREE.MeshStandardMaterial({
      name: 'Mat_BodyPaint',
      color: new THREE.Color('#D71920'),
      metalness: 0.7,
      roughness: 0.25,
    });
    const originalTireMat = new THREE.MeshStandardMaterial({
      name: 'Mat_TireRubber',
      color: new THREE.Color('#101010'),
    });

    const scene = new THREE.Group();
    const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), originalBodyMat);
    const tireMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), originalTireMat);
    scene.add(bodyMesh, tireMesh);

    const rules: MaterialMappingRule[] = [
      { semanticRole: 'BODY_PAINT', targetMaterialPattern: 'Mat_BodyPaint', useRegex: false },
    ];

    const { roleMaterials, clonedMaterials } = cloneAndPrepareMaterials(scene, rules);

    expect(roleMaterials.BODY_PAINT).toHaveLength(1);
    expect(clonedMaterials).toHaveLength(1);
    expect(bodyMesh.material).toBeInstanceOf(THREE.MeshPhysicalMaterial);
    expect(bodyMesh.material).not.toBe(originalBodyMat);
    // Unmapped material remains untouched
    expect(tireMesh.material).toBe(originalTireMat);

    // Changing cloned material must NOT mutate original cached material
    stepPaintInterpolation(
      roleMaterials.BODY_PAINT[0],
      { hexColor: '#15428B', finish: 'Matte' },
      0,
      true,
    );
    expect(originalBodyMat.color.getHexString()).toBe('d71920');
    expect(roleMaterials.BODY_PAINT[0].color.getHexString()).toBe('15428b');
  });

  it('smoothly interpolates color and PBR clearcoat/roughness/metalness over multiple frames', () => {
    const mat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#D71920'),
      metalness: 0.78,
      roughness: 0.24,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });

    const target = { hexColor: '#2D3138', finish: 'Matte' as const };
    const startR = mat.color.r;

    // Step 1 frame (16.6ms): should move smoothly toward target, NOT snap immediately
    const convergedAfterOneFrame = stepPaintInterpolation(mat, target, 1 / 60, false);
    expect(convergedAfterOneFrame).toBe(false);
    expect(mat.color.r).toBeLessThan(startR);
    expect(mat.clearcoat).toBeLessThan(1.0);
    expect(mat.clearcoat).toBeGreaterThan(PAINT_FINISH_PRESETS.Matte.clearcoat);

    // After ~1.5 seconds (90 frames at 60 FPS), should converge tightly to target Matte PBR
    let converged = false;
    for (let i = 0; i < 90; i++) {
      converged = stepPaintInterpolation(mat, target, 1 / 60, false);
    }
    expect(converged).toBe(true);
    expect(mat.metalness).toBeCloseTo(PAINT_FINISH_PRESETS.Matte.metalness, 2);
    expect(mat.roughness).toBeCloseTo(PAINT_FINISH_PRESETS.Matte.roughness, 2);
    expect(mat.clearcoat).toBeCloseTo(PAINT_FINISH_PRESETS.Matte.clearcoat, 2);
  });

  it('snaps immediately when reducedMotion is enabled', () => {
    const mat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color('#000000') });
    const converged = stepPaintInterpolation(
      mat,
      { hexColor: '#ECEEF1', finish: 'Pearl' },
      1 / 60,
      true,
    );
    expect(converged).toBe(true);
    expect(mat.color.getHexString()).toBe('eceef1');
    expect(mat.sheen).toBeCloseTo(PAINT_FINISH_PRESETS.Pearl.sheen, 3);
  });

  it('disposes cloned materials and geometries cleanly to prevent GPU leaks', () => {
    const mat = new THREE.MeshPhysicalMaterial();
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const matDispose = vi.spyOn(mat, 'dispose');
    const geoDispose = vi.spyOn(geo, 'dispose');

    const root = new THREE.Group();
    root.add(new THREE.Mesh(geo, mat));

    disposeResources([mat], root);

    expect(matDispose).toHaveBeenCalledTimes(1);
    expect(geoDispose).toHaveBeenCalledTimes(1);
  });
});
