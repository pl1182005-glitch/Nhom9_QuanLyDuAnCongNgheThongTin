import { readFileSync } from 'node:fs';
import {
  Box3,
  DoubleSide,
  FrontSide,
  MathUtils,
  Mesh,
  MeshPhysicalMaterial,
  Raycaster,
  Vector3,
  type Material,
  type Object3D,
} from 'three';
import { USDLoader } from 'three/examples/jsm/loaders/USDLoader.js';
import { describe, expect, it, vi } from 'vitest';
import { createAudiRs7DoorRig } from './audiRs7DoorRig';
import { computeNormalizedCarTransform } from '../porsche/modelUtils';
import {
  cloneAndPrepareMaterials,
  stepAccentColorInterpolation,
  stepPaintInterpolation,
} from '../../../engine/paintEngine';

const RS7_USDZ_BYTES = Uint8Array.from(
  readFileSync(new URL('../../../../../../storage/models/audi-rs7.usdz', import.meta.url)),
);

const RS7_MATERIAL_RULES = [
  {
    semanticRole: 'BodyPaint',
    targetMaterialPattern: 'Paint_Material1_0$',
    useRegex: true,
    defaultHexColor: '#C10000',
  },
  {
    semanticRole: 'BrakeCaliper',
    targetMaterialPattern: 'CallipersCalliperG_ec74c9c1_0$',
    useRegex: true,
    defaultHexColor: '#D71920',
  },
  {
    semanticRole: 'SeatLeather',
    targetMaterialPattern: 'InteriorTillingB_Material1_0$',
    useRegex: true,
    defaultHexColor: '#23252A',
  },
  {
    semanticRole: 'Taillight',
    targetMaterialPattern: 'Window_Geo_lodA_.*_red_glass_0$',
    useRegex: true,
    defaultHexColor: '#FF2400',
  },
];

