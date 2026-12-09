import { readFileSync } from 'node:fs';
import { Box3, DoubleSide, FrontSide, Mesh, MeshPhysicalMaterial, Raycaster, Vector3, type Material, type Object3D } from 'three';
import { USDLoader } from 'three/examples/jsm/loaders/USDLoader.js';
import { describe, expect, it, vi } from 'vitest';
import {
  cloneAndPrepareMaterials,
  stepAccentColorInterpolation,
  stepPaintInterpolation,
} from '../../../engine/paintEngine';
import { computeNormalizedCarTransform } from '../porsche/modelUtils';
import { createVehicleDoorRig } from '../vehicleDoorRig';
import { createBmwM5G90DoorRig } from './bmwM5G90DoorRig';

const M5_G90_USDZ_BYTES = Uint8Array.from(
  readFileSync(new URL('../../../../../../storage/models/bmw-m5-g90.usdz', import.meta.url)),
);

const M5_G90_MATERIAL_RULES = [
  {
    semanticRole: 'BodyPaint',
    targetMaterialPattern: 'Paint_Material1_0$',
    useRegex: true,
    defaultHexColor: '#00704F',
  },
  {
    semanticRole: 'BrakeCaliper',
    targetMaterialPattern: 'CallipersCalliperA_Zone_Material1_0$',
    useRegex: true,
    defaultHexColor: '#D4A017',
  },
  {
    semanticRole: 'SeatLeather',
    targetMaterialPattern: 'InteriorTilling(?:ColourZone_7b4ea15|A_Material1)_0$',
    useRegex: true,
    defaultHexColor: '#1F2228',
  },
  {
    semanticRole: 'Taillight',
    targetMaterialPattern: 'Window_Geo_lodA_.*_red_glass_0$',
    useRegex: true,
    defaultHexColor: '#FF2400',
  },
];

