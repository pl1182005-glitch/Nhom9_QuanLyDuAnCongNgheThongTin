import { readFileSync } from 'node:fs';
import {
  Box3,
  DoubleSide,
  FrontSide,
  MathUtils,
  Mesh,
  MeshPhysicalMaterial,
  Vector3,
  type Material,
  type Object3D,
} from 'three';
import { USDLoader } from 'three/examples/jsm/loaders/USDLoader.js';
import { describe, expect, it, vi } from 'vitest';
import { createToyotaCamryDoorRig } from './toyotaCamryDoorRig';
import { computeNormalizedCarTransform } from '../porsche/modelUtils';
import {
  cloneAndPrepareMaterials,
  stepAccentColorInterpolation,
  stepPaintInterpolation,
} from '../../../engine/paintEngine';

const CAMRY_USDZ_BYTES = Uint8Array.from(
  readFileSync(new URL('../../../../../../storage/models/toyota-camry-hev.usdz', import.meta.url)),
);

const CAMRY_MATERIAL_RULES = [
  {
    semanticRole: 'BodyPaint',
    targetMaterialPattern: '_CarPaint_0$',
    useRegex: true,
    defaultHexColor: '#949EA2',
  },
  {
    semanticRole: 'BrakeCaliper',
    targetMaterialPattern: '_Caliper_0$',
    useRegex: true,
    defaultHexColor: '#737373',
  },
  {
    semanticRole: 'WheelRim',
    targetMaterialPattern: '_Wheel_Alloy_0$',
    useRegex: true,
    defaultHexColor: '#373737',
  },
  {
    semanticRole: 'SeatLeather',
    targetMaterialPattern:
      '(?:_Seat_Letaher_Color_0|_Seat_Dots_0|_ZIP_Decal_0|_Int_Leather_Color_0|_Dash_Leather_Color_0)$',
    useRegex: true,
    defaultHexColor: '#A66821',
  },
  {
    semanticRole: 'Headlight',
    targetMaterialPattern: 'CAMRY_EX_HEADLIGHT_MESH_Decal_Light_0$',
    useRegex: true,
    defaultHexColor: '#FFFFFF',
  },
  {
    semanticRole: 'Taillight',
    targetMaterialPattern: 'CAMRY_EX_TAILLIGHT_MESH_Red_glass_0$',
    useRegex: true,
    defaultHexColor: '#FF2400',
  },
];

