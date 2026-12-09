import { DoubleSide, Group, MathUtils, Mesh, Vector3, type Material, type Object3D } from 'three';

const BMW_M4_ASSET = /(?:^|\/)bmw-m4-competition\.usdz(?:[?#]|$)/i;
const OPEN_ANGLE = Math.PI / 4; // 45° outward swing

// Measured in USDLoader world space (+Z forward, +Y up, +X left side, -X right side):
// Front door seam outer-edge hinge at (±0.00900, 0.00865) yields < 0.2mm forward fender clearance
// while swinging the rear edge ~95cm outward to clearly reveal the cabin & M steering wheel.
const HINGE_X = 0.009;
const HINGE_Z = 0.00865;

const LEFT_DOOR_NODE = 'm4_left_door_Mesh_2_car_body_416';
const RIGHT_DOOR_NODE = 'm4_right_door_Mesh_3_car_interior_412';
const RIGHT_WINDOW_NODE = 'm4_window_Mesh_4_car_glass_421';
const DOOR_GLASS_MESH_NAMES = new Set(['Object_194', 'Object_197']);

export interface VehicleDoorRig {
  step(open: boolean, delta: number, reducedMotion: boolean): void;
  dispose?(): void;
}

function prepareM4DoorGlassMaterials(
  doorParts: Object3D[],
  createdMaterials: Material[],
): void {
  const clonedByOriginal = new Map<Material, Material>();
  const touched = new Set<Material>();

  for (const part of doorParts) {
    part.traverse((obj) => {
      if (!(obj instanceof Mesh) || !DOOR_GLASS_MESH_NAMES.has(obj.name) || !obj.material) {
        return;
      }

      const fixOne = (mat: Material): Material => {
        let targetMat: Material = mat;
        if (!mat.userData?.__auto360Role) {
          const existingClone = clonedByOriginal.get(mat);
          if (existingClone) {
            targetMat = existingClone;
          } else {
            const cloned = mat.clone();
            clonedByOriginal.set(mat, cloned);
            createdMaterials.push(cloned);
            targetMat = cloned;
          }
        }
        if (!touched.has(targetMat)) {
          touched.add(targetMat);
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
}

function mountBmwHinge(parts: Object3D[], parent: Object3D, hingeX: number) {
  const pivot = new Group();
  const hingePoint = new Vector3(hingeX, 0, HINGE_Z);
  pivot.position.copy(parent.worldToLocal(hingePoint));

  const axis = parent
    .worldToLocal(new Vector3(hingeX, 1, HINGE_Z))
    .sub(pivot.position)
    .normalize();

  // Reparent each door assembly part into the hinge pivot with zero displacement at angle = 0.
  parent.add(pivot);
  for (const part of parts) {
    part.position.sub(pivot.position);
    pivot.add(part);
  }

  return (angle: number) => pivot.quaternion.setFromAxisAngle(axis, angle);
}

/**
 * Dedicated hinged door rig for the BMW M4 Competition (G82) USDZ model.
 * Kept strictly separate from Porsche 911 Turbo S doorRig.ts.
 *
 * - Both doors start CLOSED by default (matching the exported USDZ pose).
 * - Right frameless side window (`m4_window_Mesh_4_car_glass_421`, exported as a sibling node
 *   with exact mirror symmetry to left door glass) is rigidly attached to the right door pivot
 *   so both assemblies carry body skin, mirror, trim, interior door card, and glass together.
 */
export function createBmwM4DoorRig(scene: Object3D, modelUrl: string): VehicleDoorRig | null {
  if (!BMW_M4_ASSET.test(modelUrl)) return null;

  const leftDoor = scene.getObjectByName(LEFT_DOOR_NODE);
  const rightDoor = scene.getObjectByName(RIGHT_DOOR_NODE);
  const rightWindow = scene.getObjectByName(RIGHT_WINDOW_NODE);
  if (!leftDoor?.parent || !rightDoor?.parent || leftDoor.parent !== rightDoor.parent) {
    return null;
  }

  const sharedParent = leftDoor.parent;
  const rightParts: Object3D[] = [rightDoor];
  if (rightWindow && rightWindow.parent === sharedParent) {
    rightParts.push(rightWindow);
  }

  const createdMaterials: Material[] = [];
  prepareM4DoorGlassMaterials([leftDoor, ...rightParts], createdMaterials);

  scene.updateMatrixWorld(true);
  const poseLeft = mountBmwHinge([leftDoor], sharedParent, HINGE_X);
  const poseRight = mountBmwHinge(rightParts, sharedParent, -HINGE_X);

  let progress = 0;
  poseLeft(0);
  poseRight(0);

  return {
    step(open: boolean, delta: number, reducedMotion: boolean) {
      const target = open ? 1 : 0;
      if (progress === target) return;

      progress = MathUtils.damp(progress, target, 9, Math.min(delta, 0.1));
      if (reducedMotion || Math.abs(target - progress) < 0.001) {
        progress = target;
      }

      // Left (+X) door swings outward with negative Y rotation; right (-X) door with positive Y rotation.
      poseLeft(-progress * OPEN_ANGLE);
      poseRight(progress * OPEN_ANGLE);
    },
    dispose() {
      for (const mat of createdMaterials) {
        mat.dispose();
      }
      createdMaterials.length = 0;
    },
  };
}
