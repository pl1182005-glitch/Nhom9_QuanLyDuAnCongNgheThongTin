import { DoubleSide, Group, MathUtils, Mesh, Vector3, type Material, type Object3D } from 'three';
import type { VehicleDoorRig } from '../bmw/bmwDoorRig';

const TOYOTA_CAMRY_ASSET = /(?:^|\/)toyota-camry-hev\.usdz(?:[?#]|$)/i;
const DOOR_WINDOW_RE = /_Windows_0$/i;
const OPEN_ANGLE = Math.PI / 4; // 45° outward swing

export type ToyotaCamryDoorKey = 'FL' | 'FR' | 'RL' | 'RR';

// Measured in USDLoader world space (+Z forward, +Y up, +X left, -X right):
// All four doors are pre-grouped in CAMRY_EX_{FL,FR,RL,RR}_DOOR_MESH under `group1`
// and hinge conventionally at their front edges (FL/FR z = -0.0145, RL/RR z = -0.0264).
const HINGE_SPECS: Record<
  ToyotaCamryDoorKey,
  { groupName: string; x: number; z: number; sign: 1 | -1 }
> = {
  FL: { groupName: 'CAMRY_EX_FL_DOOR_MESH', x: 0.0089, z: -0.0145, sign: -1 },
  FR: { groupName: 'CAMRY_EX_FR_DOOR_MESH', x: -0.0089, z: -0.0145, sign: 1 },
  RL: { groupName: 'CAMRY_EX_RL_DOOR_MESH', x: 0.0089, z: -0.0264, sign: -1 },
  RR: { groupName: 'CAMRY_EX_RR_DOOR_MESH', x: -0.0089, z: -0.0264, sign: 1 },
};

/**
 * Dedicated 4-door conventional hinged rig for the 2025 Toyota Camry XV80 Hybrid USDZ model.
 * Reparents the pre-isolated FL/FR/RL/RR door assemblies onto world-aligned front hinge pivots
 * without slicing geometries or mutating shared loader assets.
 */
export function createToyotaCamryDoorRig(
  scene: Object3D,
  modelUrl: string,
): VehicleDoorRig | null {
  if (!TOYOTA_CAMRY_ASSET.test(modelUrl)) return null;

  const doorGroups = {} as Partial<Record<ToyotaCamryDoorKey, Object3D>>;
  scene.traverse((obj) => {
    if (obj instanceof Mesh) return;
    for (const key of ['FL', 'FR', 'RL', 'RR'] as const) {
      if (!doorGroups[key] && obj.name === HINGE_SPECS[key].groupName) {
        doorGroups[key] = obj;
      }
    }
  });

  const foundKeys = (['FL', 'FR', 'RL', 'RR'] as const).filter((key) => Boolean(doorGroups[key]));
  if (foundKeys.length === 0) return null;

  const createdMaterials: Material[] = [];
  const clonedGlassByOriginal = new Map<Material, Material>();
  const touchedGlass = new Set<Material>();
  for (const key of foundKeys) {
    doorGroups[key]!.traverse((obj) => {
      if (!(obj instanceof Mesh) || !DOOR_WINDOW_RE.test(obj.name) || !obj.material) return;
      const fixOne = (mat: Material): Material => {
        let targetMat: Material = mat;
        if (!mat.userData?.__auto360Role) {
          const existingClone = clonedGlassByOriginal.get(mat);
          if (existingClone) {
            targetMat = existingClone;
          } else {
            const cloned = mat.clone();
            clonedGlassByOriginal.set(mat, cloned);
            createdMaterials.push(cloned);
            targetMat = cloned;
          }
        }
        if (!touchedGlass.has(targetMat)) {
          touchedGlass.add(targetMat);
          targetMat.side = DoubleSide;
          targetMat.needsUpdate = true;
        }
        return targetMat;
      };
      if (Array.isArray(obj.material)) {
        obj.material = obj.material.map(fixOne);
      } else {
        obj.material = fixOne(obj.material);
      }
    });
  }

  scene.updateMatrixWorld(true);

  const pivots: Array<{
    key: ToyotaCamryDoorKey;
    pivot: Group;
    pose: (angle: number) => void;
    sign: 1 | -1;
  }> = [];

  for (const key of foundKeys) {
    const spec = HINGE_SPECS[key];
    const doorGroup = doorGroups[key]!;
    const parent = doorGroup.parent ?? scene;

    const pivot = new Group();
    pivot.name = `toyota_camry_door_pivot_${key}`;
    pivot.position.copy(parent.worldToLocal(new Vector3(spec.x, 0, spec.z)));

    const axis = parent
      .worldToLocal(new Vector3(spec.x, 1, spec.z))
      .sub(pivot.position)
      .normalize();

    parent.add(pivot);
    scene.updateMatrixWorld(true);
    pivot.attach(doorGroup);

    const pose = (angle: number) => {
      pivot.quaternion.setFromAxisAngle(axis, angle);
    };
    pose(0);
    pivots.push({ key, pivot, pose, sign: spec.sign });
  }

  let progress = 0;

  return {
    step(open: boolean, delta: number, reducedMotion: boolean) {
      const target = open ? 1 : 0;
      if (progress === target) return;

      progress = MathUtils.damp(progress, target, 9, Math.min(delta, 0.1));
      if (reducedMotion || Math.abs(target - progress) < 0.001) {
        progress = target;
      }

      for (const entry of pivots) {
        entry.pose(entry.sign * progress * OPEN_ANGLE);
      }
    },
    dispose() {
      for (const mat of createdMaterials) {
        mat.dispose();
      }
      createdMaterials.length = 0;
    },
  };
}
