import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  cloneAndPrepareMaterials,
  normalizeSemanticRole,
  stepPaintInterpolation,
} from './paintEngine';

describe('AUTO360 Customer 3D Paint Engine', () => {
  it('normalizes PascalCase SQL Server SemanticRole values into runtime roles', () => {
    expect(normalizeSemanticRole('BodyPaint')).toBe('BODY_PAINT');
    expect(normalizeSemanticRole('BODY_PAINT')).toBe('BODY_PAINT');
    expect(normalizeSemanticRole('BrakeCaliper')).toBe('BRAKE_CALIPER');
    expect(normalizeSemanticRole('WheelRim')).toBe('WHEEL_RIM');
    expect(normalizeSemanticRole('SeatLeather')).toBe('SEAT_LEATHER');
    expect(normalizeSemanticRole('UnknownRole')).toBeNull();
  });

  it('clones materials without mutating shared source material and interpolates smoothly', () => {
    const sharedMat = new THREE.MeshStandardMaterial({ name: 'Mat_BodyPaint', color: '#D71920' });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), sharedMat);
    const group = new THREE.Group();
    group.add(mesh);

    const { roleMaterials } = cloneAndPrepareMaterials(group, [
      { semanticRole: 'BodyPaint', targetMaterialPattern: 'Mat_BodyPaint', useRegex: false },
    ]);

    expect(roleMaterials.BODY_PAINT).toHaveLength(1);
    const cloned = roleMaterials.BODY_PAINT[0];
    expect(cloned).not.toBe(sharedMat);

    // Step smooth Matte interpolation
    stepPaintInterpolation(cloned, { hexColor: '#2D3138', finish: 'Matte' }, 0.016, false);
    // Source shared material stays completely untouched!
    expect(sharedMat.color.getHexString()).toBe('d71920');
    // Cloned material moved partially toward target without instant jump
    expect(cloned.color.getHexString()).not.toBe('d71920');
    expect(cloned.color.getHexString()).not.toBe('2d3138');

    // Reduced motion snaps immediately
    const converged = stepPaintInterpolation(cloned, { hexColor: '#ECEEF1', finish: 'Pearl' }, 0.016, true);
    expect(converged).toBe(true);
    expect(cloned.clearcoat).toBe(1.0);
    expect(cloned.sheen).toBe(0.45);
  });
});
