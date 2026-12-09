import { readFileSync } from 'node:fs';
import {
  Box3,
  MathUtils,
  Mesh,
  MeshPhysicalMaterial,
  Vector3,
  type Object3D,
} from 'three';
import { USDLoader } from 'three/examples/jsm/loaders/USDLoader.js';
import { describe, expect, it, vi } from 'vitest';
import { createPorscheTaycanDoorRig } from './porscheTaycanDoorRig';
import { computeNormalizedCarTransform } from './modelUtils';
import {
  cloneAndPrepareMaterials,
  stepAccentColorInterpolation,
  stepPaintInterpolation,
} from '../../../engine/paintEngine';

const TAYCAN_USDZ_BYTES = Uint8Array.from(
  readFileSync(new URL('../../../../../../storage/models/porsche-taycan.usdz', import.meta.url)),
);

const TAYCAN_MATERIAL_RULES = [
  {
    semanticRole: 'BodyPaint',
    targetMaterialPattern: 'Paint_Material1_0$',
    useRegex: true,
    defaultHexColor: '#36005B',
  },
  {
    semanticRole: 'BrakeCaliper',
    targetMaterialPattern: '(?:CallipersCalliperA_Zon_f59837d1_0|polySurface(?:5|101|197|269)_porsche_phong1_0)$',
    useRegex: true,
    defaultHexColor: '#E8B500',
  },
  {
    semanticRole: 'Taillight',
    targetMaterialPattern: 'Window_Geo_lodA_.*_red_glass_0$',
    useRegex: true,
    defaultHexColor: '#FF2400',
  },
];

