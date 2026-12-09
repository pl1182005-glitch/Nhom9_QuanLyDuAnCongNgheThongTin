import { readFileSync } from 'node:fs';
import {
  Box3,
  DoubleSide,
  FrontSide,
  MathUtils,
  Mesh,
  MeshPhysicalMaterial,
  Vector3,
  type Object3D,
} from 'three';
import { USDLoader } from 'three/examples/jsm/loaders/USDLoader.js';
import { describe, expect, it, vi } from 'vitest';
import { createLamborghiniTemerarioDoorRig } from './lamborghiniTemerarioDoorRig';
import { computeNormalizedCarTransform } from '../porsche/modelUtils';
import {
  cloneAndPrepareMaterials,
  stepAccentColorInterpolation,
  stepPaintInterpolation,
} from '../../../engine/paintEngine';

const TEMERARIO_USDZ_BYTES = Uint8Array.from(
  readFileSync(new URL('../../../../../../storage/models/lamborghini-temerario.usdz', import.meta.url)),
);

const TEMERARIO_PAINT_RULES = [
  {
    semanticRole: 'BodyPaint',
    targetMaterialPattern: '^body_Paint_Geo_lodA_Lamborghini_LB634_2024Paint_Material_0$',
    useRegex: true,
    defaultHexColor: '#2FF100',
  },
  {
    semanticRole: 'BrakeCaliper',
    targetMaterialPattern: 'Lamborghini_LB634_2024_CallipersCalliperA_Zone_Material_0$',
    useRegex: true,
    defaultHexColor: '#D71920',
  },
  {
    semanticRole: 'Taillight',
    targetMaterialPattern: '^Window_Geo_lodA_RED_GLASS_0$',
    useRegex: true,
    defaultHexColor: '#FF2400',
  },
];

