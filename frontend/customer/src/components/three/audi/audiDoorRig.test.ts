import { readFileSync } from 'node:fs';
import { Box3, DoubleSide, FrontSide, Mesh, Vector3, type Material, type Object3D } from 'three';
import { USDLoader } from 'three/examples/jsm/loaders/USDLoader.js';
import { describe, expect, it, vi } from 'vitest';
import { createAudiRsEtronGtDoorRig } from './audiDoorRig';
import { computeNormalizedCarTransform } from '../porsche/modelUtils';

function loadAudiSource() {
  const file = readFileSync(
    new URL('../../../../../../storage/models/audi-rs-etron-gt.usdz', import.meta.url),
  );
  const buffer = Uint8Array.from(file).buffer;
  vi.stubGlobal('document', {
    createElementNS: () => ({ addEventListener() {}, removeEventListener() {} }),
  });
  vi.stubGlobal('URL', {
    ...globalThis.URL,
    createObjectURL: () => 'blob:test',
  });
  try {
    return new USDLoader().parse(buffer);
  } finally {
    vi.unstubAllGlobals();
  }
}

function getBoxCenter(root: Object3D, name: string) {
  root.updateMatrixWorld(true);
  const obj = root.getObjectByName(name);
  expect(obj, `missing ${name}`).toBeDefined();
  return new Box3().setFromObject(obj!, true).getCenter(new Vector3());
}

