import { readFileSync } from 'node:fs';
import {
  Box3,
  DoubleSide,
  FrontSide,
  Mesh,
  MeshPhysicalMaterial,
  Raycaster,
  Vector3,
  type Material,
  type Object3D,
} from 'three';
import { USDLoader } from 'three/examples/jsm/loaders/USDLoader.js';
import { describe, expect, it, vi } from 'vitest';
import {
  cloneAndPrepareMaterials,
  stepAccentColorInterpolation,
  stepPaintInterpolation,
} from '../../../engine/paintEngine';
import { computeNormalizedCarTransform } from '../porsche/modelUtils';
import { createVehicleDoorRig } from '../vehicleDoorRig';
import { createAudiR8DoorRig } from './audiR8DoorRig';

const R8_USDZ_BYTES = Uint8Array.from(
  readFileSync(new URL('../../../../../../storage/models/audi-r8.usdz', import.meta.url)),
);

const R8_MATERIAL_RULES = [
  {
    semanticRole: 'BodyPaint',
    targetMaterialPattern: 'Paint_Material1_0$',
    useRegex: true,
    defaultHexColor: '#E7E7E7',
  },
  {
    semanticRole: 'BrakeCaliper',
    targetMaterialPattern: 'phong3_0$',
    useRegex: true,
    defaultHexColor: '#BC0000',
  },
  {
    semanticRole: 'Taillight',
    targetMaterialPattern: 'Window_Geo_lodA_.*_red_glass_0$',
    useRegex: true,
    defaultHexColor: '#FF2400',
  },
];

