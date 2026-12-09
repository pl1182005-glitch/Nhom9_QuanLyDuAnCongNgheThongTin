import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  Matrix4,
  MathUtils,
  Mesh,
  Vector3,
  type Material,
  type Object3D,
} from 'three';
import type { VehicleDoorRig } from '../bmw/bmwDoorRig';

const AUDI_RS_ETRON_GT_ASSET = /(?:^|\/)audi-rs-etron-gt\.usdz(?:[?#]|$)/i;
const OPEN_ANGLE = Math.PI / 4; // 45° outward swing

export type AudiDoorKey = 'FL' | 'FR' | 'RL' | 'RR';
type BucketKey = AudiDoorKey | 'BODY';
type RootTag = BucketKey | 'SPLIT_RL_GLASS';

// Measured in raw USDLoader world space (-Z forward, +Y up, -X left/driver side, +X right/passenger side):
// Front doors hinge near A-pillar outer edge (x = ±2.08, z = -1.96);
// Rear doors hinge near B-pillar outer edge (x = ±2.10, z = +0.34).
const HINGE_SPECS: Record<AudiDoorKey, { x: number; z: number; sign: 1 | -1 }> = {
  FL: { x: -2.08, z: -1.96, sign: -1 },
  FR: { x: 2.08, z: -1.96, sign: 1 },
  RL: { x: -2.1, z: 0.34, sign: -1 },
  RR: { x: 2.1, z: 0.34, sign: 1 },
};

const ALLOW_DOOR_MESHES = new Set([
  'Object_20',
  'Object_21',
  'Object_22',
  'Object_23',
  'Object_24',
  'Object_25',
  'Object_26',
  'Object_27',
  'Object_34',
  'Object_35',
  'Object_36',
  'Object_38',
  'Object_41',
  'Object_47',
  'Object_49',
  'Object_51',
  'Object_55',
  'Object_61',
  'Object_62',
]);

const MIN_ABS_X_145 = new Set([
  'Object_24',
  'Object_38',
  'Object_47',
  'Object_49',
  'Object_51',
  'Object_55',
]);

const MIN_ABS_X_139 = new Set(['Object_34', 'Object_35']);

function getMinAbsX(meshName: string): number {
  if (MIN_ABS_X_145.has(meshName)) return 1.45;
  if (meshName === 'Object_26') return 1.43;
  if (MIN_ABS_X_139.has(meshName)) return 1.39;
  return 1.38;
}

function classifyIsland(
  meshName: string,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxZ: number,
): RootTag {
  if (minY < 0.45) return 'BODY';

  // Left rear door glass & C-pillar quarter glass are welded into one island in Object_27;
  // flag it for exact triangle-level plane splitting so only the moving frameless glass swings open.
  if (
    meshName === 'Object_27' &&
    maxX <= -1.38 &&
    minY >= 2.05 &&
    minZ >= 0.7 &&
    maxZ >= 2.8 &&
    maxZ <= 3.0
  ) {
    return 'SPLIT_RL_GLASS';
  }

  const minAbsX = getMinAbsX(meshName);
  const isLeft = maxX <= -minAbsX;
  const isRight = minX >= minAbsX;
  if (!isLeft && !isRight) return 'BODY';

  const inFront = minZ >= -2.0 && maxZ <= 0.7;
  const inRear = minZ >= 0.28 && maxZ <= 2.8;

  if (inFront && !inRear) return isLeft ? 'FL' : 'FR';
  if (inRear && !inFront) return isLeft ? 'RL' : 'RR';
  return 'BODY';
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

  const quant = mesh.name === 'Object_27' ? 10000 : 2000;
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
    const key = `${Math.round(v.x * quant)}_${Math.round(v.y * quant)}_${Math.round(v.z * quant)}`;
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
        minX: Infinity,
        minY: Infinity,
        minZ: Infinity,
        maxX: -Infinity,
        maxZ: -Infinity,
      };
      islands.set(root, info);
    }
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

  const rootTag = new Map<number, RootTag>();
  let hasAnyDoor = false;
  for (const [root, bounds] of islands) {
    const tag = classifyIsland(
      mesh.name,
      bounds.minX,
      bounds.minY,
      bounds.minZ,
      bounds.maxX,
      bounds.maxZ,
    );
    if (tag !== 'BODY') hasAnyDoor = true;
    rootTag.set(root, tag);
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
    const i0 = idx ? idx[t * 3] : t * 3;
    const i1 = idx ? idx[t * 3 + 1] : t * 3 + 1;
    const i2 = idx ? idx[t * 3 + 2] : t * 3 + 2;
    const tag = rootTag.get(triRoots[t]) ?? 'BODY';

    let bucket: BucketKey;
    if (tag === 'SPLIT_RL_GLASS') {
      const cy = (worldPos[i0 * 3 + 1] + worldPos[i1 * 3 + 1] + worldPos[i2 * 3 + 1]) / 3;
      const cz = (worldPos[i0 * 3 + 2] + worldPos[i1 * 3 + 2] + worldPos[i2 * 3 + 2]) / 3;
      bucket = cz + 0.34 * cy < 3.1073 ? 'RL' : 'BODY';
    } else {
      bucket = tag;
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
 * Dedicated 4-door hinged rig for the Audi RS e-tron GT USDZ model.
 * Keeps each vehicle's geometry and pivot assembly isolated from Porsche, BMW & Maybach rigs.
 */
export function createAudiRsEtronGtDoorRig(
  scene: Object3D,
  modelUrl: string,
): VehicleDoorRig | null {
  if (!AUDI_RS_ETRON_GT_ASSET.test(modelUrl)) return null;

  const candidateMeshes: Mesh[] = [];
  scene.traverse((obj) => {
    if (obj instanceof Mesh && ALLOW_DOOR_MESHES.has(obj.name)) {
      candidateMeshes.push(obj);
    }
  });
  if (candidateMeshes.length === 0) return null;

  let anchorParent: Object3D | null = null;
  scene.traverse((obj) => {
    if (
      !anchorParent &&
      !(obj instanceof Mesh) &&
      obj.name === '_021_Audi_RS_e_tron_GT_obj_cleaner_materialmerger_gles_1'
    ) {
      anchorParent = obj;
    }
  });
  const sharedParent = anchorParent ?? scene;

  scene.updateMatrixWorld(true);

  const pivots = {} as Record<AudiDoorKey, { pivot: Group; pose: (angle: number) => void }>;
  for (const key of ['FL', 'FR', 'RL', 'RR'] as const) {
    const spec = HINGE_SPECS[key];
    const pivot = new Group();
    pivot.name = `audi_door_pivot_${key}`;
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
  const createdMaterials: Material[] = [];
  const clonedGlassByOriginal = new Map<Material, Material>();
  const resolveDoubleSideGlass = (mat: Material): Material => {
    if (mat.userData?.__auto360Role) {
      mat.side = DoubleSide;
      mat.needsUpdate = true;
      return mat;
    }
    let cloned = clonedGlassByOriginal.get(mat);
    if (!cloned) {
      cloned = mat.clone();
      cloned.side = DoubleSide;
      cloned.needsUpdate = true;
      clonedGlassByOriginal.set(mat, cloned);
      createdMaterials.push(cloned);
    }
    return cloned;
  };
  const relMat = new Matrix4();
  let attachedDoorParts = 0;

  for (const mesh of candidateMeshes) {
    const parts = partitionDoorMesh(mesh);
    if (!parts) continue;

    if (parts.BODY) {
      mesh.geometry = parts.BODY;
      createdGeometries.push(parts.BODY);
    } else {
      // Door-only mesh (e.g. Object_49 FL inner assembly / Object_61 mirror LEDs): hide stationary mesh
      mesh.visible = false;
    }

    const doorMaterial =
      mesh.name === 'Object_27' && mesh.material
        ? Array.isArray(mesh.material)
          ? mesh.material.map(resolveDoubleSideGlass)
          : resolveDoubleSideGlass(mesh.material)
        : mesh.material;

    for (const key of ['FL', 'FR', 'RL', 'RR'] as const) {
      const subGeom = parts[key];
      if (!subGeom) continue;
      createdGeometries.push(subGeom);

      const doorMesh = new Mesh(subGeom, doorMaterial);
      doorMesh.name = `audi_door_${key}_${mesh.name}`;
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
    for (const mat of createdMaterials) {
      mat.dispose();
    }
    return null;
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
      for (const geom of createdGeometries) {
        geom.dispose();
      }
      createdGeometries.length = 0;
      for (const mat of createdMaterials) {
        mat.dispose();
      }
      createdMaterials.length = 0;
    },
  };
}
