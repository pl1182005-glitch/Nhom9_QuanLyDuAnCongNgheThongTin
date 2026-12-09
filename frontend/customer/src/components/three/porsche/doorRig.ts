import { Group, MathUtils, Vector3, type Object3D } from 'three';

const TURBO_S_ASSET = /(?:^|\/)porsche-911-turbo-s\.usdz(?:[?#]|$)/i;
const OPEN_ANGLE = Math.PI / 4;

// USDLoader space: +X faces forward, +Y faces up, and the chassis centerline is Z = 0.4059629 m.
// Registering the two window meshes across that centerline puts the exported door_2 45° open
// about (0.6635451, -0.4247105) on X/Z. The opposite hinge is its reflection across the centerline.
const HINGE_X = 0.6635451;
const RIGHT_HINGE_Z = -0.4247105;
const LEFT_HINGE_Z = 2 * 0.4059629 - RIGHT_HINGE_Z;

function mountHinge(door: Object3D, parent: Object3D, hingeZ: number) {
  const pivot = new Group();
  const point = new Vector3(HINGE_X, 0, hingeZ);
  pivot.position.copy(parent.worldToLocal(point));
  const axis = parent.worldToLocal(new Vector3(HINGE_X, 1, hingeZ))
    .sub(pivot.position)
    .normalize();

  // This reparenting preserves the exported pose at zero relative rotation.
  door.position.sub(pivot.position);
  parent.add(pivot);
  pivot.add(door);
  return (angle: number) => pivot.quaternion.setFromAxisAngle(axis, angle);
}

export function createPorscheDoorRig(scene: Object3D, modelUrl: string) {
  if (!TURBO_S_ASSET.test(modelUrl)) return null;
  const leftDoor = scene.getObjectByName('door_1');
  const rightDoor = scene.getObjectByName('door_2');
  if (!leftDoor?.parent || !rightDoor?.parent) return null;

  scene.updateMatrixWorld(true);
  const poseLeft = mountHinge(leftDoor, leftDoor.parent, LEFT_HINGE_Z);
  const poseRight = mountHinge(rightDoor, rightDoor.parent, RIGHT_HINGE_Z);
  let progress = 0;
  poseRight(OPEN_ANGLE);

  return {
    step(open: boolean, delta: number, reducedMotion: boolean) {
      const target = open ? 1 : 0;
      if (progress === target) return;
      progress = MathUtils.damp(progress, target, 9, Math.min(delta, 0.1));
      if (reducedMotion || Math.abs(target - progress) < 0.001) progress = target;

      poseLeft(progress * OPEN_ANGLE);
      poseRight((1 - progress) * OPEN_ANGLE);
    },
  };
}