function loadBmwM5G90Source() {
  const buffer = M5_G90_USDZ_BYTES.slice().buffer;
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

describe('BMW M5 G90 Sedan 4-door hinged rig & forward transform', () => {
  it('returns null for non-M5-G90 assets so all other rigs remain isolated', () => {
    const source = loadBmwM5G90Source();
    for (const otherUrl of [
      '/storage/models/bmw-m2.usdz',
      '/storage/models/bmw-m4-competition.usdz',
      '/storage/models/audi-rs7.usdz',
      '/storage/models/porsche-taycan.usdz',
      '/storage/models/poc-coupe.glb',
    ]) {
      expect(createBmwM5G90DoorRig(source.clone(true), otherUrl)).toBeNull();
    }
  });

  it('keeps BMW M5 G90 +Z forward orientation without extra Y rotation', () => {
    const source = loadBmwM5G90Source();
    const transform = computeNormalizedCarTransform(
      source,
      4.5,
      '/storage/models/bmw-m5-g90.usdz',
    );
    expect(transform.rotationY).toBe(0);
    expect(transform.scale).toBeGreaterThan(75);
    expect(transform.scale).toBeLessThan(110);
  });

  it('opens all 4 sedan doors (FL/FR/RL/RR) symmetrically outward with skins, mirrors, glass, beltlines, speaker grilles & door cards, keeps pillars/sills/seats/wheels fixed, and closes cleanly', () => {
    const scene = loadBmwM5G90Source();
    const rig = createVehicleDoorRig(scene, '/storage/models/bmw-m5-g90.usdz');
    expect(rig).not.toBeNull();
    if (!rig) return;

    const pivotFL = scene.getObjectByName('BmwM5G90DoorPivot_FL');
    const pivotFR = scene.getObjectByName('BmwM5G90DoorPivot_FR');
    const pivotRL = scene.getObjectByName('BmwM5G90DoorPivot_RL');
    const pivotRR = scene.getObjectByName('BmwM5G90DoorPivot_RR');
    expect(pivotFL).toBeTruthy();
    expect(pivotFR).toBeTruthy();
    expect(pivotRL).toBeTruthy();
    expect(pivotRR).toBeTruthy();

    for (const pivot of [pivotFL!, pivotFR!]) {
      const names: string[] = [];
      pivot.traverse((o) => {
        if (o instanceof Mesh) names.push(o.name);
      });
      expect(names.some((n) => /Paint_Material1_0__Door_F/.test(n))).toBe(true);
      expect(names.some((n) => /Carbon1_Material1_0__Door_F/.test(n))).toBe(true);
      expect(names.some((n) => /Window_Material1_0__Door_F/.test(n))).toBe(true);
      expect(names.some((n) => /Coloured_Material1_0__Door_F/.test(n))).toBe(true);
      expect(names.some((n) => /InteriorA_Material1_0__Door_F/.test(n))).toBe(true);
      expect(names.some((n) => /LightA_Material1_0__Door_F/.test(n))).toBe(true);
      expect(names.some((n) => /GrilleNoAlpha3A_Material1_0__Door_F/.test(n))).toBe(true);
    }

    for (const pivot of [pivotRL!, pivotRR!]) {
      const names: string[] = [];
      pivot.traverse((o) => {
        if (o instanceof Mesh) names.push(o.name);
      });
      expect(names.some((n) => /Paint_Material1_0__Door_R/.test(n))).toBe(true);
      expect(names.some((n) => /Window_Material1_0__Door_R/.test(n))).toBe(true);
      expect(names.some((n) => /Coloured_Material1_0__Door_R/.test(n))).toBe(true);
      expect(names.some((n) => /InteriorA_Material1_0__Door_R/.test(n))).toBe(true);
      expect(names.some((n) => /GrilleNoAlpha3A_Material1_0__Door_R/.test(n))).toBe(true);
    }

    scene.updateMatrixWorld(true);
    const closedBox = new Box3().setFromObject(scene);
    const bodyPaint = findFirstMesh(
      scene,
      (m) => !m.name.includes('__Door_') && /Paint_Material1_0$/.test(m.name),
    )!;
    expect(bodyPaint).toBeDefined();
    const bodyCenterClosed = new Box3().setFromObject(bodyPaint).getCenter(new Vector3());

    // Open all 4 doors to 45° outward (reducedMotion = true snaps immediately)
    rig.step(true, 0.016, true);
    scene.updateMatrixWorld(true);

    expect(pivotFL!.rotation.y).toBeCloseTo(-Math.PI / 4, 5);
    expect(pivotRL!.rotation.y).toBeCloseTo(-Math.PI / 4, 5);
    expect(pivotFR!.rotation.y).toBeCloseTo(Math.PI / 4, 5);
    expect(pivotRR!.rotation.y).toBeCloseTo(Math.PI / 4, 5);

    const openBox = new Box3().setFromObject(scene);
    expect(openBox.max.x).toBeGreaterThan(closedBox.max.x + 0.002);
    expect(openBox.min.x).toBeLessThan(closedBox.min.x - 0.002);
    expect(
      new Box3().setFromObject(bodyPaint).getCenter(new Vector3()).distanceTo(bodyCenterClosed),
    ).toBeLessThan(1e-6);

    // Close cleanly back to 0° flush
    rig.step(false, 0.016, true);
    scene.updateMatrixWorld(true);

    expect(pivotFL!.rotation.y).toBeCloseTo(0, 6);
    expect(pivotFR!.rotation.y).toBeCloseTo(0, 6);
    expect(pivotRL!.rotation.y).toBeCloseTo(0, 6);
    expect(pivotRR!.rotation.y).toBeCloseTo(0, 6);
    const reclosedBox = new Box3().setFromObject(scene);
    expect(reclosedBox.max.x).toBeCloseTo(closedBox.max.x, 6);
    expect(reclosedBox.min.x).toBeCloseTo(closedBox.min.x, 6);

    rig.dispose?.();
  });

  it('syncs BodyPaint across body & all 4 doors, restores opaque InteriorA, clears caliper & dark seat albedo maps, leaves wheels unmapped, and preserves cached source', () => {
    const raw = loadBmwM5G90Source();
    const rawPaint = findFirstMesh(raw, (m) => /Paint_Material1_0$/.test(m.name))!;
    const rawPaintMat = rawPaint.material as MeshPhysicalMaterial;
    const rawPaintHex = rawPaintMat.color.getHexString();
    const rawInterior = findFirstMesh(raw, (m) => /InteriorA_Material1_0$/.test(m.name))!;
    const rawInteriorMat = rawInterior.material as MeshPhysicalMaterial;

    const cloned = raw.clone(true);
    const prepared = cloneAndPrepareMaterials(cloned, M5_G90_MATERIAL_RULES);
    const rig = createVehicleDoorRig(cloned, '/storage/models/bmw-m5-g90.usdz');
    expect(rig).not.toBeNull();

    expect(prepared.roleMaterials.BODY_PAINT).toHaveLength(1);
    expect(prepared.roleMaterials.BRAKE_CALIPER).toHaveLength(460);
    expect(prepared.roleMaterials.SEAT_LEATHER.length).toBeGreaterThanOrEqual(2);
    expect(prepared.roleMaterials.WHEEL_RIM).toHaveLength(0);
    expect(prepared.roleMaterials.TAILLIGHT).toHaveLength(1);

    // InteriorA restored opaque to eliminate PNG alpha ghosting
    const clonedInteriorMat = findFirstMesh(
      cloned,
      (m) => /InteriorA_Material1_0$/.test(m.name),
    )?.material as MeshPhysicalMaterial;
    expect(clonedInteriorMat.transparent).toBe(false);
    expect(clonedInteriorMat.depthWrite).toBe(true);
    expect(rawInteriorMat.transparent).toBe(true);

    // Repaint body & all 4 doors to Frozen Deep Grey
    stepPaintInterpolation(
      prepared.roleMaterials.BODY_PAINT[0],
      { hexColor: '#363A40', finish: 'Matte' },
      0.016,
      true,
    );
    expect(prepared.roleMaterials.BODY_PAINT[0].color.getHexString()).toBe('363a40');

    for (const key of ['FL', 'FR', 'RL', 'RR'] as const) {
      const doorPaintMat = findFirstMesh(
        cloned,
        (m) => m.name.endsWith(`__Door_${key}`) && /Paint_Material1_0__Door_/.test(m.name),
      )?.material as MeshPhysicalMaterial;
      expect(doorPaintMat.color.getHexString()).toBe('363a40');
    }

    // All 460 calipers & seat leather materials cleared dark maps cleanly
    for (const mat of prepared.roleMaterials.BRAKE_CALIPER) {
      expect(mat.map).toBeNull();
      stepAccentColorInterpolation(mat, '#D4A017', 0.016, true);
      expect(mat.color.getHexString()).toBe('d4a017');
    }
    for (const mat of prepared.roleMaterials.SEAT_LEATHER) {
      expect(mat.map).toBeNull();
      stepAccentColorInterpolation(mat, '#8E2B2B', 0.016, true);
      expect(mat.color.getHexString()).toBe('8e2b2b');
    }

    // Verify cached source material was never mutated
    expect(rawPaintMat.color.getHexString()).toBe(rawPaintHex);

    for (const m of prepared.clonedMaterials) m.dispose();
    rig?.dispose?.();
  });

  it('keeps fixed B-pillar upper seatbelt anchor and climate air-vent louvers on BODY rather than pulling them onto FL/FR doors', () => {
    const scene = loadBmwM5G90Source();
    const rig = createVehicleDoorRig(scene, '/storage/models/bmw-m5-g90.usdz');
    expect(rig).not.toBeNull();
    scene.updateMatrixWorld(true);

    const v = new Vector3();
    for (const key of ['FL', 'FR'] as const) {
      let bPillarVentBaseVerts = 0;
      let bPillarVentInteriorVerts = 0;
      let bPillarAnchorBaseVerts = 0;
      let flushHandleBaseVerts = 0;
      let frontPocketInteriorVerts = 0;

      scene.traverse((obj) => {
        if (!(obj instanceof Mesh) || !obj.name.endsWith(`__Door_${key}`)) return;
        const pos = obj.geometry.getAttribute('position');
        const isBase = /Base_Material1_0__Door_/.test(obj.name);
        const isInt = /InteriorA_Material1_0__Door_/.test(obj.name);
        if (!isBase && !isInt) return;

        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld).multiplyScalar(1000);
          const ax = Math.abs(v.x);
          if (isBase) {
            if (ax < 7.7 && v.y >= 8.0 && v.y <= 10.1 && v.z <= -2.3) bPillarVentBaseVerts++;
            if (ax >= 6.45 && ax <= 6.8 && v.y >= 11.4 && v.y <= 12.3 && v.z >= -3.65 && v.z <= -2.5) {
              bPillarAnchorBaseVerts++;
            }
            if (ax >= 8.7 && v.y >= 8.8 && v.y <= 9.5 && v.z >= -1.1 && v.z <= 1.4) {
              flushHandleBaseVerts++;
            }
          }
          if (isInt) {
            if (ax < 7.5 && v.y >= 8.0 && v.y <= 10.1 && v.z <= -2.3) bPillarVentInteriorVerts++;
            if (ax >= 7.8 && ax <= 8.65 && v.y >= 7.15 && v.y <= 8.35 && v.z >= -3.1 && v.z <= -0.9) {
              frontPocketInteriorVerts++;
            }
          }
        }
      });

      expect(bPillarVentBaseVerts).toBe(0);
      expect(bPillarVentInteriorVerts).toBe(0);
      expect(bPillarAnchorBaseVerts).toBe(0);
      expect(flushHandleBaseVerts).toBeGreaterThan(0);
      expect(frontPocketInteriorVerts).toBeGreaterThan(0);
    }

    // Confirm the fixed B-pillar anchor & vent louvers stayed on stationary BODY
    let bodyAnchorBaseVerts = 0;
    let bodyVentVerts = 0;
    scene.traverse((obj) => {
      if (!(obj instanceof Mesh) || obj.name.includes('__Door_')) return;
      if (!/Base_Material1_0$|InteriorA_Material1_0$/i.test(obj.name)) return;
      const pos = obj.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld).multiplyScalar(1000);
        const ax = Math.abs(v.x);
        if (ax >= 6.45 && ax <= 7.67 && v.z >= -3.65 && v.z <= -2.3) {
          if (/Base_Material1_0$/i.test(obj.name) && ax <= 6.8 && v.y >= 11.4 && v.y <= 12.3) {
            bodyAnchorBaseVerts++;
          }
          if (v.y >= 7.95 && v.y <= 10.05) {
            bodyVentVerts++;
          }
        }
      }
    });
    expect(bodyAnchorBaseVerts).toBeGreaterThan(0);
    expect(bodyVentVerts).toBeGreaterThan(0);

    rig?.dispose?.();
  });

  it('detaches welded inner beltline lips from BODY Coloured while keeping B-pillar cap & striker hardware on BODY', () => {
    const scene = loadBmwM5G90Source();
    const rig = createBmwM5G90DoorRig(scene, '/storage/models/bmw-m5-g90.usdz')!;
    expect(rig).not.toBeNull();
    scene.updateMatrixWorld(true);

    const v = new Vector3();
    let strayFrontColouredBeltTris = 0;
    let strayRearColouredBeltTris = 0;
    scene.traverse((obj) => {
      if (!(obj instanceof Mesh) || obj.name.includes('__Door_') || !/Coloured_Material1_0$/i.test(obj.name)) {
        return;
      }
      const pos = obj.geometry.getAttribute('position');
      const idx = obj.geometry.index?.array;
      const tc = Math.floor((idx ? idx.length : pos.count) / 3);
      for (let t = 0; t < tc; t++) {
        let ax = 0;
        let cy = 0;
        let cz = 0;
        for (let k = 0; k < 3; k++) {
          const vi = idx ? idx[t * 3 + k] : t * 3 + k;
          v.fromBufferAttribute(pos, vi).applyMatrix4(obj.matrixWorld).multiplyScalar(1000);
          ax += Math.abs(v.x) / 3;
          cy += v.y / 3;
          cz += v.z / 3;
        }
        if (ax >= 8.0 && cy >= 10.0 && cy <= 10.6 && cz >= 0 && cz <= 4.0) {
          strayFrontColouredBeltTris++;
        }
        if (ax >= 7.9 && cy >= 10.5 && cy <= 10.9 && cz >= -9.0 && cz <= -5.0) {
          strayRearColouredBeltTris++;
        }
      }
    });
    expect(strayFrontColouredBeltTris).toBe(0);
    expect(strayRearColouredBeltTris).toBe(0);

    const hasSmallIslandPast = (mesh: Mesh, minMaxZ: number) => {
      const pos = mesh.geometry.getAttribute('position');
      const idx = mesh.geometry.index?.array;
      const tc = Math.floor((idx ? idx.length : pos.count) / 3);
      const parent = new Int32Array(tc);
      for (let i = 0; i < tc; i++) parent[i] = i;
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
      for (let t = 0; t < tc; t++) {
        for (let k = 0; k < 3; k++) {
          const vi = idx ? idx[t * 3 + k] : t * 3 + k;
          v.fromBufferAttribute(pos, vi).applyMatrix4(mesh.matrixWorld);
          const vk = `${Math.round(v.x * 500000)}_${Math.round(v.y * 500000)}_${Math.round(v.z * 500000)}`;
          const prev = vMap.get(vk);
          if (prev !== undefined) union(prev, t);
          else vMap.set(vk, t);
        }
      }
      const maxZs = new Map<number, { tris: number; maxZ: number }>();
      for (let t = 0; t < tc; t++) {
        const r = find(t);
        const prev = maxZs.get(r) ?? { tris: 0, maxZ: -Infinity };
        prev.tris++;
        for (let k = 0; k < 3; k++) {
          const vi = idx ? idx[t * 3 + k] : t * 3 + k;
          v.fromBufferAttribute(pos, vi).applyMatrix4(mesh.matrixWorld).multiplyScalar(1000);
          if (v.z > prev.maxZ) prev.maxZ = v.z;
        }
        maxZs.set(r, prev);
      }
      for (const isl of maxZs.values()) {
        if (isl.tris <= 250 && isl.maxZ <= minMaxZ) return true;
      }
      return false;
    };

    for (const key of ['FL', 'FR'] as const) {
      scene.traverse((obj) => {
        if (!(obj instanceof Mesh) || !obj.name.endsWith(`__Door_${key}`)) return;
        if (/Base_Material1_0__Door_/.test(obj.name)) {
          expect(hasSmallIslandPast(obj, -2.0)).toBe(false);
        }
        if (/InteriorA_Material1_0__Door_/.test(obj.name)) {
          expect(hasSmallIslandPast(obj, -2.5)).toBe(false);
        }
      });
    }

    rig.dispose?.();
  });

  it('enables DoubleSide across M5 G90 door and BODY sill trims, keeps transparent glass depthWrite=false, and seals RL/RR jambs without mutating raw source', () => {
    const rawSource = loadBmwM5G90Source();
    const rawTrimMats = [
      /Coloured_Material1_0$/i,
      /Base_Material1_0$/i,
      /GrilleNoAlpha3A_Material1_0$/i,
      /CARBON1_Material1_0$/i,
      /LightA_Material1_0$/i,
      /Window_Material1_0$/i,
    ].map((pat) => {
      const m = findFirstMesh(rawSource, (mesh) => pat.test(mesh.name))!;
      const mat = Array.isArray(m.material) ? m.material[0] : m.material;
      expect(mat.side).toBe(FrontSide);
      return mat;
    });

    const scene = rawSource.clone(true);
    const mapped = cloneAndPrepareMaterials(scene, M5_G90_MATERIAL_RULES);
    const rig = createBmwM5G90DoorRig(scene, '/storage/models/bmw-m5-g90.usdz')!;
    expect(rig).not.toBeNull();

    rig.step(true, 1, true);
    scene.updateMatrixWorld(true);

    let doorMeshCount = 0;
    scene.traverse((obj) => {
      if (!(obj instanceof Mesh) || !obj.visible) return;
      if (/__Door_(FL|FR|RL|RR)$/.test(obj.name)) {
        doorMeshCount++;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          expect(m.side, `${obj.name} DoubleSide`).toBe(DoubleSide);
          if (/Window/i.test(obj.name) && m.transparent) {
            expect(m.depthWrite).toBe(false);
          }
        }
      }
    });
    expect(doorMeshCount).toBe(32);

    for (const jambName of ['bmw_m5_door_jamb_RL', 'bmw_m5_door_jamb_RR'] as const) {
      const jamb = scene.getObjectByName(jambName) as Mesh;
      expect(jamb).toBeDefined();
      expect((jamb.material as Material).side).toBe(DoubleSide);
    }

    for (const archName of ['bmw_m5_arch_jamb_L', 'bmw_m5_arch_jamb_R'] as const) {
      const arch = scene.getObjectByName(archName) as Mesh;
      expect(arch).toBeDefined();
      expect((arch.material as Material).side).toBe(DoubleSide);
    }

    const bodyAndDoors: Mesh[] = [];
    scene.traverse((obj) => {
      if (obj instanceof Mesh && obj.visible) bodyAndDoors.push(obj);
    });
    const ray = new Raycaster();
    for (const sgn of [-1, 1] as const) {
      let sideMisses = 0;
      for (let yi = 0; yi < 12; yi++) {
        const y = (3.8 + (yi / 11) * 8.2) / 1000;
        for (let zi = 0; zi < 12; zi++) {
          const z = (-13.0 + (zi / 11) * 5.0) / 1000;
          ray.set(new Vector3(sgn * 0.03, y, z), new Vector3(-sgn, 0, 0));
          if (ray.intersectObjects(bodyAndDoors, false).length === 0) sideMisses++;
        }
      }
      expect(sideMisses).toBe(0);
    }

    for (const pat of [/Base_Material1_0$/i, /Coloured_Material1_0$/i, /CARBON1_Material1_0$/i]) {
      const bodyTrim = findFirstMesh(scene, (m) => !m.name.includes('__Door_') && pat.test(m.name))!;
      const mats = Array.isArray(bodyTrim.material) ? bodyTrim.material : [bodyTrim.material];
      for (const m of mats) {
        expect(m.side, `${bodyTrim.name} DoubleSide`).toBe(DoubleSide);
      }
    }

    for (const mat of rawTrimMats) {
      expect(mat.side).toBe(FrontSide);
    }

    rig.dispose?.();
    for (const mat of mapped.clonedMaterials) mat.dispose();
  });
});
