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
import { createToyotaLandCruiser300DoorRig } from './toyotaLandCruiser300DoorRig';
import { computeNormalizedCarTransform } from '../porsche/modelUtils';
import {
  cloneAndPrepareMaterials,
  stepAccentColorInterpolation,
  stepPaintInterpolation,
} from '../../../engine/paintEngine';

const LC300_USDZ_BYTES = Uint8Array.from(
  readFileSync(
    new URL('../../../../../../storage/models/toyota-land-cruiser-300.usdz', import.meta.url),
  ),
);

const LC300_MATERIAL_RULES = [
  {
    semanticRole: 'BodyPaint',
    targetMaterialPattern: 'T_MI_1350010001_044_0$',
    useRegex: true,
    defaultHexColor: '#F1EFE8',
  },
  {
    semanticRole: 'BrakeCaliper',
    targetMaterialPattern: '^T_polySurface(?:9|10|11|12|13|14|16|20)_T_MI_Change_Brake_002_0$',
    useRegex: true,
    defaultHexColor: '#8C9096',
  },
  {
    semanticRole: 'WheelRim',
    targetMaterialPattern: 'MI_ChangeA_Rim_002_0$',
    useRegex: true,
    defaultHexColor: '#B8BDC4',
  },
  {
    semanticRole: 'SeatLeather',
    targetMaterialPattern:
      '^T_SM_Body_101_SM_Body_101_MI_Cabin_A_(?:013|015|016|019)_T_MI_Cabin_Leather_A_008_0$',
    useRegex: true,
    defaultHexColor: '#2B2826',
  },
  {
    semanticRole: 'Headlight',
    targetMaterialPattern: 'T_SM_Light_F_101_.*_T_MI_Light_011_0$',
    useRegex: true,
    defaultHexColor: '#FFFFFF',
  },
  {
    semanticRole: 'Taillight',
    targetMaterialPattern: '(?:T_SM_Light_B_101|T_SK_Trunk_101).*_phong1_0$',
    useRegex: true,
    defaultHexColor: '#FF2400',
  },
];