function loadTaycanSource() {
  const buffer = TAYCAN_USDZ_BYTES.slice().buffer;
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

describe('Porsche Taycan 4-door hinged rig & forward transform', () => {
  it('returns null for non-Taycan assets so all other rigs remain isolated', () => {
    const source = loadTaycanSource();
    for (const otherUrl of [
      '/storage/models/porsche-911-turbo-s.usdz',
      '/storage/models/bmw-m4-competition.usdz',
      '/storage/models/mercedes-maybach-s680.usdz',
      '/storage/models/audi-rs-etron-gt.usdz',
      '/storage/models/ferrari-296-gtb.usdz',
      '/storage/models/ferrari-12cilindri-spider.usdz',
      '/storage/models/ferrari-purosangue.usdz',
      '/storage/models/lamborghini-revuelto.usdz',
      '/storage/models/lamborghini-temerario.usdz',
      '/storage/models/lamborghini-urus-se.usdz',
      '/storage/models/toyota-camry-hev.usdz',
      '/storage/models/toyota-gr-supra.usdz',
      '/storage/models/toyota-land-cruiser-300.usdz',
      '/storage/models/poc-coupe.glb',
    ]) {
      expect(createPorscheTaycanDoorRig(source.clone(true), otherUrl)).toBeNull();
    }
  });

  it('keeps Porsche Taycan +Z forward orientation without extra Y rotation', () => {
    const source = loadTaycanSource();
    const transform = computeNormalizedCarTransform(
      source,
      4.5,
      '/storage/models/porsche-taycan.usdz',
    );
    expect(transform.rotationY).toBe(0);
    expect(transform.scale).toBeGreaterThan(0);
    expect(Number.isFinite(transform.scale)).toBe(true);
  });

  it('opens all 4 frameless doors symmetrically outward with painted skins, glass, mirrors, beltline moldings & door cards, keeps pillars/seats/wheels fixed, and closes cleanly', () => {
    const source = loadTaycanSource();
    const rig = createPorscheTaycanDoorRig(source, '/storage/models/porsche-taycan.usdz');
    expect(rig).not.toBeNull();

    const pivotFL = source.getObjectByName('porsche_taycan_door_pivot_FL');
    const pivotFR = source.getObjectByName('porsche_taycan_door_pivot_FR');
    const pivotRL = source.getObjectByName('porsche_taycan_door_pivot_RL');
    const pivotRR = source.getObjectByName('porsche_taycan_door_pivot_RR');
    expect(pivotFL).toBeDefined();
    expect(pivotFR).toBeDefined();
    expect(pivotRL).toBeDefined();
    expect(pivotRR).toBeDefined();

    for (const key of ['FL', 'FR', 'RL', 'RR'] as const) {
      expect(
        findFirstMesh(
          source,
          (m) => m.name.startsWith(`porsche_taycan_door_${key}_`) && /Paint_Material1_0$/.test(m.name),
        ),
      ).toBeDefined();
      expect(
        findFirstMesh(
          source,
          (m) => m.name.startsWith(`porsche_taycan_door_${key}_`) && /Coloured_Material1_0$/.test(m.name),
        ),
      ).toBeDefined();
      expect(
        findFirstMesh(
          source,
          (m) => m.name.startsWith(`porsche_taycan_door_${key}_`) && /Window_Material1_0$/.test(m.name),
        ),
      ).toBeDefined();
      expect(
        findFirstMesh(
          source,
          (m) => m.name.startsWith(`porsche_taycan_door_${key}_`) && /InteriorA_Material1_0$/.test(m.name),
        ),
      ).toBeDefined();
      expect(
        findFirstMesh(
          source,
          (m) => m.name.startsWith(`porsche_taycan_door_${key}_`) && /TexturedA_Material1_0$/.test(m.name),
        ),
      ).toBeDefined();
    }

    // Verify zero stray horizontal beltline trim remains on BODY across front & rear door openings
    const bodyColoured = findFirstMesh(
      source,
      (m) =>
        !m.name.startsWith('porsche_taycan_door_') &&
        !/SeatBelt_Geo/i.test(m.name) &&
        /Coloured_Material1_0$/.test(m.name),
    )!;
    expect(bodyColoured).toBeDefined();
    source.updateMatrixWorld(true);
    const colPos = bodyColoured.geometry.getAttribute('position');
    const colIdx = bodyColoured.geometry.index?.array;
    const colTris = Math.floor((colIdx ? colIdx.length : colPos.count) / 3);
    const v0 = new Vector3();
    const v1 = new Vector3();
    const v2 = new Vector3();
    let strayFrontBeltTris = 0;
    let strayRearBeltTris = 0;
    for (let t = 0; t < colTris; t++) {
      const i0 = colIdx ? colIdx[t * 3] : t * 3;
      const i1 = colIdx ? colIdx[t * 3 + 1] : t * 3 + 1;
      const i2 = colIdx ? colIdx[t * 3 + 2] : t * 3 + 2;
      v0.fromBufferAttribute(colPos, i0).applyMatrix4(bodyColoured.matrixWorld);
      v1.fromBufferAttribute(colPos, i1).applyMatrix4(bodyColoured.matrixWorld);
      v2.fromBufferAttribute(colPos, i2).applyMatrix4(bodyColoured.matrixWorld);
      const absX = (Math.abs(v0.x + v1.x + v2.x) / 3) * 1000;
      const cy = ((v0.y + v1.y + v2.y) / 3) * 1000;
      const cz = ((v0.z + v1.z + v2.z) / 3) * 1000;
      if (absX >= 8.0 && cy >= 8.8 && cy <= 9.28 && cz >= -1.5 && cz <= 6.2) {
        strayFrontBeltTris++;
      }
      if (absX >= 7.3 && cy >= 9.2 && cy <= 9.85 && cz >= -10.4 && cz <= -4.7) {
        strayRearBeltTris++;
      }
    }
    expect(strayFrontBeltTris).toBe(0);
    expect(strayRearBeltTris).toBe(0);

    const doorFL = findFirstMesh(
      source,
      (m) => m.name.startsWith('porsche_taycan_door_FL_') && /Paint_Material1_0$/.test(m.name),
    )!;
    const doorFR = findFirstMesh(
      source,
      (m) => m.name.startsWith('porsche_taycan_door_FR_') && /Paint_Material1_0$/.test(m.name),
    )!;
    const doorRL = findFirstMesh(
      source,
      (m) => m.name.startsWith('porsche_taycan_door_RL_') && /Paint_Material1_0$/.test(m.name),
    )!;
    const doorRR = findFirstMesh(
      source,
      (m) => m.name.startsWith('porsche_taycan_door_RR_') && /Paint_Material1_0$/.test(m.name),
    )!;
    const bodyPaint = findFirstMesh(
      source,
      (m) => !m.name.startsWith('porsche_taycan_door_') && /Paint_Material1_0$/.test(m.name),
    )!;
    const cabinInterior = findFirstMesh(
      source,
      (m) => !m.name.startsWith('porsche_taycan_door_') && /InteriorA_Material1_0$/.test(m.name),
    )!;
    const wheel = findFirstMesh(source, (m) => /Wheel1A_3D_3DWheel1A_Material1_0$/.test(m.name))!;

    const closedFL = new Box3().setFromObject(doorFL).getCenter(new Vector3());
    const closedFR = new Box3().setFromObject(doorFR).getCenter(new Vector3());
    const closedRL = new Box3().setFromObject(doorRL).getCenter(new Vector3());
    const closedRR = new Box3().setFromObject(doorRR).getCenter(new Vector3());
    const closedBody = new Box3().setFromObject(bodyPaint).getCenter(new Vector3());
    const closedCabin = new Box3().setFromObject(cabinInterior).getCenter(new Vector3());
    const closedWheel = new Box3().setFromObject(wheel).getCenter(new Vector3());

    // Open all 4 doors synchronously
    rig!.step(true, 0.016, true);
    source.updateMatrixWorld(true);

    expect(pivotFL!.rotation.y).toBeCloseTo(-MathUtils.degToRad(45), 5);
    expect(pivotFR!.rotation.y).toBeCloseTo(MathUtils.degToRad(45), 5);
    expect(pivotRL!.rotation.y).toBeCloseTo(-MathUtils.degToRad(45), 5);
    expect(pivotRR!.rotation.y).toBeCloseTo(MathUtils.degToRad(45), 5);

    const openFL = new Box3().setFromObject(doorFL).getCenter(new Vector3());
    const openFR = new Box3().setFromObject(doorFR).getCenter(new Vector3());
    const openRL = new Box3().setFromObject(doorRL).getCenter(new Vector3());
    const openRR = new Box3().setFromObject(doorRR).getCenter(new Vector3());
    const openBody = new Box3().setFromObject(bodyPaint).getCenter(new Vector3());
    const openCabin = new Box3().setFromObject(cabinInterior).getCenter(new Vector3());
    const openWheel = new Box3().setFromObject(wheel).getCenter(new Vector3());

    // All 4 doors swing outward & forward symmetrically
    expect(openFL.x).toBeGreaterThan(closedFL.x + 0.002);
    expect(openRL.x).toBeGreaterThan(closedRL.x + 0.002);
    expect(openFR.x).toBeLessThan(closedFR.x - 0.002);
    expect(openRR.x).toBeLessThan(closedRR.x - 0.002);
    expect(openFL.z).toBeGreaterThan(closedFL.z);
    expect(openFR.z).toBeGreaterThan(closedFR.z);
    expect(openRL.z).toBeGreaterThan(closedRL.z);
    expect(openRR.z).toBeGreaterThan(closedRR.z);
    expect(openFL.x - closedFL.x).toBeCloseTo(closedFR.x - openFR.x, 4);
    expect(openRL.x - closedRL.x).toBeCloseTo(closedRR.x - openRR.x, 4);

    // Body, cabin interior & wheels remain strictly stationary
    expect(openBody.distanceTo(closedBody)).toBeLessThan(1e-5);
    expect(openCabin.distanceTo(closedCabin)).toBeLessThan(1e-5);
    expect(openWheel.distanceTo(closedWheel)).toBeLessThan(1e-5);

    // Close cleanly back to rest
    rig!.step(false, 0.016, true);
    source.updateMatrixWorld(true);
    expect(Math.abs(pivotFL!.rotation.y)).toBeLessThan(1e-5);
    expect(Math.abs(pivotFR!.rotation.y)).toBeLessThan(1e-5);
    expect(Math.abs(pivotRL!.rotation.y)).toBeLessThan(1e-5);
    expect(Math.abs(pivotRR!.rotation.y)).toBeLessThan(1e-5);
    expect(new Box3().setFromObject(doorFL).getCenter(new Vector3()).distanceTo(closedFL)).toBeLessThan(1e-5);
    expect(new Box3().setFromObject(doorRR).getCenter(new Vector3()).distanceTo(closedRR)).toBeLessThan(1e-5);

    rig!.dispose?.();
  });

  it('repaints body & all 4 doors in sync, restores opaque interior cabin/door cards, clears dark caliper faceplate maps for vivid PCCB recoloring, leaves wheels & interior unmapped, and preserves cached source', () => {
    const rawSource = loadTaycanSource();
    const rawPaintMat = findFirstMesh(rawSource, (m) => /Paint_Material1_0$/.test(m.name))
      ?.material as MeshPhysicalMaterial;
    const rawInteriorMat = findFirstMesh(rawSource, (m) => /InteriorA_Material1_0$/.test(m.name))
      ?.material as MeshPhysicalMaterial;
    const rawBodyHex = rawPaintMat.color.getHexString();
    const rawInteriorTransparent = rawInteriorMat.transparent;

    const scene = rawSource.clone(true);
    const mapped = cloneAndPrepareMaterials(scene, TAYCAN_MATERIAL_RULES);
    const rig = createPorscheTaycanDoorRig(scene, '/storage/models/porsche-taycan.usdz');
    expect(rig).not.toBeNull();

    // Solid interior seats, dashboard & door cards must render opaque without mutating cached source
    const fixedInteriorMat = findFirstMesh(
      scene,
      (m) => !m.name.startsWith('porsche_taycan_door_') && /InteriorA_Material1_0$/.test(m.name),
    )?.material as MeshPhysicalMaterial;
    expect(fixedInteriorMat.transparent).toBe(false);
    expect(fixedInteriorMat.depthWrite).toBe(true);
    expect(fixedInteriorMat.opacity).toBe(1);
    expect(rawInteriorMat.transparent).toBe(rawInteriorTransparent);

    expect(mapped.roleMaterials.BODY_PAINT).toHaveLength(1);
    expect(mapped.roleMaterials.BRAKE_CALIPER).toHaveLength(8);
    expect(mapped.roleMaterials.TAILLIGHT).toHaveLength(1);
    expect(mapped.roleMaterials.WHEEL_RIM).toHaveLength(0);
    expect(mapped.roleMaterials.SEAT_LEATHER).toHaveLength(0);

    for (const caliperMat of mapped.roleMaterials.BRAKE_CALIPER) {
      expect(caliperMat.map).toBeNull();
      expect(caliperMat.roughnessMap).toBeNull();
      expect(caliperMat.metalnessMap).toBeNull();
    }

    stepPaintInterpolation(
      mapped.roleMaterials.BODY_PAINT[0],
      { hexColor: '#A7BDC7', finish: 'Metallic' },
      0.016,
      true,
    );
    for (const caliperMat of mapped.roleMaterials.BRAKE_CALIPER) {
      stepAccentColorInterpolation(caliperMat, '#E8B500', 0.016, true);
      expect(caliperMat.color.getHexString()).toBe('e8b500');
    }

    // All 4 partitioned doors share the cloned BODY_PAINT material and repaint in sync
    for (const key of ['FL', 'FR', 'RL', 'RR'] as const) {
      const doorPaintMat = findFirstMesh(
        scene,
        (m) => m.name.startsWith(`porsche_taycan_door_${key}_`) && /Paint_Material1_0$/.test(m.name),
      )?.material as MeshPhysicalMaterial;
      expect(doorPaintMat.color.getHexString()).toBe('a7bdc7');
    }

    // Cached USDLoader source stays untouched
    expect(rawPaintMat.color.getHexString()).toBe(rawBodyHex);

    rig!.dispose?.();
  });

  it('keeps stationary B-pillar rear-door painted brackets, block, and bolts on BODY rather than FL/FR doors', () => {
    const scene = loadTaycanSource();
    const rig = createPorscheTaycanDoorRig(scene, '/storage/models/porsche-taycan.usdz')!;
    expect(rig).not.toBeNull();
    scene.updateMatrixWorld(true);

    const v = new Vector3();
    for (const key of ['FL', 'FR'] as const) {
      const doorPaint = findFirstMesh(
        scene,
        (m) => m.name.startsWith(`porsche_taycan_door_${key}_`) && /Paint_Material1_0$/.test(m.name),
      )!;
      expect(doorPaint).toBeDefined();
      const pPos = doorPaint.geometry.getAttribute('position');
      const pIdx = doorPaint.geometry.index?.array;
      const pTc = Math.floor((pIdx ? pIdx.length : pPos.count) / 3);
      const parent = new Int32Array(pTc);
      for (let i = 0; i < pTc; i++) parent[i] = i;
      const find = (x: number) => {
        while (parent[x] !== x) {
          parent[x] = parent[parent[x]];
          x = parent[x];
        }
        return x;
      };
      const union = (a: number, b: number) => {
        const ra = find(a);
        const rb = find(b);
        if (ra !== rb) parent[ra] = rb;
      };
      const vMap = new Map<string, number>();
      for (let t = 0; t < pTc; t++) {
        for (let k = 0; k < 3; k++) {
          const vi = pIdx ? pIdx[t * 3 + k] : t * 3 + k;
          v.fromBufferAttribute(pPos, vi).applyMatrix4(doorPaint.matrixWorld).multiplyScalar(1000);
          const vk = `${Math.round(v.x * 500)}_${Math.round(v.y * 500)}_${Math.round(v.z * 500)}`;
          const prev = vMap.get(vk);
          if (prev !== undefined) union(prev, t);
          else vMap.set(vk, t);
        }
      }
      const islands = new Map<number, { tris: number; maxZ: number }>();
      for (let t = 0; t < pTc; t++) {
        const r = find(t);
        const info = islands.get(r) ?? { tris: 0, maxZ: -Infinity };
        info.tris++;
        for (let k = 0; k < 3; k++) {
          const vi = pIdx ? pIdx[t * 3 + k] : t * 3 + k;
          v.fromBufferAttribute(pPos, vi).applyMatrix4(doorPaint.matrixWorld).multiplyScalar(1000);
          if (v.z > info.maxZ) info.maxZ = v.z;
        }
        islands.set(r, info);
      }
      for (const isl of islands.values()) {
        expect(isl.tris <= 100 && isl.maxZ <= -1.4).toBe(false);
      }

      const doorInterior = findFirstMesh(
        scene,
        (m) =>
          m.name.startsWith(`porsche_taycan_door_${key}_`) &&
          /InteriorA_Material1_0$/.test(m.name),
      )!;
      expect(doorInterior).toBeDefined();
      const iPos = doorInterior.geometry.getAttribute('position');
      const iIdx = doorInterior.geometry.index?.array;
      const iTc = Math.floor((iIdx ? iIdx.length : iPos.count) / 3);
      const iParent = new Int32Array(iTc);
      for (let i = 0; i < iTc; i++) iParent[i] = i;
      const iFind = (x: number) => {
        while (iParent[x] !== x) {
          iParent[x] = iParent[iParent[x]];
          x = iParent[x];
        }
        return x;
      };
      const iUnion = (a: number, b: number) => {
        const ra = iFind(a);
        const rb = iFind(b);
        if (ra !== rb) iParent[ra] = rb;
      };
      const iVMap = new Map<string, number>();
      for (let t = 0; t < iTc; t++) {
        for (let k = 0; k < 3; k++) {
          const vi = iIdx ? iIdx[t * 3 + k] : t * 3 + k;
          v.fromBufferAttribute(iPos, vi).applyMatrix4(doorInterior.matrixWorld).multiplyScalar(1000);
          const vk = `${Math.round(v.x * 500)}_${Math.round(v.y * 500)}_${Math.round(v.z * 500)}`;
          const prev = iVMap.get(vk);
          if (prev !== undefined) iUnion(prev, t);
          else iVMap.set(vk, t);
        }
      }
      const iIslands = new Map<number, { tris: number; minAbsX: number; maxZ: number }>();
      for (let t = 0; t < iTc; t++) {
        const r = iFind(t);
        const info = iIslands.get(r) ?? { tris: 0, minAbsX: Infinity, maxZ: -Infinity };
        info.tris++;
        for (let k = 0; k < 3; k++) {
          const vi = iIdx ? iIdx[t * 3 + k] : t * 3 + k;
          v.fromBufferAttribute(iPos, vi).applyMatrix4(doorInterior.matrixWorld).multiplyScalar(1000);
          const ax = Math.abs(v.x);
          if (ax < info.minAbsX) info.minAbsX = ax;
          if (v.z > info.maxZ) info.maxZ = v.z;
        }
        iIslands.set(r, info);
      }
      for (const isl of iIslands.values()) {
        expect(isl.tris <= 100 && isl.minAbsX >= 8.25 && isl.maxZ <= -1.5).toBe(false);
      }
    }

    rig.dispose?.();
  });
});
