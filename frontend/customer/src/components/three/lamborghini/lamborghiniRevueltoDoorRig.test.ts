import { readFileSync } from 'node:fs';
import {
  Box3,
  BoxGeometry,
  DoubleSide,
  FrontSide,
  MathUtils,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  Raycaster,
  Vector2,
  Vector3,
  type Material,
  type Object3D,
} from 'three';
import { USDLoader } from 'three/examples/jsm/loaders/USDLoader.js';
import { describe, expect, it, vi } from 'vitest';
import { createLamborghiniRevueltoDoorRig } from './lamborghiniRevueltoDoorRig';
import { computeNormalizedCarTransform } from '../porsche/modelUtils';
import {
  cloneAndPrepareMaterials,
  stepAccentColorInterpolation,
  stepPaintInterpolation,
} from '../../../engine/paintEngine';

const REVUELTO_USDZ_BYTES = Uint8Array.from(
  readFileSync(new URL('../../../../../../storage/models/lamborghini-revuelto.usdz', import.meta.url)),
);

const REVUELTO_PAINT_RULES = [
  {
    semanticRole: 'BodyPaint',
    targetMaterialPattern: '^MAT_CarpaintMain_material',
    useRegex: true,
  },
  {
    semanticRole: 'BrakeCaliper',
    targetMaterialPattern: '^CarPaintBlack_material_(?:739|741|745|751)$',
    useRegex: true,
  },
  {
    semanticRole: 'Headlight',
    targetMaterialPattern: '^Color__000000ff_001_material',
    useRegex: true,
  },
  {
    semanticRole: 'Taillight',
    targetMaterialPattern: '^Light_material_(?:1575|1565|1563|1559|1557)$',
    useRegex: true,
  },
];

function loadRevueltoSource() {
  const buffer = REVUELTO_USDZ_BYTES.slice().buffer;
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

function getWorldFaceNormal(
  mesh: Mesh,
  face: { a: number; b: number; c: number },
  target: Vector3,
): Vector3 {
  const pos = mesh.geometry.getAttribute('position');
  const v0 = new Vector3().fromBufferAttribute(pos, face.a).applyMatrix4(mesh.matrixWorld);
  const v1 = new Vector3().fromBufferAttribute(pos, face.b).applyMatrix4(mesh.matrixWorld);
  const v2 = new Vector3().fromBufferAttribute(pos, face.c).applyMatrix4(mesh.matrixWorld);
  target.subVectors(v1, v0).cross(v2.sub(v0)).normalize();
  if (mesh.matrixWorld.determinant() < 0) {
    target.negate();
  }
  return target;
}

function getMaterialList(mesh: Mesh): Material[] {
  return Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
}

function minWorldVertexDistance(meshA: Mesh, meshB: Mesh): number {
  const boxA = new Box3().setFromObject(meshA, true);
  const boxB = new Box3().setFromObject(meshB, true);
  const expand = 0.08;
  const nearBoxB = boxB.clone().expandByScalar(expand);
  const nearBoxA = boxA.clone().expandByScalar(expand);

  const collectNearVerts = (mesh: Mesh, clipBox: Box3): Vector3[] => {
    const pos = mesh.geometry.getAttribute('position');
    const out: Vector3[] = [];
    const seen = new Set<string>();
    const v = new Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      if (!clipBox.containsPoint(v)) continue;
      const key = `${Math.round(v.x * 200)},${Math.round(v.y * 200)},${Math.round(v.z * 200)}`;
      if (!seen.has(key)) {
        seen.add(key);
        out.push(v.clone());
      }
    }
    return out;
  };

  const vertsA = collectNearVerts(meshA, nearBoxB);
  const vertsB = collectNearVerts(meshB, nearBoxA);
  if (vertsA.length === 0 || vertsB.length === 0) {
    return boxA.distanceToPoint(boxB.getCenter(new Vector3()));
  }

  let bestSq = Infinity;
  for (let i = 0; i < vertsA.length; i++) {
    const a = vertsA[i];
    for (let j = 0; j < vertsB.length; j++) {
      const dSq = a.distanceToSquared(vertsB[j]);
      if (dSq < bestSq) bestSq = dSq;
    }
  }
  return Math.sqrt(bestSq);
}

function stepToHalfOpen(rig: { step: (doorsOpen: boolean, delta: number, reducedMotion: boolean) => void }) {
  // alpha = 1 - exp(-6.5 * dt); two steps with dt = ln(2) / (2 * 6.5) yield exact 0.5 * 56deg = 28deg.
  const halfStepDt = Math.log(2) / (2 * 6.5);
  rig.step(true, halfStepDt, false);
  rig.step(true, halfStepDt, false);
}

function findMesh(root: Object3D, name: string): Mesh {
  let found: Mesh | undefined;
  root.traverse((obj) => {
    if (!found && obj instanceof Mesh && obj.name === name) {
      found = obj;
    }
  });
  expect(found, `missing Mesh ${name}`).toBeDefined();
  return found!;
}

function getMeshCenter(root: Object3D, name: string) {
  root.updateMatrixWorld(true);
  const obj = findMesh(root, name);
  return new Box3().setFromObject(obj, true).getCenter(new Vector3());
}

function getMeshRigidCenter(root: Object3D, name: string) {
  root.updateMatrixWorld(true);
  const obj = findMesh(root, name);
  if (!obj.geometry.boundingBox) {
    obj.geometry.computeBoundingBox();
  }
  return obj.geometry.boundingBox!.getCenter(new Vector3()).applyMatrix4(obj.matrixWorld);
}