function loadAudiR8Source() {
  const buffer = R8_USDZ_BYTES.slice().buffer;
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

describe('Audi R8 Coupé V10 GT RWD 2-door hinged rig & forward transform', () => {
  it('keeps the stationary undertray visible from both open door apertures', () => {
    const source = loadAudiR8Source();
    const scene = source.clone(true);
    const rig = createAudiR8DoorRig(scene, '/storage/models/audi-r8.usdz')!;
    rig.step(true, 0, true);
    scene.updateMatrixWorld(true);
    const findBase = (root: Object3D) =>
      findFirstMesh(root, (mesh) => /Base_Material1_0$/.test(mesh.name))!;
    const base = findBase(scene);
    const sourceMaterial = findBase(source).material as MeshPhysicalMaterial;
    const rays = new Raycaster();
    for (const sign of [-1, 1]) {
      for (const z of [-0.0055, -0.0044, -0.0026]) {
        rays.set(new Vector3(sign * 0.0074, 0.004, z), new Vector3(0, -1, 0));
        expect(rays.intersectObject(base).length).toBeGreaterThan(0);
      }
    }
    expect(sourceMaterial.side).toBe(FrontSide);
    expect(base.material).toMatchObject({ side: DoubleSide });
    const dispose = vi.spyOn(base.material as MeshPhysicalMaterial, 'dispose');
    rig.dispose?.();
    expect(dispose).toHaveBeenCalledOnce();
  });

  it('keeps the connected cabin trim on the body when extracting the door cards', () => {
    const scene = loadAudiR8Source();
    const rig = createAudiR8DoorRig(scene, '/storage/models/audi-r8.usdz')!;
    const body = findFirstMesh(scene, (mesh) => /InteriorC_Material1_0$/.test(mesh.name))!;
    const door = findFirstMesh(scene, (mesh) => /InteriorC_Material1_0__Door_R$/.test(mesh.name))!;
    const cabinVertex = new Vector3(-0.60804999, 0.17026401, 0.28933901);
    const containsCabinVertex = (mesh: Mesh) => {
      const pos = mesh.geometry.getAttribute('position');
      const vertex = new Vector3();
      for (let i = 0; i < pos.count; i++) {
        if (vertex.fromBufferAttribute(pos, i).distanceToSquared(cabinVertex) < 1e-12) return true;
      }
      return false;
    };
    expect(containsCabinVertex(door)).toBe(false);
    expect(containsCabinVertex(body)).toBe(true);
    rig.dispose?.();
  });

  it('returns null for non-R8 assets so all other rigs remain isolated', () => {
    const source = loadAudiR8Source();
    for (const otherUrl of [
      '/storage/models/audi-rs7.usdz',
      '/storage/models/audi-rs-etron-gt.usdz',
      '/storage/models/porsche-taycan.usdz',
      '/storage/models/porsche-911-turbo-s.usdz',
      '/storage/models/poc-coupe.glb',
    ]) {
      expect(createAudiR8DoorRig(source.clone(true), otherUrl)).toBeNull();
    }
  });

  it('keeps Audi R8 +Z forward orientation without extra Y rotation', () => {
    const source = loadAudiR8Source();
    const transform = computeNormalizedCarTransform(
      source,
      4.5,
      '/storage/models/audi-r8.usdz',
    );
    expect(transform.rotationY).toBe(0);
    expect(transform.scale).toBeGreaterThan(80);
    expect(transform.scale).toBeLessThan(120);
  });

  it('opens both frameless coupe doors symmetrically outward with painted skins, glass, mirrors, beltline & door cards, keeps sideblades/pillars/dash/wheels fixed, and closes cleanly', () => {
    const scene = loadAudiR8Source();
    const rig = createVehicleDoorRig(scene, '/storage/models/audi-r8.usdz');
    expect(rig).not.toBeNull();
    if (!rig) return;

    const pivotL = scene.getObjectByName('AudiR8DoorPivot_L');
    const pivotR = scene.getObjectByName('AudiR8DoorPivot_R');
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
      expect(names.some((n) => /InteriorTillingB_Material1_0__Door_/.test(n))).toBe(true);
      expect(names.some((n) => /Grille7A_Material1_0__Door_/.test(n))).toBe(true);
      expect(names.some((n) => /LightA_Material1_0__Door_/.test(n))).toBe(true);
    }

    scene.updateMatrixWorld(true);
    const closedBox = new Box3().setFromObject(scene);
    const bodyPaint = findFirstMesh(
      scene,
      (m) => !m.name.includes('__Door_') && /Paint_Material1_0$/.test(m.name),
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

  it('repaints body & both doors in sync, binds 282 red caliper meshes cleanly, leaves wheels & interior unmapped, and preserves cached source', () => {
    const raw = loadAudiR8Source();
    const rawPaint = findFirstMesh(raw, (m) => /Paint_Material1_0$/.test(m.name))!;
    const rawPaintMat = rawPaint.material as MeshPhysicalMaterial;
    const rawPaintHex = rawPaintMat.color.getHexString();

    const cloned = raw.clone(true);
    const prepared = cloneAndPrepareMaterials(cloned, R8_MATERIAL_RULES);
    const rig = createVehicleDoorRig(cloned, '/storage/models/audi-r8.usdz');
    expect(rig).not.toBeNull();

    expect(prepared.roleMaterials.BODY_PAINT).toHaveLength(1);
    expect(prepared.roleMaterials.BRAKE_CALIPER).toHaveLength(282);
    expect(prepared.roleMaterials.WHEEL_RIM).toHaveLength(0);
    expect(prepared.roleMaterials.SEAT_LEATHER).toHaveLength(0);
    expect(prepared.roleMaterials.TAILLIGHT).toHaveLength(1);

    stepPaintInterpolation(
      prepared.roleMaterials.BODY_PAINT[0],
      { hexColor: '#B5161B', finish: 'Metallic' },
      0.016,
      true,
    );
    expect(prepared.roleMaterials.BODY_PAINT[0].color.getHexString()).toBe('b5161b');

    for (const mat of prepared.roleMaterials.BRAKE_CALIPER) {
      stepAccentColorInterpolation(mat, '#E8B500', 0.016, true);
      expect(mat.color.getHexString()).toBe('e8b500');
    }

    // Both partitioned doors share the cloned BODY_PAINT material and repaint in sync
    for (const key of ['L', 'R'] as const) {
      const doorPaintMat = findFirstMesh(
        cloned,
        (m) => m.name.endsWith(`__Door_${key}`) && /Paint_Material1_0__Door_/.test(m.name),
      )?.material as MeshPhysicalMaterial;
      expect(doorPaintMat.color.getHexString()).toBe('b5161b');
    }

    // Door_L and Door_R Paint share the same cloned BODY_PAINT material reference with DoubleSide
    expect((cloned.getObjectByName(findFirstMesh(cloned, (m) => /Paint_Material1_0__Door_L/.test(m.name))!.name) as Mesh).material).toBe(
      prepared.roleMaterials.BODY_PAINT[0],
    );
    expect(prepared.roleMaterials.BODY_PAINT[0].side).toBe(DoubleSide);

    // Verify cached source material was never mutated
    expect(rawPaintMat.color.getHexString()).toBe(rawPaintHex);
    expect(rawPaintMat.side).toBe(FrontSide);

    for (const m of prepared.clonedMaterials) m.dispose();
    rig?.dispose?.();
  });

  it('keeps B-pillar striker hardware on BODY symmetrically and enables DoubleSide on cloned Carbon1/Paint without mutating source', () => {
    const rawSource = loadAudiR8Source();
    const rawCarbonMat = findFirstMesh(rawSource, (m) => /Carbon1_Material1_0$/i.test(m.name))!
      .material as Material;
    const rawPaintMat = findFirstMesh(rawSource, (m) => /Paint_Material1_0$/i.test(m.name))!
      .material as Material;
    expect(rawCarbonMat.side).toBe(FrontSide);
    expect(rawPaintMat.side).toBe(FrontSide);

    const scene = rawSource.clone(true);
    const rig = createAudiR8DoorRig(scene, '/storage/models/audi-r8.usdz')!;
    expect(rig).not.toBeNull();
    scene.updateMatrixWorld(true);

    const doorLColoured = findFirstMesh(scene, (m) => /Coloured_Material1_0__Door_L$/i.test(m.name))!;
    const doorRColoured = findFirstMesh(scene, (m) => /Coloured_Material1_0__Door_R$/i.test(m.name))!;
    expect(doorLColoured.geometry.index?.count).toBe(doorRColoured.geometry.index?.count);

    const v = new Vector3();
    for (const key of ['L', 'R'] as const) {
      const coloured = findFirstMesh(scene, (m) => /Coloured_Material1_0__Door_/.test(m.name) && m.name.endsWith(`_${key}`))!;
      const cPos = coloured.geometry.getAttribute('position');
      const cIdx = coloured.geometry.index?.array;
      const cTc = Math.floor((cIdx ? cIdx.length : cPos.count) / 3);
      for (let t = 0; t < cTc; t++) {
        let cx = 0;
        let cy = 0;
        let cz = 0;
        for (let k = 0; k < 3; k++) {
          const vi = cIdx ? cIdx[t * 3 + k] : t * 3 + k;
          v.fromBufferAttribute(cPos, vi).applyMatrix4(coloured.matrixWorld).multiplyScalar(1000);
          cx += Math.abs(v.x) / 3;
          cy += v.y / 3;
          cz += v.z / 3;
        }
        const inStrikerZone = cx >= 7.0 && cx <= 7.7 && cy >= 5.9 && cy <= 6.6 && cz >= -3.9 && cz <= -3.3;
        expect(inStrikerZone).toBe(false);
      }

      const interior = findFirstMesh(scene, (m) => /InteriorC_Material1_0__Door_/.test(m.name) && m.name.endsWith(`_${key}`))!;
      const iPos = interior.geometry.getAttribute('position');
      const iIdx = interior.geometry.index?.array;
      const iTc = Math.floor((iIdx ? iIdx.length : iPos.count) / 3);
      expect(iTc).toBeGreaterThan(1000);
      for (let t = 0; t < iTc; t++) {
        let cx = 0;
        let cy = 0;
        let cz = 0;
        for (let k = 0; k < 3; k++) {
          const vi = iIdx ? iIdx[t * 3 + k] : t * 3 + k;
          v.fromBufferAttribute(iPos, vi).applyMatrix4(interior.matrixWorld).multiplyScalar(1000);
          cx += Math.abs(v.x) / 3;
          cy += v.y / 3;
          cz += v.z / 3;
        }
        expect(cz).toBeGreaterThan(-3.36);
        expect(cx <= 6.35 && cy <= 4.0 && cz >= 2.4 && cz <= 3.2).toBe(false);
        expect(cx <= 6.75 && cy >= 5.3 && cy <= 6.1 && cz <= -2.8).toBe(false);
      }
    }

    const clonedCarbon = findFirstMesh(scene, (m) => /Carbon1_Material1_0$/i.test(m.name))!;
    const clonedPaint = findFirstMesh(scene, (m) => /Paint_Material1_0$/i.test(m.name))!;
    expect((clonedCarbon.material as Material).side).toBe(DoubleSide);
    expect((clonedPaint.material as Material).side).toBe(DoubleSide);
    expect(rawCarbonMat.side).toBe(FrontSide);
    expect(rawPaintMat.side).toBe(FrontSide);

    rig.dispose?.();
  });

  it('enables DoubleSide across all R8 door and BODY sill/cabin trims and bridges open sill drop-off cleanly without mutating raw source', () => {
    const rawSource = loadAudiR8Source();
    const rawMats = [
      /Coloured_Material1_0$/i,
      /InteriorC_Material1_0$/i,
      /InteriorTillingB_Material1_0$/i,
      /Base_Material1_0$/i,
      /Grille7A_Material1_0$/i,
      /LightA_Material1_0$/i,
      /Window_Material1_0$/i,
    ].map((pat) => {
      const m = findFirstMesh(rawSource, (mesh) => pat.test(mesh.name))!;
      const mat = Array.isArray(m.material) ? m.material[0] : m.material;
      expect(mat.side).toBe(FrontSide);
      return mat;
    });

    const scene = rawSource.clone(true);
    const rig = createAudiR8DoorRig(scene, '/storage/models/audi-r8.usdz')!;
    expect(rig).not.toBeNull();

    rig.step(false, 0, true);
    scene.updateMatrixWorld(true);
    const closedDelta = Math.max(
      ...(['min', 'max'] as const).flatMap((ext) => {
        const rb = new Box3().setFromObject(rawSource)[ext];
        const cb = new Box3().setFromObject(scene)[ext];
        return [Math.abs(rb.x - cb.x), Math.abs(rb.y - cb.y), Math.abs(rb.z - cb.z)];
      }),
    );
    expect(closedDelta).toBeLessThan(1e-6);

    rig.step(true, 1, true);
    scene.updateMatrixWorld(true);

    let doorCount = 0;
    const bodyMeshes: Mesh[] = [];
    scene.traverse((obj) => {
      if (!(obj instanceof Mesh) || !obj.visible) return;
      if (/__Door_(L|R)$/.test(obj.name)) {
        doorCount++;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          expect(m.side, `${obj.name} DoubleSide`).toBe(DoubleSide);
          if (/Window/i.test(obj.name) && m.transparent) expect(m.depthWrite).toBe(false);
        }
      } else {
        bodyMeshes.push(obj);
      }
    });
    expect(doorCount).toBe(20);

    for (const name of ['audi_r8_sill_bridge_L', 'audi_r8_sill_bridge_R']) {
      expect(scene.getObjectByName(name)).toBeDefined();
    }

    const ray = new Raycaster();
    for (const sgn of [-1, 1] as const) {
      for (const zMm of [-1.5, 0.5, 3.0, 5.5]) {
        ray.set(new Vector3((sgn * 8.0) / 1000, 0.01, zMm / 1000), new Vector3(0, -1, 0));
        const hits = ray.intersectObjects(bodyMeshes, false);
        expect(hits.length).toBeGreaterThan(0);
        expect(hits[0].point.y * 1000).toBeGreaterThanOrEqual(2.85);
      }
    }

    for (const mat of rawMats) {
      expect(mat.side).toBe(FrontSide);
    }

    rig.dispose?.();
  });
});
