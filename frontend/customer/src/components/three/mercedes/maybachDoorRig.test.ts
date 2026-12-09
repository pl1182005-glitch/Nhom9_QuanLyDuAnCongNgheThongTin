import { readFileSync } from 'node:fs';
import { Box3, Mesh, MeshStandardMaterial, Vector3, type Object3D } from 'three';
import { USDLoader } from 'three/examples/jsm/loaders/USDLoader.js';
import { describe, expect, it, vi } from 'vitest';
import { createMaybachDoorRig } from './maybachDoorRig';

function loadMaybachSource() {
  const file = readFileSync(
    new URL('../../../../../../storage/models/mercedes-maybach-s680.usdz', import.meta.url),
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

function getBox(root: Object3D, name: string) {
  root.updateMatrixWorld(true);
  const obj = root.getObjectByName(name);
  expect(obj).toBeDefined();
  return new Box3().setFromObject(obj!, true);
}

describe('Mercedes-Maybach S680 4-door hinged rig', () => {
  it('renders the fixed rear cabin before tinted glass without changing the cached material', () => {
    const source = loadMaybachSource();
    const scene = source.clone(true);
    const rig = createMaybachDoorRig(scene, '/storage/models/mercedes-maybach-s680.usdz')!;
    const cabinName = 'M_M_Interior_Max_M_phong14SG1_0';
    const glassName = 'M_M_Glass_M_phong2SG1_0';
    const materialOf = (root: Object3D, name: string) => {
      let found: MeshStandardMaterial | undefined;
      root.traverse((node) => {
        if (node instanceof Mesh && node.name === name) found = node.material;
      });
      return found!;
    };
    const original = materialOf(source, cabinName);
    const cabin = materialOf(scene, cabinName);
    const glass = materialOf(scene, glassName);
    expect(original.transparent).toBe(true);
    expect(cabin).toMatchObject({ transparent: false, depthWrite: true, alphaTest: 0.5 });
    expect(cabin.map).toBe(original.map);
    expect(glass).toMatchObject({ transparent: true, opacity: 0.25 });
    const glassClosed = getBox(scene, glassName);
    rig.step(true, 0, true);
    expect(getBox(scene, glassName)).toEqual(glassClosed);
    const disposeCabin = vi.spyOn(cabin, 'dispose');
    rig.dispose?.();
    expect(disposeCabin).toHaveBeenCalledOnce();
  });

  it('returns null for Porsche, BMW, and GLB assets so other models remain isolated', () => {
    const source = loadMaybachSource();
    expect(createMaybachDoorRig(source.clone(true), '/storage/models/porsche-911-turbo-s.usdz')).toBeNull();
    expect(createMaybachDoorRig(source.clone(true), '/storage/models/bmw-m4-competition.usdz')).toBeNull();
    expect(createMaybachDoorRig(source.clone(true), '/storage/models/poc-coupe.glb')).toBeNull();
  });

  it('starts closed, opens all 4 doors symmetrically with glass & mirrors, and closes cleanly', () => {
    const source = loadMaybachSource();
    const scene = source.clone(true);
    const rig = createMaybachDoorRig(scene, '/storage/models/mercedes-maybach-s680.usdz');
    expect(rig).not.toBeNull();

    const chromeMesh = 'M_M_Opaque_ChromeRough_Max_M_phong7SG1_0';
    const leftTrim = `maybach_door_RL_${chromeMesh}`;
    const rightTrim = `maybach_door_RR_${chromeMesh}`;
    for (const name of [leftTrim, rightTrim]) {
      const bounds = getBox(scene, name);
      expect(bounds.max.y).toBeGreaterThan(0.012);
      expect(bounds.min.z).toBeGreaterThan(-0.0125);
    }
    const fixedChrome = getBox(scene, chromeMesh);
    expect(fixedChrome.max.z).toBeLessThan(-0.010);

    const parts = [
      'maybach_door_FL_M_M_CarPaint_Max_M_phong4SG1_0',
      'maybach_door_FR_M_M_CarPaint_Max_M_phong4SG1_0',
      'maybach_door_RL_M_M_CarPaint_Max_M_phong4SG1_0',
      'maybach_door_RR_M_M_CarPaint_Max_M_phong4SG1_0',
      'maybach_door_FL_M_M_Glass_M_phong2SG1_0',
      'maybach_door_FR_M_M_Glass_M_phong2SG1_0',
      'maybach_door_RL_M_M_Glass_M_phong2SG1_0',
      'maybach_door_RR_M_M_Glass_M_phong2SG1_0',
      leftTrim,
      rightTrim,
      'maybach_door_FL_M_M_GlassOpaque_Mirror_Max1_M_phong20SG1_0',
      'maybach_door_FR_M_M_GlassOpaque_Mirror_Max_M_phong20SG1_0',
    ];

    const getCenters = () => Object.fromEntries(parts.map((name) => [name, getBox(scene, name).getCenter(new Vector3())]));
    const closedCenters = getCenters();

    // Mirrors start symmetrically opposite in X and equal in Y/Z
    expect(Math.abs(closedCenters.maybach_door_FL_M_M_GlassOpaque_Mirror_Max1_M_phong20SG1_0.x + closedCenters.maybach_door_FR_M_M_GlassOpaque_Mirror_Max_M_phong20SG1_0.x)).toBeLessThan(0.0005);

    // Open all 4 doors 45° outward
    rig!.step(true, 0, true);
    const openCenters = getCenters();

    // Front left/right skins, glass, and mirrors swing outward symmetrically (+X / -X)
    expect(openCenters.maybach_door_FL_M_M_CarPaint_Max_M_phong4SG1_0.x).toBeGreaterThan(closedCenters.maybach_door_FL_M_M_CarPaint_Max_M_phong4SG1_0.x + 0.002);
    expect(openCenters.maybach_door_FR_M_M_CarPaint_Max_M_phong4SG1_0.x).toBeLessThan(closedCenters.maybach_door_FR_M_M_CarPaint_Max_M_phong4SG1_0.x - 0.002);
    expect(openCenters.maybach_door_FL_M_M_GlassOpaque_Mirror_Max1_M_phong20SG1_0.x).toBeGreaterThan(closedCenters.maybach_door_FL_M_M_GlassOpaque_Mirror_Max1_M_phong20SG1_0.x + 0.0008);
    expect(openCenters.maybach_door_FR_M_M_GlassOpaque_Mirror_Max_M_phong20SG1_0.x).toBeLessThan(closedCenters.maybach_door_FR_M_M_GlassOpaque_Mirror_Max_M_phong20SG1_0.x - 0.0008);

    // Rear left/right skins & door glass swing outward symmetrically (+X / -X)
    expect(openCenters.maybach_door_RL_M_M_CarPaint_Max_M_phong4SG1_0.x).toBeGreaterThan(closedCenters.maybach_door_RL_M_M_CarPaint_Max_M_phong4SG1_0.x + 0.002);
    expect(openCenters.maybach_door_RR_M_M_CarPaint_Max_M_phong4SG1_0.x).toBeLessThan(closedCenters.maybach_door_RR_M_M_CarPaint_Max_M_phong4SG1_0.x - 0.002);
    expect(Math.abs(openCenters.maybach_door_RL_M_M_CarPaint_Max_M_phong4SG1_0.x + openCenters.maybach_door_RR_M_M_CarPaint_Max_M_phong4SG1_0.x)).toBeLessThan(1e-5);
    expect(Math.abs(openCenters.maybach_door_RL_M_M_Glass_M_phong2SG1_0.x + openCenters.maybach_door_RR_M_M_Glass_M_phong2SG1_0.x)).toBeLessThan(1e-5);
    expect(openCenters[leftTrim].x).toBeGreaterThan(closedCenters[leftTrim].x + 0.002);
    expect(openCenters[rightTrim].x).toBeLessThan(closedCenters[rightTrim].x - 0.002);
    expect(getBox(scene, chromeMesh).equals(fixedChrome)).toBe(true);

    // Close all 4 doors back to exact starting coordinates
    rig!.step(false, 0, true);
    for (const n of parts) {
      expect(getBox(scene, n).getCenter(new Vector3()).distanceTo(closedCenters[n])).toBeLessThan(1e-6);
    }

    // Source scene stays untouched and dispose runs cleanly
    expect(source.getObjectByName('maybach_door_pivot_FL')).toBeUndefined();
    rig!.dispose?.();
  });
});
