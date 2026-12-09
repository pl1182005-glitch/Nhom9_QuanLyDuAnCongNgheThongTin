import { readFileSync } from 'node:fs';
import { Box3, DoubleSide, FrontSide, Mesh, MeshPhysicalMaterial, Raycaster, Vector3, type Material, type Object3D } from 'three';
import { USDLoader } from 'three/examples/jsm/loaders/USDLoader.js';
import { describe, expect, it, vi } from 'vitest';
import {
  cloneAndPrepareMaterials,
  stepPaintInterpolation,
  stepWheelRimInterpolation,
} from '../../../engine/paintEngine';
import { computeNormalizedCarTransform } from '../porsche/modelUtils';
import { createVehicleDoorRig } from '../vehicleDoorRig';
import { createMercedesAmgSl63DoorRig } from './mercedesAmgSl63DoorRig';

const SL63_USDZ_BYTES = Uint8Array.from(
  readFileSync(new URL('../../../../../../storage/models/mercedes-amg-sl63.usdz', import.meta.url)),
);

const SL63_MATERIAL_RULES = [
  {
    semanticRole: 'BodyPaint',
    targetMaterialPattern: 'G_2022_Mercedes_AMG_SL63_3_3',
    useRegex: true,
    defaultHexColor: '#7D7D7D',
  },
  {
    semanticRole: 'WheelRim',
    targetMaterialPattern: 'G_2022_Mercedes_AMG_SL63_27(?:_00[1-3])?_\\d+$',
    useRegex: true,
    defaultHexColor: '#23262C',
  },
  {
    semanticRole: 'Taillight',
    targetMaterialPattern: 'G_2022_Mercedes_AMG_SL63_9_6',
    useRegex: true,
    defaultHexColor: '#B81D24',
  },
];

