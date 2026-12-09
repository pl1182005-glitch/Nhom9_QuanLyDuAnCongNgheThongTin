import { readFileSync } from 'node:fs';
import { Box3, Mesh, MeshPhysicalMaterial, Vector3, type Object3D } from 'three';
import { USDLoader } from 'three/examples/jsm/loaders/USDLoader.js';
import { describe, expect, it, vi } from 'vitest';
import {
  cloneAndPrepareMaterials,
  stepAccentColorInterpolation,
  stepPaintInterpolation,
} from '../../../engine/paintEngine';
import { computeNormalizedCarTransform } from '../porsche/modelUtils';
import { createVehicleDoorRig } from '../vehicleDoorRig';
import { createBmwM2DoorRig } from './bmwM2DoorRig';

const M2_USDZ_BYTES = Uint8Array.from(
  readFileSync(new URL('../../../../../../storage/models/bmw-m2.usdz', import.meta.url)),
);

const M2_MATERIAL_RULES = [
  {
    semanticRole: 'BodyPaint',
    targetMaterialPattern: 'Paint_Material1_0$',
    useRegex: true,
    defaultHexColor: '#74B5E6',
  },
  {
    semanticRole: 'BrakeCaliper',
    targetMaterialPattern: 'CallipersCalliperA_Zone_Material1_0$',
    useRegex: true,
    defaultHexColor: '#C8102E',
  },
  {
    semanticRole: 'Taillight',
    targetMaterialPattern: 'Window_Geo_lodA_.*_red_glass_0$',
    useRegex: true,
    defaultHexColor: '#FF2400',
  },
];

