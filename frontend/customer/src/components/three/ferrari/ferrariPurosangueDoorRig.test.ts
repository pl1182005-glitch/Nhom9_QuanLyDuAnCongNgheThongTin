import { readFileSync } from 'node:fs';
import { Box3, DoubleSide, FrontSide, Mesh, Vector3, type Material, type Object3D } from 'three';
import { USDLoader } from 'three/examples/jsm/loaders/USDLoader.js';
import { describe, expect, it, vi } from 'vitest';
import { createFerrariPurosangueDoorRig } from './ferrariPurosangueDoorRig';
import { computeNormalizedCarTransform } from '../porsche/modelUtils';

function loadPurosangueSource() {
  const file = readFileSync(
    new URL('../../../../../../storage/models/ferrari-purosangue.usdz', import.meta.url),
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

const PAINT = 'Paint_Geo_lodA_Ferrari_PurosangueRewardRecycled_2023Paint_Material_0';
const CARBON2 = 'Carbon2_Geo_lodA_Ferrari_PurosangueRewardRecycled_2023Carbon2_Material_0';
const COLOURED = 'Coloured_Geo_lodA_Ferrari_PurosangueRewardRecycled_2023Coloured_Material_0';
const GRILLE5 = 'Grille5_Geo_lodA_Ferrari_PurosangueRewardRecycled_2023Grille5A_Material_0';
const WINDOW = 'Window_Geo_lodA_Ferrari_PurosangueRewardRecycled_2023Window_Material_0';
const INTERIOR = 'Interior_Geo_lodA_Ferrari_PurosangueRewardRecycled_2023InteriorA_Material_0';

describe('Ferrari Purosangue 4-door Welcome Coach-Door rig & forward transform', () => {
  it('returns null for Porsche, BMW, Maybach, Audi, 296 GTB, 12Cilindri Spider, and GLB assets so other models remain isolated', () => {
    const source = loadPurosangueSource();
    expect(createFerrariPurosangueDoorRig(source.clone(true), '/storage/models/porsche-911-turbo-s.usdz')).toBeNull();
    expect(createFerrariPurosangueDoorRig(source.clone(true), '/storage/models/bmw-m4-competition.usdz')).toBeNull();
    expect(createFerrariPurosangueDoorRig(source.clone(true), '/storage/models/mercedes-maybach-s680.usdz')).toBeNull();
    expect(createFerrariPurosangueDoorRig(source.clone(true), '/storage/models/audi-rs-etron-gt.usdz')).toBeNull();
    expect(createFerrariPurosangueDoorRig(source.clone(true), '/storage/models/ferrari-296-gtb.usdz')).toBeNull();
    expect(createFerrariPurosangueDoorRig(source.clone(true), '/storage/models/ferrari-12cilindri-spider.usdz')).toBeNull();
    expect(createFerrariPurosangueDoorRig(source.clone(true), '/storage/models/poc-coupe.glb')).toBeNull();
  });

  it('keeps Ferrari Purosangue +Z forward orientation without extra Y rotation', () => {
    const source = loadPurosangueSource();
    const transform = computeNormalizedCarTransform(
      source.clone(true),
      4.5,
      '/storage/models/ferrari-purosangue.usdz',
    );
    expect(transform.rotationY).toBe(0);
  });

  it('opens front doors forward and rear coach doors rearward around C-pillars, carries detached mirrors/glass/cards, keeps quarter glass & flares fixed, and closes cleanly', () => {
    const source = loadPurosangueSource();
    const scene = source.clone(true);
    const rig = createFerrariPurosangueDoorRig(scene, '/storage/models/ferrari-purosangue.usdz');
    expect(rig).not.toBeNull();

    for (const key of ['FL', 'FR', 'RL', 'RR'] as const) {
      expect(scene.getObjectByName(`ferrari_puro_door_pivot_${key}`)).toBeDefined();
    }

    const parts = [
      `ferrari_puro_door_FL_${PAINT}`,
      `ferrari_puro_door_FR_${PAINT}`,
      `ferrari_puro_door_RL_${PAINT}`,
      `ferrari_puro_door_RR_${PAINT}`,
      `ferrari_puro_door_FL_${COLOURED}`,
      `ferrari_puro_door_FR_${COLOURED}`,
      `ferrari_puro_door_RL_${COLOURED}`,
      `ferrari_puro_door_RR_${COLOURED}`,
      `ferrari_puro_door_FL_${WINDOW}`,
      `ferrari_puro_door_FR_${WINDOW}`,
      `ferrari_puro_door_RL_${WINDOW}`,
      `ferrari_puro_door_RR_${WINDOW}`,
      `ferrari_puro_door_FL_${CARBON2}`,
      `ferrari_puro_door_RL_${CARBON2}`,
      `ferrari_puro_door_FL_${GRILLE5}`,
      `ferrari_puro_door_RR_${GRILLE5}`,
      `ferrari_puro_door_FL_${INTERIOR}`,
      `ferrari_puro_door_RR_${INTERIOR}`,
    ];

    const closedCenters = Object.fromEntries(parts.map((n) => [n, getMeshCenter(scene, n)]));

    // Traverse checking obj instanceof Mesh (USDLoader duplicates Group & Mesh names in this file)
    let windowMesh: Mesh | undefined;
    let carbon2Mesh: Mesh | undefined;
    let colouredBodyMesh: Mesh | undefined;
    scene.traverse((obj) => {
      if (!(obj instanceof Mesh)) return;
      if (obj.name === WINDOW) windowMesh = obj;
      else if (obj.name === CARBON2) carbon2Mesh = obj;
      else if (obj.name === COLOURED) colouredBodyMesh = obj;
    });
    expect(windowMesh).toBeDefined();
    expect(carbon2Mesh).toBeDefined();
    expect(colouredBodyMesh).toBeDefined();

    scene.updateMatrixWorld(true);
    const tmp = new Vector3();

    // Front & rear door Coloured meshes must carry their beltline window moldings
    const flColouredBox = new Box3().setFromObject(
      scene.getObjectByName(`ferrari_puro_door_FL_${COLOURED}`)!,
      true,
    );
    const rlColouredBox = new Box3().setFromObject(
      scene.getObjectByName(`ferrari_puro_door_RL_${COLOURED}`)!,
      true,
    );
    expect(flColouredBox.min.z).toBeLessThan(-0.0045);
    expect(flColouredBox.max.z).toBeGreaterThan(0.0035);
    expect(rlColouredBox.min.z).toBeLessThan(-0.0125);
    expect(rlColouredBox.max.z).toBeGreaterThan(-0.0055);

    // Remaining BODY Coloured mesh must have zero stray beltline tris across front/rear doorways,
    // while keeping B-pillar and C-pillar / quarter-window surrounds intact
    const colPos = colouredBodyMesh!.geometry.getAttribute('position');
    const colIdx = colouredBodyMesh!.geometry.index?.array;
    const colTriCount = Math.floor((colIdx ? colIdx.length : colPos.count) / 3);
    let frontDoorwayBeltTris = 0;
    let rearDoorwayBeltTris = 0;
    let fixedBPillarTris = 0;
    let fixedCPillarTris = 0;
    const v0 = new Vector3();
    const v1 = new Vector3();
    const v2 = new Vector3();
    for (let t = 0; t < colTriCount; t++) {
      const i0 = colIdx ? colIdx[t * 3] : t * 3;
      const i1 = colIdx ? colIdx[t * 3 + 1] : t * 3 + 1;
      const i2 = colIdx ? colIdx[t * 3 + 2] : t * 3 + 2;
      v0.fromBufferAttribute(colPos, i0).applyMatrix4(colouredBodyMesh!.matrixWorld);
      v1.fromBufferAttribute(colPos, i1).applyMatrix4(colouredBodyMesh!.matrixWorld);
      v2.fromBufferAttribute(colPos, i2).applyMatrix4(colouredBodyMesh!.matrixWorld);
      const cx = (v0.x + v1.x + v2.x) / 3;
      const cy = (v0.y + v1.y + v2.y) / 3;
      const cz = (v0.z + v1.z + v2.z) / 3;
      const absX = Math.abs(cx);
      if (absX > 0.0076 && cy > 0.0108 && cy < 0.0135 && cz > -0.004 && cz < 0.002) {
        frontDoorwayBeltTris++;
      }
      if (absX > 0.0074 && cy > 0.0108 && cy < 0.0135 && cz > -0.0118 && cz < -0.0061) {
        rearDoorwayBeltTris++;
      }
      if (absX > 0.0075 && cy > 0.0115 && cy < 0.0145 && cz > -0.006 && cz < -0.0042) {
        fixedBPillarTris++;
      }
      if (absX > 0.0068 && cy > 0.0122 && cy < 0.014 && cz > -0.0142 && cz < -0.0115) {
        fixedCPillarTris++;
      }
    }
    expect(frontDoorwayBeltTris).toBe(0);
    expect(rearDoorwayBeltTris).toBe(0);
    expect(fixedBPillarTris).toBeGreaterThanOrEqual(100);
    expect(fixedCPillarTris).toBeGreaterThanOrEqual(180);

    // Fixed rear quarter glass (z < -0.0124, y > 0.0124) stays on BODY
    let quarterGlassVerts = 0;
    const winPos = windowMesh!.geometry.getAttribute('position');
    for (let i = 0; i < winPos.count; i++) {
      tmp.fromBufferAttribute(winPos, i).applyMatrix4(windowMesh!.matrixWorld);
      if (tmp.z < -0.0124 && tmp.y > 0.0124) quarterGlassVerts++;
    }
    expect(quarterGlassVerts).toBeGreaterThan(20);

    // Fixed rear quarter wheel-arch carbon flare (z < -0.0145) stays on BODY
    let rearFlareVerts = 0;
    const cbPos = carbon2Mesh!.geometry.getAttribute('position');
    for (let i = 0; i < cbPos.count; i++) {
      tmp.fromBufferAttribute(cbPos, i).applyMatrix4(carbon2Mesh!.matrixWorld);
      if (tmp.z < -0.0145) rearFlareVerts++;
    }
    expect(rearFlareVerts).toBeGreaterThan(200);

    // Open all 4 doors 45 deg outward (authentic Coach Doors on RL/RR)
    rig!.step(true, 0, true);
    const openCenters = Object.fromEntries(parts.map((n) => [n, getMeshCenter(scene, n)]));

    // Front doors swing outward in X AND forward (+Z)
    expect(openCenters[`ferrari_puro_door_FL_${PAINT}`].x).toBeGreaterThan(
      closedCenters[`ferrari_puro_door_FL_${PAINT}`].x + 0.002,
    );
    expect(openCenters[`ferrari_puro_door_FR_${PAINT}`].x).toBeLessThan(
      closedCenters[`ferrari_puro_door_FR_${PAINT}`].x - 0.002,
    );
    expect(openCenters[`ferrari_puro_door_FL_${PAINT}`].z).toBeGreaterThan(
      closedCenters[`ferrari_puro_door_FL_${PAINT}`].z,
    );
    expect(openCenters[`ferrari_puro_door_FR_${PAINT}`].z).toBeGreaterThan(
      closedCenters[`ferrari_puro_door_FR_${PAINT}`].z,
    );

    // Rear Welcome Coach Doors swing outward in X AND REARWARD (-Z) around C-pillars!
    expect(openCenters[`ferrari_puro_door_RL_${PAINT}`].x).toBeGreaterThan(
      closedCenters[`ferrari_puro_door_RL_${PAINT}`].x + 0.0015,
    );
    expect(openCenters[`ferrari_puro_door_RR_${PAINT}`].x).toBeLessThan(
      closedCenters[`ferrari_puro_door_RR_${PAINT}`].x - 0.0015,
    );
    expect(openCenters[`ferrari_puro_door_RL_${PAINT}`].z).toBeLessThan(
      closedCenters[`ferrari_puro_door_RL_${PAINT}`].z,
    );
    expect(openCenters[`ferrari_puro_door_RR_${PAINT}`].z).toBeLessThan(
      closedCenters[`ferrari_puro_door_RR_${PAINT}`].z,
    );

    // Left / Right symmetry + detached mirror arms & beltline trim moving with front & rear doors
    expect(
      Math.abs(openCenters[`ferrari_puro_door_FL_${PAINT}`].x + openCenters[`ferrari_puro_door_FR_${PAINT}`].x),
    ).toBeLessThan(0.0005);
    expect(
      Math.abs(openCenters[`ferrari_puro_door_RL_${PAINT}`].x + openCenters[`ferrari_puro_door_RR_${PAINT}`].x),
    ).toBeLessThan(0.0005);
    expect(openCenters[`ferrari_puro_door_FL_${COLOURED}`].x).toBeGreaterThan(
      closedCenters[`ferrari_puro_door_FL_${COLOURED}`].x + 0.0008,
    );
    expect(openCenters[`ferrari_puro_door_FR_${COLOURED}`].x).toBeLessThan(
      closedCenters[`ferrari_puro_door_FR_${COLOURED}`].x - 0.0008,
    );
    expect(openCenters[`ferrari_puro_door_RL_${COLOURED}`].x).toBeGreaterThan(
      closedCenters[`ferrari_puro_door_RL_${COLOURED}`].x + 0.001,
    );
    expect(openCenters[`ferrari_puro_door_RR_${COLOURED}`].x).toBeLessThan(
      closedCenters[`ferrari_puro_door_RR_${COLOURED}`].x - 0.001,
    );
    expect(openCenters[`ferrari_puro_door_RL_${COLOURED}`].z).toBeLessThan(
      closedCenters[`ferrari_puro_door_RL_${COLOURED}`].z,
    );
    expect(openCenters[`ferrari_puro_door_RR_${COLOURED}`].z).toBeLessThan(
      closedCenters[`ferrari_puro_door_RR_${COLOURED}`].z,
    );
    expect(
      Math.abs(openCenters[`ferrari_puro_door_RL_${COLOURED}`].x + openCenters[`ferrari_puro_door_RR_${COLOURED}`].x),
    ).toBeLessThan(0.0005);

    // Close all 4 doors cleanly back to closed center
    rig!.step(false, 0, true);
    for (const n of parts) {
      expect(getMeshCenter(scene, n).distanceTo(closedCenters[n])).toBeLessThan(1e-5);
    }

    expect(source.getObjectByName('ferrari_puro_door_pivot_FL')).toBeUndefined();
    rig!.dispose?.();
  });

  it('keeps B-pillar interior trim specks on BODY and sets depthWrite = false on cloned window materials without mutating source', () => {
    const rawSource = loadPurosangueSource();
    const rawWindowMats: Material[] = [];
    rawSource.traverse((obj) => {
      if (obj instanceof Mesh && /Window(Inside)?_Material_0$/i.test(obj.name)) {
        const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        if (mat) rawWindowMats.push(mat);
      }
    });
    expect(rawWindowMats.length).toBeGreaterThan(0);
    for (const mat of rawWindowMats) expect(mat.depthWrite).toBe(true);

    const scene = rawSource.clone(true);
    const rig = createFerrariPurosangueDoorRig(scene, '/storage/models/ferrari-purosangue.usdz');
    expect(rig).not.toBeNull();
    scene.updateMatrixWorld(true);

    // Panoramic roof glass & door glazing have depthWrite = false on cloned scene
    let checkedClonedWin = 0;
    scene.traverse((obj) => {
      if (obj instanceof Mesh && /Window(Inside)?_Material_0$/i.test(obj.name)) {
        const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        if (mat) {
          expect(mat.depthWrite).toBe(false);
          checkedClonedWin++;
        }
      }
    });
    expect(checkedClonedWin).toBeGreaterThanOrEqual(4);
    for (const mat of rawWindowMats) expect(mat.depthWrite).toBe(true);

    // RL and RR Interior meshes carry no small high B-pillar specks (triCount <= 120 with minY >= 0.011 && minZ >= -0.0062)
    const v = new Vector3();
    for (const key of ['RL', 'RR'] as const) {
      const doorInterior = scene.getObjectByName(`ferrari_puro_door_${key}_${INTERIOR}`) as Mesh;
      expect(doorInterior).toBeDefined();
      const pos = doorInterior.geometry.getAttribute('position');
      const idx = doorInterior.geometry.index?.array;
      const triCount = Math.floor((idx ? idx.length : pos.count) / 3);
      const parent = new Int32Array(triCount);
      for (let i = 0; i < triCount; i++) parent[i] = i;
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
      for (let t = 0; t < triCount; t++) {
        for (let k = 0; k < 3; k++) {
          const vi = idx ? idx[t * 3 + k] : t * 3 + k;
          v.fromBufferAttribute(pos, vi).applyMatrix4(doorInterior.matrixWorld);
          const vKey = `${Math.round(v.x * 200000)}_${Math.round(v.y * 200000)}_${Math.round(v.z * 200000)}`;
          const prev = vMap.get(vKey);
          if (prev !== undefined) union(prev, t);
          else vMap.set(vKey, t);
        }
      }
      const bounds = new Map<number, { tris: number; minY: number; minZ: number }>();
      for (let t = 0; t < triCount; t++) {
        const r = find(t);
        const prev = bounds.get(r) ?? { tris: 0, minY: Infinity, minZ: Infinity };
        prev.tris++;
        for (let k = 0; k < 3; k++) {
          const vi = idx ? idx[t * 3 + k] : t * 3 + k;
          v.fromBufferAttribute(pos, vi).applyMatrix4(doorInterior.matrixWorld);
          if (v.y < prev.minY) prev.minY = v.y;
          if (v.z < prev.minZ) prev.minZ = v.z;
        }
        bounds.set(r, prev);
      }
      for (const b of bounds.values()) {
        expect(b.tris <= 120 && b.minY >= 0.011 && b.minZ >= -0.0062).toBe(false);
      }
    }

    rig!.dispose?.();
  });

  it('enables DoubleSide across all 9 Purosangue door and BODY sill/pillar materials without mutating raw source', () => {
    const rawSource = loadPurosangueSource();
    const rawMats: Material[] = [];
    rawSource.traverse((obj) => {
      if (obj instanceof Mesh && /2023(?:Paint|Carbon2|Coloured|Base|Grille5A|LightA|InteriorA|Window(?:Inside)?)_Material_0$/.test(obj.name)) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          expect(m.side).toBe(FrontSide);
          rawMats.push(m);
        }
      }
    });
    expect(rawMats.length).toBe(9);

    const scene = rawSource.clone(true);
    const rig = createFerrariPurosangueDoorRig(scene, '/storage/models/ferrari-purosangue.usdz')!;
    expect(rig).not.toBeNull();
    rig.step(true, 1, true);
    scene.updateMatrixWorld(true);

    let doorCount = 0;
    let bodyCount = 0;
    scene.traverse((obj) => {
      if (!(obj instanceof Mesh) || !obj.visible) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      if (obj.name.startsWith('ferrari_puro_door_')) {
        doorCount++;
        for (const m of mats) {
          expect(m.side, `${obj.name} DoubleSide`).toBe(DoubleSide);
          if (/Window/i.test(obj.name)) expect(m.depthWrite).toBe(false);
          else if (!m.transparent) expect(m.depthWrite).toBe(true);
        }
      } else if (/2023(?:Paint|Carbon2|Coloured|Base|Grille5A|LightA|InteriorA|Window(?:Inside)?)_Material_0$/.test(obj.name)) {
        bodyCount++;
        for (const m of mats) {
          expect(m.side, `BODY ${obj.name} DoubleSide`).toBe(DoubleSide);
          if (/Window/i.test(obj.name)) expect(m.depthWrite).toBe(false);
          else if (!m.transparent) expect(m.depthWrite).toBe(true);
        }
      }
    });
    expect(doorCount).toBe(34);
    expect(bodyCount).toBe(9);

    for (const m of rawMats) expect(m.side).toBe(FrontSide);

    // A-pillar 67-tri InteriorA tweeter trim must remain on BODY rather than floating outside open FL/FR mirrors
    const v = new Vector3();
    for (const side of ['FL', 'FR'] as const) {
      const frontInt = scene.getObjectByName(
        `ferrari_puro_door_${side}_Interior_Geo_lodA_Ferrari_PurosangueRewardRecycled_2023InteriorA_Material_0`,
      ) as Mesh;
      const pos = frontInt.geometry.getAttribute('position');
      const idx = frontInt.geometry.index?.array;
      const tc = Math.floor((idx ? idx.length : pos.count) / 3);
      let strayTweeterVerts = 0;
      for (let t = 0; t < tc; t++) {
        let minY = Infinity;
        let maxAbsX = 0;
        for (let k = 0; k < 3; k++) {
          const vi = idx ? idx[t * 3 + k] : t * 3 + k;
          v.fromBufferAttribute(pos, vi).applyMatrix4(frontInt.matrixWorld);
          if (v.y < minY) minY = v.y;
          maxAbsX = Math.max(maxAbsX, Math.abs(v.x));
        }
        if (minY >= 0.011 && maxAbsX <= 0.0076) strayTweeterVerts++;
      }
      expect(strayTweeterVerts).toBe(0);
    }

    rig.dispose?.();
  });
});