describe('Audi RS e-tron GT 4-door hinged rig & forward transform', () => {
  it('returns null for Porsche, BMW, Maybach, and GLB assets so other models remain isolated', () => {
    const source = loadAudiSource();
    expect(createAudiRsEtronGtDoorRig(source.clone(true), '/storage/models/porsche-911-turbo-s.usdz')).toBeNull();
    expect(createAudiRsEtronGtDoorRig(source.clone(true), '/storage/models/bmw-m4-competition.usdz')).toBeNull();
    expect(createAudiRsEtronGtDoorRig(source.clone(true), '/storage/models/mercedes-maybach-s680.usdz')).toBeNull();
    expect(createAudiRsEtronGtDoorRig(source.clone(true), '/storage/models/poc-coupe.glb')).toBeNull();
  });

  it('aligns Audi nose (+Z forward via Math.PI) without affecting Maybach rotation', () => {
    const source = loadAudiSource();
    const audiTransform = computeNormalizedCarTransform(
      source.clone(true),
      4.5,
      '/storage/models/audi-rs-etron-gt.usdz',
    );
    const maybachTransform = computeNormalizedCarTransform(
      source.clone(true),
      4.5,
      '/storage/models/mercedes-maybach-s680.usdz',
    );

    expect(audiTransform.rotationY).toBeCloseTo(Math.PI, 6);
    expect(maybachTransform.rotationY).toBe(0);
  });

  it('starts closed, opens all 4 doors symmetrically with frameless glass, mirrors & door cards, keeps quarter glass fixed, and closes cleanly', () => {
    const source = loadAudiSource();
    const scene = source.clone(true);
    const rig = createAudiRsEtronGtDoorRig(scene, '/storage/models/audi-rs-etron-gt.usdz');
    expect(rig).not.toBeNull();

    for (const key of ['FL', 'FR', 'RL', 'RR'] as const) {
      expect(scene.getObjectByName(`audi_door_pivot_${key}`)).toBeDefined();
    }

    const parts = [
      'audi_door_FL_Object_22',
      'audi_door_FR_Object_22',
      'audi_door_RL_Object_21',
      'audi_door_RR_Object_20',
      'audi_door_FL_Object_27',
      'audi_door_FR_Object_27',
      'audi_door_RL_Object_27',
      'audi_door_RR_Object_27',
      'audi_door_FL_Object_23',
      'audi_door_FR_Object_23',
      'audi_door_FL_Object_34',
      'audi_door_RR_Object_34',
    ];

    const closedCenters = Object.fromEntries(parts.map((n) => [n, getBoxCenter(scene, n)]));

    // Mirrors start symmetrically opposite in X (left is -X, right is +X)
    expect(Math.abs(closedCenters.audi_door_FL_Object_23.x + closedCenters.audi_door_FR_Object_23.x)).toBeLessThan(0.01);

    // Verify stationary quarter glass (Z > 2.37) remains attached to body Object_27
    let stationaryGlassMesh: Mesh | undefined;
    scene.traverse((obj) => {
      if (obj instanceof Mesh && obj.name === 'Object_27') {
        stationaryGlassMesh = obj;
      }
    });
    expect(stationaryGlassMesh).toBeDefined();
    const glassPos = stationaryGlassMesh!.geometry.getAttribute('position');
    let leftQuarterVerts = 0;
    let rightQuarterVerts = 0;
    const tmp = new Vector3();
    stationaryGlassMesh!.updateMatrixWorld(true);
    for (let i = 0; i < glassPos.count; i++) {
      tmp.fromBufferAttribute(glassPos, i).applyMatrix4(stationaryGlassMesh!.matrixWorld);
      if (tmp.y > 2.0 && tmp.z > 2.38 && tmp.z < 3.0) {
        if (tmp.x < -1.35) leftQuarterVerts++;
        if (tmp.x > 1.35) rightQuarterVerts++;
      }
    }
    expect(leftQuarterVerts).toBeGreaterThan(20);
    expect(rightQuarterVerts).toBeGreaterThan(20);

    // Open all 4 doors 45° outward
    rig!.step(true, 0, true);
    const openCenters = Object.fromEntries(parts.map((n) => [n, getBoxCenter(scene, n)]));

    // Left doors (-X) swing farther negative; Right doors (+X) swing farther positive
    expect(openCenters.audi_door_FL_Object_22.x).toBeLessThan(closedCenters.audi_door_FL_Object_22.x - 0.8);
    expect(openCenters.audi_door_FR_Object_22.x).toBeGreaterThan(closedCenters.audi_door_FR_Object_22.x + 0.8);
    expect(openCenters.audi_door_RL_Object_21.x).toBeLessThan(closedCenters.audi_door_RL_Object_21.x - 0.8);
    expect(openCenters.audi_door_RR_Object_20.x).toBeGreaterThan(closedCenters.audi_door_RR_Object_20.x + 0.8);

    // Mirrors, frameless glass & door cards swing symmetrically with their doors
    expect(Math.abs(openCenters.audi_door_FL_Object_22.x + openCenters.audi_door_FR_Object_22.x)).toBeLessThan(0.01);
    expect(Math.abs(openCenters.audi_door_RL_Object_21.x + openCenters.audi_door_RR_Object_20.x)).toBeLessThan(0.01);
    expect(openCenters.audi_door_FL_Object_27.x).toBeLessThan(closedCenters.audi_door_FL_Object_27.x - 0.8);
    expect(openCenters.audi_door_FR_Object_27.x).toBeGreaterThan(closedCenters.audi_door_FR_Object_27.x + 0.8);
    expect(openCenters.audi_door_RL_Object_27.x).toBeLessThan(closedCenters.audi_door_RL_Object_27.x - 0.6);
    expect(openCenters.audi_door_RR_Object_27.x).toBeGreaterThan(closedCenters.audi_door_RR_Object_27.x + 0.6);
    expect(openCenters.audi_door_FL_Object_23.x).toBeLessThan(closedCenters.audi_door_FL_Object_23.x - 0.4);
    expect(openCenters.audi_door_FR_Object_23.x).toBeGreaterThan(closedCenters.audi_door_FR_Object_23.x + 0.4);
    expect(openCenters.audi_door_FL_Object_34.x).toBeLessThan(closedCenters.audi_door_FL_Object_34.x - 0.7);
    expect(openCenters.audi_door_RR_Object_34.x).toBeGreaterThan(closedCenters.audi_door_RR_Object_34.x + 0.7);

    // Close all 4 doors back to exact starting coordinates
    rig!.step(false, 0, true);
    for (const n of parts) {
      expect(getBoxCenter(scene, n).distanceTo(closedCenters[n])).toBeLessThan(1e-4);
    }

    // Door glass meshes use cloned DoubleSide materials while stationary Object_27 & cached source stay FrontSide
    for (const key of ['FL', 'FR', 'RL', 'RR'] as const) {
      const doorGlass = scene.getObjectByName(`audi_door_${key}_Object_27`) as Mesh;
      const mat = (Array.isArray(doorGlass.material) ? doorGlass.material[0] : doorGlass.material) as Material;
      expect(mat.side).toBe(DoubleSide);
    }
    const stationaryGlassMat = (
      Array.isArray(stationaryGlassMesh!.material)
        ? stationaryGlassMesh!.material[0]
        : stationaryGlassMesh!.material
    ) as Material;
    const sourceGlassMesh = source.getObjectByName('Object_27') as Mesh;
    const sourceGlassMat = (
      Array.isArray(sourceGlassMesh.material)
        ? sourceGlassMesh.material[0]
        : sourceGlassMesh.material
    ) as Material;
    expect(stationaryGlassMat.side).toBe(FrontSide);
    expect(sourceGlassMat.side).toBe(FrontSide);

    // Source scene remains unmodified and dispose cleans up cleanly
    expect(source.getObjectByName('audi_door_pivot_FL')).toBeUndefined();
    rig!.dispose?.();
  });
});
