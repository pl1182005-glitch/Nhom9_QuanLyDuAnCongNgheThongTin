import { readFileSync } from 'node:fs';
import {
  Box3,
  DoubleSide,
  FrontSide,
  MathUtils,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Raycaster,
  Vector3,
  type Material,
  type Object3D,
} from 'three';
import { USDLoader } from 'three/examples/jsm/loaders/USDLoader.js';
import { describe, expect, it, vi } from 'vitest';
import { createToyotaGrSupraDoorRig } from './toyotaGrSupraDoorRig';
import { computeNormalizedCarTransform } from '../porsche/modelUtils';
import {
  cloneAndPrepareMaterials,
  stepAccentColorInterpolation,
  stepPaintInterpolation,
} from '../../../engine/paintEngine';

const SUPRA_USDZ_BYTES = Uint8Array.from(
  readFileSync(new URL('../../../../../../storage/models/toyota-gr-supra.usdz', import.meta.url)),
);

const SUPRA_MATERIAL_RULES = [
  {
    semanticRole: 'BodyPaint',
    targetMaterialPattern: 'carpaint_001_0$',
    useRegex: true,
    defaultHexColor: '#C31F1F',
  },
  {
    semanticRole: 'BrakeCaliper',
    targetMaterialPattern: '_Color_A11__001_0$',
    useRegex: true,
    defaultHexColor: '#C61F1F',
  },
  {
    semanticRole: 'WheelRim',
    targetMaterialPattern: '(?:rimB_001_0|rimDark_001_0)$',
    useRegex: true,
    defaultHexColor: '#333333',
  },
  {
    semanticRole: 'SeatLeather',
    targetMaterialPattern: 'leatherRed_001_0$',
    useRegex: true,
    defaultHexColor: '#7D2525',
  },
  {
    semanticRole: 'Headlight',
    targetMaterialPattern: 'reflectLed_002_0$',
    useRegex: true,
    defaultHexColor: '#FFFFFF',
  },
  {
    semanticRole: 'Taillight',
    targetMaterialPattern: 'glassRedIllumTexT_0$',
    useRegex: true,
    defaultHexColor: '#FF2400',
  },
];

