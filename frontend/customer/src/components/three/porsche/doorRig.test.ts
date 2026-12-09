import { readFileSync } from 'node:fs';
import { Box3, Vector3 } from 'three';
import { USDLoader } from 'three/examples/jsm/loaders/USDLoader.js';
import { expect, it, vi } from 'vitest';
import { createPorscheDoorRig } from './doorRig';

it('seats the Turbo S door glass symmetrically and opens the full assemblies around their hinges', () => {
  const modelUrl = '/models/porsche-911-turbo-s.usdz';
  const file = readFileSync(new URL(`../../../../public${modelUrl}`, import.meta.url));
  const buffer = Uint8Array.from(file).buffer;
  vi.stubGlobal('document', {
    createElementNS: () => ({ addEventListener() {}, removeEventListener() {} }),
  });
  let source: ReturnType<USDLoader['parse']>;
  try {
    source = new USDLoader().parse(buffer);
  } finally {
    vi.unstubAllGlobals();
  }

  const scene = source.clone(true);
  const rig = createPorscheDoorRig(scene, modelUrl)!;
  const meshCenter = (root: typeof scene, name: string) => {
    root.updateMatrixWorld(true);
    return new Box3().setFromObject(root.getObjectByName(name)!, true).getCenter(new Vector3());
  };
  const leftGlass = meshCenter(scene, 'window_door_1_windows_0');
  const rightGlass = meshCenter(scene, 'window_door_2_windows_0');
  const rightMirror = meshCenter(scene, 'mirror_door_2_Mirror_0');
  const originalRightGlass = meshCenter(source, 'window_door_2_windows_0');

  expect(leftGlass.x).toBeCloseTo(rightGlass.x, 5);
  expect(leftGlass.y).toBeCloseTo(rightGlass.y, 5);
  expect(leftGlass.z + rightGlass.z).toBeCloseTo(2 * 0.4059629, 5);

  rig.step(true, 0, true);
  expect(meshCenter(scene, 'window_door_1_windows_0').z).toBeGreaterThan(leftGlass.z + 0.3);
  expect(meshCenter(scene, 'window_door_2_windows_0').distanceTo(originalRightGlass)).toBeLessThan(1e-6);
  expect(meshCenter(scene, 'mirror_door_2_Mirror_0').distanceTo(rightMirror)).toBeGreaterThan(0.2);

  rig.step(false, 0, true);
  expect(meshCenter(scene, 'window_door_2_windows_0').distanceTo(rightGlass)).toBeLessThan(1e-6);
  expect(meshCenter(source, 'window_door_2_windows_0').distanceTo(originalRightGlass)).toBeLessThan(1e-6);
});