function loadCamrySource() {
  const buffer = CAMRY_USDZ_BYTES.slice().buffer;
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

function findObjectByName(root: Object3D, name: string): Object3D | undefined {
  let found: Object3D | undefined;
  root.traverse((obj) => {
    if (!found && obj.name === name) {
      found = obj;
    }
  });
  return found;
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

describe('Toyota Camry HEV 4-door hinged rig & forward transform', () => {
  it('returns null for non-Camry assets so other rigs remain isolated', () => {
    const source = loadCamrySource();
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
      '/storage/models/toyota-gr-supra.usdz',
      '/storage/models/poc-coupe.glb',
    ]) {
      expect(createToyotaCamryDoorRig(source.clone(true), otherUrl)).toBeNull();
    }
  });

  it('keeps Toyota Camry +Z forward orientation without extra Y rotation', () => {
    const source = loadCamrySource();
    const transform = computeNormalizedCarTransform(
      source,
      4.5,
      '/storage/models/toyota-camry-hev.usdz',
    );
    expect(transform.rotationY).toBe(0);
    expect(transform.scale).toBeGreaterThan(0);
    expect(Number.isFinite(transform.scale)).toBe(true);
  });

  it('starts closed, opens all 4 doors symmetrically outward, keeps body/wheels/seats stationary, and closes cleanly', () => {
    const source = loadCamrySource();
    const rig = createToyotaCamryDoorRig(source, '/storage/models/toyota-camry-hev.usdz');
    expect(rig).not.toBeNull();

    const pivotFL = source.getObjectByName('toyota_camry_door_pivot_FL');
    const pivotFR = source.getObjectByName('toyota_camry_door_pivot_FR');
    const pivotRL = source.getObjectByName('toyota_camry_door_pivot_RL');
    const pivotRR = source.getObjectByName('toyota_camry_door_pivot_RR');
    expect(pivotFL).toBeDefined();
    expect(pivotFR).toBeDefined();
    expect(pivotRL).toBeDefined();
    expect(pivotRR).toBeDefined();

    const doorFL = findObjectByName(source, 'CAMRY_EX_FL_DOOR_MESH');
    const doorFR = findObjectByName(source, 'CAMRY_EX_FR_DOOR_MESH');
    const doorRL = findObjectByName(source, 'CAMRY_EX_RL_DOOR_MESH');
    const doorRR = findObjectByName(source, 'CAMRY_EX_RR_DOOR_MESH');
    const bodyPaintMesh = findFirstMesh(
      source,
      (m) => /_CarPaint_0$/.test(m.name) && !/_DOOR_MESH/.test(m.name),
    );
    const wheelMesh = findFirstMesh(source, (m) => /_Wheel_Alloy_0$/.test(m.name));
    const seatMesh = findFirstMesh(source, (m) => /_Seat_Letaher_Color_0$/.test(m.name));

    expect(doorFL).toBeDefined();
    expect(doorFR).toBeDefined();
    expect(doorRL).toBeDefined();
    expect(doorRR).toBeDefined();
    expect(bodyPaintMesh).toBeDefined();
    expect(wheelMesh).toBeDefined();
    expect(seatMesh).toBeDefined();

    source.updateMatrixWorld(true);
    const closedFL = new Box3().setFromObject(doorFL!).getCenter(new Vector3());
    const closedFR = new Box3().setFromObject(doorFR!).getCenter(new Vector3());
    const closedRL = new Box3().setFromObject(doorRL!).getCenter(new Vector3());
    const closedRR = new Box3().setFromObject(doorRR!).getCenter(new Vector3());
    const closedBody = new Box3().setFromObject(bodyPaintMesh!).getCenter(new Vector3());
    const closedWheel = new Box3().setFromObject(wheelMesh!).getCenter(new Vector3());
    const closedSeat = new Box3().setFromObject(seatMesh!).getCenter(new Vector3());

    // Open all 4 doors synchronously
    rig!.step(true, 0.016, true);
    source.updateMatrixWorld(true);

    expect(pivotFL!.rotation.y).toBeCloseTo(-MathUtils.degToRad(45), 5);
    expect(pivotFR!.rotation.y).toBeCloseTo(MathUtils.degToRad(45), 5);
    expect(pivotRL!.rotation.y).toBeCloseTo(-MathUtils.degToRad(45), 5);
    expect(pivotRR!.rotation.y).toBeCloseTo(MathUtils.degToRad(45), 5);

    const openFL = new Box3().setFromObject(doorFL!).getCenter(new Vector3());
    const openFR = new Box3().setFromObject(doorFR!).getCenter(new Vector3());
    const openRL = new Box3().setFromObject(doorRL!).getCenter(new Vector3());
    const openRR = new Box3().setFromObject(doorRR!).getCenter(new Vector3());
    const openBody = new Box3().setFromObject(bodyPaintMesh!).getCenter(new Vector3());
    const openWheel = new Box3().setFromObject(wheelMesh!).getCenter(new Vector3());
    const openSeat = new Box3().setFromObject(seatMesh!).getCenter(new Vector3());

    // Left doors swing outward (+X) and forward (+Z); right doors swing outward (-X) and forward (+Z)
    expect(openFL.x).toBeGreaterThan(closedFL.x + 0.002);
    expect(openRL.x).toBeGreaterThan(closedRL.x + 0.002);
    expect(openFR.x).toBeLessThan(closedFR.x - 0.002);
    expect(openRR.x).toBeLessThan(closedRR.x - 0.002);
    expect(openFL.z).toBeGreaterThan(closedFL.z);
    expect(openFR.z).toBeGreaterThan(closedFR.z);
    expect(openRL.z).toBeGreaterThan(closedRL.z);
    expect(openRR.z).toBeGreaterThan(closedRR.z);

    // Symmetry check across left/right pairs (source RL/RR child sub-meshes partition upper trim
    // slightly differently across Black/Plastic/CarPaint, so compare full assembly to 3 decimals)
    expect(openFL.x - closedFL.x).toBeCloseTo(closedFR.x - openFR.x, 4);
    expect(openRL.x - closedRL.x).toBeCloseTo(closedRR.x - openRR.x, 3);

    // Body, wheels, and seats stay strictly stationary
    expect(openBody.distanceTo(closedBody)).toBeLessThan(1e-5);
    expect(openWheel.distanceTo(closedWheel)).toBeLessThan(1e-5);
    expect(openSeat.distanceTo(closedSeat)).toBeLessThan(1e-5);

    // Close back cleanly
    rig!.step(false, 0.016, true);
    source.updateMatrixWorld(true);
    expect(Math.abs(pivotFL!.rotation.y)).toBeLessThan(1e-5);
    expect(Math.abs(pivotFR!.rotation.y)).toBeLessThan(1e-5);
    expect(Math.abs(pivotRL!.rotation.y)).toBeLessThan(1e-5);
    expect(Math.abs(pivotRR!.rotation.y)).toBeLessThan(1e-5);
    expect(new Box3().setFromObject(doorFL!).getCenter(new Vector3()).distanceTo(closedFL)).toBeLessThan(1e-5);
    expect(new Box3().setFromObject(doorRR!).getCenter(new Vector3()).distanceTo(closedRR)).toBeLessThan(1e-5);

    rig!.dispose?.();
  });

  it('binds BodyPaint, BrakeCaliper, WheelRim, and SeatLeather cleanly while leaving unmapped parts & cached source untouched', () => {
    const rawSource = loadCamrySource();
    const rawPaintMesh = findFirstMesh(rawSource, (m) => /_CarPaint_0$/.test(m.name));
    const rawPaintMat = rawPaintMesh?.material as MeshPhysicalMaterial;
    const rawBodyHex = rawPaintMat.color.getHexString();

    const scene = rawSource.clone(true);
    const mapped = cloneAndPrepareMaterials(scene, CAMRY_MATERIAL_RULES);
    const rig = createToyotaCamryDoorRig(scene, '/storage/models/toyota-camry-hev.usdz');
    expect(rig).not.toBeNull();

    expect(mapped.roleMaterials.BODY_PAINT.length).toBeGreaterThanOrEqual(5);
    expect(mapped.roleMaterials.BRAKE_CALIPER.length).toBeGreaterThanOrEqual(4);
    expect(mapped.roleMaterials.WHEEL_RIM.length).toBeGreaterThanOrEqual(4);
    expect(mapped.roleMaterials.SEAT_LEATHER.length).toBeGreaterThanOrEqual(5);
    expect(mapped.roleMaterials.HEADLIGHT.length).toBeGreaterThanOrEqual(1);
    expect(mapped.roleMaterials.TAILLIGHT.length).toBeGreaterThanOrEqual(1);

    for (const mat of mapped.roleMaterials.BODY_PAINT) {
      stepPaintInterpolation(mat, { hexColor: '#B31622', finish: 'Metallic' }, 0.016, true);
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

    // Verify painted panels inside door assemblies updated in sync with body
    const flDoorPaint = findFirstMesh(
      findObjectByName(scene, 'CAMRY_EX_FL_DOOR_MESH')!,
      (m) => /_CarPaint_0$/.test(m.name),
    )?.material as MeshPhysicalMaterial | undefined;
    expect(flDoorPaint).toBeDefined();
    expect(flDoorPaint!.color.getHexString()).toBe('b31622');

    // Verify door window glass uses cloned DoubleSide materials while stationary body glass & source remain FrontSide
    for (const key of ['FL', 'FR', 'RL', 'RR'] as const) {
      const doorWindow = findFirstMesh(
        findObjectByName(scene, `CAMRY_EX_${key}_DOOR_MESH`)!,
        (m) => /_Windows_0$/i.test(m.name),
      )!;
      expect(doorWindow).toBeDefined();
      const mat = (Array.isArray(doorWindow.material) ? doorWindow.material[0] : doorWindow.material) as Material;
      expect(mat.side).toBe(DoubleSide);
    }
    const rawWindow = findFirstMesh(rawSource, (m) => /_Windows_0$/i.test(m.name))!;
    const rawWindowMat = (
      Array.isArray(rawWindow.material) ? rawWindow.material[0] : rawWindow.material
    ) as Material;
    expect(rawWindowMat.side).toBe(FrontSide);

    // Original USDLoader cached source material stays untouched
    expect(rawPaintMat.color.getHexString()).toBe(rawBodyHex);

    rig!.dispose?.();
    for (const mat of mapped.clonedMaterials) mat.dispose();
  });
});
