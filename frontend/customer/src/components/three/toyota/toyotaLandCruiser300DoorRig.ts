import {
  Group,
  MathUtils,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Vector3,
  type Material,
  type Object3D,
} from 'three';
import type { VehicleDoorRig } from '../bmw/bmwDoorRig';

const TOYOTA_LAND_CRUISER_300_ASSET = /(?:^|\/)toyota-land-cruiser-300\.usdz(?:[?#]|$)/i;
const OPEN_ANGLE = Math.PI / 4; // 45° outward swing for all 4 SUV doors
const CABIN_BODY_RE = /^T_SM_Body_101_SM_Body_101_MI_Cabin_A_(?:012|014|026)_T_MI_Cabin_A_008_0$/;

export type ToyotaLandCruiser300DoorKey = 'FL' | 'FR' | 'RL' | 'RR';

// Measured in USDLoader world space (+Z forward, +Y up, +X driver left, -X passenger right):
// All 4 doors (T_SK_Door_{FL,FR,BL,BR}_*) and front wing mirrors (T_SM_SideMirror_{L,R}_*)
// are pre-isolated meshes that hinge cleanly at their outer front edges without clipping.
const HINGE_SPECS: Record<
  ToyotaLandCruiser300DoorKey,
  { patterns: readonly RegExp[]; x: number; z: number; sign: 1 | -1 }
> = {
  FL: {
    patterns: [/^T_SK_Door_FL_101_/i, /^T_SM_SideMirror_L_101_/i],
    x: 0.00985,
    z: 0.0094,
    sign: -1,
  },
  FR: {
    patterns: [/^T_SK_Door_FR_101_/i, /^T_SM_SideMirror_R_101_/i],
    x: -0.00985,
    z: 0.0094,
    sign: 1,
  },
  RL: {
    patterns: [/^T_SK_Door_BL_101_/i],
    x: 0.00988,
    z: -0.00125,
    sign: -1,
  },
  RR: {
    patterns: [/^T_SK_Door_BR_101_/i],
    x: -0.00988,
    z: -0.00125,
    sign: 1,
  },
};

/**
 * Clean cloned SeatLeather, WheelRim, and BrakeCaliper materials on Land Cruiser 300:
 * - SeatLeather meshes carry an RGBA PNG texture that triggers transparent=true on solid seats;
 *   restore opaque depth-writing PBR and strip the dark charcoal albedo so recolors stay crisp.
 * - BrakeCaliper and WheelRim strip their baked baseColor maps on cloned materials so PCCB yellow
 *   and Aurum gold recolors stay vibrant without mutating shared USDLoader source materials.
 */
function polishClonedLandCruiserMaterials(scene: Object3D): void {
  scene.traverse((obj) => {
    if (!(obj instanceof Mesh)) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!(mat instanceof MeshStandardMaterial || mat instanceof MeshPhysicalMaterial)) continue;
      const role = mat.userData?.__auto360Role;
      if (role === 'SEAT_LEATHER') {
        mat.transparent = false;
        mat.opacity = 1;
        mat.depthWrite = true;
        mat.map = null;
        mat.needsUpdate = true;
      } else if ((role === 'BRAKE_CALIPER' || role === 'WHEEL_RIM') && mat.map) {
        mat.map = null;
        mat.needsUpdate = true;
      }
    }
  });
}

/**
 * Dedicated 4-door conventional hinged rig for the Toyota Land Cruiser 300 VX USDZ model.
 * Reparents all pre-isolated FL/FR/BL/BR door meshes and front wing mirrors onto world-aligned
 * front hinge pivots so all 4 doors swing symmetrically outward to 45°.
 */
export function createToyotaLandCruiser300DoorRig(
  scene: Object3D,
  modelUrl: string,
): VehicleDoorRig | null {
  if (!TOYOTA_LAND_CRUISER_300_ASSET.test(modelUrl)) return null;

  polishClonedLandCruiserMaterials(scene);

  const doorMeshes: Record<ToyotaLandCruiser300DoorKey, Mesh[]> = {
    FL: [],
    FR: [],
    RL: [],
    RR: [],
  };

  scene.traverse((obj) => {
    if (!(obj instanceof Mesh)) return;
    for (const key of ['FL', 'FR', 'RL', 'RR'] as const) {
      if (HINGE_SPECS[key].patterns.some((pat) => pat.test(obj.name))) {
        doorMeshes[key].push(obj);
        break;
      }
    }
  });

  const foundKeys = (['FL', 'FR', 'RL', 'RR'] as const).filter(
    (key) => doorMeshes[key].length > 0,
  );
  if (foundKeys.length === 0) return null;

  const cabinMaterials = new Map<Material, Material>();
  scene.traverse((obj) => {
    if (!(obj instanceof Mesh) || !CABIN_BODY_RE.test(obj.name) || Array.isArray(obj.material)) return;
    const material: Material = obj.material;
    if (!material.transparent || material.opacity !== 1) return;
    let opaque = cabinMaterials.get(material);
    if (!opaque) {
      // Preserve cutouts in the cabin atlas while drawing the dash before the windshield.
      opaque = material.clone();
      opaque.transparent = false;
      opaque.depthWrite = true;
      opaque.alphaTest = 0.5;
      cabinMaterials.set(material, opaque);
    }
    obj.material = opaque;
  });

  scene.updateMatrixWorld(true);

  const pivots: Array<{
    key: ToyotaLandCruiser300DoorKey;
    pivot: Group;
    pose: (angle: number) => void;
    sign: 1 | -1;
  }> = [];

  for (const key of foundKeys) {
    const spec = HINGE_SPECS[key];
    const pivot = new Group();
    pivot.name = `toyota_lc300_door_pivot_${key}`;
    pivot.position.copy(scene.worldToLocal(new Vector3(spec.x, 0, spec.z)));

    const axis = scene.worldToLocal(new Vector3(spec.x, 1, spec.z)).sub(pivot.position).normalize();

    scene.add(pivot);
    scene.updateMatrixWorld(true);

    for (const mesh of doorMeshes[key]) {
      pivot.attach(mesh);
    }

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
      for (const material of cabinMaterials.values()) material.dispose();
    },
  };
}
