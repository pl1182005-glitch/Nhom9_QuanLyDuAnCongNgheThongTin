import {
  BufferAttribute,
  BufferGeometry,
  Group,
  Matrix4,
  MathUtils,
  Mesh,
  Vector3,
  type Object3D,
} from 'three';
import type { VehicleDoorRig } from '../bmw/bmwDoorRig';

const MAYBACH_S680_ASSET = /(?:^|\/)mercedes-maybach-s680\.usdz(?:[?#]|$)/i;
const OPEN_ANGLE = Math.PI / 4; // 45° outward swing
const REAR_WINDOW_CHROME = 'M_M_Opaque_ChromeRough_Max_M_phong7SG1_0';
const CABIN_MESH = 'M_M_Interior_Max_M_phong14SG1_0';

export type MaybachDoorKey = 'FL' | 'FR' | 'RL' | 'RR';
type BucketKey = MaybachDoorKey | 'BODY';

// Measured in USDLoader world space (+Z forward, +Y up, +X left side, -X right side):
// Front doors hinge near A-pillar outer edge (x = ±0.00935, z = +0.01115);
// Rear doors hinge near B-pillar outer edge (x = ±0.00940, z = -0.00035).
const HINGE_SPECS: Record<MaybachDoorKey, { x: number; z: number; sign: 1 | -1 }> = {
  FL: { x: 0.00935, z: 0.01115, sign: -1 },
  FR: { x: -0.00935, z: 0.01115, sign: 1 },
  RL: { x: 0.0094, z: -0.00035, sign: -1 },
  RR: { x: -0.0094, z: -0.00035, sign: 1 },
};

const ALLOW_DOOR_MESHES = new Set([
  'M_M_CarPaint_Max_M_phong4SG1_0',
  'M_M_CarPaint_Max_M_phong5SG1_0',
  'M_M_CarPaint_Max_M_phong6SG1_0',
  'M_M_CarPaint_Trim_PianoBlack_Max_M_phong5SG1_0',
  'M_M_CarPaint_Trim_PianoBlack_Max1_M_phong5SG1_0',
  'M_M_GlassOpaque_Mirror_Max_M_phong20SG1_0',
  'M_M_GlassOpaque_Mirror_Max1_M_phong20SG1_0',
  'M_M_Glass_M_phong2SG1_0',
  CABIN_MESH,
  'M_M_LBucket_Max_M_phong11SG1_0',
  'M_M_Badge_Max_M_phong1SG1_0',
  'M_M_Opaque_AluminumSmooth_Max_M_phong7SG1_0',
  REAR_WINDOW_CHROME,
  'M_M_Opaque_PlasticRoughBlack_Max_M_phong12SG1_0',
  'M_M_Opaque_PlasticSmoothBlack_Max_M_phong10SG1_0',
]);

function classifyIsland(
  meshName: string,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxZ: number,
  tris: number,
): MaybachDoorKey | null {
  const isLeft = minX >= 0.0058;
  const isRight = maxX <= -0.0058;
  if (!isLeft && !isRight) return null;
  if (minY < 0.0006) return null;

  const side = isLeft ? 'L' : 'R';
  const absXMin = isLeft ? minX : -maxX;

  const inFront = minZ >= -0.0016 && maxZ <= 0.0115;
  const inRear = minZ >= -0.0125 && maxZ <= 0.0001;

  if (meshName === 'M_M_Interior_Max_M_phong14SG1_0') {
    if (inFront && (tris >= 500 || absXMin >= 0.0071)) return `F${side}` as MaybachDoorKey;
    if (inRear && (tris >= 500 || absXMin >= 0.007)) return `R${side}` as MaybachDoorKey;
    return null;
  }

  // Keep tiny C-pillar seam fragments anchored on the body
  if (meshName === 'M_M_CarPaint_Max_M_phong4SG1_0' && inRear && tris < 30 && maxZ < -0.0112) {
    return null;
  }

  if (inFront && !inRear) return `F${side}` as MaybachDoorKey;
  if (inRear && !inFront) return `R${side}` as MaybachDoorKey;
  return null;
}

function buildCompactGeometry(source: BufferGeometry, triVertices: number[]): BufferGeometry {
  const geom = new BufferGeometry();
  const remap = new Map<number, number>();
  const oldIndices: number[] = [];
  const newIndices = new Array<number>(triVertices.length);

  for (let i = 0; i < triVertices.length; i++) {
    const oldIdx = triVertices[i];
    let nextIdx = remap.get(oldIdx);
    if (nextIdx === undefined) {
      nextIdx = oldIndices.length;
      remap.set(oldIdx, nextIdx);
      oldIndices.push(oldIdx);
    }
    newIndices[i] = nextIdx;
  }

  const vertCount = oldIndices.length;
  for (const [attrName, attr] of Object.entries(source.attributes)) {
    const itemSize = attr.itemSize;
    const srcArray = attr.array as ArrayLike<number>;
    const Ctor = attr.array.constructor as unknown as new (len: number) => ArrayLike<number>;
    const dst = new Ctor(vertCount * itemSize) as unknown as Record<number, number>;
    for (let vIdx = 0; vIdx < vertCount; vIdx++) {
      const srcOffset = oldIndices[vIdx] * itemSize;
      const dstOffset = vIdx * itemSize;
      for (let k = 0; k < itemSize; k++) {
        dst[dstOffset + k] = srcArray[srcOffset + k];
      }
    }
    geom.setAttribute(
      attrName,
      new BufferAttribute(dst as unknown as Float32Array, itemSize, attr.normalized),
    );
  }

  const indexArr = vertCount > 65535 ? new Uint32Array(newIndices) : new Uint16Array(newIndices);
  geom.setIndex(new BufferAttribute(indexArr, 1));
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
  return geom;
}

function partitionDoorMesh(
  mesh: Mesh,
): Record<BucketKey, BufferGeometry | null> | null {
  const srcGeom = mesh.geometry;
  const pos = srcGeom.getAttribute('position');
  if (!pos) return null;

  const idx = srcGeom.index ? srcGeom.index.array : null;
  const triCount = Math.floor((idx ? idx.length : pos.count) / 3);
  if (triCount === 0) return null;

  const worldMat = mesh.matrixWorld;
  const v = new Vector3();
  const worldPos = new Float32Array(pos.count * 3);
  const vertKeyToId = new Map<string, number>();
  const vertToCanon = new Int32Array(pos.count);
  let nextId = 0;

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(worldMat);
    worldPos[i * 3] = v.x;
    worldPos[i * 3 + 1] = v.y;
    worldPos[i * 3 + 2] = v.z;
    const key = `${Math.round(v.x * 200000)}_${Math.round(v.y * 200000)}_${Math.round(v.z * 200000)}`;
    let id = vertKeyToId.get(key);
    if (id === undefined) {
      id = nextId++;
      vertKeyToId.set(key, id);
    }
    vertToCanon[i] = id;
  }

  const parent = new Int32Array(nextId);
  for (let i = 0; i < nextId; i++) parent[i] = i;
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

  for (let t = 0; t < triCount; t++) {
    const i0 = idx ? idx[t * 3] : t * 3;
    const i1 = idx ? idx[t * 3 + 1] : t * 3 + 1;
    const i2 = idx ? idx[t * 3 + 2] : t * 3 + 2;
    union(vertToCanon[i0], vertToCanon[i1]);
    union(vertToCanon[i1], vertToCanon[i2]);
  }

  interface IslandBounds {
    tris: number;
    minX: number;
    minY: number;
    minZ: number;
    maxX: number;
    maxZ: number;
  }

  const islands = new Map<number, IslandBounds>();
  const triRoots = new Int32Array(triCount);

  for (let t = 0; t < triCount; t++) {
    const i0 = idx ? idx[t * 3] : t * 3;
    const i1 = idx ? idx[t * 3 + 1] : t * 3 + 1;
    const i2 = idx ? idx[t * 3 + 2] : t * 3 + 2;
    const root = find(vertToCanon[i0]);
    triRoots[t] = root;
    let info = islands.get(root);
    if (!info) {
      info = {
        tris: 0,
        minX: Infinity,
        minY: Infinity,
        minZ: Infinity,
        maxX: -Infinity,
        maxZ: -Infinity,
      };
      islands.set(root, info);
    }
    info.tris++;
    for (const vi of [i0, i1, i2]) {
      const x = worldPos[vi * 3];
      const y = worldPos[vi * 3 + 1];
      const z = worldPos[vi * 3 + 2];
      if (x < info.minX) info.minX = x;
      if (y < info.minY) info.minY = y;
      if (z < info.minZ) info.minZ = z;
      if (x > info.maxX) info.maxX = x;
      if (z > info.maxZ) info.maxZ = z;
    }
  }

  const rootBucket = new Map<number, { bucket: BucketKey; crossesRearWindowSeam: boolean }>();
  let hasAnyDoor = false;
  for (const [root, bounds] of islands) {
    const rearDoor = bounds.minX >= 0.0058 ? 'RL' : bounds.maxX <= -0.0058 ? 'RR' : null;
    const crossesRearWindowSeam = mesh.name === REAR_WINDOW_CHROME && rearDoor !== null &&
      bounds.minY >= 0.008 && bounds.minZ >= -0.015 && bounds.minZ < -0.0125 &&
      bounds.maxZ >= -0.0016 && bounds.maxZ <= 0.0001;
    const door = crossesRearWindowSeam ? rearDoor : classifyIsland(
      mesh.name,
      bounds.minX,
      bounds.minY,
      bounds.minZ,
      bounds.maxX,
      bounds.maxZ,
      bounds.tris,
    );
    if (door) hasAnyDoor = true;
    rootBucket.set(root, { bucket: door ?? 'BODY', crossesRearWindowSeam });
  }

  if (!hasAnyDoor) return null;

  const buckets: Record<BucketKey, number[]> = {
    FL: [],
    FR: [],
    RL: [],
    RR: [],
    BODY: [],
  };

  for (let t = 0; t < triCount; t++) {
    const assignment = rootBucket.get(triRoots[t]);
    let bucket = assignment?.bucket ?? 'BODY';
    const i0 = idx ? idx[t * 3] : t * 3;
    const i1 = idx ? idx[t * 3 + 1] : t * 3 + 1;
    const i2 = idx ? idx[t * 3 + 2] : t * 3 + 2;
    if (assignment?.crossesRearWindowSeam) {
      // The USDZ welds the door trim to the fixed quarter-window surround. Follow the sloped C-pillar seam.
      const centerY = (worldPos[i0 * 3 + 1] + worldPos[i1 * 3 + 1] + worldPos[i2 * 3 + 1]) / 3;
      const centerZ = (worldPos[i0 * 3 + 2] + worldPos[i1 * 3 + 2] + worldPos[i2 * 3 + 2]) / 3;
      const seamZ = -0.01188 + (centerY - 0.00854) * (0.00066 / 0.00312);
      if (centerZ < seamZ) bucket = 'BODY';
    }
    buckets[bucket].push(i0, i1, i2);
  }

  return {
    FL: buckets.FL.length > 0 ? buildCompactGeometry(srcGeom, buckets.FL) : null,
    FR: buckets.FR.length > 0 ? buildCompactGeometry(srcGeom, buckets.FR) : null,
    RL: buckets.RL.length > 0 ? buildCompactGeometry(srcGeom, buckets.RL) : null,
    RR: buckets.RR.length > 0 ? buildCompactGeometry(srcGeom, buckets.RR) : null,
    BODY: buckets.BODY.length > 0 ? buildCompactGeometry(srcGeom, buckets.BODY) : null,
  };
}

/**
 * Dedicated 4-door hinged rig for the Mercedes-Benz S-Class Maybach (Z223) USDZ model.
 * Keeps each vehicle's geometry and pivot assembly isolated from Porsche & BMW rigs.
 */
export function createMaybachDoorRig(scene: Object3D, modelUrl: string): VehicleDoorRig | null {
  if (!MAYBACH_S680_ASSET.test(modelUrl)) return null;

  const candidateMeshes: Mesh[] = [];
  scene.traverse((obj) => {
    if (obj instanceof Mesh && ALLOW_DOOR_MESHES.has(obj.name)) {
      candidateMeshes.push(obj);
    }
  });
  if (candidateMeshes.length === 0) return null;

  let anchorParent: Object3D | null = null;
  scene.traverse((obj) => {
    if (!anchorParent && !(obj instanceof Mesh) && obj.name === 'Object_3') {
      anchorParent = obj;
    }
  });
  const sharedParent = anchorParent ?? scene;

  scene.updateMatrixWorld(true);

  const pivots = {} as Record<MaybachDoorKey, { pivot: Group; pose: (angle: number) => void }>;
  for (const key of ['FL', 'FR', 'RL', 'RR'] as const) {
    const spec = HINGE_SPECS[key];
    const pivot = new Group();
    pivot.name = `maybach_door_pivot_${key}`;
    const hingePoint = new Vector3(spec.x, 0, spec.z);
    pivot.position.copy(sharedParent.worldToLocal(hingePoint));

    const axis = sharedParent
      .worldToLocal(new Vector3(spec.x, 1, spec.z))
      .sub(pivot.position)
      .normalize();

    sharedParent.add(pivot);
    pivots[key] = {
      pivot,
      pose: (angle: number) => pivot.quaternion.setFromAxisAngle(axis, angle),
    };
  }

  scene.updateMatrixWorld(true);

  const createdGeometries: BufferGeometry[] = [];
  const relMat = new Matrix4();
  let attachedDoorParts = 0;

  for (const mesh of candidateMeshes) {
    const parts = partitionDoorMesh(mesh);
    if (!parts) continue;

    if (parts.BODY) {
      mesh.geometry = parts.BODY;
      createdGeometries.push(parts.BODY);
    } else {
      // Standalone door-only mesh (e.g. side mirror shell/glass): hide stationary copy
      mesh.visible = false;
    }

    for (const key of ['FL', 'FR', 'RL', 'RR'] as const) {
      const subGeom = parts[key];
      if (!subGeom) continue;
      createdGeometries.push(subGeom);

      const doorMesh = new Mesh(subGeom, mesh.material);
      doorMesh.name = `maybach_door_${key}_${mesh.name}`;
      doorMesh.castShadow = mesh.castShadow;
      doorMesh.receiveShadow = mesh.receiveShadow;

      relMat.copy(pivots[key].pivot.matrixWorld).invert().multiply(mesh.matrixWorld);
      relMat.decompose(doorMesh.position, doorMesh.quaternion, doorMesh.scale);
      pivots[key].pivot.add(doorMesh);
      attachedDoorParts++;
    }
  }

  if (attachedDoorParts === 0) {
    for (const key of ['FL', 'FR', 'RL', 'RR'] as const) {
      pivots[key].pivot.removeFromParent();
    }
    return null;
  }

  // The rear parcel shelf and seats must write depth before the tinted rear glass.
  const cabin = candidateMeshes.find((mesh) => mesh.name === CABIN_MESH && mesh.visible);
  const cabinSource = cabin?.material;
  const cabinMaterial =
    cabinSource && !Array.isArray(cabinSource) && cabinSource.transparent && cabinSource.opacity === 1
      ? cabinSource.clone()
      : null;
  if (cabin && cabinMaterial) {
    cabinMaterial.transparent = false;
    cabinMaterial.depthWrite = true;
    cabinMaterial.alphaTest = 0.5;
    cabin.material = cabinMaterial;
  }

  let progress = 0;
  for (const key of ['FL', 'FR', 'RL', 'RR'] as const) {
    pivots[key].pose(0);
  }

  return {
    step(open: boolean, delta: number, reducedMotion: boolean) {
      const target = open ? 1 : 0;
      if (progress === target) return;

      progress = MathUtils.damp(progress, target, 9, Math.min(delta, 0.1));
      if (reducedMotion || Math.abs(target - progress) < 0.001) {
        progress = target;
      }

      for (const key of ['FL', 'FR', 'RL', 'RR'] as const) {
        pivots[key].pose(HINGE_SPECS[key].sign * progress * OPEN_ANGLE);
      }
    },
    dispose() {
      cabinMaterial?.dispose();
      for (const geom of createdGeometries) {
        geom.dispose();
      }
      createdGeometries.length = 0;
    },
  };
}