function loadBmwM2Source() {
  const buffer = M2_USDZ_BYTES.slice().buffer;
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

describe('BMW M2 Coupé (G87) 2-door hinged rig & forward transform', () => {
  it('returns null for non-M2 assets so all other rigs remain isolated', () => {
    const source = loadBmwM2Source();
    for (const otherUrl of [
      '/storage/models/bmw-m4-competition.usdz',
      '/storage/models/audi-r8.usdz',
      '/storage/models/audi-rs7.usdz',
      '/storage/models/porsche-911-turbo-s.usdz',
      '/storage/models/poc-coupe.glb',
    ]) {
      expect(createBmwM2DoorRig(source.clone(true), otherUrl)).toBeNull();
    }
  });

  it('keeps BMW M2 +Z forward orientation without extra Y rotation', () => {
    const source = loadBmwM2Source();
    const transform = computeNormalizedCarTransform(
      source,
      4.5,
      '/storage/models/bmw-m2.usdz',
    );
    expect(transform.rotationY).toBe(0);
    expect(transform.scale).toBeGreaterThan(80);
    expect(transform.scale).toBeLessThan(120);
  });

  it('opens both frameless coupe doors symmetrically outward with painted skins, M Performance door accents, glass, carbon mirrors, beltline, speaker grilles & door cards, keeps pillars/quarter glass/sills/wheels fixed, and closes cleanly', () => {
    const scene = loadBmwM2Source();
    const rig = createVehicleDoorRig(scene, '/storage/models/bmw-m2.usdz');
    expect(rig).not.toBeNull();
    if (!rig) return;

    const pivotL = scene.getObjectByName('BmwM2DoorPivot_L');
    const pivotR = scene.getObjectByName('BmwM2DoorPivot_R');
    expect(pivotL).toBeTruthy();
    expect(pivotR).toBeTruthy();

    for (const pivot of [pivotL!, pivotR!]) {
      const names: string[] = [];
      pivot.traverse((o) => {
        if (o instanceof Mesh) names.push(o.name);
      });
      expect(names.some((n) => /Paint_Material1_0__Door_/.test(n))).toBe(true);
      expect(names.some((n) => /Window_Material1_0__Door_/.test(n))).toBe(true);
      expect(names.some((n) => /Coloured_Material1_0__Door_/.test(n))).toBe(true);
      expect(names.some((n) => /Carbon1_Material1_0__Door_/.test(n))).toBe(true);
      expect(names.some((n) => /InteriorC_Material1_0__Door_/.test(n))).toBe(true);
      expect(names.some((n) => /LightA_Material1_0__Door_/.test(n))).toBe(true);
      expect(names.some((n) => /Grille2A_Material1_0__Door_/.test(n))).toBe(true);
      expect(names.some((n) => /Grille4A_Material1_0__Door_/.test(n))).toBe(true);
      expect(names.some((n) => /Grille7A_Material1_0__Door_/.test(n))).toBe(true);
    }

    scene.updateMatrixWorld(true);
    const closedBox = new Box3().setFromObject(scene);
    const bodyPaint = findFirstMesh(
      scene,
      (m) => !m.name.includes('__Door') && !m.name.includes('__MPerformanceDecal') && /Paint_Material1_0$/.test(m.name),
    )!;
    expect(bodyPaint).toBeDefined();
    const bodyCenterClosed = new Box3().setFromObject(bodyPaint).getCenter(new Vector3());

    // Open both doors to 45° outward (reducedMotion = true snaps immediately)
    rig.step(true, 0.016, true);
    scene.updateMatrixWorld(true);

    expect(pivotL!.rotation.y).toBeCloseTo(-Math.PI / 4, 5);
    expect(pivotR!.rotation.y).toBeCloseTo(Math.PI / 4, 5);

    const openBox = new Box3().setFromObject(scene);
    expect(openBox.max.x).toBeGreaterThan(closedBox.max.x + 0.002);
    expect(openBox.min.x).toBeLessThan(closedBox.min.x - 0.002);
    expect(
      new Box3().setFromObject(bodyPaint).getCenter(new Vector3()).distanceTo(bodyCenterClosed),
    ).toBeLessThan(1e-6);

    // Close cleanly back to 0° flush
    rig.step(false, 0.016, true);
    scene.updateMatrixWorld(true);

    expect(pivotL!.rotation.y).toBeCloseTo(0, 6);
    expect(pivotR!.rotation.y).toBeCloseTo(0, 6);
    const reclosedBox = new Box3().setFromObject(scene);
    expect(reclosedBox.max.x).toBeCloseTo(closedBox.max.x, 6);
    expect(reclosedBox.min.x).toBeCloseTo(closedBox.min.x, 6);

    rig.dispose?.();
  });

  it('strips red-patch map on BodyPaint while preserving M Performance decals, binds 532 caliper meshes with cleared grey maps, leaves wheels & interior unmapped, and preserves cached source', () => {
    const raw = loadBmwM2Source();
    const rawPaint = findFirstMesh(raw, (m) => /Paint_Material1_0$/.test(m.name))!;
    const rawPaintMat = rawPaint.material as MeshPhysicalMaterial;
    const rawPaintHex = rawPaintMat.color.getHexString();
    const rawPaintMap = rawPaintMat.map;

    const cloned = raw.clone(true);
    const prepared = cloneAndPrepareMaterials(cloned, M2_MATERIAL_RULES);
    const rig = createVehicleDoorRig(cloned, '/storage/models/bmw-m2.usdz');
    expect(rig).not.toBeNull();

    expect(prepared.roleMaterials.BODY_PAINT).toHaveLength(1);
    expect(prepared.roleMaterials.BRAKE_CALIPER).toHaveLength(532);
    expect(prepared.roleMaterials.WHEEL_RIM).toHaveLength(0);
    expect(prepared.roleMaterials.SEAT_LEATHER).toHaveLength(0);
    expect(prepared.roleMaterials.TAILLIGHT).toHaveLength(1);

    // BodyPaint map cleared so Zandvoort Blue & Java Green render without red-square darkening
    expect(prepared.roleMaterials.BODY_PAINT[0].map).toBeNull();

    // M Performance decal mesh keeps its own material separate from BodyPaint
    const decalMesh = findFirstMesh(cloned, (m) => m.name.endsWith('__MPerformanceDecal'));
    expect(decalMesh).toBeDefined();
    expect(decalMesh?.material).not.toBe(prepared.roleMaterials.BODY_PAINT[0]);

    stepPaintInterpolation(
      prepared.roleMaterials.BODY_PAINT[0],
      { hexColor: '#4E8C22', finish: 'Metallic' },
      0.016,
      true,
    );
    expect(prepared.roleMaterials.BODY_PAINT[0].color.getHexString()).toBe('4e8c22');

    // All 532 caliper meshes cleared dark grey scalar maps and recolor cleanly
    for (const mat of prepared.roleMaterials.BRAKE_CALIPER) {
      expect(mat.map).toBeNull();
      stepAccentColorInterpolation(mat, '#0055CC', 0.016, true);
      expect(mat.color.getHexString()).toBe('0055cc');
    }

    // Both partitioned doors share the cloned BODY_PAINT material and repaint in sync
    for (const key of ['L', 'R'] as const) {
      const doorPaintMat = findFirstMesh(
        cloned,
        (m) => m.name.endsWith(`__Door_${key}`) && /Paint_Material1_0__Door_/.test(m.name),
      )?.material as MeshPhysicalMaterial;
      expect(doorPaintMat.color.getHexString()).toBe('4e8c22');
    }

    // Verify cached source material was never mutated
    expect(rawPaintMat.color.getHexString()).toBe(rawPaintHex);
    expect(rawPaintMat.map).toBe(rawPaintMap);

    for (const m of prepared.clonedMaterials) m.dispose();
    rig?.dispose?.();
  });
});