function loadLandCruiserSource() {
  const buffer = LC300_USDZ_BYTES.slice().buffer;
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

describe('Toyota Land Cruiser 300 4-door hinged rig & forward transform', () => {
  it('writes opaque dash and cowl depth before glass while preserving alpha cutouts and the loader cache', () => {
    const source = loadLandCruiserSource();
    const scene = source.clone(true);
    const rig = createToyotaLandCruiser300DoorRig(scene, '/storage/models/toyota-land-cruiser-300.usdz')!;
    const stem = 'T_SM_Body_101_SM_Body_101_MI_Cabin_A_';
    for (const id of ['012', '014', '026']) {
      const name = `${stem}${id}_T_MI_Cabin_A_008_0`;
      const original = findFirstMesh(source, (mesh) => mesh.name === name)!.material as MeshPhysicalMaterial;
      const prepared = findFirstMesh(scene, (mesh) => mesh.name === name)!.material as MeshPhysicalMaterial;
      expect(original.transparent).toBe(true);
      expect(prepared).toMatchObject({ transparent: false, depthWrite: true, alphaTest: 0.5 });
      expect(prepared.map).toBe(original.map);
    }
    for (const id of ['009', '010']) {
      const name = `${stem}${id}_T_MI_Glass_011_0`;
      const glass = findFirstMesh(scene, (mesh) => mesh.name === name)!;
      scene.updateMatrixWorld(true);
      const closed = glass.matrixWorld.clone();
      rig.step(true, 0, true);
      scene.updateMatrixWorld(true);
      expect(glass.matrixWorld.equals(closed)).toBe(true);
      expect(glass.material).toMatchObject({ opacity: 0.25, transparent: true });
    }
    rig.dispose?.();
  });

  it('returns null for non-Land-Cruiser assets so all other rigs remain isolated', () => {
    const source = loadLandCruiserSource();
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
      '/storage/models/poc-coupe.glb',
    ]) {
      expect(createToyotaLandCruiser300DoorRig(source.clone(true), otherUrl)).toBeNull();
    }
  });

  it('keeps Land Cruiser 300 +Z forward orientation without extra Y rotation', () => {
    const source = loadLandCruiserSource();
    const transform = computeNormalizedCarTransform(
      source,
      4.5,
      '/storage/models/toyota-land-cruiser-300.usdz',
    );
    expect(transform.rotationY).toBe(0);
    expect(transform.scale).toBeGreaterThan(0);
    expect(Number.isFinite(transform.scale)).toBe(true);
  });

  it('opens all 4 doors symmetrically outward with front wing mirrors, keeps body/wheels/seats stationary, and closes cleanly', () => {
    const source = loadLandCruiserSource();
    const rig = createToyotaLandCruiser300DoorRig(
      source,
      '/storage/models/toyota-land-cruiser-300.usdz',
    );
    expect(rig).not.toBeNull();

    const pivotFL = source.getObjectByName('toyota_lc300_door_pivot_FL');
    const pivotFR = source.getObjectByName('toyota_lc300_door_pivot_FR');
    const pivotRL = source.getObjectByName('toyota_lc300_door_pivot_RL');
    const pivotRR = source.getObjectByName('toyota_lc300_door_pivot_RR');
    expect(pivotFL).toBeDefined();
    expect(pivotFR).toBeDefined();
    expect(pivotRL).toBeDefined();
    expect(pivotRR).toBeDefined();

    const doorFL = findFirstMesh(
      source,
      (m) => /^T_SK_Door_FL_101_/.test(m.name) && /_044_0$/.test(m.name),
    )!;
    const doorFR = findFirstMesh(
      source,
      (m) => /^T_SK_Door_FR_101_/.test(m.name) && /_044_0$/.test(m.name),
    )!;
    const doorRL = findFirstMesh(
      source,
      (m) => /^T_SK_Door_BL_101_/.test(m.name) && /_044_0$/.test(m.name),
    )!;
    const doorRR = findFirstMesh(
      source,
      (m) => /^T_SK_Door_BR_101_/.test(m.name) && /_044_0$/.test(m.name),
    )!;
    const mirrorL = findFirstMesh(source, (m) => /^T_SM_SideMirror_L_101_/.test(m.name))!;
    const mirrorR = findFirstMesh(source, (m) => /^T_SM_SideMirror_R_101_/.test(m.name))!;
    const bodyPaint = findFirstMesh(
      source,
      (m) => /^T_SM_Body_101_/.test(m.name) && /_044_0$/.test(m.name),
    )!;
    const wheelRim = findFirstMesh(source, (m) => /MI_ChangeA_Rim_002_0$/.test(m.name))!;
    const seats = findFirstMesh(source, (m) => /MI_Cabin_A_013_T_MI_Cabin_Leather_A_008_0$/.test(m.name))!;

    expect(doorFL).toBeDefined();
    expect(doorFR).toBeDefined();
    expect(doorRL).toBeDefined();
    expect(doorRR).toBeDefined();
    expect(mirrorL).toBeDefined();
    expect(mirrorR).toBeDefined();

    source.updateMatrixWorld(true);
    const closedFL = new Box3().setFromObject(doorFL).getCenter(new Vector3());
    const closedFR = new Box3().setFromObject(doorFR).getCenter(new Vector3());
    const closedRL = new Box3().setFromObject(doorRL).getCenter(new Vector3());
    const closedRR = new Box3().setFromObject(doorRR).getCenter(new Vector3());
    const closedMirrorL = new Box3().setFromObject(mirrorL).getCenter(new Vector3());
    const closedMirrorR = new Box3().setFromObject(mirrorR).getCenter(new Vector3());
    const closedBody = new Box3().setFromObject(bodyPaint).getCenter(new Vector3());
    const closedWheel = new Box3().setFromObject(wheelRim).getCenter(new Vector3());
    const closedSeats = new Box3().setFromObject(seats).getCenter(new Vector3());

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
    const openMirrorL = new Box3().setFromObject(mirrorL).getCenter(new Vector3());
    const openMirrorR = new Box3().setFromObject(mirrorR).getCenter(new Vector3());
    const openBody = new Box3().setFromObject(bodyPaint).getCenter(new Vector3());
    const openWheel = new Box3().setFromObject(wheelRim).getCenter(new Vector3());
    const openSeats = new Box3().setFromObject(seats).getCenter(new Vector3());

    // All 4 doors & both front wing mirrors swing outward symmetrically
    expect(openFL.x).toBeGreaterThan(closedFL.x + 0.002);
    expect(openRL.x).toBeGreaterThan(closedRL.x + 0.002);
    expect(openFR.x).toBeLessThan(closedFR.x - 0.002);
    expect(openRR.x).toBeLessThan(closedRR.x - 0.002);
    expect(openMirrorL.x).toBeGreaterThan(closedMirrorL.x + 0.001);
    expect(openMirrorR.x).toBeLessThan(closedMirrorR.x - 0.001);
    expect(openFL.x - closedFL.x).toBeCloseTo(closedFR.x - openFR.x, 4);
    expect(openRL.x - closedRL.x).toBeCloseTo(closedRR.x - openRR.x, 4);

    // Body, wheels & seats remain stationary
    expect(openBody.distanceTo(closedBody)).toBeLessThan(1e-5);
    expect(openWheel.distanceTo(closedWheel)).toBeLessThan(1e-5);
    expect(openSeats.distanceTo(closedSeats)).toBeLessThan(1e-5);

    // Close cleanly
    rig!.step(false, 0.016, true);
    source.updateMatrixWorld(true);
    expect(Math.abs(pivotFL!.rotation.y)).toBeLessThan(1e-5);
    expect(Math.abs(pivotFR!.rotation.y)).toBeLessThan(1e-5);
    expect(Math.abs(pivotRL!.rotation.y)).toBeLessThan(1e-5);
    expect(Math.abs(pivotRR!.rotation.y)).toBeLessThan(1e-5);
    expect(new Box3().setFromObject(doorFL).getCenter(new Vector3()).distanceTo(closedFL)).toBeLessThan(1e-5);
    expect(new Box3().setFromObject(doorRR).getCenter(new Vector3()).distanceTo(closedRR)).toBeLessThan(1e-5);

    rig!.dispose?.();
  }, 15000);

  it('syncs BodyPaint across body & all 4 doors, binds 8 brake calipers (excluding 4 rotors), 4 wheel rims & opaque 3-row seats without mutating cached source', () => {
    const rawSource = loadLandCruiserSource();
    const rawPaintMat = findFirstMesh(rawSource, (m) => /T_MI_1350010001_044_0$/.test(m.name))
      ?.material as MeshPhysicalMaterial;
    const rawBodyHex = rawPaintMat.color.getHexString();

    const scene = rawSource.clone(true);
    const mapped = cloneAndPrepareMaterials(scene, LC300_MATERIAL_RULES);
    const rig = createToyotaLandCruiser300DoorRig(
      scene,
      '/storage/models/toyota-land-cruiser-300.usdz',
    );
    expect(rig).not.toBeNull();

    expect(mapped.roleMaterials.BODY_PAINT.length).toBeGreaterThanOrEqual(12);
    expect(mapped.roleMaterials.BRAKE_CALIPER).toHaveLength(8);
    expect(mapped.roleMaterials.WHEEL_RIM).toHaveLength(4);
    expect(mapped.roleMaterials.SEAT_LEATHER).toHaveLength(4);
    expect(mapped.roleMaterials.HEADLIGHT).toHaveLength(1);
    expect(mapped.roleMaterials.TAILLIGHT).toHaveLength(2);

    // Cloned SeatLeather restored to opaque solid PBR without dark baked map
    for (const seatMat of mapped.roleMaterials.SEAT_LEATHER) {
      expect(seatMat.transparent).toBe(false);
      expect(seatMat.opacity).toBe(1);
      expect(seatMat.map).toBeNull();
    }
    for (const calMat of mapped.roleMaterials.BRAKE_CALIPER) {
      expect(calMat.map).toBeNull();
    }
    for (const rimMat of mapped.roleMaterials.WHEEL_RIM) {
      expect(rimMat.map).toBeNull();
    }

    for (const mat of mapped.roleMaterials.BODY_PAINT) {
      stepPaintInterpolation(mat, { hexColor: '#182F4E', finish: 'Metallic' }, 0.016, true);
    }
    for (const mat of mapped.roleMaterials.BRAKE_CALIPER) {
      stepAccentColorInterpolation(mat, '#E8B500', 0.016, true);
      expect(mat.color.getHexString()).toBe('e8b500');
    }
    for (const mat of mapped.roleMaterials.WHEEL_RIM) {
      stepAccentColorInterpolation(mat, '#C5A059', 0.016, true);
      expect(mat.color.getHexString()).toBe('c5a059');
    }
    for (const mat of mapped.roleMaterials.SEAT_LEATHER) {
      stepAccentColorInterpolation(mat, '#6E1423', 0.016, true);
      expect(mat.color.getHexString()).toBe('6e1423');
    }

    // Verify painted panels on all 4 doors updated in sync, while brake rotor polySurface19 stays untouched
    for (const code of ['FL', 'FR', 'BL', 'BR'] as const) {
      const doorPaint = findFirstMesh(
        scene,
        (m) => new RegExp(`^T_SK_Door_${code}_101_.*_044_0$`).test(m.name),
      )?.material as MeshPhysicalMaterial;
      expect(doorPaint.color.getHexString()).toBe('182f4e');
    }
    const rotorMat = findFirstMesh(
      scene,
      (m) => m.name === 'T_polySurface19_T_MI_Change_Brake_002_0',
    )?.material as MeshPhysicalMaterial;
    expect(rotorMat.color.getHexString()).not.toBe('e8b500');

    // Original USDLoader cached source stays untouched
    expect(rawPaintMat.color.getHexString()).toBe(rawBodyHex);

    rig!.dispose?.();
  }, 15000);
});