function loadRs7Source() {
  const buffer = RS7_USDZ_BYTES.slice().buffer;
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

describe('Audi RS 7 Sportback 4-door hinged rig & forward transform', () => {
  it('moves the lower front card out of the footwell with its door', () => {
    const scene = loadRs7Source();
    const rig = createAudiRs7DoorRig(scene, '/storage/models/audi-rs7.usdz')!;
    const meshName = /InteriorA_Material1_0$/;
    const body = findFirstMesh(scene, (mesh) => meshName.test(mesh.name) && !mesh.name.startsWith('audi_rs7_door_'))!;
    const door = findFirstMesh(scene, (mesh) => meshName.test(mesh.name) && mesh.name.startsWith('audi_rs7_door_FR_'))!;
    const cardVertex = new Vector3(-0.785721, 0.379695, 0.289633);
    const containsCardVertex = (mesh: Mesh) => {
      const pos = mesh.geometry.getAttribute('position');
      const vertex = new Vector3();
      for (let i = 0; i < pos.count; i++) {
        if (vertex.fromBufferAttribute(pos, i).distanceToSquared(cardVertex) < 1e-12) return true;
      }
      return false;
    };
    expect(containsCardVertex(door)).toBe(true);
    expect(containsCardVertex(body)).toBe(false);
    rig.dispose?.();
  });

  it('returns null for non-RS7 assets so all other rigs remain isolated', () => {
    const source = loadRs7Source();
    for (const otherUrl of [
      '/storage/models/porsche-911-turbo-s.usdz',
      '/storage/models/porsche-taycan.usdz',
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
      expect(createAudiRs7DoorRig(source.clone(true), otherUrl)).toBeNull();
    }
  });

  it('keeps Audi RS 7 Sportback +Z forward orientation without extra Y rotation', () => {
    const source = loadRs7Source();
    const transform = computeNormalizedCarTransform(
      source,
      4.5,
      '/storage/models/audi-rs7.usdz',
    );
    expect(transform.rotationY).toBe(0);
    expect(transform.scale).toBeGreaterThan(0);
    expect(Number.isFinite(transform.scale)).toBe(true);
  });

  it('opens all 4 frameless doors symmetrically outward with painted skins, glass, mirrors, beltline moldings & door cards, keeps pillars/seats/wheels fixed, and closes cleanly', () => {
    const source = loadRs7Source();
    const rig = createAudiRs7DoorRig(source, '/storage/models/audi-rs7.usdz');
    expect(rig).not.toBeNull();

    const pivotFL = source.getObjectByName('audi_rs7_door_pivot_FL');
    const pivotFR = source.getObjectByName('audi_rs7_door_pivot_FR');
    const pivotRL = source.getObjectByName('audi_rs7_door_pivot_RL');
    const pivotRR = source.getObjectByName('audi_rs7_door_pivot_RR');
    expect(pivotFL).toBeDefined();
    expect(pivotFR).toBeDefined();
    expect(pivotRL).toBeDefined();
    expect(pivotRR).toBeDefined();

    for (const key of ['FL', 'FR', 'RL', 'RR'] as const) {
      expect(
        findFirstMesh(
          source,
          (m) => m.name.startsWith(`audi_rs7_door_${key}_`) && /Paint_Material1_0$/.test(m.name),
        ),
      ).toBeDefined();
      expect(
        findFirstMesh(
          source,
          (m) => m.name.startsWith(`audi_rs7_door_${key}_`) && /TexturedB_Material1_0$/.test(m.name),
        ),
      ).toBeDefined();
      expect(
        findFirstMesh(
          source,
          (m) => m.name.startsWith(`audi_rs7_door_${key}_`) && /Coloured_Material1_0$/.test(m.name),
        ),
      ).toBeDefined();
      expect(
        findFirstMesh(
          source,
          (m) => m.name.startsWith(`audi_rs7_door_${key}_`) && /Window_Material1_0$/.test(m.name),
        ),
      ).toBeDefined();
      expect(
        findFirstMesh(
          source,
          (m) => m.name.startsWith(`audi_rs7_door_${key}_`) && /InteriorA_Material1_0$/.test(m.name),
        ),
      ).toBeDefined();
    }

    // Verify zero stray horizontal metallic beltline trim remains on BODY across front & rear door openings
    const bodyTextured = findFirstMesh(
      source,
      (m) => !m.name.startsWith('audi_rs7_door_') && /TexturedB_Material1_0$/.test(m.name),
    )!;
    expect(bodyTextured).toBeDefined();
    source.updateMatrixWorld(true);
    const texPos = bodyTextured.geometry.getAttribute('position');
    const texIdx = bodyTextured.geometry.index?.array;
    const texTris = Math.floor((texIdx ? texIdx.length : texPos.count) / 3);
    const v0 = new Vector3();
    const v1 = new Vector3();
    const v2 = new Vector3();
    let strayFrontBeltTris = 0;
    let strayRearBeltTris = 0;
    for (let t = 0; t < texTris; t++) {
      const i0 = texIdx ? texIdx[t * 3] : t * 3;
      const i1 = texIdx ? texIdx[t * 3 + 1] : t * 3 + 1;
      const i2 = texIdx ? texIdx[t * 3 + 2] : t * 3 + 2;
      v0.fromBufferAttribute(texPos, i0).applyMatrix4(bodyTextured.matrixWorld);
      v1.fromBufferAttribute(texPos, i1).applyMatrix4(bodyTextured.matrixWorld);
      v2.fromBufferAttribute(texPos, i2).applyMatrix4(bodyTextured.matrixWorld);
      const absX = (Math.abs(v0.x + v1.x + v2.x) / 3) * 1000;
      const cy = ((v0.y + v1.y + v2.y) / 3) * 1000;
      const cz = ((v0.z + v1.z + v2.z) / 3) * 1000;
      if (absX >= 7.85 && cy >= 9.45 && cy <= 10.02 && cz >= -1.5 && cz <= 6.8) {
        strayFrontBeltTris++;
      }
      if (absX >= 7.55 && cy >= 9.8 && cy <= 10.25 && cz >= -10.5 && cz <= -2.8) {
        strayRearBeltTris++;
      }
    }
    expect(strayFrontBeltTris).toBe(0);
    expect(strayRearBeltTris).toBe(0);

    const doorFL = findFirstMesh(
      source,
      (m) => m.name.startsWith('audi_rs7_door_FL_') && /Paint_Material1_0$/.test(m.name),
    )!;
    const doorFR = findFirstMesh(
      source,
      (m) => m.name.startsWith('audi_rs7_door_FR_') && /Paint_Material1_0$/.test(m.name),
    )!;
    const doorRL = findFirstMesh(
      source,
      (m) => m.name.startsWith('audi_rs7_door_RL_') && /Paint_Material1_0$/.test(m.name),
    )!;
    const doorRR = findFirstMesh(
      source,
      (m) => m.name.startsWith('audi_rs7_door_RR_') && /Paint_Material1_0$/.test(m.name),
    )!;
    const bodyPaint = findFirstMesh(
      source,
      (m) => !m.name.startsWith('audi_rs7_door_') && /Paint_Material1_0$/.test(m.name),
    )!;
    const seats = findFirstMesh(source, (m) => /InteriorTillingB_Material1_0$/.test(m.name))!;
    const wheel = findFirstMesh(source, (m) => /Wheel1A_3D_3DWheel_f125eff1_0$/.test(m.name))!;

    const closedFL = new Box3().setFromObject(doorFL).getCenter(new Vector3());
    const closedFR = new Box3().setFromObject(doorFR).getCenter(new Vector3());
    const closedRL = new Box3().setFromObject(doorRL).getCenter(new Vector3());
    const closedRR = new Box3().setFromObject(doorRR).getCenter(new Vector3());
    const closedBody = new Box3().setFromObject(bodyPaint).getCenter(new Vector3());
    const closedSeats = new Box3().setFromObject(seats).getCenter(new Vector3());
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
    const openSeats = new Box3().setFromObject(seats).getCenter(new Vector3());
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

    // Body, seats & wheels remain strictly stationary
    expect(openBody.distanceTo(closedBody)).toBeLessThan(1e-5);
    expect(openSeats.distanceTo(closedSeats)).toBeLessThan(1e-5);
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

  it('repaints body & all 4 doors in sync, binds 48 caliper meshes & strips dark seat albedo while keeping honeycomb normalMap, leaves wheels unmapped, and preserves cached source', () => {
    const rawSource = loadRs7Source();
    const rawPaintMat = findFirstMesh(rawSource, (m) => /Paint_Material1_0$/.test(m.name))
      ?.material as MeshPhysicalMaterial;
    const rawSeatMat = findFirstMesh(rawSource, (m) => /InteriorTillingB_Material1_0$/.test(m.name))
      ?.material as MeshPhysicalMaterial;
    const rawBodyHex = rawPaintMat.color.getHexString();
    const rawHadSeatMap = Boolean(rawSeatMat.map);

    const scene = rawSource.clone(true);
    const mapped = cloneAndPrepareMaterials(scene, RS7_MATERIAL_RULES);
    const rig = createAudiRs7DoorRig(scene, '/storage/models/audi-rs7.usdz');
    expect(rig).not.toBeNull();

    expect(mapped.roleMaterials.BODY_PAINT).toHaveLength(1);
    expect(mapped.roleMaterials.BRAKE_CALIPER).toHaveLength(48);
    expect(mapped.roleMaterials.SEAT_LEATHER).toHaveLength(1);
    expect(mapped.roleMaterials.TAILLIGHT).toHaveLength(1);
    expect(mapped.roleMaterials.WHEEL_RIM).toHaveLength(0);

    // Seat leather clears dark baked albedo while keeping honeycomb stitching normalMap
    expect(mapped.roleMaterials.SEAT_LEATHER[0].map).toBeNull();
    expect(mapped.roleMaterials.SEAT_LEATHER[0].normalMap).not.toBeNull();
    expect(Boolean(rawSeatMat.map)).toBe(rawHadSeatMap);

    stepPaintInterpolation(
      mapped.roleMaterials.BODY_PAINT[0],
      { hexColor: '#1B3E78', finish: 'Matte' },
      0.016,
      true,
    );
    for (const caliperMat of mapped.roleMaterials.BRAKE_CALIPER) {
      stepAccentColorInterpolation(caliperMat, '#E8B500', 0.016, true);
      expect(caliperMat.color.getHexString()).toBe('e8b500');
    }
    stepAccentColorInterpolation(mapped.roleMaterials.SEAT_LEATHER[0], '#6E1423', 0.016, true);
    expect(mapped.roleMaterials.SEAT_LEATHER[0].color.getHexString()).toBe('6e1423');

    // All 4 partitioned doors share the cloned BODY_PAINT material and repaint in sync
    for (const key of ['FL', 'FR', 'RL', 'RR'] as const) {
      const doorPaintMat = findFirstMesh(
        scene,
        (m) => m.name.startsWith(`audi_rs7_door_${key}_`) && /Paint_Material1_0$/.test(m.name),
      )?.material as MeshPhysicalMaterial;
      expect(doorPaintMat.color.getHexString()).toBe('1b3e78');
    }

    // Cached USDLoader source stays untouched
    expect(rawPaintMat.color.getHexString()).toBe(rawBodyHex);

    rig!.dispose?.();
  });

  it('detaches welded front Coloured and rear InteriorA beltline lips onto doors while keeping chrome roof arch on BODY', () => {
    const scene = loadRs7Source();
    const rig = createAudiRs7DoorRig(scene, '/storage/models/audi-rs7.usdz')!;
    expect(rig).not.toBeNull();
    scene.updateMatrixWorld(true);

    const bodyColoured = findFirstMesh(
      scene,
      (m) => !m.name.startsWith('audi_rs7_door_') && /Coloured_Material1_0$/.test(m.name),
    )!;
    const bodyInterior = findFirstMesh(
      scene,
      (m) => !m.name.startsWith('audi_rs7_door_') && /InteriorA_Material1_0$/.test(m.name),
    )!;
    const bodyTextured = findFirstMesh(
      scene,
      (m) => !m.name.startsWith('audi_rs7_door_') && /TexturedB_Material1_0$/.test(m.name),
    )!;

    const v0 = new Vector3();
    const v1 = new Vector3();
    const v2 = new Vector3();
    const countBodyBeltTris = (
      mesh: Mesh,
      pred: (absX: number, cy: number, cz: number) => boolean,
    ) => {
      const pos = mesh.geometry.getAttribute('position');
      const idx = mesh.geometry.index?.array;
      const tc = Math.floor((idx ? idx.length : pos.count) / 3);
      let hits = 0;
      for (let t = 0; t < tc; t++) {
        const i0 = idx ? idx[t * 3] : t * 3;
        const i1 = idx ? idx[t * 3 + 1] : t * 3 + 1;
        const i2 = idx ? idx[t * 3 + 2] : t * 3 + 2;
        v0.fromBufferAttribute(pos, i0).applyMatrix4(mesh.matrixWorld);
        v1.fromBufferAttribute(pos, i1).applyMatrix4(mesh.matrixWorld);
        v2.fromBufferAttribute(pos, i2).applyMatrix4(mesh.matrixWorld);
        const absX = (Math.abs(v0.x + v1.x + v2.x) / 3) * 1000;
        const cy = ((v0.y + v1.y + v2.y) / 3) * 1000;
        const cz = ((v0.z + v1.z + v2.z) / 3) * 1000;
        if (pred(absX, cy, cz)) hits++;
      }
      return hits;
    };

    const strayColouredFrontBelt = countBodyBeltTris(
      bodyColoured,
      (absX, cy, cz) => absX >= 7.72 && absX <= 8.1 && cy >= 9.45 && cy <= 10.05 && cz >= 0 && cz <= 5.5,
    );
    const strayInteriorRearBelt = countBodyBeltTris(
      bodyInterior,
      (absX, cy, cz) =>
        absX >= 7.45 && absX <= 7.95 && cy >= 9.9 && cy <= 10.25 && cz >= -9.5 && cz <= -3.5,
    );
    const roofArchChromeTris = countBodyBeltTris(
      bodyTextured,
      (absX, cy, cz) => absX >= 6.0 && cy >= 10.66 && cz >= -10.5 && cz <= 6.5,
    );

    expect(strayColouredFrontBelt).toBe(0);
    expect(strayInteriorRearBelt).toBe(0);
    expect(roofArchChromeTris).toBeGreaterThan(200);

    rig.dispose?.();
  });

  it('enables DoubleSide across all 10 RS 7 door and BODY sill/pillar materials and eliminates open sill misses without mutating raw source', () => {
    const rawSource = loadRs7Source();
    const rawMats = [
      /Paint_Material1_0$/i,
      /InteriorA_Material1_0$/i,
      /Coloured_Material1_0$/i,
      /Base_Material1_0$/i,
      /TexturedB_Material1_0$/i,
      /Carbon1M_Material1_0$/i,
      /Grille5A_Material1_0$/i,
      /Grille9A_Material1_0$/i,
      /LightA_Material1_0$/i,
      /Window_Material1_0$/i,
    ].map((pat) => {
      const m = findFirstMesh(rawSource, (mesh) => pat.test(mesh.name))!;
      const mat = Array.isArray(m.material) ? m.material[0] : m.material;
      expect(mat.side).toBe(FrontSide);
      return mat;
    });

    const scene = rawSource.clone(true);
    const mapped = cloneAndPrepareMaterials(scene, RS7_MATERIAL_RULES);
    const rig = createAudiRs7DoorRig(scene, '/storage/models/audi-rs7.usdz')!;
    expect(rig).not.toBeNull();

    rig.step(true, 1, true);
    scene.updateMatrixWorld(true);

    let doorCount = 0;
    scene.traverse((obj) => {
      if (!(obj instanceof Mesh) || !obj.visible) return;
      if (obj.name.startsWith('audi_rs7_door_')) {
        doorCount++;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          expect(m.side, `${obj.name} DoubleSide`).toBe(DoubleSide);
          if (/Window/i.test(obj.name) && m.transparent) expect(m.depthWrite).toBe(false);
        }
      }
    });
    expect(doorCount).toBe(40);

    for (const pat of [/Base_Material1_0$/i, /InteriorA_Material1_0$/i, /Coloured_Material1_0$/i]) {
      const bodyTrim = findFirstMesh(scene, (m) => !m.name.startsWith('audi_rs7_door_') && pat.test(m.name))!;
      const mats = Array.isArray(bodyTrim.material) ? bodyTrim.material : [bodyTrim.material];
      for (const m of mats) expect(m.side).toBe(DoubleSide);
    }

    for (const mat of rawMats) {
      expect(mat.side).toBe(FrontSide);
    }

    rig.dispose?.();
    for (const mat of mapped.clonedMaterials) mat.dispose();
  });
});
