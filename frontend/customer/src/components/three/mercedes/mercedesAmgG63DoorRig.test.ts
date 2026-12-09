import { readFileSync } from 'node:fs';
import { Box3, DoubleSide, FrontSide, Mesh, MeshPhysicalMaterial, Vector3, type Material, type Object3D } from 'three';
import { USDLoader } from 'three/examples/jsm/loaders/USDLoader.js';
import { describe, expect, it, vi } from 'vitest';
import {
  cloneAndPrepareMaterials,
  stepAccentColorInterpolation,
  stepPaintInterpolation,
  stepWheelRimInterpolation,
} from '../../../engine/paintEngine';
import { computeNormalizedCarTransform } from '../porsche/modelUtils';
import { createVehicleDoorRig } from '../vehicleDoorRig';
import { createMercedesAmgG63DoorRig } from './mercedesAmgG63DoorRig';

const G63_USDZ_BYTES = Uint8Array.from(
  readFileSync(new URL('../../../../../../storage/models/mercedes-amg-g63.usdz', import.meta.url)),
);

const G63_MATERIAL_RULES = [
  {
    semanticRole: 'BodyPaint',
    targetMaterialPattern: 'M_MAT_CarPaint_010_0$',
    useRegex: true,
    defaultHexColor: '#0095E4',
  },
  {
    semanticRole: 'BrakeCaliper',
    targetMaterialPattern: 'M_MAT_Tire_Brake1_0$',
    useRegex: true,
    defaultHexColor: '#D71920',
  },
  {
    semanticRole: 'WheelRim',
    targetMaterialPattern: 'M_MAT_Tire_Hub1_0$',
    useRegex: true,
    defaultHexColor: '#C2C6CD',
  },
];

