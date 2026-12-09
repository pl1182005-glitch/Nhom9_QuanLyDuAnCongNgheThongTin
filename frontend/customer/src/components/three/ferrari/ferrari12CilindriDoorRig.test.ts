import { readFileSync } from 'node:fs';
import { Box3, Mesh, Vector3, type Object3D } from 'three';
import { USDLoader } from 'three/examples/jsm/loaders/USDLoader.js';
import { describe, expect, it, vi } from 'vitest';
import { createFerrari12CilindriDoorRig } from './ferrari12CilindriDoorRig';
import { computeNormalizedCarTransform } from '../porsche/modelUtils';

function loadFerrari12CilindriSource() {
  const file = readFileSync(
    new URL('../../../../../../storage/models/ferrari-12cilindri-spider.usdz', import.meta.url),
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

const PAINT_MESH =
  'C_Paint_Geo_lodA_Paint_Geo_lodA_Ferrari_12CilindriSpiderRewardRecycled_2024Paint_Material_C_Ferrari_12CilindriSpiderRewardRecycled_2024Paint_Material1_0';
const COLOURED_MESH =
  'C_Coloured_Geo_lodA_Coloured_Geo_lodA_Ferrari_12CilindriSpiderRewardRecycled_2024Coloured_Material_C_Ferrari_12CilindriSpiderRewardRecycled_2024Coloured_Material1_0';
const BASE_MESH =
  'C_Base_Geo_lodA_Base_Geo_lodA_Ferrari_12CilindriSpiderRewardRecycled_2024Base_Material_C_Ferrari_12CilindriSpiderRewardRecycled_2024Base_Material1_0';
const GRILLE7_MESH =
  'C_GrilleAlpha7_Geo_lodA_GrilleAlpha7_Geo_lodA_Ferrari_12CilindriSpiderRewardRecycled_2024GrilleAlpha7_f950f24_C_Ferrari_12CilindriSpiderRewardRecycled_2024GrilleAlpha7_f950f25_0';
const WINDOW_MESH =
  'C_Window_Geo_lodA_Window_Geo_lodA_Ferrari_12CilindriSpiderRewardRecycled_2024Window_Material_C_Ferrari_12CilindriSpiderRewardRecycled_2024Window_Material1_0';
const WINDOW_IN_MESH =
  'C_WindowInside_Geo_lodA_WindowInside_Geo_lodA_Ferrari_12CilindriSpiderRewardRecycled_2024WindowInside_4d83277_C_Ferrari_12CilindriSpiderRewardRecycled_2024Window_Material1_0';
const LIGHT_MESH =
  'C_Light_Geo_lodA_Light_Geo_lodA_Ferrari_12CilindriSpiderRewardRecycled_2024LightA_Material_C_Ferrari_12CilindriSpiderRewardRecycled_2024LightA_Material1_0';
const INT_A_MESH =
  'C_Interior_Geo_lodA_Interior_Geo_lodA_Ferrari_12CilindriSpiderRewardRecycled_2024InteriorA_Material_C_Ferrari_12CilindriSpiderRewardRecycled_2024InteriorA_Material1_0';
const INT_C2_MESH =
  'C_Interior_Geo_lodA_Interior_Geo_lodA_Ferrari_12CilindriSpiderRewardRecycled_2024InteriorA_Material_C_int_C2_0';

describe('Ferrari 12Cilindri Spider 2-door hinged rig & forward transform', () => {
  it('returns null for Porsche, BMW, Maybach, Audi, Ferrari 296 GTB, and GLB assets so other models remain isolated', () => {
    const source = loadFerrari12CilindriSource();
    expect(createFerrari12CilindriDoorRig(source.clone(true), '/storage/models/porsche-911-turbo-s.usdz')).toBeNull();
    expect(createFerrari12CilindriDoorRig(source.clone(true), '/storage/models/bmw-m4-competition.usdz')).toBeNull();
    expect(createFerrari12CilindriDoorRig(source.clone(true), '/storage/models/mercedes-maybach-s680.usdz')).toBeNull();
    expect(createFerrari12CilindriDoorRig(source.clone(true), '/storage/models/audi-rs-etron-gt.usdz')).toBeNull();
    expect(createFerrari12CilindriDoorRig(source.clone(true), '/storage/models/ferrari-296-gtb.usdz')).toBeNull();
    expect(createFerrari12CilindriDoorRig(source.clone(true), '/storage/models/poc-coupe.glb')).toBeNull();
  });

  it('keeps Ferrari 12Cilindri Spider +Z forward orientation without extra Y rotation', () => {
    const source = loadFerrari12CilindriSource();
    const transform = computeNormalizedCarTransform(
      source.clone(true),
      4.5,
      '/storage/models/ferrari-12cilindri-spider.usdz',
    );
    expect(transform.rotationY).toBe(0);
  });

  it('starts closed, opens both doors symmetrically with glass, mirrors, speaker grilles & door cards, keeps seats/dash/sills stationary, and closes cleanly', () => {
    const source = loadFerrari12CilindriSource();
    const scene = source.clone(true);
    const rig = createFerrari12CilindriDoorRig(scene, '/storage/models/ferrari-12cilindri-spider.usdz');
    expect(rig).not.toBeNull();

    expect(scene.getObjectByName('ferrari12c_door_pivot_L')).toBeDefined();
    expect(scene.getObjectByName('ferrari12c_door_pivot_R')).toBeDefined();

    const parts = [
      `ferrari12c_door_L_${PAINT_MESH}`,
      `ferrari12c_door_R_${PAINT_MESH}`,
      `ferrari12c_door_L_${COLOURED_MESH}`,
      `ferrari12c_door_R_${COLOURED_MESH}`,
      `ferrari12c_door_L_${BASE_MESH}`,
      `ferrari12c_door_R_${BASE_MESH}`,
      `ferrari12c_door_L_${GRILLE7_MESH}`,
      `ferrari12c_door_R_${GRILLE7_MESH}`,
      `ferrari12c_door_L_${WINDOW_MESH}`,
      `ferrari12c_door_R_${WINDOW_MESH}`,
      `ferrari12c_door_L_${WINDOW_IN_MESH}`,
      `ferrari12c_door_R_${WINDOW_IN_MESH}`,
      `ferrari12c_door_L_${LIGHT_MESH}`,
      `ferrari12c_door_R_${LIGHT_MESH}`,
      `ferrari12c_door_L_${INT_A_MESH}`,
      `ferrari12c_door_R_${INT_A_MESH}`,
      `ferrari12c_door_L_${INT_C2_MESH}`,
      `ferrari12c_door_R_${INT_C2_MESH}`,
    ];

    const closedCenters = Object.fromEntries(parts.map((n) => [n, getMeshCenter(scene, n)]));

    // Traverse checking obj instanceof Mesh (USDLoader duplicates Group & Mesh names in this model)
    let interiorMesh: Mesh | undefined;
    let grille7Mesh: Mesh | undefined;
    scene.traverse((obj) => {
      if (!(obj instanceof Mesh)) return;
      if (obj.name === INT_A_MESH) interiorMesh = obj;
      else if (obj.name === GRILLE7_MESH) grille7Mesh = obj;
    });
    expect(interiorMesh).toBeDefined();
    expect(grille7Mesh).toBeDefined();

    scene.updateMatrixWorld(true);
    const tmp = new Vector3();

    // Stationary cabin interior & dashboard vents (|x| < 0.0062) stay on BODY
    let cabinInteriorVerts = 0;
    const intPos = interiorMesh!.geometry.getAttribute('position');
    for (let i = 0; i < intPos.count; i++) {
      tmp.fromBufferAttribute(intPos, i).applyMatrix4(interiorMesh!.matrixWorld);
      if (Math.abs(tmp.x) < 0.0062) cabinInteriorVerts++;
    }
    expect(cabinInteriorVerts).toBeGreaterThan(5000);

    // Door sill treadplate on GrilleAlpha7 (y < 0.0035) stays on BODY
    let sillTreadVerts = 0;
    const grPos = grille7Mesh!.geometry.getAttribute('position');
    for (let i = 0; i < grPos.count; i++) {
      tmp.fromBufferAttribute(grPos, i).applyMatrix4(grille7Mesh!.matrixWorld);
      if (tmp.y < 0.0035) sillTreadVerts++;
    }
    expect(sillTreadVerts).toBeGreaterThan(20);

    // Open both doors 45° outward (L toward +X, R toward -X)
    rig!.step(true, 0, true);
    const openCenters = Object.fromEntries(parts.map((n) => [n, getMeshCenter(scene, n)]));

    const checkSymmetricOpen = (leftName: string, rightName: string) => {
      expect(openCenters[leftName].x).toBeGreaterThan(closedCenters[leftName].x + 0.002);
      expect(openCenters[rightName].x).toBeLessThan(closedCenters[rightName].x - 0.002);
      expect(Math.abs(openCenters[leftName].x + openCenters[rightName].x)).toBeLessThan(0.0005);
    };

    checkSymmetricOpen(`ferrari12c_door_L_${PAINT_MESH}`, `ferrari12c_door_R_${PAINT_MESH}`);
    checkSymmetricOpen(`ferrari12c_door_L_${WINDOW_MESH}`, `ferrari12c_door_R_${WINDOW_MESH}`);
    checkSymmetricOpen(`ferrari12c_door_L_${COLOURED_MESH}`, `ferrari12c_door_R_${COLOURED_MESH}`);
    checkSymmetricOpen(`ferrari12c_door_L_${GRILLE7_MESH}`, `ferrari12c_door_R_${GRILLE7_MESH}`);
    checkSymmetricOpen(`ferrari12c_door_L_${INT_A_MESH}`, `ferrari12c_door_R_${INT_A_MESH}`);
    checkSymmetricOpen(`ferrari12c_door_L_${INT_C2_MESH}`, `ferrari12c_door_R_${INT_C2_MESH}`);

    // Close doors cleanly back to closed center
    rig!.step(false, 0, true);
    for (const n of parts) {
      expect(getMeshCenter(scene, n).distanceTo(closedCenters[n])).toBeLessThan(1e-5);
    }

    expect(source.getObjectByName('ferrari12c_door_pivot_L')).toBeUndefined();
    rig!.dispose?.();
  });
});
