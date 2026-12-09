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
import { createLamborghiniUrusSeDoorRig } from './lamborghiniUrusSeDoorRig';
import { computeNormalizedCarTransform } from '../porsche/modelUtils';
import {
  cloneAndPrepareMaterials,
  stepAccentColorInterpolation,
  stepPaintInterpolation,
} from '../../../engine/paintEngine';

const URUS_SE_USDZ_BYTES = Uint8Array.from(
  readFileSync(new URL('../../../../../../storage/models/lamborghini-urus-se.usdz', import.meta.url)),
);

const URUS_SE_MATERIAL_RULES = [
  {
    semanticRole: 'BodyPaint',
    targetMaterialPattern: 'Paint_Material1_0$',
    useRegex: true,
    defaultHexColor: '#FF6600',
  },
  {
    semanticRole: 'BrakeCaliper',
    targetMaterialPattern: 'CallipersCallip_0fc65a1_0$',
    useRegex: true,
    defaultHexColor: '#E8561A',
  },
  {
    semanticRole: 'SeatLeather',
    targetMaterialPattern: 'InteriorTillingC_4e0ecd8_0$',
    useRegex: true,
    defaultHexColor: '#2C2C2C',
  },
  {
    semanticRole: 'Taillight',
    targetMaterialPattern: 'Window_Geo_lodA_.*Red_Glass_0$',
    useRegex: true,
    defaultHexColor: '#FF2400',
  },
];

