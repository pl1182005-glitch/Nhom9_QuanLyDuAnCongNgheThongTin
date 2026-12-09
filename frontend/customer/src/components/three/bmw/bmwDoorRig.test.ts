import { readFileSync } from 'node:fs';
import { DoubleSide, FrontSide, Box3, Mesh, type Material, type Object3D, Vector3 } from 'three';
import { USDLoader } from 'three/examples/jsm/loaders/USDLoader.js';
import { describe, expect, it, vi } from 'vitest';
import { createBmwM4DoorRig } from './bmwDoorRig';

function loadBmwSource() {
  const file = readFileSync(
    new URL('../../../../../../storage/models/bmw-m4-competition.usdz', import.meta.url),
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

describe('BMW M4 Competition hinged door rig', () => {
  it('returns null for non-BMW assets so Porsche and GLB rigs remain isolated', () => {
    const source = loadBmwSource();
    expect(createBmwM4DoorRig(source.clone(true), '/storage/models/porsche-911-turbo-s.usdz')).toBeNull();
    expect(createBmwM4DoorRig(source.clone(true), '/storage/models/poc-coupe.glb')).toBeNull();
  });

  it('starts closed, opens both doors symmetrically with glass & mirrors, and closes cleanly', () => {
    const modelUrl = '/storage/models/bmw-m4-competition.usdz';
    const source = loadBmwSource();
    const scene = source.clone(true);
    const rig = createBmwM4DoorRig(scene, modelUrl);
    expect(rig).not.toBeNull();

    const meshCenter = (root: typeof scene, name: string) => {
      root.updateMatrixWorld(true);
      return new Box3().setFromObject(root.getObjectByName(name)!, true).getCenter(new Vector3());
    };

    const origLeftGlass = meshCenter(source, 'm4_left_door_Mesh_2_car_body_m4_car_glass1_0_418');
    const origRightGlass = meshCenter(source, 'm4_window_Mesh_4_car_glass_421');
    const origLeftMirrorTrim = meshCenter(source, 'm4_left_door_Mesh_2_car_body_m4_car_plast1_0_419');
    const origRightMirrorTrim = meshCenter(source, 'm4_right_door_Mesh_3_car_interior_m4_car_plast1_0_414');

    // Starts closed at exact original pose
    expect(meshCenter(scene, 'm4_left_door_Mesh_2_car_body_m4_car_glass1_0_418').distanceTo(origLeftGlass)).toBeLessThan(1e-6);
    expect(meshCenter(scene, 'm4_window_Mesh_4_car_glass_421').distanceTo(origRightGlass)).toBeLessThan(1e-6);

    // Open both doors 45° outward
    rig!.step(true, 0, true);
    const openLeftGlass = meshCenter(scene, 'm4_left_door_Mesh_2_car_body_m4_car_glass1_0_418');
    const openRightGlass = meshCenter(scene, 'm4_window_Mesh_4_car_glass_421');
    const openLeftTrim = meshCenter(scene, 'm4_left_door_Mesh_2_car_body_m4_car_plast1_0_419');
    const openRightTrim = meshCenter(scene, 'm4_right_door_Mesh_3_car_interior_m4_car_plast1_0_414');

    // Left swings outward (+X), right swings symmetrically outward (-X)
    expect(openLeftGlass.x).toBeGreaterThan(origLeftGlass.x + 0.004);
    expect(openRightGlass.x).toBeLessThan(origRightGlass.x - 0.004);
    expect(Math.abs(openLeftGlass.x + openRightGlass.x)).toBeLessThan(1e-5);
    expect(Math.abs(openLeftGlass.y - openRightGlass.y)).toBeLessThan(1e-5);
    expect(Math.abs(openLeftGlass.z - openRightGlass.z)).toBeLessThan(1e-5);

    // Mirrors & door trim follow symmetrically
    expect(openLeftTrim.x).toBeGreaterThan(origLeftMirrorTrim.x + 0.003);
    expect(openRightTrim.x).toBeLessThan(origRightMirrorTrim.x - 0.003);

    // Close both doors cleanly back to exact original coordinates without mutating source
    rig!.step(false, 0, true);
    expect(meshCenter(scene, 'm4_left_door_Mesh_2_car_body_m4_car_glass1_0_418').distanceTo(origLeftGlass)).toBeLessThan(1e-6);
    expect(meshCenter(scene, 'm4_window_Mesh_4_car_glass_421').distanceTo(origRightGlass)).toBeLessThan(1e-6);
    expect(meshCenter(source, 'm4_window_Mesh_4_car_glass_421').distanceTo(origRightGlass)).toBeLessThan(1e-6);

    // Frameless door glass uses DoubleSide clones so it stays visible from rear 3/4 views without mutating source
    const firstMaterial = (root: Object3D, name: string): Material => {
      let mat: Material | undefined;
      root.getObjectByName(name)?.traverse((obj) => {
        if (!mat && obj instanceof Mesh) {
          mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        }
      });
      return mat!;
    };
    const sceneGlassL = firstMaterial(scene, 'Object_194');
    const sceneGlassR = firstMaterial(scene, 'Object_197');
    const sourceGlassL = firstMaterial(source, 'Object_194');
    const sourceGlassR = firstMaterial(source, 'Object_197');
    expect(sceneGlassL.side).toBe(DoubleSide);
    expect(sceneGlassR.side).toBe(DoubleSide);
    expect(sourceGlassL.side).toBe(FrontSide);
    expect(sourceGlassR.side).toBe(FrontSide);

    rig!.dispose?.();
  });
});