function loadSupraSource() {
  const buffer = SUPRA_USDZ_BYTES.slice().buffer;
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

function findFirstMesh(root: Object3D, predicate: (mesh: Mesh) => boolean): Mesh | undefined {
  let found: Mesh | undefined;
  root.traverse((obj) => {
    if (!found && obj instanceof Mesh && predicate(obj)) {
      found = obj;
    }
  });
  return found;
}

function containsVertex(mesh: Mesh, expected: Vector3): boolean {
  const positions = mesh.geometry.getAttribute('position');
  const vertex = new Vector3();
  for (let i = 0; i < positions.count; i++) {
    if (vertex.fromBufferAttribute(positions, i).distanceToSquared(expected) < 1e-12) return true;
  }
  return false;
}

describe('Toyota GR Supra 2-door hinged rig, chrome opacity fix & forward transform', () => {
  it('moves the inner window belt seal with the door while keeping the aperture trim fixed', () => {
    const scene = loadSupraSource();
    const rig = createToyotaGrSupraDoorRig(scene, '/storage/models/toyota-gr-supra.usdz')!;
    const matte = 'Plane_031_Toyota_Supra_2020_with_Interior__noTTo3Ds_plasticblack_matt_001_0';
    const bodyTrim = findFirstMesh(scene, (mesh) => mesh.name === matte)!;
    const doorTrim = findFirstMesh(scene, (mesh) => mesh.name === `toyota_gr_supra_door_R_${matte}`)!;
    const sealVertex = new Vector3(-0.91959226, 0.00408530, 1.00455046);
    expect(containsVertex(doorTrim, sealVertex)).toBe(true);
    expect(containsVertex(bodyTrim, sealVertex)).toBe(false);
    scene.updateMatrixWorld(true);
    const closedBody = bodyTrim.matrixWorld.clone();
    rig.step(true, 0.1, false);
    scene.updateMatrixWorld(true);
    expect(bodyTrim.matrixWorld.equals(closedBody)).toBe(true);
    rig.dispose?.();
  });

  it('keeps both seat-belt fittings beside the fixed belt anchors', () => {
    const scene = loadSupraSource();
    const rig = createToyotaGrSupraDoorRig(scene, '/storage/models/toyota-gr-supra.usdz')!;
    const meshName = 'Plane_001_Toyota_Supra_2020_with_Interior__noTTo3Ds_plasticblack_001_0';
    const bodyTrim = findFirstMesh(scene, (mesh) => mesh.name === meshName && mesh.visible)!;
    const fittings = {
      L: new Vector3(0.80915093, 0.64246583, 0.73968893),
      R: new Vector3(-0.81932908, 0.65000796, 0.75251007),
    };
    for (const side of ['L', 'R'] as const) {
      const doorTrim = findFirstMesh(scene, (mesh) => mesh.name === `toyota_gr_supra_door_${side}_${meshName}`)!;
      expect(containsVertex(bodyTrim, fittings[side])).toBe(true);
      expect(containsVertex(doorTrim, fittings[side])).toBe(false);
    }
    rig.dispose?.();
  });

  it('returns null for non-Supra assets so other rigs remain isolated', () => {
    const source = loadSupraSource();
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
      '/storage/models/poc-coupe.glb',
    ]) {
      expect(createToyotaGrSupraDoorRig(source.clone(true), otherUrl)).toBeNull();
    }
  });

  it('keeps Toyota GR Supra +Z forward orientation without extra Y rotation', () => {
    const source = loadSupraSource();
    const transform = computeNormalizedCarTransform(
      source,
      4.5,
      '/storage/models/toyota-gr-supra.usdz',
    );
    expect(transform.rotationY).toBe(0);
    expect(transform.scale).toBeGreaterThan(0);
    expect(Number.isFinite(transform.scale)).toBe(true);
  });

  it('starts closed, opens both coupe doors symmetrically with mirrors/glass/scoops/cards, keeps A-pillars/seats/wheels fixed, and closes cleanly', () => {
    const source = loadSupraSource();
    const rig = createToyotaGrSupraDoorRig(source, '/storage/models/toyota-gr-supra.usdz');
    expect(rig).not.toBeNull();

    const pivotL = source.getObjectByName('toyota_gr_supra_door_pivot_L');
    const pivotR = source.getObjectByName('toyota_gr_supra_door_pivot_R');
    expect(pivotL).toBeDefined();
    expect(pivotR).toBeDefined();

    for (const side of ['L', 'R'] as const) {
      expect(
        findMesh(
          source,
          `toyota_gr_supra_door_${side}_Plane_004_Toyota_Supra_2020_with_Interior__noTTo3Ds_carpaint_001_0`,
        ),
      ).toBeDefined();
      expect(
        findMesh(
          source,
          `toyota_gr_supra_door_${side}_Plane_037_Toyota_Supra_2020_with_Interior__noTTo3Ds_glass_dark_001_0`,
        ),
      ).toBeDefined();
      expect(
        findMesh(
          source,
          `toyota_gr_supra_door_${side}_Plane_003_Toyota_Supra_2020_with_Interior__noTTo3Ds_plasticGlossy_001_0`,
        ),
      ).toBeDefined();
      expect(
        findMesh(
          source,
          `toyota_gr_supra_door_${side}_Plane_048_Toyota_Supra_2020_with_Interior__noTTo3Ds_plasticblack_001_0`,
        ),
      ).toBeDefined();
      expect(
        findMesh(
          source,
          `toyota_gr_supra_door_${side}_Plane_042_Toyota_Supra_2020_with_Interior__noTTo3Ds_leather_001_0`,
        ),
      ).toBeDefined();
    }

    // Driver-side (+X) authentically carries the red leather armrest insert
    expect(
      findMesh(
        source,
        'toyota_gr_supra_door_L_Plane_044_Toyota_Supra_2020_with_Interior__noTTo3Ds_leatherRed_001_0',
      ),
    ).toBeDefined();

    const bodyPaint = findMesh(
      source,
      'Plane_004_Toyota_Supra_2020_with_Interior__noTTo3Ds_carpaint_001_0',
    );
    const doorPaintL = findMesh(
      source,
      'toyota_gr_supra_door_L_Plane_004_Toyota_Supra_2020_with_Interior__noTTo3Ds_carpaint_001_0',
    );
    const doorPaintR = findMesh(
      source,
      'toyota_gr_supra_door_R_Plane_004_Toyota_Supra_2020_with_Interior__noTTo3Ds_carpaint_001_0',
    );
    const fixedGlossyPillar = findMesh(
      source,
      'Plane_003_Toyota_Supra_2020_with_Interior__noTTo3Ds_plasticGlossy_001_0',
    );
    const fixedSeats = findMesh(
      source,
      'Plane_044_Toyota_Supra_2020_with_Interior__noTTo3Ds_leatherRed_001_0',
    );
    const wheelRim = findFirstMesh(source, (m) => /rimB_001_0$/.test(m.name));

    expect(bodyPaint).toBeDefined();
    expect(doorPaintL).toBeDefined();
    expect(doorPaintR).toBeDefined();
    expect(fixedGlossyPillar).toBeDefined();
    expect(fixedSeats).toBeDefined();
    expect(wheelRim).toBeDefined();

    source.updateMatrixWorld(true);
    const closedDoorL = new Box3().setFromObject(doorPaintL!).getCenter(new Vector3());
    const closedDoorR = new Box3().setFromObject(doorPaintR!).getCenter(new Vector3());
    const closedBody = new Box3().setFromObject(bodyPaint!).getCenter(new Vector3());
    const closedPillar = new Box3().setFromObject(fixedGlossyPillar!).getCenter(new Vector3());
    const closedSeats = new Box3().setFromObject(fixedSeats!).getCenter(new Vector3());
    const closedWheel = new Box3().setFromObject(wheelRim!).getCenter(new Vector3());

    // Open both doors synchronously
    rig!.step(true, 0.016, true);
    source.updateMatrixWorld(true);

    expect(pivotL!.rotation.y).toBeCloseTo(-MathUtils.degToRad(45), 5);
    expect(pivotR!.rotation.y).toBeCloseTo(MathUtils.degToRad(45), 5);

    const openDoorL = new Box3().setFromObject(doorPaintL!).getCenter(new Vector3());
    const openDoorR = new Box3().setFromObject(doorPaintR!).getCenter(new Vector3());
    const openBody = new Box3().setFromObject(bodyPaint!).getCenter(new Vector3());
    const openPillar = new Box3().setFromObject(fixedGlossyPillar!).getCenter(new Vector3());
    const openSeats = new Box3().setFromObject(fixedSeats!).getCenter(new Vector3());
    const openWheel = new Box3().setFromObject(wheelRim!).getCenter(new Vector3());

    // Left swings outward (+X) & forward (+Z); Right swings outward (-X) & forward (+Z)
    expect(openDoorL.x).toBeGreaterThan(closedDoorL.x + 0.15);
    expect(openDoorR.x).toBeLessThan(closedDoorR.x - 0.15);
    expect(openDoorL.z).toBeGreaterThan(closedDoorL.z + 0.1);
    expect(openDoorR.z).toBeGreaterThan(closedDoorR.z + 0.1);
    expect(openDoorL.x - closedDoorL.x).toBeCloseTo(closedDoorR.x - openDoorR.x, 3);

    // Body, A-pillars, seats, and wheels remain strictly stationary
    expect(openBody.distanceTo(closedBody)).toBeLessThan(1e-5);
    expect(openPillar.distanceTo(closedPillar)).toBeLessThan(1e-5);
    expect(openSeats.distanceTo(closedSeats)).toBeLessThan(1e-5);
    expect(openWheel.distanceTo(closedWheel)).toBeLessThan(1e-5);

    // Close back cleanly
    rig!.step(false, 0.016, true);
    source.updateMatrixWorld(true);
    expect(Math.abs(pivotL!.rotation.y)).toBeLessThan(1e-5);
    expect(Math.abs(pivotR!.rotation.y)).toBeLessThan(1e-5);
    expect(new Box3().setFromObject(doorPaintL!).getCenter(new Vector3()).distanceTo(closedDoorL)).toBeLessThan(1e-5);
    expect(new Box3().setFromObject(doorPaintR!).getCenter(new Vector3()).distanceTo(closedDoorR)).toBeLessThan(1e-5);

    rig!.dispose?.();
  }, 15000);

  it('restores opaque metallic chrome without mutating cached source and syncs paint, calipers, rims, and seat leather across doors', () => {
    const rawSource = loadSupraSource();
    const rawPaintMat = findMesh(
      rawSource,
      'Plane_004_Toyota_Supra_2020_with_Interior__noTTo3Ds_carpaint_001_0',
    )?.material as MeshPhysicalMaterial;
    const rawBodyHex = rawPaintMat.color.getHexString();

    const rawChromeMesh = findFirstMesh(rawSource, (m) => /chrome_001_0$/i.test(m.name));
    const rawChromeMat = rawChromeMesh?.material as MeshStandardMaterial;
    const rawChromeOpacity = rawChromeMat.opacity;
    const rawChromeTransparent = rawChromeMat.transparent;

    const scene = rawSource.clone(true);
    const mapped = cloneAndPrepareMaterials(scene, SUPRA_MATERIAL_RULES);
    const rig = createToyotaGrSupraDoorRig(scene, '/storage/models/toyota-gr-supra.usdz');
    expect(rig).not.toBeNull();

    // Every chrome_001_0 mesh on the cloned scene must now be opaque metallic chrome
    let checkedChromeMeshes = 0;
    scene.traverse((obj) => {
      if (obj instanceof Mesh && /chrome_001_0$/i.test(obj.name)) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (mat instanceof MeshStandardMaterial || mat instanceof MeshPhysicalMaterial) {
            expect(mat.transparent).toBe(false);
            expect(mat.opacity).toBe(1);
            expect(mat.depthWrite).toBe(true);
            checkedChromeMeshes++;
          }
        }
      }
    });
    expect(checkedChromeMeshes).toBeGreaterThan(0);

    // Raw cached source chrome material stays untouched
    expect(rawChromeMat.opacity).toBe(rawChromeOpacity);
    expect(rawChromeMat.transparent).toBe(rawChromeTransparent);

    expect(mapped.roleMaterials.BODY_PAINT.length).toBeGreaterThanOrEqual(1);
    expect(mapped.roleMaterials.BRAKE_CALIPER.length).toBeGreaterThanOrEqual(4);
    expect(mapped.roleMaterials.WHEEL_RIM.length).toBeGreaterThanOrEqual(4);
    expect(mapped.roleMaterials.SEAT_LEATHER.length).toBeGreaterThanOrEqual(1);
    expect(mapped.roleMaterials.HEADLIGHT.length).toBeGreaterThanOrEqual(1);
    expect(mapped.roleMaterials.TAILLIGHT.length).toBeGreaterThanOrEqual(1);

    for (const mat of mapped.roleMaterials.BODY_PAINT) {
      stepPaintInterpolation(mat, { hexColor: '#E5B80B', finish: 'Pearl' }, 0.016, true);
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
      stepAccentColorInterpolation(mat, '#1E1F24', 0.016, true);
      expect(mat.color.getHexString()).toBe('1e1f24');
    }

    // Sliced door paint & driver-door red leather armrest stay synced with body/seat materials
    const doorLMat = findMesh(
      scene,
      'toyota_gr_supra_door_L_Plane_004_Toyota_Supra_2020_with_Interior__noTTo3Ds_carpaint_001_0',
    )?.material as MeshPhysicalMaterial;
    const doorRMat = findMesh(
      scene,
      'toyota_gr_supra_door_R_Plane_004_Toyota_Supra_2020_with_Interior__noTTo3Ds_carpaint_001_0',
    )?.material as MeshPhysicalMaterial;
    const doorLLeatherMat = findMesh(
      scene,
      'toyota_gr_supra_door_L_Plane_044_Toyota_Supra_2020_with_Interior__noTTo3Ds_leatherRed_001_0',
    )?.material as MeshPhysicalMaterial;

    expect(doorLMat.color.getHexString()).toBe('e5b80b');
    expect(doorRMat.color.getHexString()).toBe('e5b80b');
    expect(doorLLeatherMat.color.getHexString()).toBe('1e1f24');

    // Original USDLoader cached source paint material stays untouched
    expect(rawPaintMat.color.getHexString()).toBe(rawBodyHex);

    rig!.dispose?.();
  }, 15000);

  it('enables DoubleSide on cloned underbody Plane_032 material without mutating raw source', () => {
    const rawSource = loadSupraSource();
    const rawUnderbody = findFirstMesh(rawSource, (m) => /^Plane_032_/i.test(m.name));
    expect(rawUnderbody).toBeDefined();
    const rawMat = (Array.isArray(rawUnderbody!.material)
      ? rawUnderbody!.material[0]
      : rawUnderbody!.material) as Material;
    expect(rawMat.side).toBe(FrontSide);

    const scene = rawSource.clone(true);
    const rig = createToyotaGrSupraDoorRig(scene, '/storage/models/toyota-gr-supra.usdz');
    expect(rig).not.toBeNull();

    const clonedUnderbody = findFirstMesh(scene, (m) => /^Plane_032_/i.test(m.name));
    const clonedMat = (Array.isArray(clonedUnderbody!.material)
      ? clonedUnderbody!.material[0]
      : clonedUnderbody!.material) as Material;
    expect(clonedMat).not.toBe(rawMat);
    expect(clonedMat.side).toBe(DoubleSide);
    expect(rawMat.side).toBe(FrontSide);

    rig!.dispose?.();
  });

  it('enables DoubleSide across all 16 GR Supra door and BODY sill/trim meshes and bridges the open sill canyon cleanly without mutating raw source', () => {
    const rawSource = loadSupraSource();
    const rawMats = [
      /^Plane_004_/i,
      /^Plane_031_/i,
      /^Plane_011_/i,
      /^Plane_007_/i,
      /^Plane_005_/i,
      /^Plane_009_/i,
      /^Plane_037_/i,
      /^Plane_049_/i,
    ].map((pat) => {
      const m = findFirstMesh(rawSource, (mesh) => pat.test(mesh.name))!;
      const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as Material;
      expect(mat.side, `${m.name} raw FrontSide`).toBe(FrontSide);
      return mat;
    });

    const scene = rawSource.clone(true);
    const rig = createToyotaGrSupraDoorRig(scene, '/storage/models/toyota-gr-supra.usdz')!;
    expect(rig).not.toBeNull();

    rig.step(false, 0, true);
    scene.updateMatrixWorld(true);
    const rb = new Box3().setFromObject(rawSource);
    const cb = new Box3().setFromObject(scene);
    const closedDelta = Math.max(
      Math.abs(rb.min.x - cb.min.x),
      Math.abs(rb.min.y - cb.min.y),
      Math.abs(rb.min.z - cb.min.z),
      Math.abs(rb.max.x - cb.max.x),
      Math.abs(rb.max.y - cb.max.y),
      Math.abs(rb.max.z - cb.max.z),
    );
    expect(closedDelta).toBeLessThan(1e-6);

    rig.step(true, 1, true);
    scene.updateMatrixWorld(true);

    let doorCount = 0;
    const bodyMeshes: Mesh[] = [];
    scene.traverse((obj) => {
      if (!(obj instanceof Mesh) || !obj.visible) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      if (obj.name.startsWith('toyota_gr_supra_door_')) {
        doorCount++;
        for (const m of mats) {
          expect(m.side, `${obj.name} DoubleSide`).toBe(DoubleSide);
          if (/glass_dark_001_0$/i.test(obj.name) && m.transparent) {
            expect(m.depthWrite).toBe(false);
          }
          if (/chrome_001_0$/i.test(obj.name)) {
            expect(m.depthWrite).toBe(true);
          }
        }
      } else {
        bodyMeshes.push(obj);
      }
    });
    expect(doorCount).toBe(32);

    for (const name of ['toyota_gr_supra_sill_bridge_L', 'toyota_gr_supra_sill_bridge_R']) {
      expect(scene.getObjectByName(name)).toBeDefined();
    }

    const ray = new Raycaster();
    for (const sgn of [-1, 1] as const) {
      for (const z of [-0.45, -0.15, 0.15, 0.45]) {
        for (const xAbs of [0.85, 0.88, 0.91]) {
          ray.set(new Vector3(sgn * xAbs, 0.65, z), new Vector3(0, -1, 0));
          const hits = ray.intersectObjects(bodyMeshes, false);
          expect(hits.length).toBeGreaterThan(0);
          expect(hits[0].point.y).toBeGreaterThanOrEqual(0.27);
        }
      }
    }

    for (const pat of [/^Plane_031_/i, /^Plane_011_/i, /^Plane_007_/i, /^Plane_049_/i]) {
      const m = findFirstMesh(scene, (mesh) => !mesh.name.includes('_door_') && pat.test(mesh.name))!;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) expect(mat.side, `${m.name} BODY DoubleSide`).toBe(DoubleSide);
    }

    for (const mat of rawMats) {
      expect(mat.side).toBe(FrontSide);
    }

    rig.dispose?.();
  });
});
