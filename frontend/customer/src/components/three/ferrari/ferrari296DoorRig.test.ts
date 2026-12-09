import { readFileSync } from 'node:fs';
import {
  Box3,
  DoubleSide,
  FrontSide,
  Mesh,
  MeshPhysicalMaterial,
  Vector3,
  type Material,
  type Object3D,
} from 'three';
import { USDLoader } from 'three/examples/jsm/loaders/USDLoader.js';
import { describe, expect, it, vi } from 'vitest';
import { createFerrari296DoorRig } from './ferrari296DoorRig';
import { computeNormalizedCarTransform } from '../porsche/modelUtils';
import { cloneAndPrepareMaterials, stepPaintInterpolation } from '../../../engine/paintEngine';

function loadFerrariSource() {
  const file = readFileSync(
    new URL('../../../../../../storage/models/ferrari-296-gtb.usdz', import.meta.url),
  );
  const buffer = Uint8Array.from(file).buffer;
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

function getMeshCenter(root: Object3D, name: string) {
  root.updateMatrixWorld(true);
  const obj = root.getObjectByName(name);
  expect(obj, `missing ${name}`).toBeDefined();
  return new Box3().setFromObject(obj!, true).getCenter(new Vector3());
}

describe('Ferrari 296 GTB 2-door hinged rig & forward transform', () => {
  it('returns null for Porsche, BMW, Maybach, Audi, and GLB assets so other models remain isolated', () => {
    const source = loadFerrariSource();
    expect(createFerrari296DoorRig(source.clone(true), '/storage/models/porsche-911-turbo-s.usdz')).toBeNull();
    expect(createFerrari296DoorRig(source.clone(true), '/storage/models/bmw-m4-competition.usdz')).toBeNull();
    expect(createFerrari296DoorRig(source.clone(true), '/storage/models/mercedes-maybach-s680.usdz')).toBeNull();
    expect(createFerrari296DoorRig(source.clone(true), '/storage/models/audi-rs-etron-gt.usdz')).toBeNull();
    expect(createFerrari296DoorRig(source.clone(true), '/storage/models/poc-coupe.glb')).toBeNull();
  });

  it('keeps Ferrari +Z forward orientation without extra Y rotation', () => {
    const source = loadFerrariSource();
    const transform = computeNormalizedCarTransform(
      source.clone(true),
      4.5,
      '/storage/models/ferrari-296-gtb.usdz',
    );
    expect(transform.rotationY).toBe(0);
  });

  it('starts closed, opens both doors symmetrically with glass, mirrors & door cards, keeps seats & dash stationary, and closes cleanly', () => {
    const source = loadFerrariSource();
    const scene = source.clone(true);
    const rig = createFerrari296DoorRig(scene, '/storage/models/ferrari-296-gtb.usdz');
    expect(rig).not.toBeNull();

    expect(scene.getObjectByName('ferrari296_door_pivot_L')).toBeDefined();
    expect(scene.getObjectByName('ferrari296_door_pivot_R')).toBeDefined();

    const parts = [
      'ferrari296_door_L_Paint_Geo_lodA_Ferrari_296GTB_2022Paint_Material_0',
      'ferrari296_door_R_Paint_Geo_lodA_Ferrari_296GTB_2022Paint_Material_0',
      'ferrari296_door_L_Coloured_Geo_lodA_Ferrari_296GTB_2022Coloured_Material_0',
      'ferrari296_door_R_Coloured_Geo_lodA_Ferrari_296GTB_2022Coloured_Material_0',
      'ferrari296_door_L_Base_Geo_lodA_Ferrari_296GTB_2022Base_Material_0',
      'ferrari296_door_R_Base_Geo_lodA_Ferrari_296GTB_2022Base_Material_0',
      'ferrari296_door_L_Window_Geo_lodA_Ferrari_296GTB_2022Window_Material_0',
      'ferrari296_door_R_Window_Geo_lodA_Ferrari_296GTB_2022Window_Material_0',
      'ferrari296_door_L_WindowInside_Geo_lodA_Ferrari_296GTB_2022WindowInside_Material_0',
      'ferrari296_door_R_WindowInside_Geo_lodA_Ferrari_296GTB_2022WindowInside_Material_0',
      'ferrari296_door_L_Light_Geo_lodA_Ferrari_296GTB_2022LightA_Material_0',
      'ferrari296_door_R_Light_Geo_lodA_Ferrari_296GTB_2022LightA_Material_0',
      'ferrari296_door_L_Interior_Geo_lodA_Ferrari_296GTB_2022InteriorA_Material_0',
      'ferrari296_door_R_Interior_Geo_lodA_Ferrari_296GTB_2022InteriorA_Material_0',
      'ferrari296_door_L_InteriorTilling_Geo_lodA_Ferrari_296GTB_2022InteriorTillingA_Material_0',
      'ferrari296_door_R_InteriorTilling_Geo_lodA_Ferrari_296GTB_2022InteriorTillingA_Material_0',
    ];

    const closedCenters = Object.fromEntries(parts.map((n) => [n, getMeshCenter(scene, n)]));

    // Traverse checking obj instanceof Mesh (USDLoader duplicates Group & Mesh names in this file)
    let interiorMesh: Mesh | undefined;
    let colouredMesh: Mesh | undefined;
    scene.traverse((obj) => {
      if (!(obj instanceof Mesh)) return;
      if (obj.name === 'Interior_Geo_lodA_Ferrari_296GTB_2022InteriorA_Material_0') {
        interiorMesh = obj;
      } else if (obj.name === 'Coloured_Geo_lodA_Ferrari_296GTB_2022Coloured_Material_0') {
        colouredMesh = obj;
      }
    });
    expect(interiorMesh).toBeDefined();
    expect(colouredMesh).toBeDefined();

    // Verify stationary seats/cabin (|x| < 0.0062) remain on BODY
    scene.updateMatrixWorld(true);
    const tmp = new Vector3();
    let cabinInteriorVertsBefore = 0;
    const intPos = interiorMesh!.geometry.getAttribute('position');
    for (let i = 0; i < intPos.count; i++) {
      tmp.fromBufferAttribute(intPos, i).applyMatrix4(interiorMesh!.matrixWorld);
      if (Math.abs(tmp.x) < 0.0062) cabinInteriorVertsBefore++;
    }
    expect(cabinInteriorVertsBefore).toBeGreaterThan(5000);

    let cabinVentsBefore = 0;
    const colPos = colouredMesh!.geometry.getAttribute('position');
    for (let i = 0; i < colPos.count; i++) {
      tmp.fromBufferAttribute(colPos, i).applyMatrix4(colouredMesh!.matrixWorld);
      if (Math.abs(tmp.x) < 0.0062) cabinVentsBefore++;
    }
    expect(cabinVentsBefore).toBeGreaterThan(100);

    // Open both doors 45° outward (L toward +X, R toward -X)
    rig!.step(true, 0, true);
    const openCenters = Object.fromEntries(parts.map((n) => [n, getMeshCenter(scene, n)]));

    const checkSymmetricOpen = (leftName: string, rightName: string) => {
      expect(openCenters[leftName].x).toBeGreaterThan(closedCenters[leftName].x + 0.002);
      expect(openCenters[rightName].x).toBeLessThan(closedCenters[rightName].x - 0.002);
      expect(Math.abs(openCenters[leftName].x + openCenters[rightName].x)).toBeLessThan(0.0005);
    };

    checkSymmetricOpen(
      'ferrari296_door_L_Paint_Geo_lodA_Ferrari_296GTB_2022Paint_Material_0',
      'ferrari296_door_R_Paint_Geo_lodA_Ferrari_296GTB_2022Paint_Material_0',
    );
    checkSymmetricOpen(
      'ferrari296_door_L_Window_Geo_lodA_Ferrari_296GTB_2022Window_Material_0',
      'ferrari296_door_R_Window_Geo_lodA_Ferrari_296GTB_2022Window_Material_0',
    );
    checkSymmetricOpen(
      'ferrari296_door_L_Coloured_Geo_lodA_Ferrari_296GTB_2022Coloured_Material_0',
      'ferrari296_door_R_Coloured_Geo_lodA_Ferrari_296GTB_2022Coloured_Material_0',
    );
    checkSymmetricOpen(
      'ferrari296_door_L_Interior_Geo_lodA_Ferrari_296GTB_2022InteriorA_Material_0',
      'ferrari296_door_R_Interior_Geo_lodA_Ferrari_296GTB_2022InteriorA_Material_0',
    );

    // Close doors cleanly back to closed center
    rig!.step(false, 0, true);
    for (const n of parts) {
      expect(getMeshCenter(scene, n).distanceTo(closedCenters[n])).toBeLessThan(1e-5);
    }

    // Source scene stays untouched and dispose releases geometries cleanly
    expect(source.getObjectByName('ferrari296_door_pivot_L')).toBeUndefined();
    rig!.dispose?.();
  });

  it('moves door speaker grilles with L/R, keeps A-pillar hinge plates on BODY, and applies DoubleSide without breaking shared BODY_PAINT', () => {
    const rawSource = loadFerrariSource();
    const paintName = 'Paint_Geo_lodA_Ferrari_296GTB_2022Paint_Material_0';
    const colouredName = 'Coloured_Geo_lodA_Ferrari_296GTB_2022Coloured_Material_0';
    const baseName = 'Base_Geo_lodA_Ferrari_296GTB_2022Base_Material_0';
    const interiorName = 'Interior_Geo_lodA_Ferrari_296GTB_2022InteriorA_Material_0';
    const grille6Name = 'Grille6_Geo_lodA_Ferrari_296GTB_2022Grille6A_Material_0';

    const findNamedMesh = (root: Object3D, name: string): Mesh => {
      let found: Mesh | undefined;
      root.traverse((obj) => {
        if (!found && obj instanceof Mesh && obj.name === name) found = obj;
      });
      expect(found, `missing mesh ${name}`).toBeDefined();
      return found!;
    };

    const rawPaintMat = findNamedMesh(rawSource, paintName).material as Material;
    const rawBaseMat = findNamedMesh(rawSource, baseName).material as Material;
    const rawInteriorMat = findNamedMesh(rawSource, interiorName).material as Material;
    expect(rawPaintMat.side).toBe(FrontSide);
    expect(rawBaseMat.side).toBe(FrontSide);
    expect(rawInteriorMat.side).toBe(FrontSide);

    // 1. Standalone rig (without pre-cloned role materials)
    const scene = rawSource.clone(true);
    const rig = createFerrari296DoorRig(scene, '/storage/models/ferrari-296-gtb.usdz')!;
    expect(rig).not.toBeNull();
    scene.updateMatrixWorld(true);

    // Grille6 door speaker grilles moved onto L & R doors while dashboard Grille6 stays on BODY
    const doorLGrille = findNamedMesh(scene, `ferrari296_door_L_${grille6Name}`);
    const doorRGrille = findNamedMesh(scene, `ferrari296_door_R_${grille6Name}`);
    const bodyGrille = findNamedMesh(scene, grille6Name);
    expect((doorLGrille.geometry.index?.count ?? 0) / 3).toBe(254);
    expect((doorRGrille.geometry.index?.count ?? 0) / 3).toBe(254);
    expect((bodyGrille.geometry.index?.count ?? 0) / 3).toBeGreaterThan(200);

    // No stolen A-pillar Paint hinge base plates on Door_L / Door_R (those small islands start at minZ >= 0.0062)
    const v = new Vector3();
    for (const key of ['L', 'R'] as const) {
      const doorPaint = findNamedMesh(scene, `ferrari296_door_${key}_${paintName}`);
      const pos = doorPaint.geometry.getAttribute('position');
      const idx = doorPaint.geometry.index?.array;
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
          v.fromBufferAttribute(pos, vi).applyMatrix4(doorPaint.matrixWorld);
          const vk = `${Math.round(v.x * 200000)}_${Math.round(v.y * 200000)}_${Math.round(v.z * 200000)}`;
          const prev = vMap.get(vk);
          if (prev !== undefined) union(prev, t);
          else vMap.set(vk, t);
        }
      }
      const minZs = new Map<number, number>();
      for (let t = 0; t < tc; t++) {
        const r = find(t);
        let prevMin = minZs.get(r) ?? Infinity;
        for (let k = 0; k < 3; k++) {
          const vi = idx ? idx[t * 3 + k] : t * 3 + k;
          v.fromBufferAttribute(pos, vi).applyMatrix4(doorPaint.matrixWorld);
          if (v.z < prevMin) prevMin = v.z;
        }
        minZs.set(r, prevMin);
      }
      for (const mZ of minZs.values()) {
        expect(mZ).toBeLessThan(0.006);
      }

      // Stationary A-pillar check-strap (Coloured maxZ=0.00648) & 3 hinge boots (InteriorA Z>=0.00623) stay on BODY
      for (const doorMeshName of [
        `ferrari296_door_${key}_${colouredName}`,
        `ferrari296_door_${key}_${interiorName}`,
      ]) {
        const doorSubMesh = findNamedMesh(scene, doorMeshName);
        const dPos = doorSubMesh.geometry.getAttribute('position');
        const dIdx = doorSubMesh.geometry.index?.array;
        const dTc = Math.floor((dIdx ? dIdx.length : dPos.count) / 3);
        expect(dTc).toBeGreaterThan(1000);
        for (let i = 0; i < dPos.count; i++) {
          v.fromBufferAttribute(dPos, i).applyMatrix4(doorSubMesh.matrixWorld);
          expect(v.z).toBeLessThanOrEqual(0.0062);
        }
      }
    }

    // Paint, Base, and moving door InteriorA have DoubleSide while raw source & BODY InteriorA stay FrontSide
    const bodyPaintMesh = findNamedMesh(scene, paintName);
    const bodyBaseMesh = findNamedMesh(scene, baseName);
    const bodyInteriorMesh = findNamedMesh(scene, interiorName);
    const doorLInterior = findNamedMesh(scene, `ferrari296_door_L_${interiorName}`);
    expect((bodyPaintMesh.material as Material).side).toBe(DoubleSide);
    expect((bodyBaseMesh.material as Material).side).toBe(DoubleSide);
    expect((doorLInterior.material as Material).side).toBe(DoubleSide);
    expect((bodyInteriorMesh.material as Material).side).toBe(FrontSide);
    expect(rawPaintMat.side).toBe(FrontSide);
    expect(rawBaseMat.side).toBe(FrontSide);
    expect(rawInteriorMat.side).toBe(FrontSide);
    rig.dispose?.();

    // 2. Pre-mapped BODY_PAINT role material stays identical object reference across body and open doors
    const mappedScene = rawSource.clone(true);
    const mapped = cloneAndPrepareMaterials(mappedScene, [
      {
        semanticRole: 'BodyPaint',
        targetMaterialPattern: 'Paint_Material_0$',
        useRegex: true,
        defaultHexColor: '#C40814',
      },
    ]);
    const mappedRig = createFerrari296DoorRig(mappedScene, '/storage/models/ferrari-296-gtb.usdz')!;
    expect(mappedRig).not.toBeNull();
    expect(mapped.roleMaterials.BODY_PAINT).toHaveLength(1);
    const sharedRoleMat = mapped.roleMaterials.BODY_PAINT[0] as MeshPhysicalMaterial;
    expect(sharedRoleMat.side).toBe(DoubleSide);
    stepPaintInterpolation(sharedRoleMat, { hexColor: '#0066CC', finish: 'Metallic' }, 0.016, true);
    const doorLPaintMat = findNamedMesh(mappedScene, `ferrari296_door_L_${paintName}`)
      .material as MeshPhysicalMaterial;
    const doorRPaintMat = findNamedMesh(mappedScene, `ferrari296_door_R_${paintName}`)
      .material as MeshPhysicalMaterial;
    expect(doorLPaintMat).toBe(sharedRoleMat);
    expect(doorRPaintMat).toBe(sharedRoleMat);
    expect(doorLPaintMat.color.getHexString()).toBe('0066cc');

    mappedRig.dispose?.();
    for (const mat of mapped.clonedMaterials) mat.dispose();
  });
});