function loadUrusSeSource() {
  const buffer = URUS_SE_USDZ_BYTES.slice().buffer;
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

describe('Lamborghini Urus SE 4-door hinged rig & forward transform', () => {
  it('returns null for non-Urus assets so all other rigs remain isolated', () => {
    const source = loadUrusSeSource();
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
      '/storage/models/toyota-camry-hev.usdz',
      '/storage/models/toyota-gr-supra.usdz',
      '/storage/models/poc-coupe.glb',
    ]) {
      expect(createLamborghiniUrusSeDoorRig(source.clone(true), otherUrl)).toBeNull();
    }
  });

  it('keeps Lamborghini Urus SE +Z forward orientation without extra Y rotation', () => {
    const source = loadUrusSeSource();
    const transform = computeNormalizedCarTransform(
      source,
      4.5,
      '/storage/models/lamborghini-urus-se.usdz',
    );
    expect(transform.rotationY).toBe(0);
    expect(transform.scale).toBeGreaterThan(0);
    expect(Number.isFinite(transform.scale)).toBe(true);
  });

  it('opens all 4 doors symmetrically outward with glass, mirrors, beltline moldings & door cards, keeps pillars/seats/wheels fixed, and closes cleanly', () => {
    const source = loadUrusSeSource();
    const rig = createLamborghiniUrusSeDoorRig(source, '/storage/models/lamborghini-urus-se.usdz');
    expect(rig).not.toBeNull();

    const pivotFL = source.getObjectByName('lambo_urus_se_door_pivot_FL');
    const pivotFR = source.getObjectByName('lambo_urus_se_door_pivot_FR');
    const pivotRL = source.getObjectByName('lambo_urus_se_door_pivot_RL');
    const pivotRR = source.getObjectByName('lambo_urus_se_door_pivot_RR');
    expect(pivotFL).toBeDefined();
    expect(pivotFR).toBeDefined();
    expect(pivotRL).toBeDefined();
    expect(pivotRR).toBeDefined();

    for (const key of ['FL', 'FR', 'RL', 'RR'] as const) {
      expect(
        findFirstMesh(
          source,
          (m) => m.name.startsWith(`lambo_urus_se_door_${key}_`) && /Paint_Material1_0$/.test(m.name),
        ),
      ).toBeDefined();
      expect(
        findFirstMesh(
          source,
          (m) => m.name.startsWith(`lambo_urus_se_door_${key}_`) && /Coloured_Material1_0$/.test(m.name),
        ),
      ).toBeDefined();
      expect(
        findFirstMesh(
          source,
          (m) => m.name.startsWith(`lambo_urus_se_door_${key}_`) && /Window_Material1_0$/.test(m.name),
        ),
      ).toBeDefined();
      expect(
        findFirstMesh(
          source,
          (m) => m.name.startsWith(`lambo_urus_se_door_${key}_`) && /InteriorB_Material1_0$/.test(m.name),
        ),
      ).toBeDefined();
    }

    // Verify zero stray horizontal beltline trim remains on BODY across the front & rear door openings
    const bodyColoured = findFirstMesh(
      source,
      (m) => !m.name.startsWith('lambo_urus_se_door_') && /Coloured_Material1_0$/.test(m.name),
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
      if (absX >= 8.15 && cy >= 11.2 && cy <= 11.9 && cz >= -1.2 && cz <= 6.2) {
        strayFrontBeltTris++;
      }
      if (absX >= 7.8 && cy >= 11.7 && cy <= 12.4 && cz >= -11.0 && cz <= -3.7) {
        strayRearBeltTris++;
      }
    }
    expect(strayFrontBeltTris).toBe(0);
    expect(strayRearBeltTris).toBe(0);

    const doorFL = findFirstMesh(
      source,
      (m) => m.name.startsWith('lambo_urus_se_door_FL_') && /Paint_Material1_0$/.test(m.name),
    )!;
    const doorFR = findFirstMesh(
      source,
      (m) => m.name.startsWith('lambo_urus_se_door_FR_') && /Paint_Material1_0$/.test(m.name),
    )!;
    const doorRL = findFirstMesh(
      source,
      (m) => m.name.startsWith('lambo_urus_se_door_RL_') && /Paint_Material1_0$/.test(m.name),
    )!;
    const doorRR = findFirstMesh(
      source,
      (m) => m.name.startsWith('lambo_urus_se_door_RR_') && /Paint_Material1_0$/.test(m.name),
    )!;
    const bodyPaint = findFirstMesh(
      source,
      (m) => !m.name.startsWith('lambo_urus_se_door_') && /Paint_Material1_0$/.test(m.name),
    )!;
    const seats = findFirstMesh(source, (m) => /InteriorTillingC_4e0ecd8_0$/.test(m.name))!;
    const wheel = findFirstMesh(source, (m) => /Wheel1A_3D_3DWh_3aa3b78_0$/.test(m.name))!;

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

  it('repaints body & all 4 doors in sync, clears dark caliper texture for vibrant recoloring, binds seat leather, and leaves wheels & cached source untouched', () => {
    const rawSource = loadUrusSeSource();
    const rawPaintMat = findFirstMesh(rawSource, (m) => /Paint_Material1_0$/.test(m.name))
      ?.material as MeshPhysicalMaterial;
    const rawBodyHex = rawPaintMat.color.getHexString();

    const scene = rawSource.clone(true);
    const mapped = cloneAndPrepareMaterials(scene, URUS_SE_MATERIAL_RULES);
    const rig = createLamborghiniUrusSeDoorRig(scene, '/storage/models/lamborghini-urus-se.usdz');
    expect(rig).not.toBeNull();

    expect(mapped.roleMaterials.BODY_PAINT).toHaveLength(1);
    expect(mapped.roleMaterials.BRAKE_CALIPER).toHaveLength(4);
    expect(mapped.roleMaterials.SEAT_LEATHER).toHaveLength(1);
    expect(mapped.roleMaterials.TAILLIGHT).toHaveLength(1);
    expect(mapped.roleMaterials.WHEEL_RIM).toHaveLength(0);

    for (const caliperMat of mapped.roleMaterials.BRAKE_CALIPER) {
      expect(caliperMat.map).toBeNull();
    }

    stepPaintInterpolation(
      mapped.roleMaterials.BODY_PAINT[0],
      { hexColor: '#184A8C', finish: 'Metallic' },
      0.016,
      true,
    );
    for (const caliperMat of mapped.roleMaterials.BRAKE_CALIPER) {
      stepAccentColorInterpolation(caliperMat, '#E8B500', 0.016, true);
      expect(caliperMat.color.getHexString()).toBe('e8b500');
    }
    stepAccentColorInterpolation(mapped.roleMaterials.SEAT_LEATHER[0], '#6E1423', 0.016, true);
    expect(mapped.roleMaterials.SEAT_LEATHER[0].color.getHexString()).toBe('6e1423');

    // All 4 sliced doors share the cloned BODY_PAINT material with DoubleSide enabled and repaint in sync
    for (const key of ['FL', 'FR', 'RL', 'RR'] as const) {
      const doorPaintMat = findFirstMesh(
        scene,
        (m) => m.name.startsWith(`lambo_urus_se_door_${key}_`) && /Paint_Material1_0$/.test(m.name),
      )?.material as MeshPhysicalMaterial;
      expect(doorPaintMat.color.getHexString()).toBe('184a8c');
      expect(doorPaintMat.side).toBe(DoubleSide);

      const doorInteriorMat = findFirstMesh(
        scene,
        (m) => m.name.startsWith(`lambo_urus_se_door_${key}_`) && /InteriorB_Material1_0$/.test(m.name),
      )?.material as MeshPhysicalMaterial;
      expect(doorInteriorMat.side).toBe(DoubleSide);
    }

    // Cached USDLoader source stays untouched (both color & FrontSide culling)
    expect(rawPaintMat.color.getHexString()).toBe(rawBodyHex);
    expect(rawPaintMat.side).toBe(FrontSide);

    rig!.dispose?.();
    for (const mat of mapped.clonedMaterials) mat.dispose();
  });

  it('enables DoubleSide on cloned Urus SE door paint, interior & coloured trim and prevents B-pillar sawtooth vertices without mutating source', () => {
    const rawSource = loadUrusSeSource();
    const rawPaintMat = findFirstMesh(rawSource, (m) => /Paint_Material1_0$/.test(m.name))
      ?.material as MeshPhysicalMaterial;
    const rawInteriorMat = findFirstMesh(rawSource, (m) => /InteriorB_Material1_0$/.test(m.name))
      ?.material as MeshPhysicalMaterial;
    const rawColouredMat = findFirstMesh(rawSource, (m) => /Coloured_Material1_0$/.test(m.name))
      ?.material as MeshPhysicalMaterial;
    expect(rawPaintMat.side).toBe(FrontSide);
    expect(rawInteriorMat.side).toBe(FrontSide);
    expect(rawColouredMat.side).toBe(FrontSide);

    const scene = rawSource.clone(true);
    const rig = createLamborghiniUrusSeDoorRig(scene, '/storage/models/lamborghini-urus-se.usdz');
    expect(rig).not.toBeNull();
    scene.updateMatrixWorld(true);

    const v = new Vector3();
    for (const key of ['FL', 'FR', 'RL', 'RR'] as const) {
      const doorPaintMat = findFirstMesh(
        scene,
        (m) => m.name.startsWith(`lambo_urus_se_door_${key}_`) && /Paint_Material1_0$/.test(m.name),
      )?.material as MeshPhysicalMaterial;
      const doorInteriorMesh = findFirstMesh(
        scene,
        (m) => m.name.startsWith(`lambo_urus_se_door_${key}_`) && /InteriorB_Material1_0$/.test(m.name),
      )!;
      const doorInteriorMat = doorInteriorMesh.material as MeshPhysicalMaterial;
      const doorColouredMat = findFirstMesh(
        scene,
        (m) => m.name.startsWith(`lambo_urus_se_door_${key}_`) && /Coloured_Material1_0$/.test(m.name),
      )?.material as MeshPhysicalMaterial;
      expect(doorPaintMat.side).toBe(DoubleSide);
      expect(doorInteriorMat.side).toBe(DoubleSide);
      expect(doorColouredMat.side).toBe(DoubleSide);

      const pos = doorInteriorMesh.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(doorInteriorMesh.matrixWorld);
        if (key === 'FL' || key === 'FR') {
          expect(v.z).toBeGreaterThanOrEqual(-0.00186);
        } else {
          expect(v.z).toBeLessThanOrEqual(-0.00219);
        }
      }
    }

    expect(rawPaintMat.side).toBe(FrontSide);
    expect(rawInteriorMat.side).toBe(FrontSide);
    expect(rawColouredMat.side).toBe(FrontSide);
    rig!.dispose?.();
  });

  it('prevents sill and B-pillar floor bleed-through and leaves zero upward sill deck triangles on open doors', () => {
    const source = loadUrusSeSource();
    const rig = createLamborghiniUrusSeDoorRig(source, '/storage/models/lamborghini-urus-se.usdz');
    expect(rig).not.toBeNull();

    rig!.step(true, 0.016, true);
    source.updateMatrixWorld(true);

    const bodyMeshes: Mesh[] = [];
    source.traverse((obj) => {
      if (obj instanceof Mesh && obj.visible && !obj.name.startsWith('lambo_urus_se_door_')) {
        bodyMeshes.push(obj);
      }
    });

    const raycaster = new Raycaster();
    const origin = new Vector3();
    const down = new Vector3(0, -1, 0);
    let sillHoles = 0;

    for (const sideSign of [-1, 1] as const) {
      for (let xAbs = 7.0; xAbs <= 8.501; xAbs += 0.25) {
        for (let zMm = -10.5; zMm <= 8.501; zMm += 0.25) {
          origin.set((sideSign * xAbs) / 1000, 0.012, zMm / 1000);
          raycaster.set(origin, down);
          if (raycaster.intersectObjects(bodyMeshes, false).length === 0) {
            sillHoles++;
          }
        }
      }
    }
    expect(sillHoles).toBe(0);

    const v0 = new Vector3();
    const v1 = new Vector3();
    const v2 = new Vector3();
    const e1 = new Vector3();
    const e2 = new Vector3();
    const normal = new Vector3();
    let stolenUpwardSillTris = 0;

    source.traverse((obj) => {
      if (
        !(obj instanceof Mesh) ||
        !obj.name.startsWith('lambo_urus_se_door_') ||
        !/InteriorB_Material1_0$/i.test(obj.name)
      ) {
        return;
      }
      const pos = obj.geometry.getAttribute('position');
      const idx = obj.geometry.index?.array;
      const triCount = Math.floor((idx ? idx.length : pos.count) / 3);
      for (let t = 0; t < triCount; t++) {
        const i0 = idx ? idx[t * 3] : t * 3;
        const i1 = idx ? idx[t * 3 + 1] : t * 3 + 1;
        const i2 = idx ? idx[t * 3 + 2] : t * 3 + 2;
        v0.fromBufferAttribute(pos, i0).applyMatrix4(obj.matrixWorld);
        v1.fromBufferAttribute(pos, i1).applyMatrix4(obj.matrixWorld);
        v2.fromBufferAttribute(pos, i2).applyMatrix4(obj.matrixWorld);
        e1.subVectors(v1, v0);
        e2.subVectors(v2, v0);
        normal.crossVectors(e1, e2).normalize();
        const cyMm = ((v0.y + v1.y + v2.y) / 3) * 1000;
        if (cyMm <= 4.42 && normal.y > 0.5) {
          stolenUpwardSillTris++;
        }
      }
    });
    expect(stolenUpwardSillTris).toBe(0);

    rig!.dispose?.();
  }, 60000);

  it('keeps front and rear door armrests on moving doors with zero mid-card red bleed-through while keeping dash endcaps on BODY', () => {
    const source = loadUrusSeSource();
    const rig = createLamborghiniUrusSeDoorRig(source, '/storage/models/lamborghini-urus-se.usdz');
    expect(rig).not.toBeNull();
    source.updateMatrixWorld(true);

    const hasCentroidInBox = (
      predicate: (m: Mesh) => boolean,
      side: 'left' | 'right' | 'any',
      minAbsX: number,
      maxAbsX: number,
      minY: number,
      maxY: number,
      minZ: number,
      maxZ: number,
    ): boolean => {
      const a = new Vector3();
      const b = new Vector3();
      const c = new Vector3();
      let found = false;
      source.traverse((obj) => {
        if (found || !(obj instanceof Mesh) || !predicate(obj)) return;
        const pos = obj.geometry.getAttribute('position');
        const idx = obj.geometry.index?.array;
        const triCount = Math.floor((idx ? idx.length : pos.count) / 3);
        for (let t = 0; t < triCount; t++) {
          const i0 = idx ? idx[t * 3] : t * 3;
          const i1 = idx ? idx[t * 3 + 1] : t * 3 + 1;
          const i2 = idx ? idx[t * 3 + 2] : t * 3 + 2;
          a.fromBufferAttribute(pos, i0).applyMatrix4(obj.matrixWorld);
          b.fromBufferAttribute(pos, i1).applyMatrix4(obj.matrixWorld);
          c.fromBufferAttribute(pos, i2).applyMatrix4(obj.matrixWorld);
          const xMm = ((a.x + b.x + c.x) / 3) * 1000;
          if (side === 'left' && xMm <= 0) continue;
          if (side === 'right' && xMm >= 0) continue;
          const absX = Math.abs(xMm);
          const yMm = ((a.y + b.y + c.y) / 3) * 1000;
          const zMm = ((a.z + b.z + c.z) / 3) * 1000;
          if (
            absX >= minAbsX &&
            absX <= maxAbsX &&
            yMm >= minY &&
            yMm <= maxY &&
            zMm >= minZ &&
            zMm <= maxZ
          ) {
            found = true;
            break;
          }
        }
      });
      return found;
    };

    for (const key of ['FL', 'FR'] as const) {
      const side = key === 'FL' ? 'left' : 'right';
      expect(
        hasCentroidInBox(
          (m) => m.name.startsWith(`lambo_urus_se_door_${key}_`) && /InteriorB_Material1_0$/i.test(m.name),
          side,
          6.86,
          7.03,
          8.3,
          9.6,
          0.15,
          5.45,
        ),
      ).toBe(true);
      expect(
        hasCentroidInBox(
          (m) => m.name.startsWith(`lambo_urus_se_door_${key}_`) && /InteriorB_Material1_0$/i.test(m.name),
          'any',
          6.35,
          7.03,
          9.3,
          10.4,
          5.55,
          8.0,
        ),
      ).toBe(false);
    }

    for (const key of ['RL', 'RR'] as const) {
      const side = key === 'RL' ? 'left' : 'right';
      expect(
        hasCentroidInBox(
          (m) => m.name.startsWith(`lambo_urus_se_door_${key}_`) && /InteriorB_Material1_0$/i.test(m.name),
          side,
          6.72,
          6.98,
          8.3,
          9.65,
          -9.8,
          -4.5,
        ),
      ).toBe(true);
    }

    expect(
      hasCentroidInBox(
        (m) => !m.name.startsWith('lambo_urus_se_door_') && /InteriorB_Material1_0$/i.test(m.name),
        'any',
        6.35,
        7.03,
        9.3,
        10.4,
        5.55,
        8.0,
      ),
    ).toBe(true);

    const flMeshes: Mesh[] = [];
    const rlMeshes: Mesh[] = [];
    source.traverse((obj) => {
      if (!(obj instanceof Mesh)) return;
      if (obj.name.startsWith('lambo_urus_se_door_FL_')) flMeshes.push(obj);
      if (obj.name.startsWith('lambo_urus_se_door_RL_')) rlMeshes.push(obj);
    });

    const raycaster = new Raycaster();
    const origin = new Vector3();
    const rightDir = new Vector3(1, 0, 0);
    let flPaintBleed = 0;
    for (let zMm = -0.2; zMm <= 7.501; zMm += 0.4) {
      for (let yMm = 5.0; yMm <= 10.801; yMm += 0.4) {
        origin.set(0.0055, yMm / 1000, zMm / 1000);
        raycaster.set(origin, rightDir);
        const hits = raycaster.intersectObjects(flMeshes, false);
        if (hits[0] && /Paint_Material1_0$/i.test(hits[0].object.name)) {
          flPaintBleed++;
        }
      }
    }

    let rlPaintBleed = 0;
    for (let zMm = -8.6; zMm <= -2.999; zMm += 0.4) {
      for (let yMm = 5.0; yMm <= 11.001; yMm += 0.4) {
        origin.set(0.0055, yMm / 1000, zMm / 1000);
        raycaster.set(origin, rightDir);
        const hits = raycaster.intersectObjects(rlMeshes, false);
        if (hits[0] && /Paint_Material1_0$/i.test(hits[0].object.name)) {
          rlPaintBleed++;
        }
      }
    }
    for (let zMm = -9.6; zMm <= -4.5; zMm += 0.4) {
      for (let yMm = 7.8; yMm <= 9.601; yMm += 0.4) {
        origin.set(0.0055, yMm / 1000, zMm / 1000);
        raycaster.set(origin, rightDir);
        const hits = raycaster.intersectObjects(rlMeshes, false);
        if (hits[0] && /Paint_Material1_0$/i.test(hits[0].object.name)) {
          rlPaintBleed++;
        }
      }
    }

    expect(flPaintBleed).toBe(0);
    expect(rlPaintBleed).toBe(0);
    rig!.dispose?.();
  });

  it('moves rear door BadgeB emblem and upper tweeter with RL/RR while keeping sill scuff plates on BODY', () => {
    const source = loadUrusSeSource();
    const rig = createLamborghiniUrusSeDoorRig(source, '/storage/models/lamborghini-urus-se.usdz');
    expect(rig).not.toBeNull();
    source.updateMatrixWorld(true);

    const v = new Vector3();
    for (const key of ['RL', 'RR'] as const) {
      const badgeMesh = findFirstMesh(
        source,
        (m) => m.name.startsWith(`lambo_urus_se_door_${key}_`) && /BadgeB_Material1_0$/i.test(m.name),
      );
      expect(badgeMesh).toBeDefined();
      const idx = badgeMesh!.geometry.index?.array;
      const pos = badgeMesh!.geometry.getAttribute('position');
      const triCount = Math.floor((idx ? idx.length : pos.count) / 3);
      expect(triCount).toBe(86);
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(badgeMesh!.matrixWorld);
        expect(Math.abs(v.x) * 1000).toBeGreaterThanOrEqual(9.5);
      }

      const grilleMesh = findFirstMesh(
        source,
        (m) =>
          m.name.startsWith(`lambo_urus_se_door_${key}_`) &&
          /GrilleNoAlpha7A_Material1_0$/i.test(m.name),
      );
      expect(grilleMesh).toBeDefined();
      const gPos = grilleMesh!.geometry.getAttribute('position');
      let hasUpperTweeter = false;
      for (let i = 0; i < gPos.count; i++) {
        v.fromBufferAttribute(gPos, i).applyMatrix4(grilleMesh!.matrixWorld);
        const yMm = v.y * 1000;
        const zMm = v.z * 1000;
        if (yMm >= 9.9 && yMm <= 10.7 && zMm >= -3.3 && zMm <= -2.7) {
          hasUpperTweeter = true;
          break;
        }
      }
      expect(hasUpperTweeter).toBe(true);
    }

    const bodyBadge = findFirstMesh(
      source,
      (m) => !m.name.startsWith('lambo_urus_se_door_') && /BadgeB_Material1_0$/i.test(m.name),
    )!;
    expect(bodyBadge).toBeDefined();
    const bPos = bodyBadge.geometry.getAttribute('position');
    let hasFrontScuff = false;
    let hasRearScuff = false;
    for (let i = 0; i < bPos.count; i++) {
      v.fromBufferAttribute(bPos, i).applyMatrix4(bodyBadge.matrixWorld);
      const absX = Math.abs(v.x) * 1000;
      const yMm = v.y * 1000;
      const zMm = v.z * 1000;
      expect(absX < 9.5 || zMm > -7.0).toBe(true);
      if (absX >= 8.35 && absX <= 8.55 && yMm >= 3.8 && yMm <= 4.05) {
        if (zMm >= 2.0 && zMm <= 6.5) hasFrontScuff = true;
        if (zMm >= -6.6 && zMm <= -4.3) hasRearScuff = true;
      }
    }
    expect(hasFrontScuff).toBe(true);
    expect(hasRearScuff).toBe(true);
    rig!.dispose?.();
  });

  it('targets DoubleSide to moving doors, BODY Base_Material1_0, BODY InteriorB_Material1_0, BODY Coloured_Material1_0, and transparent Window depthWrite=false while keeping raw source intact', () => {
    const rawSource = loadUrusSeSource();
    const rawBaseMats: Material[] = [];
    const rawInteriorMats: Material[] = [];
    const rawColouredMat = findFirstMesh(rawSource, (m) => /Coloured_Material1_0$/i.test(m.name))!
      .material as Material;
    expect(rawColouredMat.side).toBe(FrontSide);
    rawSource.traverse((obj) => {
      if (obj instanceof Mesh && /Base_Material1_0$/i.test(obj.name)) {
        const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        if (mat) rawBaseMats.push(mat);
      }
      if (obj instanceof Mesh && /InteriorB_Material1_0$/i.test(obj.name)) {
        const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        if (mat) rawInteriorMats.push(mat);
      }
    });
    expect(rawBaseMats.length).toBeGreaterThan(0);
    expect(rawInteriorMats.length).toBeGreaterThan(0);
    for (const mat of rawBaseMats) expect(mat.side).toBe(FrontSide);
    for (const mat of rawInteriorMats) expect(mat.side).toBe(FrontSide);

    const scene = rawSource.clone(true);
    const rig = createLamborghiniUrusSeDoorRig(scene, '/storage/models/lamborghini-urus-se.usdz');
    expect(rig).not.toBeNull();
    scene.updateMatrixWorld(true);

    const bodyInterior = findFirstMesh(
      scene,
      (m) => !m.name.startsWith('lambo_urus_se_door_') && /InteriorB_Material1_0$/i.test(m.name),
    )!;
    const bodyColoured = findFirstMesh(
      scene,
      (m) => !m.name.startsWith('lambo_urus_se_door_') && /Coloured_Material1_0$/i.test(m.name),
    )!;
    expect((bodyInterior.material as Material).side).toBe(DoubleSide);
    expect((bodyColoured.material as Material).side).toBe(DoubleSide);
    expect(rawColouredMat.side).toBe(FrontSide);

    scene.traverse((obj) => {
      if (obj instanceof Mesh && !obj.name.startsWith('lambo_urus_se_door_') && /Base_Material1_0$/i.test(obj.name)) {
        const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        expect(mat?.side).toBe(DoubleSide);
      }
    });

    // Front door cards stop cleanly at maxZ <= 8.35mm and keep dash endcap (|X| < 7.0 at cz > 5.5) on BODY
    const v = new Vector3();
    for (const key of ['FL', 'FR'] as const) {
      const card = findFirstMesh(
        scene,
        (m) => m.name.startsWith(`lambo_urus_se_door_${key}_`) && /InteriorB_Material1_0$/i.test(m.name),
      )!;
      expect(card).toBeDefined();
      const pos = card.geometry.getAttribute('position');
      const idx = card.geometry.index?.array;
      const triCount = Math.floor((idx ? idx.length : pos.count) / 3);
      for (let t = 0; t < triCount; t++) {
        let triMaxZ = -Infinity;
        let triCz = 0;
        let triMinAbsX = Infinity;
        for (let k = 0; k < 3; k++) {
          const vi = idx ? idx[t * 3 + k] : t * 3 + k;
          v.fromBufferAttribute(pos, vi).applyMatrix4(card.matrixWorld);
          const xMm = Math.abs(v.x) * 1000;
          const zMm = v.z * 1000;
          if (zMm > triMaxZ) triMaxZ = zMm;
          if (xMm < triMinAbsX) triMinAbsX = xMm;
          triCz += zMm / 3;
        }
        expect(triMaxZ).toBeLessThanOrEqual(8.3501);
        if (triCz > 5.5) {
          expect(triMinAbsX).toBeGreaterThanOrEqual(6.9999);
        }
      }
    }

    for (const mat of rawBaseMats) expect(mat.side).toBe(FrontSide);
    for (const mat of rawInteriorMats) expect(mat.side).toBe(FrontSide);
    rig!.dispose?.();
  });
});
