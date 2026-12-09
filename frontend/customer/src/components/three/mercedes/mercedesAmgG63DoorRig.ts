import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  Matrix4,
  MathUtils,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Vector3,
  type Material,
  type Object3D,
} from 'three';
import type { VehicleDoorRig } from '../bmw/bmwDoorRig';

const MERCEDES_AMG_G63_ASSET = /(?:^|\/)mercedes-amg-g63\.usdz(?:[?#]|$)/i;
const OPEN_ANGLE = MathUtils.degToRad(52); // 52° outward swing for iconic G-Class exposed front hinges
const CARBON_WELD_QUANT = 100000;

export type MercedesAmgG63DoorKey = 'FL' | 'FR';
type BucketKey = MercedesAmgG63DoorKey | 'BODY';

// Measured in USDLoader raw world space (+Z forward, +Y up, +X driver left, -X passenger right):
// Anchored at the exposed A-pillar external hinges so front doors swing clear of front fenders.
const HINGE_SPECS: Record<MercedesAmgG63DoorKey, { x: number; z: number; sign: 1 | -1 }> = {
  FL: { x: 0.00898, z: 0.00855, sign: -1 },
  FR: { x: -0.00898, z: 0.00855, sign: 1 },
};

const PAINT_RE = /M_MAT_CarPaint_010_0$/i;
const CALIPER_RE = /M_MAT_Tire_Brake1_0$/i;
const WHEEL_RIM_RE = /M_MAT_Tire_Hub1_0$/i;
const DOOR_GLASS_RE = /M_MAT_Glass1_0$/i;
const FL_WHOLE_MESH_RE = /^M_(?:ANC_Door_L_|SM_Base_0000_001_SM_Base_0000_)/i;
const FR_WHOLE_MESH_RE = /^M_ANC_Door_R_/i;
const CARBON_MESH_RE = /^carbon_M_MAT_Carbon1_0$/i;

function buildSubGeometry(source: BufferGeometry, triIndices: number[]): BufferGeometry {
  const geom = new BufferGeometry();
  const srcIndex = source.index ? source.index.array : null;
  const remap = new Map<number, number>();
  const oldVertices: number[] = [];
  const newIndices = new Array<number>(triIndices.length * 3);

  for (let i = 0; i < triIndices.length; i++) {
    const t = triIndices[i];
    for (let corner = 0; corner < 3; corner++) {
      const oldIdx = srcIndex ? srcIndex[t * 3 + corner] : t * 3 + corner;
      let mapped = remap.get(oldIdx);
      if (mapped === undefined) {
        mapped = oldVertices.length;
        remap.set(oldIdx, mapped);
        oldVertices.push(oldIdx);
      }
      newIndices[i * 3 + corner] = mapped;
    }
  }

  const vertCount = oldVertices.length;
  for (const [attrName, attr] of Object.entries(source.attributes)) {
    const itemSize = attr.itemSize;
    const srcArray = attr.array as ArrayLike<number>;
    const Ctor = attr.array.constructor as unknown as new (len: number) => ArrayLike<number>;
    const dst = new Ctor(vertCount * itemSize) as unknown as Record<number, number>;
    for (let vIdx = 0; vIdx < vertCount; vIdx++) {
      const srcOffset = oldVertices[vIdx] * itemSize;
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

/**
 * Partitions carbon_M_MAT_Carbon1_0 by connected triangle islands in raw world space so only
 * the 6 front-door carbon accents (FL/FR mirror caps, front-door rubbing strips, and inner armrest
 * trims) swing with the doors while front/rear/spare-wheel carbon parts remain fixed on the chassis.
 */
function partitionDoorCarbonMesh(mesh: Mesh): Record<BucketKey, number[]> | null {
  const srcGeom = mesh.geometry;
  const pos = srcGeom.getAttribute('position');
  if (!pos) return null;

  const idx = srcGeom.index ? srcGeom.index.array : null;
  const triCount = Math.floor((idx ? idx.length : pos.count) / 3);
  if (triCount === 0) return null;

  mesh.updateMatrixWorld(true);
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
    const key = `${Math.round(v.x * CARBON_WELD_QUANT)}_${Math.round(v.y * CARBON_WELD_QUANT)}_${Math.round(v.z * CARBON_WELD_QUANT)}`;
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
    maxX: number;
    minZ: number;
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
    let b = islands.get(root);
    if (!b) {
      b = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
      islands.set(root, b);
    }
    for (const vi of [i0, i1, i2]) {
      const x = worldPos[vi * 3];
      const z = worldPos[vi * 3 + 2];
      if (x < b.minX) b.minX = x;
      if (x > b.maxX) b.maxX = x;
      if (z < b.minZ) b.minZ = z;
      if (z > b.maxZ) b.maxZ = z;
    }
  }

  const rootBucket = new Map<number, BucketKey>();
  let hasAnyDoor = false;
  for (const [root, b] of islands) {
    const inFrontZ = b.minZ >= -0.0015 && b.maxZ <= 0.0085;
    if (inFrontZ && b.minX >= 0.0068) {
      rootBucket.set(root, 'FL');
      hasAnyDoor = true;
    } else if (inFrontZ && b.maxX <= -0.0068) {
      rootBucket.set(root, 'FR');
      hasAnyDoor = true;
    } else {
      rootBucket.set(root, 'BODY');
    }
  }

  if (!hasAnyDoor) return null;

  const buckets: Record<BucketKey, number[]> = { FL: [], FR: [], BODY: [] };
  for (let t = 0; t < triCount; t++) {
    buckets[rootBucket.get(triRoots[t]) ?? 'BODY'].push(t);
  }
  return buckets;
}

/**
 * Ensures uncloned G 63 source materials are never mutated directly, enables DoubleSide on
 * painted exterior/door shells and front-door glass (`M_MAT_Glass1_0` on FL/FR assemblies),
 * and strips dark-grey baked albedo maps from isolated brake calipers and alloy wheel hubs so
 * AMG caliper colors and WheelRim finishes stay crisp.
 */
function prepareG63ClonedMaterials(root: Object3D, createdMaterials: Material[]): void {
  const clonedByOriginal = new Map<Material, Material>();
  const touched = new Set<Material>();

  root.traverse((obj) => {
    if (!(obj instanceof Mesh) || !obj.material) return;

    const isPaint = PAINT_RE.test(obj.name);
    const isCaliper = CALIPER_RE.test(obj.name);
    const isWheelRim = WHEEL_RIM_RE.test(obj.name);
    const isDoorGlass =
      (FL_WHOLE_MESH_RE.test(obj.name) || FR_WHOLE_MESH_RE.test(obj.name)) &&
      DOOR_GLASS_RE.test(obj.name);
    if (!isPaint && !isCaliper && !isWheelRim && !isDoorGlass) return;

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

      if (touched.has(targetMat)) return targetMat;
      touched.add(targetMat);

      if (isPaint || isDoorGlass) {
        targetMat.side = DoubleSide;
        targetMat.needsUpdate = true;
      } else if (targetMat instanceof MeshStandardMaterial || targetMat instanceof MeshPhysicalMaterial) {
        if (isCaliper) {
          targetMat.map = null;
          targetMat.metalnessMap = null;
          targetMat.roughnessMap = null;
          targetMat.needsUpdate = true;
        } else if (isWheelRim) {
          // Clear dark charcoal albedo/metalness maps while keeping normalMap for spoke reliefs.
          targetMat.map = null;
          targetMat.metalnessMap = null;
          targetMat.needsUpdate = true;
        }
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

function attachWholeMeshToPivot(mesh: Mesh, pivot: Group, invPivotWorld: Matrix4): void {
  const meshWorld = mesh.matrixWorld.clone();
  const localMat = new Matrix4().multiplyMatrices(invPivotWorld, meshWorld);
  localMat.decompose(mesh.position, mesh.quaternion, mesh.scale);
  pivot.add(mesh);
}

export function isMercedesAmgG63Asset(assetPath: string): boolean {
  return MERCEDES_AMG_G63_ASSET.test(assetPath);
}

/**
 * Builds the Mercedes-AMG G 63 (W465) hinged 2-front-door rig on a cloned USDZ scene.
 * Reparents pre-isolated front door groups (M_ANC_Door_L_* + M_SM_Base_0000_*, M_ANC_Door_R_*)
 * along with the 6 front-door carbon trim islands around the external A-pillar hinges.
 * Rear side doors and the rear tailgate + spare-wheel assembly stay intentionally fixed because
 * M_SM_RearKit_0000_*_CarPaint_010_0 is a single welded exterior shell without inner jambs.
 */
export function createMercedesAmgG63DoorRig(
  root: Object3D,
  assetPath: string,
): VehicleDoorRig | null {
  if (!isMercedesAmgG63Asset(assetPath)) return null;

  const createdMaterials: Material[] = [];
  root.updateMatrixWorld(true);
  prepareG63ClonedMaterials(root, createdMaterials);

  const flMeshes: Mesh[] = [];
  const frMeshes: Mesh[] = [];
  const carbonMeshes: Mesh[] = [];

  root.traverse((obj) => {
    if (!(obj instanceof Mesh)) return;
    if (FL_WHOLE_MESH_RE.test(obj.name)) {
      flMeshes.push(obj);
    } else if (FR_WHOLE_MESH_RE.test(obj.name)) {
      frMeshes.push(obj);
    } else if (CARBON_MESH_RE.test(obj.name)) {
      carbonMeshes.push(obj);
    }
  });

  if (flMeshes.length === 0 || frMeshes.length === 0) {
    for (const m of createdMaterials) m.dispose();
    return null;
  }

  const keys: readonly MercedesAmgG63DoorKey[] = ['FL', 'FR'];
  const pivots = {} as Record<MercedesAmgG63DoorKey, { pivot: Group; pose: (angle: number) => void }>;
  for (const key of keys) {
    const spec = HINGE_SPECS[key];
    const pivot = new Group();
    pivot.name = `MercedesAmgG63DoorPivot_${key}`;
    pivot.position.copy(root.worldToLocal(new Vector3(spec.x, 0, spec.z)));
    const axis = root.worldToLocal(new Vector3(spec.x, 1, spec.z)).sub(pivot.position).normalize();
    root.add(pivot);
    pivots[key] = {
      pivot,
      pose: (angle: number) => pivot.quaternion.setFromAxisAngle(axis, angle),
    };
  }
  root.updateMatrixWorld(true);

  const invPivotWorld: Record<MercedesAmgG63DoorKey, Matrix4> = {
    FL: new Matrix4().copy(pivots.FL.pivot.matrixWorld).invert(),
    FR: new Matrix4().copy(pivots.FR.pivot.matrixWorld).invert(),
  };

  for (const mesh of flMeshes) {
    attachWholeMeshToPivot(mesh, pivots.FL.pivot, invPivotWorld.FL);
  }
  for (const mesh of frMeshes) {
    attachWholeMeshToPivot(mesh, pivots.FR.pivot, invPivotWorld.FR);
  }

  const createdGeometries: BufferGeometry[] = [];
  for (const mesh of carbonMeshes) {
    const buckets = partitionDoorCarbonMesh(mesh);
    if (!buckets) continue;

    const originalGeom = mesh.geometry;
    const meshWorld = mesh.matrixWorld.clone();

    if (buckets.BODY.length > 0) {
      const bodyGeom = buildSubGeometry(originalGeom, buckets.BODY);
      createdGeometries.push(bodyGeom);
      mesh.geometry = bodyGeom;
    } else {
      mesh.visible = false;
    }

    for (const key of keys) {
      const tris = buckets[key];
      if (tris.length === 0) continue;

      const doorGeom = buildSubGeometry(originalGeom, tris);
      createdGeometries.push(doorGeom);

      const doorMesh = new Mesh(doorGeom, mesh.material);
      doorMesh.name = `${mesh.name}__Door_${key}`;
      doorMesh.castShadow = mesh.castShadow;
      doorMesh.receiveShadow = mesh.receiveShadow;

      const localMat = new Matrix4().multiplyMatrices(invPivotWorld[key], meshWorld);
      localMat.decompose(doorMesh.position, doorMesh.quaternion, doorMesh.scale);
      pivots[key].pivot.add(doorMesh);
    }
  }

  let progress = 0;
  const applyAngles = () => {
    for (const key of keys) {
      pivots[key].pose(HINGE_SPECS[key].sign * OPEN_ANGLE * progress);
    }
  };
  applyAngles();

  return {
    step(open: boolean, delta: number, reducedMotion: boolean) {
      const target = open ? 1 : 0;
      if (reducedMotion) {
        progress = target;
      } else {
        const dt = Math.min(Math.max(delta, 0), 0.1);
        progress = MathUtils.damp(progress, target, 7.5, dt);
        if (Math.abs(progress - target) < 0.001) progress = target;
      }
      applyAngles();
    },
    dispose() {
      for (const g of createdGeometries) {
        g.dispose();
      }
      for (const m of createdMaterials) {
        m.dispose();
      }
    },
  };
}