function loadTemerarioSource() {
  const buffer = TEMERARIO_USDZ_BYTES.slice().buffer;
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

function findMesh(root: Object3D, name: string): Mesh | undefined {
  let found: Mesh | undefined;
  root.traverse((obj) => {
    if (!found && obj instanceof Mesh && obj.name === name) {
      found = obj;
    }
  });
  return found;
}

describe('Lamborghini Temerario 2-door hinged rig & forward transform', () => {
  it('returns null for Porsche, BMW, Maybach, Audi, Ferrari, Revuelto, and GLB assets so other rigs remain isolated', () => {
    const source = loadTemerarioSource();
    for (const otherUrl of [
      '/storage/models/porsche-911-turbo-s.usdz',
      '/storage/models/bmw-m4-competition.usdz',
      '/storage/models/mercedes-maybach-s680.usdz',
      '/storage/models/audi-rs-etron-gt.usdz',
      '/storage/models/ferrari-296-gtb.usdz',
      '/storage/models/ferrari-12cilindri-spider.usdz',
      '/storage/models/ferrari-purosangue.usdz',
      '/storage/models/lamborghini-revuelto.usdz',
      '/storage/models/poc-coupe.glb',
    ]) {
      expect(createLamborghiniTemerarioDoorRig(source.clone(true), otherUrl)).toBeNull();
    }
  });

  it('keeps Lamborghini Temerario +Z forward orientation without extra Y rotation', () => {
    const source = loadTemerarioSource();
    const transform = computeNormalizedCarTransform(
      source,
      4.5,
      '/storage/models/lamborghini-temerario.usdz',
    );
    expect(transform.rotationY).toBe(0);
    expect(transform.scale).toBeCloseTo(0.955, 2);
  });

  it('starts closed, opens both doors symmetrically outward with glass, mirrors & carbon cards, keeps cabin & chassis stationary, and closes cleanly', () => {
    const source = loadTemerarioSource();
    const rig = createLamborghiniTemerarioDoorRig(source, '/storage/models/lamborghini-temerario.usdz');
    expect(rig).not.toBeNull();

    const pivotL = source.getObjectByName('lambo_temerario_door_pivot_L');
    const pivotR = source.getObjectByName('lambo_temerario_door_pivot_R');
    expect(pivotL).toBeDefined();
    expect(pivotR).toBeDefined();

    for (const side of ['L', 'R'] as const) {
      expect(findMesh(source, `lambo_temerario_door_${side}_body_Paint_Geo_lodA_Lamborghini_LB634_2024Paint_Material_0`)).toBeDefined();
      expect(findMesh(source, `lambo_temerario_door_${side}_body_Paint_Geo_lodA_PANIT_2_0`)).toBeDefined();
      expect(findMesh(source, `lambo_temerario_door_${side}_Window_Geo_lodA_Lamborghini_LB634_2024Window_Material_0`)).toBeDefined();
      expect(findMesh(source, `lambo_temerario_door_${side}_Coloured_Geo_lodA_Lamborghini_LB634_2024Coloured_Material_0`)).toBeDefined();
      expect(findMesh(source, `lambo_temerario_door_${side}_Carbon1_Geo_lodA_Lamborghini_LB634_2024Carbon1_Material_0`)).toBeDefined();
    }

    const closedBodyPaint = findMesh(source, 'body_Paint_Geo_lodA_Lamborghini_LB634_2024Paint_Material_0');
    const closedDoorPaintL = findMesh(
      source,
      'lambo_temerario_door_L_body_Paint_Geo_lodA_Lamborghini_LB634_2024Paint_Material_0',
    );
    const closedSeatbelt = findMesh(source, 'SeatBelt_Geo_lodA_Lamborghini_LB634_2024SeatBelt_Material_0');
    expect(closedBodyPaint).toBeDefined();
    expect(closedDoorPaintL).toBeDefined();
    expect(closedSeatbelt).toBeDefined();

    source.updateMatrixWorld(true);
    const initialBodyCenter = new Box3().setFromObject(closedBodyPaint!).getCenter(new Vector3());
    const initialDoorCenter = new Box3().setFromObject(closedDoorPaintL!).getCenter(new Vector3());
    const initialSeatbeltCenter = new Box3().setFromObject(closedSeatbelt!).getCenter(new Vector3());

    // Open outward synchronously
    rig!.step(true, 0.016, true);
    source.updateMatrixWorld(true);

    expect(pivotL!.rotation.y).toBeCloseTo(-MathUtils.degToRad(45), 5);
    expect(pivotR!.rotation.y).toBeCloseTo(MathUtils.degToRad(45), 5);

    const openBodyCenter = new Box3().setFromObject(closedBodyPaint!).getCenter(new Vector3());
    const openDoorCenter = new Box3().setFromObject(closedDoorPaintL!).getCenter(new Vector3());
    const openSeatbeltCenter = new Box3().setFromObject(closedSeatbelt!).getCenter(new Vector3());

    // Left door swings outward toward +X, while body shell and seatbelts stay fixed
    expect(openDoorCenter.x).toBeGreaterThan(initialDoorCenter.x + 0.15);
    expect(openBodyCenter.distanceTo(initialBodyCenter)).toBeLessThan(1e-5);
    expect(openSeatbeltCenter.distanceTo(initialSeatbeltCenter)).toBeLessThan(1e-5);

    // Close back cleanly
    rig!.step(false, 0.016, true);
    source.updateMatrixWorld(true);
    expect(Math.abs(pivotL!.rotation.y)).toBeLessThan(1e-5);
    expect(Math.abs(pivotR!.rotation.y)).toBeLessThan(1e-5);

    rig!.dispose?.();
  });

  it('repaints body & both doors in sync, clears dark caliper texture for vibrant recoloring, and leaves wheels & interior unmapped', () => {
    const rawSource = loadTemerarioSource();
    const rawPaintMat = findMesh(
      rawSource,
      'body_Paint_Geo_lodA_Lamborghini_LB634_2024Paint_Material_0',
    )?.material as MeshPhysicalMaterial;
    const rawBodyPaintHex = rawPaintMat.color.getHexString();

    const scene = rawSource.clone(true);
    const mapped = cloneAndPrepareMaterials(scene, TEMERARIO_PAINT_RULES);
    const rig = createLamborghiniTemerarioDoorRig(scene, '/storage/models/lamborghini-temerario.usdz');
    expect(rig).not.toBeNull();

    expect(mapped.roleMaterials.BODY_PAINT).toHaveLength(1);
    expect(mapped.roleMaterials.BRAKE_CALIPER).toHaveLength(540);
    expect(mapped.roleMaterials.TAILLIGHT).toHaveLength(1);
    expect(mapped.roleMaterials.WHEEL_RIM).toHaveLength(0);
    expect(mapped.roleMaterials.SEAT_LEATHER).toHaveLength(0);

    // Cloned caliper materials across all 4 wheels must have no dark baked albedo texture map blocking recoloring
    for (const caliperMat of mapped.roleMaterials.BRAKE_CALIPER) {
      expect(caliperMat.map).toBeNull();
    }

    stepPaintInterpolation(
      mapped.roleMaterials.BODY_PAINT[0],
      { hexColor: '#007FA3', finish: 'Metallic' },
      0.016,
      true,
    );
    for (const caliperMat of mapped.roleMaterials.BRAKE_CALIPER) {
      stepAccentColorInterpolation(caliperMat, '#E8B500', 0.016, true);
      expect(caliperMat.color.getHexString()).toBe('e8b500');
    }

    const doorLMat = findMesh(
      scene,
      'lambo_temerario_door_L_body_Paint_Geo_lodA_Lamborghini_LB634_2024Paint_Material_0',
    )?.material as MeshPhysicalMaterial;
    const doorRMat = findMesh(
      scene,
      'lambo_temerario_door_R_body_Paint_Geo_lodA_Lamborghini_LB634_2024Paint_Material_0',
    )?.material as MeshPhysicalMaterial;

    expect(doorLMat.color.getHexString()).toBe('007fa3');
    expect(doorRMat.color.getHexString()).toBe('007fa3');
    expect(doorLMat.side).toBe(DoubleSide);
    expect(doorRMat.side).toBe(DoubleSide);

    // Original USDLoader cached source material stays untouched
    expect(rawPaintMat.color.getHexString()).toBe(rawBodyPaintHex);
    expect(rawPaintMat.side).toBe(FrontSide);

    rig!.dispose?.();
    for (const mat of mapped.clonedMaterials) mat.dispose();
  });

  it('enables DoubleSide on cloned Temerario Paint_Material_0 even without prior material mapping without mutating source', () => {
    const rawSource = loadTemerarioSource();
    const rawPaintMat = findMesh(
      rawSource,
      'body_Paint_Geo_lodA_Lamborghini_LB634_2024Paint_Material_0',
    )?.material as MeshPhysicalMaterial;
    expect(rawPaintMat.side).toBe(FrontSide);

    const scene = rawSource.clone(true);
    const rig = createLamborghiniTemerarioDoorRig(scene, '/storage/models/lamborghini-temerario.usdz');
    expect(rig).not.toBeNull();

    const doorLMat = findMesh(
      scene,
      'lambo_temerario_door_L_body_Paint_Geo_lodA_Lamborghini_LB634_2024Paint_Material_0',
    )?.material as MeshPhysicalMaterial;
    const doorRMat = findMesh(
      scene,
      'lambo_temerario_door_R_body_Paint_Geo_lodA_Lamborghini_LB634_2024Paint_Material_0',
    )?.material as MeshPhysicalMaterial;
    expect(doorLMat.side).toBe(DoubleSide);
    expect(doorRMat.side).toBe(DoubleSide);
    expect(rawPaintMat.side).toBe(FrontSide);

    rig!.dispose?.();
  });

  it('detaches welded upper doorway beltline strips from BODY InteriorA onto L and R doors symmetrically', () => {
    const scene = loadTemerarioSource();
    const rig = createLamborghiniTemerarioDoorRig(scene, '/storage/models/lamborghini-temerario.usdz');
    expect(rig).not.toBeNull();
    scene.updateMatrixWorld(true);

    const interiorName = 'Interior_Geo_lodA_Lamborghini_LB634_2024InteriorA_Material_0';
    const bodyInterior = findMesh(scene, interiorName)!;
    const doorLInterior = findMesh(scene, `lambo_temerario_door_L_${interiorName}`)!;
    const doorRInterior = findMesh(scene, `lambo_temerario_door_R_${interiorName}`)!;
    expect(bodyInterior).toBeDefined();
    expect(doorLInterior).toBeDefined();
    expect(doorRInterior).toBeDefined();

    const v = new Vector3();
    const countStripTris = (mesh: Mesh) => {
      const mPos = mesh.geometry.getAttribute('position');
      const mIdx = mesh.geometry.index?.array;
      const mTris = Math.floor((mIdx ? mIdx.length : mPos.count) / 3);
      let count = 0;
      for (let t = 0; t < mTris; t++) {
        let cx = 0;
        let cy = 0;
        let cz = 0;
        for (let k = 0; k < 3; k++) {
          const vi = mIdx ? mIdx[t * 3 + k] : t * 3 + k;
          v.fromBufferAttribute(mPos, vi).applyMatrix4(mesh.matrixWorld);
          cx += v.x / 3;
          cy += v.y / 3;
          cz += v.z / 3;
        }
        const yEst = 0.811 - 0.115 * cz;
        if (
          cz >= -0.35 &&
          cz <= 0.5 &&
          Math.abs(cy - yEst) <= 0.025 &&
          Math.abs(cx) >= 0.76 &&
          Math.abs(cx) <= 0.86
        ) {
          count++;
        }
      }
      return count;
    };

    expect(countStripTris(bodyInterior)).toBe(0);
    const leftStripTris = countStripTris(doorLInterior);
    const rightStripTris = countStripTris(doorRInterior);
    expect(leftStripTris).toBeGreaterThan(90);
    expect(leftStripTris).toBe(rightStripTris);

    rig!.dispose?.();
  });
});