function loadMercedesAmgSl63Source() {
  const buffer = SL63_USDZ_BYTES.slice().buffer;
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

describe('Mercedes-AMG SL 63 (R232) 2-frameless-door hinged rig & forward transform', () => {
  it('draws the stationary inner floor from above the open rear jamb', () => {
    const source = loadMercedesAmgSl63Source();
    const scene = source.clone(true);
    const rig = createMercedesAmgSl63DoorRig(scene, '/storage/models/mercedes-amg-sl63.usdz')!;
    const findFloor = (root: Object3D) => findFirstMesh(root, (mesh) => mesh.name === 'Object_377')!;
    const floor = findFloor(scene);
    rig.step(true, 0, true);
    scene.updateMatrixWorld(true);
    const eye = new Vector3(-8.722776, 10.370314, 1.811650);
    const aperture = new Vector3(-0.797405, 0.336386, -2.060401);
    const direction = aperture.clone().sub(eye);
    const distance = direction.length();
    const ray = new Raycaster(eye, direction.normalize(), distance - 0.001, distance + 0.001);
    expect(ray.intersectObject(floor)).toHaveLength(1);
    expect(floor.material).toMatchObject({ side: DoubleSide });
    expect(findFloor(source).material).toMatchObject({ side: FrontSide });
    rig.dispose?.();
  });

  it('returns null for non-SL63 assets so all other rigs remain isolated', () => {
    const source = loadMercedesAmgSl63Source();
    for (const otherUrl of [
      '/storage/models/mercedes-amg-g63.usdz',
      '/storage/models/mercedes-maybach-s680.usdz',
      '/storage/models/bmw-m5-g90.usdz',
      '/storage/models/audi-rs7.usdz',
      '/storage/models/poc-coupe.glb',
    ]) {
      expect(createMercedesAmgSl63DoorRig(source.clone(true), otherUrl)).toBeNull();
    }
  });

  it('keeps Mercedes-AMG SL 63 +Z forward orientation without extra Y rotation', () => {
    const source = loadMercedesAmgSl63Source();
    const transform = computeNormalizedCarTransform(
      source,
      4.6,
      '/storage/models/mercedes-amg-sl63.usdz',
    );
    expect(transform.rotationY).toBe(0);
    expect(transform.scale).toBeCloseTo(0.4382, 3);
  });

  it('opens L and R frameless roadster doors cleanly with mirrors, glass & trim while keeping body fixed', () => {
    const scene = loadMercedesAmgSl63Source();
    const rig = createVehicleDoorRig(scene, '/storage/models/mercedes-amg-sl63.usdz?v=1');
    expect(rig).not.toBeNull();
    if (!rig) return;

    const pivotL = scene.getObjectByName('MercedesAmgSl63DoorPivot_L');
    const pivotR = scene.getObjectByName('MercedesAmgSl63DoorPivot_R');
    expect(pivotL).toBeTruthy();
    expect(pivotR).toBeTruthy();

    const collectNames = (root: Object3D) => {
      const names: string[] = [];
      root.traverse((o) => {
        if (o instanceof Mesh) names.push(o.name);
      });
      return names;
    };

    const lNames = collectNames(pivotL!);
    const rNames = collectNames(pivotR!);
    for (const prefix of [
      'Object_3',
      'Object_447',
      'Object_1',
      'Object_5',
      'Object_6',
      'Object_376',
      'Object_9',
      'Object_408',
      'Object_410',
      'Object_13',
    ]) {
      expect(lNames).toContain(`${prefix}__Door_L`);
      expect(rNames).toContain(`${prefix}__Door_R`);
    }
    expect(lNames).toContain('Object_443');
    expect(rNames).toContain('Object_412');

    scene.updateMatrixWorld(true);
    const pivotLBox = new Box3().setFromObject(pivotL!);
    const pivotRBox = new Box3().setFromObject(pivotR!);
    expect(pivotLBox.min.x).toBeGreaterThan(1.0); // >0.44m norm: excludes centerline dashboard/console
    expect(pivotRBox.max.x).toBeLessThan(-1.0);

    const stationaryObj5 = findFirstMesh(scene, (m) => m.name === 'Object_5')!;
    expect(stationaryObj5).toBeDefined();
    const stationaryObj5Box = new Box3().setFromObject(stationaryObj5);
    expect(stationaryObj5Box.min.x).toBeLessThan(-1.0);
    expect(stationaryObj5Box.max.x).toBeGreaterThan(1.0);

    const closedBox = new Box3().setFromObject(scene);
    const stationaryBody = findFirstMesh(scene, (m) => m.name === 'Object_3')!;
    const windshield = findFirstMesh(scene, (m) => m.name === 'Object_445')!;
    expect(stationaryBody).toBeDefined();
    expect(windshield).toBeDefined();
    const windshieldClosedCenter = new Box3().setFromObject(windshield).getCenter(new Vector3());

    // Open both frameless doors to 48° outward
    rig.step(true, 0.016, true);
    scene.updateMatrixWorld(true);

    const expectedAngle = (48 * Math.PI) / 180;
    expect(pivotL!.rotation.y).toBeCloseTo(-expectedAngle, 5);
    expect(pivotR!.rotation.y).toBeCloseTo(expectedAngle, 5);

    const openBox = new Box3().setFromObject(scene);
    expect(openBox.max.x).toBeGreaterThan(closedBox.max.x + 0.3);
    expect(openBox.min.x).toBeLessThan(closedBox.min.x - 0.3);
    expect(
      new Box3().setFromObject(windshield).getCenter(new Vector3()).distanceTo(windshieldClosedCenter),
    ).toBeLessThan(1e-6);

    // Close doors flush back to 0°
    rig.step(false, 0.016, true);
    scene.updateMatrixWorld(true);

    expect(pivotL!.rotation.y).toBeCloseTo(0, 6);
    expect(pivotR!.rotation.y).toBeCloseTo(0, 6);
    const reclosedBox = new Box3().setFromObject(scene);
    expect(reclosedBox.max.x).toBeCloseTo(closedBox.max.x, 5);
    expect(reclosedBox.min.x).toBeCloseTo(closedBox.min.x, 5);

    // Door frameless glass Object_447__Door_{L,R} uses cloned DoubleSide while stationary Object_447 & source remain FrontSide
    for (const key of ['L', 'R'] as const) {
      const doorGlass = findFirstMesh(scene, (m) => m.name === `Object_447__Door_${key}`)!;
      const mat = (Array.isArray(doorGlass.material) ? doorGlass.material[0] : doorGlass.material) as Material;
      expect(mat.side).toBe(DoubleSide);
    }
    const stationaryGlass = findFirstMesh(scene, (m) => m.name === 'Object_447')!;
    const rawSourceGlass = findFirstMesh(loadMercedesAmgSl63Source(), (m) => m.name === 'Object_447')!;
    const stationaryMat = (
      Array.isArray(stationaryGlass.material) ? stationaryGlass.material[0] : stationaryGlass.material
    ) as Material;
    const rawGlassMat = (
      Array.isArray(rawSourceGlass.material) ? rawSourceGlass.material[0] : rawSourceGlass.material
    ) as Material;
    expect(stationaryMat.side).toBe(FrontSide);
    expect(rawGlassMat.side).toBe(FrontSide);

    rig.dispose?.();
  });

  it('syncs BodyPaint across body & door skins, WheelRim across 4 rims, Taillight, and preserves cached source', () => {
    const raw = loadMercedesAmgSl63Source();
    const rawPaint = findFirstMesh(raw, (m) => m.name === 'Object_3')!;
    const rawPaintMat = rawPaint.material as MeshPhysicalMaterial;
    const rawPaintHex = rawPaintMat.color.getHexString();

    const cloned = raw.clone(true);
    const prepared = cloneAndPrepareMaterials(cloned, SL63_MATERIAL_RULES);
    const rig = createVehicleDoorRig(cloned, '/storage/models/mercedes-amg-sl63.usdz');
    expect(rig).not.toBeNull();

    expect(prepared.roleMaterials.BODY_PAINT.length).toBeGreaterThanOrEqual(1);
    expect(prepared.roleMaterials.WHEEL_RIM).toHaveLength(4);
    expect(prepared.roleMaterials.TAILLIGHT.length).toBeGreaterThanOrEqual(1);
    expect(prepared.roleMaterials.BRAKE_CALIPER).toHaveLength(0);
    expect(prepared.roleMaterials.SEAT_LEATHER).toHaveLength(0);

    for (const mat of prepared.roleMaterials.BODY_PAINT) {
      stepPaintInterpolation(mat, { hexColor: '#0077C8', finish: 'Metallic' }, 0.016, true);
      expect(mat.color.getHexString()).toBe('0077c8');
    }

    const bodyPaintMat = findFirstMesh(cloned, (m) => m.name === 'Object_3')
      ?.material as MeshPhysicalMaterial;
    const leftDoorPaintMat = findFirstMesh(cloned, (m) => m.name === 'Object_3__Door_L')
      ?.material as MeshPhysicalMaterial;
    expect(bodyPaintMat.color.getHexString()).toBe('0077c8');
    expect(leftDoorPaintMat.color.getHexString()).toBe('0077c8');

    for (const mat of prepared.roleMaterials.WHEEL_RIM) {
      stepWheelRimInterpolation(mat, '#9E8555', 0.016, true);
      expect(mat.color.getHexString()).toBe('9e8555');
    }

    expect((rawPaint.material as MeshPhysicalMaterial).color.getHexString()).toBe(rawPaintHex);
    rig?.dispose?.();
    for (const mat of prepared.clonedMaterials) mat.dispose();
  });

  it('moves painted flush exterior door handles with L/R doors and enables DoubleSide on cloned Object_376 without mutating source', () => {
    const rawSource = loadMercedesAmgSl63Source();
    const rawWallMat = findFirstMesh(rawSource, (m) => m.name === 'Object_376')!
      .material as Material;
    expect(rawWallMat.side).toBe(FrontSide);

    const scene = rawSource.clone(true);
    const rig = createMercedesAmgSl63DoorRig(scene, '/storage/models/mercedes-amg-sl63.usdz')!;
    expect(rig).not.toBeNull();
    scene.updateMatrixWorld(true);

    const rawToNorm = 0.4382;
    const v = new Vector3();

    const countFlushHandleTris = (mesh: Mesh) => {
      const pos = mesh.geometry.getAttribute('position');
      const idx = mesh.geometry.index?.array;
      const tc = Math.floor((idx ? idx.length : pos.count) / 3);
      let hits = 0;
      for (let t = 0; t < tc; t++) {
        let nx = 0;
        let ny = 0;
        let nz = 0;
        for (let k = 0; k < 3; k++) {
          const vi = idx ? idx[t * 3 + k] : t * 3 + k;
          v.fromBufferAttribute(pos, vi).applyMatrix4(mesh.matrixWorld).multiplyScalar(rawToNorm);
          nx += Math.abs(v.x) / 3;
          ny += v.y / 3;
          nz += v.z / 3;
        }
        if (nx >= 0.87 && nx <= 0.93 && ny >= 0.76 && ny <= 0.84 && nz >= -0.6 && nz <= -0.35) {
          hits++;
        }
      }
      return hits;
    };

    const bodyPaint = findFirstMesh(scene, (m) => m.name === 'Object_3')!;
    const leftDoorPaint = findFirstMesh(scene, (m) => m.name === 'Object_3__Door_L')!;
    const rightDoorPaint = findFirstMesh(scene, (m) => m.name === 'Object_3__Door_R')!;
    expect(countFlushHandleTris(bodyPaint)).toBe(0);
    expect(countFlushHandleTris(leftDoorPaint)).toBeGreaterThanOrEqual(150);
    expect(countFlushHandleTris(rightDoorPaint)).toBeGreaterThanOrEqual(150);

    const wallBody = findFirstMesh(scene, (m) => m.name === 'Object_376')!;
    expect((wallBody.material as Material).side).toBe(DoubleSide);
    expect(rawWallMat.side).toBe(FrontSide);

    rig.dispose?.();
  });

  it('enables DoubleSide across SL 63 door trims, handle pockets, behind-seat quarter walls & fixed windshield while keeping stationary Object_447 and raw source FrontSide', () => {
    const rawSource = loadMercedesAmgSl63Source();
    const checkedNames = [
      'Object_1',
      'Object_4',
      'Object_5',
      'Object_6',
      'Object_9',
      'Object_10',
      'Object_11',
      'Object_13',
      'Object_376',
      'Object_377',
      'Object_408',
      'Object_409',
      'Object_410',
      'Object_412',
      'Object_443',
      'Object_444',
      'Object_445',
    ];
    const rawMats = checkedNames.map((name) => {
      const m = findFirstMesh(rawSource, (mesh) => mesh.name === name)!;
      const mat = Array.isArray(m.material) ? m.material[0] : m.material;
      expect(mat.side, `${name} raw FrontSide`).toBe(FrontSide);
      return mat;
    });

    const scene = rawSource.clone(true);
    const rig = createMercedesAmgSl63DoorRig(scene, '/storage/models/mercedes-amg-sl63.usdz')!;
    expect(rig).not.toBeNull();
    rig.step(true, 1, true);
    scene.updateMatrixWorld(true);

    const trimNameSet = new Set(checkedNames);
    const bodyMeshes: Mesh[] = [];
    let doorCount = 0;
    scene.traverse((obj) => {
      if (!(obj instanceof Mesh) || !obj.visible) return;
      if (obj.name.includes('__Door_') || obj.name === 'Object_443' || obj.name === 'Object_412') {
        doorCount++;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) expect(m.side, `${obj.name} DoubleSide`).toBe(DoubleSide);
      } else {
        bodyMeshes.push(obj);
        if (trimNameSet.has(obj.name)) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            expect(m.side, `${obj.name} BODY DoubleSide`).toBe(DoubleSide);
            if (obj.name === 'Object_445' && m.transparent) expect(m.depthWrite).toBe(false);
          }
        }
      }
    });
    expect(doorCount).toBe(22);

    const stationaryGlass = findFirstMesh(scene, (m) => m.name === 'Object_447')!;
    expect((stationaryGlass.material as Material).side).toBe(FrontSide);

    const ray = new Raycaster();
    for (const sgn of [-1, 1] as const) {
      for (const z of [-1.8, -1.2, -0.6]) {
        for (const y of [0.75, 1.15]) {
          const dir = new Vector3(-sgn * 0.88, -0.08, -0.46).normalize();
          const tgt = new Vector3(sgn * 1.75, y, z);
          ray.set(tgt.clone().addScaledVector(dir, -4.0), dir);
          expect(ray.intersectObjects(bodyMeshes, false).length).toBeGreaterThan(0);
        }
      }
    }

    for (const mat of rawMats) {
      expect(mat.side).toBe(FrontSide);
    }

    rig.dispose?.();
  });
});