function loadMercedesAmgG63Source() {
  const buffer = G63_USDZ_BYTES.slice().buffer;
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

function findFirstMesh(root: Object3D, predicate: (mesh: Mesh) => boolean): Mesh | undefined {
  let found: Mesh | undefined;
  root.traverse((obj) => {
    if (!found && obj instanceof Mesh && predicate(obj)) {
      found = obj;
    }
  });
  return found;
}

describe('Mercedes-AMG G 63 (W465) 2-front-door hinged rig & forward transform', () => {
  it('returns null for non-G63 assets so all other rigs remain isolated', () => {
    const source = loadMercedesAmgG63Source();
    for (const otherUrl of [
      '/storage/models/mercedes-maybach-s680.usdz',
      '/storage/models/bmw-m5-g90.usdz',
      '/storage/models/audi-rs7.usdz',
      '/storage/models/toyota-land-cruiser-300.usdz',
      '/storage/models/poc-coupe.glb',
    ]) {
      expect(createMercedesAmgG63DoorRig(source.clone(true), otherUrl)).toBeNull();
    }
  });

  it('keeps Mercedes-AMG G 63 +Z forward orientation without extra Y rotation', () => {
    const source = loadMercedesAmgG63Source();
    const transform = computeNormalizedCarTransform(
      source,
      4.5,
      '/storage/models/mercedes-amg-g63.usdz',
    );
    expect(transform.rotationY).toBe(0);
    expect(transform.scale).toBeGreaterThan(80);
    expect(transform.scale).toBeLessThan(110);
  });

  it('opens FL and FR front doors with mirrors, M_SM_Base details & front-door carbon accents while keeping RearKit body fixed', () => {
    const scene = loadMercedesAmgG63Source();
    const rig = createVehicleDoorRig(scene, '/storage/models/mercedes-amg-g63.usdz?v=2');
    expect(rig).not.toBeNull();
    if (!rig) return;

    const pivotFL = scene.getObjectByName('MercedesAmgG63DoorPivot_FL');
    const pivotFR = scene.getObjectByName('MercedesAmgG63DoorPivot_FR');
    expect(pivotFL).toBeTruthy();
    expect(pivotFR).toBeTruthy();

    const flNames: string[] = [];
    pivotFL!.traverse((o) => {
      if (o instanceof Mesh) flNames.push(o.name);
    });
    expect(flNames.some((n) => /^M_ANC_Door_L_/.test(n))).toBe(true);
    expect(flNames.some((n) => /^M_SM_Base_0000_/.test(n))).toBe(true);
    expect(flNames.some((n) => n === 'carbon_M_MAT_Carbon1_0__Door_FL')).toBe(true);

    const frNames: string[] = [];
    pivotFR!.traverse((o) => {
      if (o instanceof Mesh) frNames.push(o.name);
    });
    expect(frNames.some((n) => /^M_ANC_Door_R_/.test(n))).toBe(true);
    expect(frNames.some((n) => n === 'carbon_M_MAT_Carbon1_0__Door_FR')).toBe(true);

    scene.updateMatrixWorld(true);
    const closedBox = new Box3().setFromObject(scene);
    const rearKitBody = findFirstMesh(
      scene,
      (m) => m.name === 'M_SM_RearKit_0000_001_SM_RearKit_0000_MAT_CarPaint_004_M_MAT_CarPaint_010_0',
    )!;
    const stationaryCarbon = findFirstMesh(scene, (m) => m.name === 'carbon_M_MAT_Carbon1_0')!;
    expect(rearKitBody).toBeDefined();
    expect(stationaryCarbon).toBeDefined();
    const rearKitClosedCenter = new Box3().setFromObject(rearKitBody).getCenter(new Vector3());

    // Open both front doors to 52° outward (reducedMotion = true snaps immediately)
    rig.step(true, 0.016, true);
    scene.updateMatrixWorld(true);

    const expectedAngle = (52 * Math.PI) / 180;
    expect(pivotFL!.rotation.y).toBeCloseTo(-expectedAngle, 5);
    expect(pivotFR!.rotation.y).toBeCloseTo(expectedAngle, 5);

    const openBox = new Box3().setFromObject(scene);
    expect(openBox.max.x).toBeGreaterThan(closedBox.max.x + 0.002);
    expect(openBox.min.x).toBeLessThan(closedBox.min.x - 0.002);
    expect(
      new Box3().setFromObject(rearKitBody).getCenter(new Vector3()).distanceTo(rearKitClosedCenter),
    ).toBeLessThan(1e-6);

    // Close cleanly back to 0° flush
    rig.step(false, 0.016, true);
    scene.updateMatrixWorld(true);

    expect(pivotFL!.rotation.y).toBeCloseTo(0, 6);
    expect(pivotFR!.rotation.y).toBeCloseTo(0, 6);
    const reclosedBox = new Box3().setFromObject(scene);
    expect(reclosedBox.max.x).toBeCloseTo(closedBox.max.x, 5);
    expect(reclosedBox.min.x).toBeCloseTo(closedBox.min.x, 5);

    rig.dispose?.();
  });

  it('syncs BodyPaint across body & front doors, clears caliper & wheel-hub dark albedo maps, and preserves cached source', () => {
    const raw = loadMercedesAmgG63Source();
    const rawPaint = findFirstMesh(raw, (m) => /M_MAT_CarPaint_010_0$/.test(m.name))!;
    const rawPaintMat = rawPaint.material as MeshPhysicalMaterial;
    const rawPaintHex = rawPaintMat.color.getHexString();

    const cloned = raw.clone(true);
    const prepared = cloneAndPrepareMaterials(cloned, G63_MATERIAL_RULES);
    const rig = createVehicleDoorRig(cloned, '/storage/models/mercedes-amg-g63.usdz');
    expect(rig).not.toBeNull();

    expect(prepared.roleMaterials.BODY_PAINT.length).toBeGreaterThanOrEqual(40);
    expect(prepared.roleMaterials.BRAKE_CALIPER).toHaveLength(4);
    expect(prepared.roleMaterials.WHEEL_RIM).toHaveLength(4);
    expect(prepared.roleMaterials.SEAT_LEATHER).toHaveLength(0);

    // Repaint body & front doors to Olive Magno across all BodyPaint materials
    for (const mat of prepared.roleMaterials.BODY_PAINT) {
      stepPaintInterpolation(mat, { hexColor: '#4F5448', finish: 'Matte' }, 0.016, true);
      expect(mat.color.getHexString()).toBe('4f5448');
    }

    const rearKitPaintMat = findFirstMesh(
      cloned,
      (m) => m.name === 'M_SM_RearKit_0000_001_SM_RearKit_0000_MAT_CarPaint_004_M_MAT_CarPaint_010_0',
    )?.material as MeshPhysicalMaterial;
    const flDoorPaintMat = findFirstMesh(
      cloned,
      (m) => /^M_ANC_Door_L_/.test(m.name) && /M_MAT_CarPaint_010_0$/.test(m.name),
    )?.material as MeshPhysicalMaterial;
    expect(rearKitPaintMat.color.getHexString()).toBe('4f5448');
    expect(flDoorPaintMat.color.getHexString()).toBe('4f5448');

    // All 4 calipers and all 4 alloy wheel hubs cleared dark albedo maps cleanly
    for (const mat of prepared.roleMaterials.BRAKE_CALIPER) {
      expect(mat.map).toBeNull();
      stepAccentColorInterpolation(mat, '#E5B80B', 0.016, true);
      expect(mat.color.getHexString()).toBe('e5b80b');
    }
    for (const mat of prepared.roleMaterials.WHEEL_RIM) {
      expect(mat.map).toBeNull();
      stepWheelRimInterpolation(mat, '#9E8555', 0.016, true);
      expect(mat.color.getHexString()).toBe('9e8555');
    }

    // Verify front-door glass meshes use cloned DoubleSide materials while cached source remains FrontSide
    const rawDoorGlass = findFirstMesh(
      raw,
      (m) => /^M_ANC_Door_[LR]_/.test(m.name) && /M_MAT_Glass1_0$/.test(m.name),
    )!;
    const rawDoorGlassMat = (
      Array.isArray(rawDoorGlass.material) ? rawDoorGlass.material[0] : rawDoorGlass.material
    ) as Material;
    expect(rawDoorGlassMat.side).toBe(FrontSide);

    let matchedClonedGlass = 0;
    cloned.traverse((obj) => {
      if (
        obj instanceof Mesh &&
        /^M_(?:ANC_Door_[LR]_|SM_Base_0000_001_SM_Base_0000_)/.test(obj.name) &&
        /M_MAT_Glass1_0$/.test(obj.name)
      ) {
        matchedClonedGlass++;
        const mat = (Array.isArray(obj.material) ? obj.material[0] : obj.material) as Material;
        expect(mat.side).toBe(DoubleSide);
      }
    });
    expect(matchedClonedGlass).toBe(8);

    // Verify cached source material was never mutated
    expect(rawPaintMat.color.getHexString()).toBe(rawPaintHex);

    for (const m of prepared.clonedMaterials) m.dispose();
    rig?.dispose?.();
  });
});