describe('Lamborghini Revuelto Scissor-Door rig & forward orientation', () => {
  it('returns null for Porsche, BMW, Maybach, Audi, Ferrari models, and GLB assets so other rigs remain isolated', () => {
    const source = loadRevueltoSource();
    expect(createLamborghiniRevueltoDoorRig(source.clone(true), '/storage/models/porsche-911-turbo-s.usdz')).toBeNull();
    expect(createLamborghiniRevueltoDoorRig(source.clone(true), '/storage/models/bmw-m4-competition.usdz')).toBeNull();
    expect(createLamborghiniRevueltoDoorRig(source.clone(true), '/storage/models/mercedes-maybach-s680.usdz')).toBeNull();
    expect(createLamborghiniRevueltoDoorRig(source.clone(true), '/storage/models/audi-rs-etron-gt.usdz')).toBeNull();
    expect(createLamborghiniRevueltoDoorRig(source.clone(true), '/storage/models/ferrari-296-gtb.usdz')).toBeNull();
    expect(createLamborghiniRevueltoDoorRig(source.clone(true), '/storage/models/ferrari-12cilindri-spider.usdz')).toBeNull();
    expect(createLamborghiniRevueltoDoorRig(source.clone(true), '/storage/models/ferrari-purosangue.usdz')).toBeNull();
    expect(createLamborghiniRevueltoDoorRig(source.clone(true), '/storage/models/poc-coupe.glb')).toBeNull();
  });

  it('aligns Lamborghini Revuelto (-X nose) +90deg around Y to face +Z while preserving Porsche (-90deg)', () => {
    const source = loadRevueltoSource();
    const revueltoTransform = computeNormalizedCarTransform(
      source.clone(true),
      4.5,
      '/storage/models/lamborghini-revuelto.usdz',
    );
    expect(revueltoTransform.rotationY).toBeCloseTo(Math.PI / 2, 6);

    const mockWideX = new Mesh(new BoxGeometry(4.5, 1.2, 2.0), new MeshStandardMaterial());
    const porscheLikeTransform = computeNormalizedCarTransform(
      mockWideX,
      4.5,
      '/storage/models/porsche-911-turbo-s.usdz',
    );
    expect(porscheLikeTransform.rotationY).toBeCloseTo(-Math.PI / 2, 6);
  });

  it('keeps the undertray and front wheel-arch liners visible from both raised door openings', () => {
    const scene = loadRevueltoSource();
    const rig = createLamborghiniRevueltoDoorRig(scene, '/storage/models/lamborghini-revuelto.usdz');
    expect(rig).not.toBeNull();
    rig!.step(true, 0, true);
    scene.updateMatrixWorld(true);

    const openings = [
      { side: 1, floorName: 'Object_497', linerName: 'Object_714', bridgeName: 'lambo_revuelto_undertray_L' },
      { side: -1, floorName: 'Object_496', linerName: 'Object_720', bridgeName: 'lambo_revuelto_undertray_R' },
    ];
    for (const { side, floorName, linerName, bridgeName } of openings) {
      const floor = findMesh(scene, floorName);
      const origin = new Vector3(1.1, 0.25, side * 0.65);
      const [hit] = new Raycaster(origin, new Vector3(0, -1, 0)).intersectObject(floor, false);
      expect(hit).toBeDefined();
      expect(hit!.point.y).toBeCloseTo(0, 3);
      expect((findMesh(scene, linerName).material as Material).side).toBe(DoubleSide);

      // Look down through the exported gap between the tray and the wheel arch.
      const gapRay = new Raycaster(new Vector3(0.65, 0.25, side * 0.72), new Vector3(0, -1, 0));
      const [gapHit] = gapRay.intersectObject(scene, true).filter(({ object }) => object.name === bridgeName);
      expect(gapHit?.point.y).toBeCloseTo(0, 2);
    }
    rig!.dispose?.();
  });

  it('opens scissor doors upward and outward cleanly, repaints all 25 body meshes including door panels, makes glass translucent, keeps body fixed, and closes flush', () => {
    const source = loadRevueltoSource();
    const scene = source.clone(true);

    const mapped = cloneAndPrepareMaterials(scene, [
      {
        semanticRole: 'BodyPaint',
        targetMaterialPattern: '^MAT_CarpaintMain_material',
        useRegex: true,
      },
      {
        semanticRole: 'Headlight',
        targetMaterialPattern: '^Color__000000ff_001_material',
        useRegex: true,
      },
      {
        semanticRole: 'Taillight',
        targetMaterialPattern: '^Light_material_(?:1575|1565|1563|1559|1557)$',
        useRegex: true,
      },
    ]);
    expect(mapped.roleMaterials.BODY_PAINT.length).toBe(25);

    const rig = createLamborghiniRevueltoDoorRig(
      scene,
      '/storage/models/lamborghini-revuelto.usdz',
    );
    expect(rig).not.toBeNull();

    // Repaint simulation (Arancio Apodis) after rig setup reaches both door skins and stationary body panels
    for (const mat of mapped.roleMaterials.BODY_PAINT) {
      stepPaintInterpolation(mat, { hexColor: '#E8561A', finish: 'Metallic' }, 0, true);
    }
    const leftDoorMesh = findMesh(scene, 'Object_550');
    const frontHoodMesh = findMesh(scene, 'Object_586');
    expect((leftDoorMesh.material as MeshStandardMaterial).color.getHexString()).toBe(
      (frontHoodMesh.material as MeshStandardMaterial).color.getHexString(),
    );

    expect(scene.getObjectByName('lambo_revuelto_door_pivot_L')).toBeDefined();
    expect(scene.getObjectByName('lambo_revuelto_door_pivot_R')).toBeDefined();
    expect(findMesh(scene, 'lambo_revuelto_door_L_Object_188')).toBeDefined();
    expect(findMesh(scene, 'lambo_revuelto_door_R_Object_188')).toBeDefined();

    // Vetro glass and lenses become translucent
    for (const glassName of ['Object_770', 'Object_545', 'Object_794']) {
      const glassMesh = findMesh(scene, glassName);
      const mat = glassMesh.material as Material & { opacity: number; transparent: boolean };
      expect(mat.transparent, `${glassName} should be transparent`).toBe(true);
      expect(mat.opacity, `${glassName} opacity`).toBeLessThan(0.5);
    }

    const movingParts = [
      'Object_550',
      'Object_820',
      'Object_582',
      'Object_545',
      'lambo_revuelto_door_L_Object_188',
      'Object_548',
      'Object_818',
      'Object_689',
      'Object_543',
      'lambo_revuelto_door_R_Object_188',
    ];
    const stationaryParts = [
      'Object_635',
      'Object_636',
      'Object_668',
      'Object_600',
      'Object_770',
    ];

    const closedCenters = Object.fromEntries(
      [...movingParts, ...stationaryParts].map((name) => [name, getMeshCenter(scene, name)]),
    );

    // Open scissor doors instantaneously
    rig!.step(true, 0, true);
    const openCenters = Object.fromEntries(
      [...movingParts, ...stationaryParts].map((name) => [name, getMeshCenter(scene, name)]),
    );

    // Main Left (+Z) door body, glass & card lift sharply UP (+Y) AND flare OUTWARD (+Z)
    for (const name of ['Object_550', 'Object_545', 'lambo_revuelto_door_L_Object_188']) {
      expect(openCenters[name].y, `${name} should lift upward`).toBeGreaterThan(closedCenters[name].y + 0.35);
      expect(openCenters[name].z, `${name} should flare outward (+Z)`).toBeGreaterThan(closedCenters[name].z + 0.1);
    }
    // Hinge-adjacent Left wing & mirror also move cleanly with the scissor pivot
    for (const name of ['Object_820', 'Object_582']) {
      expect(openCenters[name].y, `${name} should lift upward`).toBeGreaterThan(closedCenters[name].y + 0.03);
      expect(openCenters[name].z, `${name} should flare outward (+Z)`).toBeGreaterThan(closedCenters[name].z + 0.02);
    }

    // Main Right (-Z) door body, glass & card lift sharply UP (+Y) AND flare OUTWARD (-Z)
    for (const name of ['Object_548', 'Object_543', 'lambo_revuelto_door_R_Object_188']) {
      expect(openCenters[name].y, `${name} should lift upward`).toBeGreaterThan(closedCenters[name].y + 0.35);
      expect(openCenters[name].z, `${name} should flare outward (-Z)`).toBeLessThan(closedCenters[name].z - 0.1);
    }
    // Hinge-adjacent Right wing & mirror also move cleanly with the scissor pivot
    for (const name of ['Object_818', 'Object_689']) {
      expect(openCenters[name].y, `${name} should lift upward`).toBeGreaterThan(closedCenters[name].y + 0.03);
      expect(openCenters[name].z, `${name} should flare outward (-Z)`).toBeLessThan(closedCenters[name].z - 0.02);
    }

    // Stationary fenders, roof, rear quarter, side skirt & windshield do not move
    for (const name of stationaryParts) {
      expect(openCenters[name].distanceTo(closedCenters[name]), `${name} must stay fixed`).toBeLessThan(1e-5);
    }

    // Close cleanly back to flush position
    rig!.step(false, 0, true);
    for (const name of movingParts) {
      expect(getMeshCenter(scene, name).distanceTo(closedCenters[name]), `${name} should close flush`).toBeLessThan(1e-4);
    }

    rig!.dispose?.();
    for (const mat of mapped.clonedMaterials) {
      mat.dispose();
    }
  });

  it('eliminates scissor-door rear 3/4 seam gaps and red/orange backface bleed at 56deg open on both sides', () => {
    const scene = loadRevueltoSource();
    const mapped = cloneAndPrepareMaterials(scene, REVUELTO_PAINT_RULES);
    const rig = createLamborghiniRevueltoDoorRig(scene, '/storage/models/lamborghini-revuelto.usdz');
    expect(rig).not.toBeNull();

    rig!.step(true, 0, true);
    scene.updateMatrixWorld(true);

    const sides = [
      {
        label: 'L',
        side: 1,
        pivotName: 'lambo_revuelto_door_pivot_L',
        skinName: 'Object_550',
        bolsterName: 'lambo_revuelto_door_L_Object_68',
        excluded: new Set([
          'Object_545',
          'Object_582',
          'Object_477',
          'Object_691',
          'Object_699',
          'Object_311',
          'Object_475',
          'Object_690',
          'Object_476',
          'Object_820',
          'Object_817',
        ]),
      },
      {
        label: 'R',
        side: -1,
        pivotName: 'lambo_revuelto_door_pivot_R',
        skinName: 'Object_548',
        bolsterName: 'lambo_revuelto_door_R_Object_68',
        excluded: new Set([
          'Object_543',
          'Object_689',
          'Object_474',
          'Object_701',
          'Object_692',
          'Object_472',
          'Object_700',
          'Object_473',
          'Object_818',
          'Object_819',
        ]),
      },
    ];

    const az = MathUtils.degToRad(35);
    const cols = 60;
    const rows = 40;
    const raycaster = new Raycaster();
    const ndc = new Vector2();
    const normal = new Vector3();

    for (const cfg of sides) {
      const pivot = scene.getObjectByName(cfg.pivotName);
      expect(pivot, `missing ${cfg.pivotName}`).toBeDefined();

      const opaqueDoorMeshes: Mesh[] = [];
      const doorBox = new Box3();
      pivot!.traverse((obj) => {
        if (obj instanceof Mesh && obj.visible && !cfg.excluded.has(obj.name)) {
          opaqueDoorMeshes.push(obj);
          doorBox.expandByObject(obj);
        }
      });

      const target = doorBox.getCenter(new Vector3());
      const camera = new PerspectiveCamera(30, 1, 0.1, 20);
      camera.position.set(1.29 + 4.2 * Math.cos(az), 1.35, cfg.side * 4.2 * Math.sin(az));
      camera.lookAt(target);
      camera.updateMatrixWorld(true);
      camera.updateProjectionMatrix();

      // Frame the 60x40 ray grid tightly onto the raised door's projected NDC bounds (+5% margin)
      let minNdcX = Infinity;
      let maxNdcX = -Infinity;
      let minNdcY = Infinity;
      let maxNdcY = -Infinity;
      for (const bx of [doorBox.min.x, doorBox.max.x]) {
        for (const by of [doorBox.min.y, doorBox.max.y]) {
          for (const bz of [doorBox.min.z, doorBox.max.z]) {
            const p = new Vector3(bx, by, bz).project(camera);
            if (p.x < minNdcX) minNdcX = p.x;
            if (p.x > maxNdcX) maxNdcX = p.x;
            if (p.y < minNdcY) minNdcY = p.y;
            if (p.y > maxNdcY) maxNdcY = p.y;
          }
        }
      }
      const padX = (maxNdcX - minNdcX) * 0.05;
      const padY = (maxNdcY - minNdcY) * 0.05;
      minNdcX -= padX;
      maxNdcX += padX;
      minNdcY -= padY;
      maxNdcY += padY;

      let mainDoorGaps = 0;
      let maxHorizontalGapCols = 0;
      let redBackPx = 0;
      let orangeBackPx = 0;
      let totalHits = 0;

      for (let r = 0; r < rows; r++) {
        const hitCols: boolean[] = new Array<boolean>(cols).fill(false);
        let firstCol = -1;
        let lastCol = -1;

        for (let c = 0; c < cols; c++) {
          ndc.set(
            minNdcX + ((c + 0.5) / cols) * (maxNdcX - minNdcX),
            maxNdcY - ((r + 0.5) / rows) * (maxNdcY - minNdcY),
          );
          raycaster.setFromCamera(ndc, camera);
          const hits = raycaster.intersectObjects(opaqueDoorMeshes, false);
          if (hits.length === 0) continue;

          hitCols[c] = true;
          totalHits++;
          if (firstCol === -1) firstCol = c;
          lastCol = c;

          const first = hits[0];
          if (first.object instanceof Mesh && first.face) {
            getWorldFaceNormal(first.object, first.face, normal);
            const isBackFace = normal.dot(raycaster.ray.direction) > 0;
            if (isBackFace && first.object.name === cfg.skinName) {
              redBackPx++;
            } else if (isBackFace && first.object.name === cfg.bolsterName) {
              orangeBackPx++;
            }
          }
        }

        if (firstCol !== -1 && lastCol > firstCol) {
          let run = 0;
          for (let c = firstCol + 1; c < lastCol; c++) {
            if (!hitCols[c]) {
              mainDoorGaps++;
              run++;
              if (run > maxHorizontalGapCols) maxHorizontalGapCols = run;
            } else {
              run = 0;
            }
          }
        }
      }

      expect(totalHits, `${cfg.label} door should occupy rear 3/4 view`).toBeGreaterThan(200);
      expect(
        { mainDoorGaps, maxHorizontalGapCols, redBackPx, orangeBackPx },
        `${cfg.label} rear 3/4 door continuity metrics`,
      ).toSatisfy(
        (m: { mainDoorGaps: number; maxHorizontalGapCols: number; redBackPx: number; orangeBackPx: number }) =>
          m.mainDoorGaps <= 2 && m.maxHorizontalGapCols <= 1 && m.redBackPx === 0 && m.orangeBackPx === 0,
      );
      expect(mainDoorGaps, `${cfg.label} mainDoorGaps`).toBeLessThanOrEqual(2);
      expect(maxHorizontalGapCols, `${cfg.label} maxHorizontalGapCols`).toBeLessThanOrEqual(1);
      expect(redBackPx, `${cfg.label} redBackPx`).toBe(0);
      expect(orangeBackPx, `${cfg.label} orangeBackPx`).toBe(0);
    }

    rig!.dispose?.();
    for (const mat of mapped.clonedMaterials) {
      mat.dispose();
    }
  });

  it('keeps door jambs hidden at 0deg closed without cabin occlusion, maintains clearance & zero drift across 0/28/56deg, and splits Object_346', () => {
    const scene = loadRevueltoSource();
    const rig = createLamborghiniRevueltoDoorRig(scene, '/storage/models/lamborghini-revuelto.usdz');
    expect(rig).not.toBeNull();
    scene.updateMatrixWorld(true);

    const pivotL = scene.getObjectByName('lambo_revuelto_door_pivot_L')!;
    const pivotR = scene.getObjectByName('lambo_revuelto_door_pivot_R')!;
    const jambL = findMesh(scene, 'lambo_revuelto_door_jamb_L');
    const jambR = findMesh(scene, 'lambo_revuelto_door_jamb_R');
    expect(jambL.parent).toBe(pivotL);
    expect(jambR.parent).toBe(pivotR);

    const opaqueEntries: Array<{ mesh: Mesh; box: Box3 }> = [];
    scene.traverse((obj) => {
      if (!(obj instanceof Mesh) || !obj.visible) return;
      const mats = getMaterialList(obj);
      if (mats.length > 0 && mats.every((m) => m.transparent)) return;
      opaqueEntries.push({ mesh: obj, box: new Box3().setFromObject(obj, true) });
    });

    const raycaster = new Raycaster();
    for (const { label, side, jamb, skinName } of [
      { label: 'L', side: 1, jamb: jambL, skinName: 'Object_550' },
      { label: 'R', side: -1, jamb: jambR, skinName: 'Object_548' },
    ]) {
      // Check outer door skin first, then all other opaque meshes whose world Box3 overlaps (x, y) outboard of the jamb hit
      const skinMesh = findMesh(scene, skinName);
      const otherOpaque = opaqueEntries.filter(
        ({ mesh, box }) =>
          mesh !== jamb &&
          mesh !== skinMesh &&
          box.max.x >= 0.24 &&
          box.min.x <= 1.86 &&
          box.max.y >= 0.01 &&
          box.min.y <= 0.79 &&
          (side > 0 ? box.max.z >= 0.65 : box.min.z <= -0.65),
      );

      // Closed 0deg exterior non-protrusion
      let exteriorProtrusions = 0;
      for (let x = 0.25; x <= 1.85 + 1e-6; x += 0.025) {
        for (let y = 0.02; y <= 0.78 + 1e-6; y += 0.025) {
          raycaster.set(new Vector3(x, y, side * 1.5), new Vector3(0, 0, -side));
          const jambHits = raycaster.intersectObject(jamb, false);
          if (jambHits.length === 0) continue;
          const jambDist = jambHits[0].distance;
          const skinHits = raycaster.intersectObject(skinMesh, false);
          if (skinHits.length > 0 && skinHits[0].distance < jambDist) continue;
          let occludedByBody = false;
          for (let i = 0; i < otherOpaque.length; i++) {
            const { mesh, box } = otherOpaque[i];
            if (x < box.min.x || x > box.max.x || y < box.min.y || y > box.max.y) continue;
            const hits = raycaster.intersectObject(mesh, false);
            if (hits.length > 0 && hits[0].distance < jambDist) {
              occludedByBody = true;
              break;
            }
          }
          if (!occludedByBody) {
            exteriorProtrusions++;
          }
        }
      }
      expect(exteriorProtrusions, `${label} closed 0deg exterior protrusions`).toBe(0);

      // Closed 0deg zero cabin-card occlusion
      const cardNames = ['Object_188', 'Object_68', 'Object_305', 'Object_152', 'Object_347'].map(
        (n) => `lambo_revuelto_door_${label}_${n}`,
      );
      const cardMeshes = cardNames.map((n) => findMesh(scene, n));
      const cabinTargets = [jamb, ...cardMeshes];
      let cabinOcclusions = 0;
      let cabinCardHits = 0;
      for (let x = 0.48; x <= 1.68 + 1e-6; x += 0.025) {
        for (let y = 0.20; y <= 0.76 + 1e-6; y += 0.025) {
          raycaster.set(new Vector3(x, y, side * 0.4), new Vector3(0, 0, side));
          const hits = raycaster.intersectObjects(cabinTargets, false);
          const firstCardHit = hits.find((h) => h.object !== jamb);
          if (!firstCardHit) continue;
          cabinCardHits++;
          const firstJambHit = hits.find((h) => h.object === jamb);
          if (firstJambHit && firstJambHit.distance < firstCardHit.distance - 1e-4) {
            cabinOcclusions++;
          }
        }
      }
      expect(cabinCardHits, `${label} cabin raycast should hit door card`).toBeGreaterThan(100);
      expect(cabinOcclusions, `${label} closed 0deg cabin-card occlusions`).toBe(0);
    }

    // Object_346 split checks + closed baselines
    const switchL = findMesh(scene, 'lambo_revuelto_door_L_Object_346');
    const switchR = findMesh(scene, 'lambo_revuelto_door_R_Object_346');
    const switchCenter = findMesh(scene, 'Object_346');
    expect(switchL.parent).toBe(pivotL);
    expect(switchR.parent).toBe(pivotR);
    expect(switchCenter.visible).toBe(true);
    const centerBox0 = new Box3().setFromObject(switchCenter, true);
    expect(Math.max(Math.abs(centerBox0.min.z), Math.abs(centerBox0.max.z))).toBeLessThanOrEqual(0.65);

    const closedJambL = getMeshCenter(scene, 'lambo_revuelto_door_jamb_L');
    const closedJambR = getMeshCenter(scene, 'lambo_revuelto_door_jamb_R');
    const closedSwitchL = getMeshCenter(scene, 'lambo_revuelto_door_L_Object_346');
    const closedSwitchR = getMeshCenter(scene, 'lambo_revuelto_door_R_Object_346');
    const closedSwitchCenter = getMeshCenter(scene, 'Object_346');

    const distSkinCardL0 = getMeshRigidCenter(scene, 'Object_550').distanceTo(
      getMeshRigidCenter(scene, 'lambo_revuelto_door_L_Object_188'),
    );
    const distSkinJambL0 = getMeshRigidCenter(scene, 'Object_550').distanceTo(
      getMeshRigidCenter(scene, 'lambo_revuelto_door_jamb_L'),
    );
    const distSkinCardR0 = getMeshRigidCenter(scene, 'Object_548').distanceTo(
      getMeshRigidCenter(scene, 'lambo_revuelto_door_R_Object_188'),
    );
    const distSkinJambR0 = getMeshRigidCenter(scene, 'Object_548').distanceTo(
      getMeshRigidCenter(scene, 'lambo_revuelto_door_jamb_R'),
    );

    // Mid-travel 28deg: zero relative drift & body clearance
    stepToHalfOpen(rig!);
    scene.updateMatrixWorld(true);
    const midAngle = 2 * Math.acos(MathUtils.clamp(pivotL.quaternion.w, -1, 1));
    expect(MathUtils.radToDeg(midAngle)).toBeCloseTo(28, 1);

    expect(
      Math.abs(
        getMeshRigidCenter(scene, 'Object_550').distanceTo(
          getMeshRigidCenter(scene, 'lambo_revuelto_door_L_Object_188'),
        ) - distSkinCardL0,
      ),
    ).toBeLessThan(1e-5);
    expect(
      Math.abs(
        getMeshRigidCenter(scene, 'Object_550').distanceTo(
          getMeshRigidCenter(scene, 'lambo_revuelto_door_jamb_L'),
        ) - distSkinJambL0,
      ),
    ).toBeLessThan(1e-5);
    expect(
      Math.abs(
        getMeshRigidCenter(scene, 'Object_548').distanceTo(
          getMeshRigidCenter(scene, 'lambo_revuelto_door_R_Object_188'),
        ) - distSkinCardR0,
      ),
    ).toBeLessThan(1e-5);
    expect(
      Math.abs(
        getMeshRigidCenter(scene, 'Object_548').distanceTo(
          getMeshRigidCenter(scene, 'lambo_revuelto_door_jamb_R'),
        ) - distSkinJambR0,
      ),
    ).toBeLessThan(1e-5);

    const clearanceFender28 = minWorldVertexDistance(findMesh(scene, 'Object_550'), findMesh(scene, 'Object_635'));
    expect(clearanceFender28, 'Object_550 clearance to Object_635 at 28deg').toBeGreaterThanOrEqual(0.008);

    // Full-open 56deg: zero relative drift, clearance, jamb & Object_346 motion
    rig!.step(true, 0, true);
    scene.updateMatrixWorld(true);

    expect(
      Math.abs(
        getMeshRigidCenter(scene, 'Object_550').distanceTo(
          getMeshRigidCenter(scene, 'lambo_revuelto_door_L_Object_188'),
        ) - distSkinCardL0,
      ),
    ).toBeLessThan(1e-5);
    expect(
      Math.abs(
        getMeshRigidCenter(scene, 'Object_550').distanceTo(
          getMeshRigidCenter(scene, 'lambo_revuelto_door_jamb_L'),
        ) - distSkinJambL0,
      ),
    ).toBeLessThan(1e-5);
    expect(
      Math.abs(
        getMeshRigidCenter(scene, 'Object_548').distanceTo(
          getMeshRigidCenter(scene, 'lambo_revuelto_door_R_Object_188'),
        ) - distSkinCardR0,
      ),
    ).toBeLessThan(1e-5);
    expect(
      Math.abs(
        getMeshRigidCenter(scene, 'Object_548').distanceTo(
          getMeshRigidCenter(scene, 'lambo_revuelto_door_jamb_R'),
        ) - distSkinJambR0,
      ),
    ).toBeLessThan(1e-5);

    const clearancePillar56 = minWorldVertexDistance(findMesh(scene, 'Object_550'), findMesh(scene, 'Object_749'));
    expect(clearancePillar56, 'Object_550 clearance to Object_749 at 56deg').toBeGreaterThanOrEqual(0.015);

    const openJambL = getMeshCenter(scene, 'lambo_revuelto_door_jamb_L');
    const openJambR = getMeshCenter(scene, 'lambo_revuelto_door_jamb_R');
    expect(openJambL.y).toBeGreaterThan(closedJambL.y + 0.35);
    expect(openJambL.z).toBeGreaterThan(closedJambL.z + 0.1);
    expect(openJambR.y).toBeGreaterThan(closedJambR.y + 0.35);
    expect(openJambR.z).toBeLessThan(closedJambR.z - 0.1);

    const openSwitchL = getMeshCenter(scene, 'lambo_revuelto_door_L_Object_346');
    const openSwitchR = getMeshCenter(scene, 'lambo_revuelto_door_R_Object_346');
    expect(openSwitchL.y).toBeGreaterThan(closedSwitchL.y + 0.3);
    expect(openSwitchR.y).toBeGreaterThan(closedSwitchR.y + 0.3);
    expect(getMeshCenter(scene, 'Object_346').distanceTo(closedSwitchCenter)).toBeLessThan(1e-5);

    // Close flush
    rig!.step(false, 0, true);
    scene.updateMatrixWorld(true);
    expect(getMeshCenter(scene, 'lambo_revuelto_door_jamb_L').distanceTo(closedJambL)).toBeLessThan(1e-4);
    expect(getMeshCenter(scene, 'lambo_revuelto_door_jamb_R').distanceTo(closedJambR)).toBeLessThan(1e-4);
    expect(getMeshCenter(scene, 'lambo_revuelto_door_L_Object_346').distanceTo(closedSwitchL)).toBeLessThan(1e-4);
    expect(getMeshCenter(scene, 'lambo_revuelto_door_R_Object_346').distanceTo(closedSwitchR)).toBeLessThan(1e-4);

    rig!.dispose?.();
  }, 15_000);

  it('sets DoubleSide on the 23 dark door inner/trim meshes, keeps Object_68/377/550/548 FrontSide, repaints BODY_PAINT in sync, and does not mutate shared USDLoader materials', () => {
    const source = loadRevueltoSource();
    const originalSides = new Map<Material, Material['side']>();
    source.traverse((obj) => {
      if (obj instanceof Mesh) {
        for (const mat of getMaterialList(obj)) {
          originalSides.set(mat, mat.side);
        }
      }
    });

    const scene = source.clone(true);
    const mapped = cloneAndPrepareMaterials(scene, REVUELTO_PAINT_RULES);
    expect(mapped.roleMaterials.BODY_PAINT.length).toBe(25);

    const rig = createLamborghiniRevueltoDoorRig(scene, '/storage/models/lamborghini-revuelto.usdz');
    expect(rig).not.toBeNull();

    // 11 symmetric dark inner door meshes (L & R halves) + 12 direct dark door trim meshes = 23 meshes
    const splitDarkMeshes = [
      'Object_188',
      'Object_347',
      'Object_348',
      'Object_305',
      'Object_371',
      'Object_152',
      'Object_154',
      'Object_155',
      'Object_156',
      'Object_186',
      'Object_187',
    ];
    for (const baseName of splitDarkMeshes) {
      for (const side of ['L', 'R'] as const) {
        const mesh = findMesh(scene, `lambo_revuelto_door_${side}_${baseName}`);
        for (const mat of getMaterialList(mesh)) {
          expect(mat.side, `${mesh.name} should be DoubleSide`).toBe(DoubleSide);
        }
      }
    }

    const directDarkMeshes = [
      'Object_557',
      'Object_553',
      'Object_698',
      'Object_697',
      'Object_694',
      'Object_693',
      'Object_696',
      'Object_695',
      'Object_90',
      'Object_91',
      'Object_92',
      'Object_93',
    ];
    for (const name of directDarkMeshes) {
      const mesh = findMesh(scene, name);
      for (const mat of getMaterialList(mesh)) {
        expect(mat.side, `${name} should be DoubleSide`).toBe(DoubleSide);
      }
    }

    // Keep Arancio bolster & stitching FrontSide so orange never bleeds on outside back
    for (const baseName of ['Object_68', 'Object_377']) {
      for (const side of ['L', 'R'] as const) {
        const mesh = findMesh(scene, `lambo_revuelto_door_${side}_${baseName}`);
        for (const mat of getMaterialList(mesh)) {
          expect(mat.side, `${mesh.name} should remain FrontSide`).toBe(FrontSide);
        }
      }
    }

    // Remove Object_550/548 from DoubleSide; keep aero wings DoubleSide
    for (const skinName of ['Object_550', 'Object_548']) {
      for (const mat of getMaterialList(findMesh(scene, skinName))) {
        expect(mat.side, `${skinName} should remain FrontSide`).toBe(FrontSide);
      }
    }
    for (const wingName of ['Object_820', 'Object_817', 'Object_818', 'Object_819']) {
      for (const mat of getMaterialList(findMesh(scene, wingName))) {
        expect(mat.side, `${wingName} should remain DoubleSide`).toBe(DoubleSide);
      }
    }

    // BODY_PAINT still repaints both Object_550 & Object_548 in sync with stationary hood Object_586
    for (const mat of mapped.roleMaterials.BODY_PAINT) {
      stepPaintInterpolation(mat, { hexColor: '#E8561A', finish: 'Metallic' }, 0, true);
    }
    const hoodHex = (findMesh(scene, 'Object_586').material as MeshStandardMaterial).color.getHexString();
    expect((findMesh(scene, 'Object_550').material as MeshStandardMaterial).color.getHexString()).toBe(hoodHex);
    expect((findMesh(scene, 'Object_548').material as MeshStandardMaterial).color.getHexString()).toBe(hoodHex);

    // Shared USDLoader source materials must never be mutated
    for (const [mat, origSide] of originalSides.entries()) {
      expect(mat.side, `shared USDLoader material ${mat.name || mat.uuid} was mutated`).toBe(origSide);
    }

    rig!.dispose?.();
    for (const mat of mapped.clonedMaterials) {
      mat.dispose();
    }
  });

  it('eliminates top-down sill/floor misses and horizontal Object_513 sill-wall back-face piercing at 56deg open on both sides', () => {
    const scene = loadRevueltoSource();
    const rig = createLamborghiniRevueltoDoorRig(scene, '/storage/models/lamborghini-revuelto.usdz');
    expect(rig).not.toBeNull();

    rig!.step(true, 0, true);
    scene.updateMatrixWorld(true);

    // 1. Top-down sill/floor raycast: 0 misses on both L & R at 56deg open
    const raycaster = new Raycaster();
    const topDownSides = [
      {
        label: 'L',
        side: 1,
        targets: ['Object_497', 'lambo_revuelto_undertray_L', 'Object_600', 'Object_631', 'Object_714', 'Object_628'],
      },
      {
        label: 'R',
        side: -1,
        targets: ['Object_496', 'lambo_revuelto_undertray_R', 'Object_599', 'Object_630', 'Object_720', 'Object_626'],
      },
    ];
    const topDownMisses: Record<string, number> = {};
    for (const { label, side, targets } of topDownSides) {
      const floorMeshes = targets.map((n) => findMesh(scene, n));
      let misses = 0;
      for (let x = 0.44; x <= 1.52 + 1e-6; x += 0.06) {
        for (let absZ = 0.58; absZ <= 0.94 + 1e-6; absZ += 0.04) {
          raycaster.set(new Vector3(x, 0.25, side * absZ), new Vector3(0, -1, 0));
          const hits = raycaster.intersectObjects(floorMeshes, false);
          if (hits.length === 0) misses++;
        }
      }
      topDownMisses[label] = misses;
    }

    // 2. Horizontal inward raycast hitting Object_513 at |Z| >= 0.63 on both L & R
    const doorScanBand = new Box3(new Vector3(0.2, 0.0, -1.6), new Vector3(1.9, 0.85, 1.6));
    const opaqueSceneMeshes: Mesh[] = [];
    scene.traverse((obj) => {
      if (!(obj instanceof Mesh) || !obj.visible) return;
      const mats = getMaterialList(obj);
      if (mats.length > 0 && mats.every((m) => m.transparent)) return;
      if (!new Box3().setFromObject(obj, true).intersectsBox(doorScanBand)) return;
      opaqueSceneMeshes.push(obj);
    });
    const horizNonWallHits: Record<string, number> = {};
    const sillWallMesh = findMesh(scene, 'Object_513');
    for (const { label, side, frontJamb } of [
      { label: 'L', side: 1, frontJamb: 'Object_631' },
      { label: 'R', side: -1, frontJamb: 'Object_630' },
    ]) {
      let nonWallHits = 0;
      for (let x = 0.55; x <= 1.45 + 1e-6; x += 0.15) {
        for (let y = 0.06; y <= 0.20 + 1e-6; y += 0.04) {
          raycaster.set(new Vector3(x, y, side * 2.0), new Vector3(0, 0, -side));
          const wallHits = raycaster.intersectObject(sillWallMesh, false);
          const hits = raycaster.intersectObjects(opaqueSceneMeshes, false);
          const first = hits[0];
          const hitsWall = wallHits.length > 0 && Math.abs(wallHits[0].point.z) >= 0.63;
          const firstIsOuterSill =
            first != null &&
            (first.object.name === 'Object_513' || first.object.name === frontJamb) &&
            Math.abs(first.point.z) >= 0.63;
          if (!hitsWall || !firstIsOuterSill) {
            nonWallHits++;
          }
        }
      }
      horizNonWallHits[label] = nonWallHits;
    }

    expect({ topDownMisses, horizNonWallHits }, 'Bug #2 sill/floor raycast misses').toEqual({
      topDownMisses: { L: 0, R: 0 },
      horizNonWallHits: { L: 0, R: 0 },
    });

    rig!.dispose?.();
  });

  it('sets DoubleSide on all door-opening sill/undertray meshes, matte PBR on cavity liners, and keeps undertray plates non-protruding with >=25mm door clearance across 0/28/56deg', () => {
    const scene = loadRevueltoSource();
    const rig = createLamborghiniRevueltoDoorRig(scene, '/storage/models/lamborghini-revuelto.usdz');
    expect(rig).not.toBeNull();

    rig!.step(true, 0, true);
    scene.updateMatrixWorld(true);

    // 1. Material checks on all 19 DOOR_OPENING_DOUBLE_SIDE_MESHES + matte liners
    const doubleSideSillMeshes = [
      'Object_496',
      'Object_497',
      'Object_714',
      'Object_720',
      'Object_513',
      'Object_600',
      'Object_599',
      'Object_631',
      'Object_630',
      'Object_310',
      'Object_309',
      'Object_628',
      'Object_626',
      'Object_627',
      'Object_625',
      'Object_542',
      'Object_544',
      'Object_556',
      'Object_558',
    ];
    for (const name of doubleSideSillMeshes) {
      const mesh = findMesh(scene, name);
      for (const mat of getMaterialList(mesh)) {
        expect(mat.side, `${name} should be DoubleSide`).toBe(DoubleSide);
      }
    }

    for (const linerName of ['Object_714', 'Object_720', 'Object_631', 'Object_630']) {
      const mat = findMesh(scene, linerName).material as MeshPhysicalMaterial;
      expect(mat.clearcoat, `${linerName} clearcoat`).toBe(0);
      expect(mat.roughness, `${linerName} roughness`).toBeGreaterThanOrEqual(0.7);
    }

    // 2. Protrusion & clearance check for lambo_revuelto_undertray_L/R across 0/28/56deg
    const plateChecks = [
      {
        label: 'L',
        plateName: 'lambo_revuelto_undertray_L',
        pivotName: 'lambo_revuelto_door_pivot_L',
        skirtNames: ['Object_600', 'Object_628'],
      },
      {
        label: 'R',
        plateName: 'lambo_revuelto_undertray_R',
        pivotName: 'lambo_revuelto_door_pivot_R',
        skirtNames: ['Object_599', 'Object_626'],
      },
    ];
    for (const { label, plateName, skirtNames } of plateChecks) {
      const plateBox = new Box3().setFromObject(findMesh(scene, plateName), true);
      const plateMaxAbsZ = Math.max(Math.abs(plateBox.min.z), Math.abs(plateBox.max.z));
      const skirtOuterMaxAbsZ = Math.min(
        ...skirtNames.map((n) => {
          const b = new Box3().setFromObject(findMesh(scene, n), true);
          return Math.max(Math.abs(b.min.z), Math.abs(b.max.z));
        }),
      );
      expect(plateMaxAbsZ, `${label} undertray max|Z|`).toBeLessThanOrEqual(0.961);
      expect(plateMaxAbsZ, `${label} undertray inside skirt outer lip`).toBeLessThan(skirtOuterMaxAbsZ);
      expect(plateBox.min.y, `${label} undertray above skirt bottom`).toBeGreaterThanOrEqual(-0.0005);
      expect(plateBox.max.y, `${label} undertray below floor plane`).toBeLessThan(0);
    }

    const assertDoorClearanceAtCurrentAngle = (angleLabel: string) => {
      scene.updateMatrixWorld(true);
      for (const { label, plateName, pivotName } of plateChecks) {
        const plateBox = new Box3().setFromObject(findMesh(scene, plateName), true);
        const pivot = scene.getObjectByName(pivotName)!;
        const doorBox = new Box3().setFromObject(pivot, true);
        expect(
          doorBox.min.y - plateBox.max.y,
          `${label} door-to-undertray clearance at ${angleLabel}`,
        ).toBeGreaterThanOrEqual(0.025);
      }
    };

    // 56deg (already open)
    assertDoorClearanceAtCurrentAngle('56deg');
    // 0deg (closed)
    rig!.step(false, 0, true);
    assertDoorClearanceAtCurrentAngle('0deg');
    // 28deg (mid-travel)
    stepToHalfOpen(rig!);
    assertDoorClearanceAtCurrentAngle('28deg');

    rig!.dispose?.();
  });

  it('maps and recolors all 4 Revuelto brake calipers cleanly after door rig setup without recoloring lettering, tires, rotors, rims, or body paint', () => {
    const source = loadRevueltoSource();
    const origCaliperHexes = new Map<string, string>();
    const caliperMeshes = ['Object_389', 'Object_390', 'Object_392', 'Object_395'];
    for (const name of caliperMeshes) {
      origCaliperHexes.set(name, (findMesh(source, name).material as MeshStandardMaterial).color.getHexString());
    }

    const scene = source.clone(true);
    const mapped = cloneAndPrepareMaterials(scene, REVUELTO_PAINT_RULES);
    expect(mapped.roleMaterials.BRAKE_CALIPER).toHaveLength(4);
    expect(mapped.roleMaterials.BODY_PAINT).toHaveLength(25);

    const rig = createLamborghiniRevueltoDoorRig(scene, '/storage/models/lamborghini-revuelto.usdz');
    expect(rig).not.toBeNull();

    // Door rig material polishing must preserve paintEngine BRAKE_CALIPER bindings on all 4 calipers
    const caliperMatSet = new Set<Material>(mapped.roleMaterials.BRAKE_CALIPER);
    for (const name of caliperMeshes) {
      const mat = findMesh(scene, name).material as Material;
      expect(caliperMatSet.has(mat), `${name} material must remain owned by BRAKE_CALIPER`).toBe(true);
    }

    // Apply Racing Red (#D71920) then switch to PCCB Yellow (#E8B500)
    for (const mat of mapped.roleMaterials.BRAKE_CALIPER) {
      stepAccentColorInterpolation(mat, '#D71920', 0, true);
    }
    for (const name of caliperMeshes) {
      expect((findMesh(scene, name).material as MeshStandardMaterial).color.getHexString()).toBe('d71920');
    }

    for (const mat of mapped.roleMaterials.BRAKE_CALIPER) {
      stepAccentColorInterpolation(mat, '#E8B500', 0, true);
    }
    for (const name of caliperMeshes) {
      expect((findMesh(scene, name).material as MeshStandardMaterial).color.getHexString()).toBe('e8b500');
    }

    // White caliper Lamborghini lettering stays white
    for (const decalName of ['Object_391', 'Object_393', 'Object_394', 'Object_396']) {
      expect((findMesh(scene, decalName).material as MeshStandardMaterial).color.getHexString()).toBe('f8f8f8');
    }

    // Tires & brake rotors remain untouched (not tinted to caliper yellow)
    for (const wheelPart of ['Object_164', 'Object_166', 'Object_168', 'Object_169', 'Object_163', 'Object_165', 'Object_167']) {
      expect((findMesh(scene, wheelPart).material as MeshStandardMaterial).color.getHexString()).not.toBe('e8b500');
    }

    // Alloy rims remain dark CarPaintBlack (not tinted to caliper yellow)
    for (const rimName of ['Object_199', 'Object_200', 'Object_222', 'Object_223']) {
      expect((findMesh(scene, rimName).material as MeshStandardMaterial).color.getHexString()).toBe('111419');
    }

    // Body paint stays isolated from caliper updates
    for (const bodyName of ['Object_586', 'Object_550', 'Object_548']) {
      expect((findMesh(scene, bodyName).material as MeshStandardMaterial).color.getHexString()).not.toBe('e8b500');
    }

    // Shared USDLoader source materials must remain unmutated
    for (const name of caliperMeshes) {
      expect((findMesh(source, name).material as MeshStandardMaterial).color.getHexString()).toBe(
        origCaliperHexes.get(name),
      );
    }

    rig!.dispose?.();
    for (const mat of mapped.clonedMaterials) {
      mat.dispose();
    }
  });

  it('preserves paintEngine WheelRim (8) and SeatLeather (56) ownership after Revuelto door rig polish without tinting dashboard or door cards', () => {
    const source = loadRevueltoSource();
    const scene = source.clone(true);
    const fullRules = [
      ...REVUELTO_PAINT_RULES,
      {
        semanticRole: 'WheelRim',
        targetMaterialPattern: '^CarPaintBlack_material_(?:374|376|378|380|415|417|419|421)$',
        useRegex: true,
        defaultHexColor: '#C2C6CD',
      },
      {
        semanticRole: 'SeatLeather',
        targetMaterialPattern: '^PelleNera_material_(?:47|49|51|53|55|57|59|61|71|73|91|93|95|97|99|101|1629|1631|1645|1647)$',
        useRegex: true,
        defaultHexColor: '#232428',
      },
      {
        semanticRole: 'SeatLeather',
        targetMaterialPattern:
          '^Alcantara(?:Forato)?_material_(?:3|5|43|45|63|65|67|69|87|89|111|554|570|572|574|576|616|645|1617|1619|1621|1623|1625|1627|1633|1635|1637|1639|1641|1643|1649|1651|1653|1655|1661|1663)$',
        useRegex: true,
        defaultHexColor: '#232428',
      },
    ];

    const mapped = cloneAndPrepareMaterials(scene, fullRules);
    expect(mapped.roleMaterials.WHEEL_RIM).toHaveLength(8);
    expect(mapped.roleMaterials.SEAT_LEATHER).toHaveLength(56);

    const rig = createLamborghiniRevueltoDoorRig(scene, '/storage/models/lamborghini-revuelto.usdz');
    expect(rig).not.toBeNull();

    for (const mat of mapped.roleMaterials.WHEEL_RIM) {
      stepAccentColorInterpolation(mat, '#9E8555', 0, true);
    }
    for (const mat of mapped.roleMaterials.SEAT_LEATHER) {
      stepAccentColorInterpolation(mat, '#691B22', 0, true);
    }

    for (const rimMeshName of ['Object_199', 'Object_200', 'Object_222', 'Object_223']) {
      expect((findMesh(scene, rimMeshName).material as MeshStandardMaterial).color.getHexString()).toBe('9e8555');
    }
    for (const seatMeshName of ['Object_835', 'Object_836', 'Object_338', 'Object_323']) {
      expect((findMesh(scene, seatMeshName).material as MeshStandardMaterial).color.getHexString()).toBe('691b22');
    }

    // Dashboard (Object_180/184) & inner door Alcantara (Object_188) must stay dark / un-tinted
    expect((findMesh(scene, 'Object_184').material as MeshStandardMaterial).color.getHexString()).not.toBe('691b22');
    expect((findMesh(scene, 'Object_188').material as MeshStandardMaterial).color.getHexString()).not.toBe('691b22');

    rig!.dispose?.();
    for (const mat of mapped.clonedMaterials) {
      mat.dispose();
    }
  });

  it('sets DoubleSide on front arch/footwell/rocker trims and all door trim hardware while keeping Object_68/377/550/548 FrontSide and raw source intact', () => {
    const rawSource = loadRevueltoSource();
    const scene = rawSource.clone(true);
    const rig = createLamborghiniRevueltoDoorRig(scene, '/storage/models/lamborghini-revuelto.usdz')!;
    expect(rig).not.toBeNull();
    rig.step(true, 1, true);
    scene.updateMatrixWorld(true);

    const newSillAndDoorTrims = [
      'Object_353',
      'Object_354',
      'Object_716',
      'Object_719',
      'Object_554',
      'Object_555',
      'Object_559',
      'Object_560',
      'Object_575',
      'Object_728',
      'Object_733',
      'Object_795',
      'Object_796',
      'Object_797',
      'Object_798',
      'Object_582',
      'Object_689',
      'Object_690',
      'Object_700',
      'Object_691',
      'Object_701',
      'Object_692',
      'Object_699',
      'Object_472',
      'Object_473',
      'Object_474',
      'Object_475',
      'Object_476',
      'Object_477',
      'Object_311',
      'Object_190',
      'lambo_revuelto_door_L_Object_356',
      'lambo_revuelto_door_R_Object_356',
      'lambo_revuelto_door_L_Object_346',
      'lambo_revuelto_door_R_Object_346',
    ];
    for (const name of newSillAndDoorTrims) {
      const mesh = findMesh(scene, name);
      for (const m of getMaterialList(mesh)) {
        expect(m.side, `${name} DoubleSide`).toBe(DoubleSide);
      }
    }

    for (const fsName of [
      'Object_550',
      'Object_548',
      'lambo_revuelto_door_L_Object_68',
      'lambo_revuelto_door_R_Object_68',
      'lambo_revuelto_door_L_Object_377',
      'lambo_revuelto_door_R_Object_377',
    ]) {
      for (const m of getMaterialList(findMesh(scene, fsName))) {
        expect(m.side, `${fsName} FrontSide`).toBe(FrontSide);
      }
    }

    for (const name of ['Object_353', 'Object_716', 'Object_559', 'Object_575', 'Object_582']) {
      for (const m of getMaterialList(findMesh(rawSource, name))) {
        expect(m.side, `raw ${name} FrontSide`).toBe(FrontSide);
      }
    }

    rig.dispose?.();
  });
});
