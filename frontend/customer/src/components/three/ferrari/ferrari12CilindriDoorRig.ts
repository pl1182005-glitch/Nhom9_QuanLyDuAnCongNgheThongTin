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

const FERRARI_12CILINDRI_SPIDER_ASSET = /(?:^|\/)ferrari-12cilindri-spider\.usdz(?:[?#]|$)/i;
const OPEN_ANGLE = Math.PI / 4; // 45° outward swing
const POSITION_WELD_QUANT = 200000;

export type Ferrari12CilindriDoorKey = 'L' | 'R';
type BucketKey = Ferrari12CilindriDoorKey | 'BODY';

// Measured in USDLoader world space (+Z forward, +Y up, +X driver left, -X passenger right):
// Leading door edges hinge near the outer A-pillar fender line (x = ±0.00965, z = +0.00442).
const HINGE_SPECS: Record<Ferrari12CilindriDoorKey, { x: number; z: number; sign: 1 | -1 }> = {
  L: { x: 0.00965, z: 0.00442, sign: -1 },
  R: { x: -0.00965, z: 0.00442, sign: 1 },
};

const PAINT_MESH_NAME =
  'C_Paint_Geo_lodA_Paint_Geo_lodA_Ferrari_12CilindriSpiderRewardRecycled_2024Paint_Material_C_Ferrari_12CilindriSpiderRewardRecycled_2024Paint_Material1_0';
const COLOURED_MESH_NAME =
  'C_Coloured_Geo_lodA_Coloured_Geo_lodA_Ferrari_12CilindriSpiderRewardRecycled_2024Coloured_Material_C_Ferrari_12CilindriSpiderRewardRecycled_2024Coloured_Material1_0';
const BASE_MESH_NAME =
  'C_Base_Geo_lodA_Base_Geo_lodA_Ferrari_12CilindriSpiderRewardRecycled_2024Base_Material_C_Ferrari_12CilindriSpiderRewardRecycled_2024Base_Material1_0';
const GRILLE7_MESH_NAME =
  'C_GrilleAlpha7_Geo_lodA_GrilleAlpha7_Geo_lodA_Ferrari_12CilindriSpiderRewardRecycled_2024GrilleAlpha7_f950f24_C_Ferrari_12CilindriSpiderRewardRecycled_2024GrilleAlpha7_f950f25_0';
const WINDOW_MESH_NAME =
  'C_Window_Geo_lodA_Window_Geo_lodA_Ferrari_12CilindriSpiderRewardRecycled_2024Window_Material_C_Ferrari_12CilindriSpiderRewardRecycled_2024Window_Material1_0';
const WINDOW_INSIDE_MESH_NAME =
  'C_WindowInside_Geo_lodA_WindowInside_Geo_lodA_Ferrari_12CilindriSpiderRewardRecycled_2024WindowInside_4d83277_C_Ferrari_12CilindriSpiderRewardRecycled_2024Window_Material1_0';
const LIGHT_MESH_NAME =
  'C_Light_Geo_lodA_Light_Geo_lodA_Ferrari_12CilindriSpiderRewardRecycled_2024LightA_Material_C_Ferrari_12CilindriSpiderRewardRecycled_2024LightA_Material1_0';
const INTERIOR_A_MESH_NAME =
  'C_Interior_Geo_lodA_Interior_Geo_lodA_Ferrari_12CilindriSpiderRewardRecycled_2024InteriorA_Material_C_Ferrari_12CilindriSpiderRewardRecycled_2024InteriorA_Material1_0';
const INTERIOR_C2_MESH_NAME =
  'C_Interior_Geo_lodA_Interior_Geo_lodA_Ferrari_12CilindriSpiderRewardRecycled_2024InteriorA_Material_C_int_C2_0';

const ALLOW_DOOR_MESHES = new Set([
  PAINT_MESH_NAME,
  COLOURED_MESH_NAME,
  BASE_MESH_NAME,
  GRILLE7_MESH_NAME,
  WINDOW_MESH_NAME,
  WINDOW_INSIDE_MESH_NAME,
  LIGHT_MESH_NAME,
  INTERIOR_A_MESH_NAME,
  INTERIOR_C2_MESH_NAME,
]);

function classifyIsland(
  meshName: string,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxZ: number,
): Ferrari12CilindriDoorKey | null {
  const isLeft = minX >= 0.0066;
  const isRight = maxX <= -0.0066;
  if (!isLeft && !isRight) return null;
  if (minY < 0.002) return null;

  const side: Ferrari12CilindriDoorKey = isLeft ? 'L' : 'R';
  const absXMin = isLeft ? minX : -maxX;

  if (meshName === PAINT_MESH_NAME) {
    return absXMin >= 0.0074 && minZ >= -0.0096 && maxZ <= 0.0046 && minZ <= 0.001 ? side : null;
  }
  if (meshName === COLOURED_MESH_NAME) {
    return absXMin >= 0.0072 && minY >= 0.0082 && minZ >= -0.0086 && maxZ <= 0.0026 ? side : null;
  }
  if (meshName === WINDOW_MESH_NAME || meshName === WINDOW_INSIDE_MESH_NAME) {
    return absXMin >= 0.008 && minZ >= -0.008 && maxZ <= 0.002 ? side : null;
  }
  if (meshName === LIGHT_MESH_NAME) {
    return absXMin >= 0.01 && minZ >= -0.002 && maxZ <= 0.001 ? side : null;
  }
  if (meshName === BASE_MESH_NAME || meshName === GRILLE7_MESH_NAME) {
    return absXMin >= 0.0066 && minY >= 0.004 && minZ >= -0.008 && maxZ <= 0.003 && minZ <= 0.0025
      ? side
      : null;
  }

  // INTERIOR_A_MESH_NAME, INTERIOR_C2_MESH_NAME
  return absXMin >= 0.0066 && minZ >= -0.0095 && maxZ <= 0.004 && minZ <= 0.003 ? side : null;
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
    const key = `${Math.round(v.x * POSITION_WELD_QUANT)}_${Math.round(v.y * POSITION_WELD_QUANT)}_${Math.round(v.z * POSITION_WELD_QUANT)}`;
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

  const rootBucket = new Map<number, BucketKey>();
  let hasAnyDoor = false;
  for (const [root, bounds] of islands) {
    const door = classifyIsland(
      mesh.name,
      bounds.minX,
      bounds.minY,
      bounds.minZ,
      bounds.maxX,
      bounds.maxZ,
    );
    if (door) hasAnyDoor = true;
    rootBucket.set(root, door ?? 'BODY');
  }

  if (!hasAnyDoor) return null;

  const buckets: Record<BucketKey, number[]> = {
    L: [],
    R: [],
    BODY: [],
  };

  for (let t = 0; t < triCount; t++) {
    const bucket = rootBucket.get(triRoots[t]) ?? 'BODY';
    const i0 = idx ? idx[t * 3] : t * 3;
    const i1 = idx ? idx[t * 3 + 1] : t * 3 + 1;
    const i2 = idx ? idx[t * 3 + 2] : t * 3 + 2;
    buckets[bucket].push(i0, i1, i2);
  }

  return {
    L: buckets.L.length > 0 ? buildCompactGeometry(srcGeom, buckets.L) : null,
    R: buckets.R.length > 0 ? buildCompactGeometry(srcGeom, buckets.R) : null,
    BODY: buckets.BODY.length > 0 ? buildCompactGeometry(srcGeom, buckets.BODY) : null,
  };
}

/**
 * Dedicated 2-door hinged rig for the 2025 Ferrari 12Cilindri Spider USDZ model.
 * Keeps geometry slicing and pivot hierarchy isolated from other vehicle rigs.
 */
export function createFerrari12CilindriDoorRig(
  scene: Object3D,
  modelUrl: string,
): VehicleDoorRig | null {
  if (!FERRARI_12CILINDRI_SPIDER_ASSET.test(modelUrl)) return null;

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

  const pivots = {} as Record<Ferrari12CilindriDoorKey, { pivot: Group; pose: (angle: number) => void }>;
  for (const key of ['L', 'R'] as const) {
    const spec = HINGE_SPECS[key];
    const pivot = new Group();
    pivot.name = `ferrari12c_door_pivot_${key}`;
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
      mesh.visible = false;
    }

    for (const key of ['L', 'R'] as const) {
      const subGeom = parts[key];
      if (!subGeom) continue;
      createdGeometries.push(subGeom);

      const doorMesh = new Mesh(subGeom, mesh.material);
      doorMesh.name = `ferrari12c_door_${key}_${mesh.name}`;
      doorMesh.castShadow = mesh.castShadow;
      doorMesh.receiveShadow = mesh.receiveShadow;

      relMat.copy(pivots[key].pivot.matrixWorld).invert().multiply(mesh.matrixWorld);
      relMat.decompose(doorMesh.position, doorMesh.quaternion, doorMesh.scale);
      pivots[key].pivot.add(doorMesh);
      attachedDoorParts++;
    }
  }

  if (attachedDoorParts === 0) {
    for (const key of ['L', 'R'] as const) {
      pivots[key].pivot.removeFromParent();
    }
    return null;
  }

  let progress = 0;
  for (const key of ['L', 'R'] as const) {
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

      for (const key of ['L', 'R'] as const) {
        pivots[key].pose(HINGE_SPECS[key].sign * progress * OPEN_ANGLE);
      }
    },
    dispose() {
      for (const geom of createdGeometries) {
        geom.dispose();
      }
      createdGeometries.length = 0;
    },
  };
}
