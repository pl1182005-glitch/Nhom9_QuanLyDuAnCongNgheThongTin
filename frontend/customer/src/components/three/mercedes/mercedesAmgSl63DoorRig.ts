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

const MERCEDES_AMG_SL63_ASSET = /(?:^|\/)mercedes-amg-sl63\.usdz(?:[?#]|$)/i;
const OPEN_ANGLE = MathUtils.degToRad(48); // 48° outward swing for frameless R232 Roadster doors
const RAW_TO_NORM = 0.4382;
const ISLAND_WELD_QUANT = 1000;

export type MercedesAmgSl63DoorKey = 'L' | 'R';
type BucketKey = MercedesAmgSl63DoorKey | 'BODY';

// Measured in USDLoader raw world space (+Z forward, +Y up, +X driver left, -X passenger right)
const HINGE_SPECS: Record<MercedesAmgSl63DoorKey, { x: number; z: number; sign: 1 | -1 }> = {
  L: { x: 1.96, z: 1.28, sign: -1 },
  R: { x: -1.96, z: 1.28, sign: 1 },
};

const WHOLE_DOOR_MESH_SIDE: Partial<Record<string, MercedesAmgSl63DoorKey>> = {
  Object_443: 'L', // Left mirror turn-signal LED
  Object_412: 'R', // Right mirror turn-signal LED
};

const PAINT_ANCESTOR_RE = /G_2022_Mercedes_AMG_SL63_3_3/i;
const WHEEL_RIM_ANCESTOR_RE = /G_2022_Mercedes_AMG_SL63_27(?:_00[1-3])?_\d+$/i;
const SL63_DOUBLE_SIDE_TRIM_NAMES = new Set([
  'Object_1',
  'Object_4',
  'Object_5',
  'Object_6',
  'Object_9',
  'Object_10',
  'Object_11',
  'Object_13',
  'Object_376',
  'Object_377',
  'Object_408',
  'Object_409',
  'Object_410',
  'Object_412',
  'Object_443',
  'Object_444',
]);
const SL63_FIXED_GLASS_NAME = 'Object_445';

interface NormIslandStats {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  absMinX: number;
  absMaxX: number;
  centerX: number;
  tris: number;
}

const PARTITION_RULES: Partial<Record<string, (b: NormIslandStats) => boolean>> = {
  // Painted outer door skins + painted flush exterior handles inside Object_3 (leaving fenders/hood/trunk fixed)
  Object_3: (b) => {
    const isDoorSkin =
      b.absMinX >= 0.7 &&
      b.minY >= 0.27 &&
      b.maxY <= 0.99 &&
      b.minZ >= -0.8 &&
      b.maxZ <= 0.6 &&
      b.tris >= 2000;
    const isFlushHandle =
      b.tris >= 140 &&
      b.tris <= 240 &&
      b.absMinX >= 0.87 &&
      b.absMaxX <= 0.93 &&
      b.minY >= 0.76 &&
      b.maxY <= 0.84 &&
      b.minZ >= -0.6 &&
      b.maxZ <= -0.35;
    return isDoorSkin || isFlushHandle;
  },
  // Both frameless side windows
  Object_447: (b) =>
    b.absMinX >= 0.58 && b.minY >= 0.9 && b.maxY <= 1.25 && b.minZ >= -0.76 && b.maxZ <= 0.38,
  // Mirror gloss-black top caps & inner armrests
  Object_1: (b) => {
    const isMirrorCap =
      b.absMinX >= 0.8 && b.minY >= 0.96 && b.maxY <= 1.09 && b.minZ >= 0.12 && b.maxZ <= 0.34;
    const isInnerArmrest =
      b.absMinX >= 0.59 &&
      b.absMaxX <= 0.69 &&
      b.minY >= 0.6 &&
      b.maxY <= 0.68 &&
      b.minZ >= -0.11 &&
      b.maxZ <= 0.26;
    return isMirrorCap || isInnerArmrest;
  },
  // Inner door cards/frames, mirror housings, handles & beltlines
  Object_5: (b) =>
    b.absMinX >= 0.565 && b.minY >= 0.34 && b.maxY <= 1.09 && b.minZ >= -0.76 && b.maxZ <= 0.59,
  Object_6: (b) =>
    b.absMinX >= 0.565 && b.minY >= 0.34 && b.maxY <= 1.09 && b.minZ >= -0.76 && b.maxZ <= 0.59,
  // Inner door shells, speaker rings, latches & mirror backs
  Object_376: (b) =>
    b.absMinX >= 0.585 && b.minY >= 0.28 && b.maxY <= 1.08 && b.minZ >= -0.795 && b.maxZ <= 0.64,
  // Alcantara door card inserts
  Object_9: (b) =>
    b.absMinX >= 0.57 && b.minY >= 0.5 && b.maxY <= 0.84 && b.minZ >= -0.49 && b.maxZ <= 0.51,
  // Top door-card contrast stitching
  Object_408: (b) =>
    b.absMinX >= 0.63 && b.minY >= 0.88 && b.maxY <= 0.94 && b.minZ >= -0.56 && b.maxZ <= 0.34,
  // Door Burmester speaker grilles
  Object_410: (b) =>
    b.absMinX >= 0.57 && b.minY >= 0.38 && b.maxY <= 0.93 && b.minZ >= 0.03 && b.maxZ <= 0.48,
  // Door switch buttons
  Object_13: (b) =>
    b.absMinX >= 0.66 && b.minY >= 0.71 && b.maxY <= 0.77 && b.minZ >= -0.05 && b.maxZ <= 0.2,
};

function matchesObjectOrAncestors(obj: Object3D, pattern: RegExp): boolean {
  let curr: Object3D | null = obj;
  for (let depth = 0; depth <= 2 && curr; depth++) {
    if (pattern.test(curr.name)) return true;
    curr = curr.parent;
  }
  return false;
}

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
 * Welds mesh vertices in raw USD world space, groups connected triangles into islands,
 * and classifies islands into Left door / Right door / Body using normalized SL 63 bounds.
 */
function partitionSl63Mesh(
  mesh: Mesh,
  isDoorIsland: (stats: NormIslandStats) => boolean,
): Record<BucketKey, number[]> | null {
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
    const key = `${Math.round(v.x * ISLAND_WELD_QUANT)}_${Math.round(v.y * ISLAND_WELD_QUANT)}_${Math.round(v.z * ISLAND_WELD_QUANT)}`;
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

  interface RawIslandBounds {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    minZ: number;
    maxZ: number;
    tris: number;
  }

  const islands = new Map<number, RawIslandBounds>();
  const triRoots = new Int32Array(triCount);

  for (let t = 0; t < triCount; t++) {
    const i0 = idx ? idx[t * 3] : t * 3;
    const i1 = idx ? idx[t * 3 + 1] : t * 3 + 1;
    const i2 = idx ? idx[t * 3 + 2] : t * 3 + 2;
    const root = find(vertToCanon[i0]);
    triRoots[t] = root;
    let b = islands.get(root);
    if (!b) {
      b = {
        minX: Infinity,
        maxX: -Infinity,
        minY: Infinity,
        maxY: -Infinity,
        minZ: Infinity,
        maxZ: -Infinity,
        tris: 0,
      };
      islands.set(root, b);
    }
    b.tris++;
    for (const vi of [i0, i1, i2]) {
      const x = worldPos[vi * 3];
      const y = worldPos[vi * 3 + 1];
      const z = worldPos[vi * 3 + 2];
      if (x < b.minX) b.minX = x;
      if (x > b.maxX) b.maxX = x;
      if (y < b.minY) b.minY = y;
      if (y > b.maxY) b.maxY = y;
      if (z < b.minZ) b.minZ = z;
      if (z > b.maxZ) b.maxZ = z;
    }
  }

  const rootBucket = new Map<number, BucketKey>();
  let hasAnyDoor = false;
  for (const [root, raw] of islands) {
    const minX = raw.minX * RAW_TO_NORM;
    const maxX = raw.maxX * RAW_TO_NORM;
    const spansCenterline = minX <= 0 && maxX >= 0;
    const stats: NormIslandStats = {
      minX,
      maxX,
      minY: raw.minY * RAW_TO_NORM,
      maxY: raw.maxY * RAW_TO_NORM,
      minZ: raw.minZ * RAW_TO_NORM,
      maxZ: raw.maxZ * RAW_TO_NORM,
      absMinX: spansCenterline ? 0 : Math.min(Math.abs(minX), Math.abs(maxX)),
      absMaxX: Math.max(Math.abs(minX), Math.abs(maxX)),
      centerX: (minX + maxX) * 0.5,
      tris: raw.tris,
    };
    if (!spansCenterline && isDoorIsland(stats)) {
      if (stats.centerX > 0) {
        rootBucket.set(root, 'L');
        hasAnyDoor = true;
      } else if (stats.centerX < 0) {
        rootBucket.set(root, 'R');
        hasAnyDoor = true;
      } else {
        rootBucket.set(root, 'BODY');
      }
    } else {
      rootBucket.set(root, 'BODY');
    }
  }

  if (!hasAnyDoor) return null;

  const buckets: Record<BucketKey, number[]> = { L: [], R: [], BODY: [] };
  for (let t = 0; t < triCount; t++) {
    buckets[rootBucket.get(triRoots[t]) ?? 'BODY'].push(t);
  }
  return buckets;
}

/**
 * Ensures uncloned SL 63 source materials are never mutated directly, enables DoubleSide on
 * painted outer door skins so inner surfaces remain opaque when opened, and ensures isolated
 * WheelRim materials clear dark albedo/metalness texture maps if present while keeping normals.
 */
function prepareSl63ClonedMaterials(root: Object3D, createdMaterials: Material[]): void {
  const clonedByOriginal = new Map<Material, Material>();
  const touched = new Set<Material>();

  root.traverse((obj) => {
    if (!(obj instanceof Mesh) || !obj.material) return;

    const isPaint = matchesObjectOrAncestors(obj, PAINT_ANCESTOR_RE);
    const isWheelRim = matchesObjectOrAncestors(obj, WHEEL_RIM_ANCESTOR_RE);
    // Keep stationary Object_447 FrontSide while converting inner door cards, handle pockets,
    // sill trims, behind-seat quarter wall (Object_376), floor pan (Object_377), and fixed windshield (Object_445).
    const isDoubleSideTrim = SL63_DOUBLE_SIDE_TRIM_NAMES.has(obj.name);
    const isFixedGlass = obj.name === SL63_FIXED_GLASS_NAME;
    if (!isPaint && !isWheelRim && !isDoubleSideTrim && !isFixedGlass) return;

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

      if (targetMat instanceof MeshStandardMaterial || targetMat instanceof MeshPhysicalMaterial) {
        if (isPaint || isDoubleSideTrim) {
          targetMat.side = DoubleSide;
          targetMat.needsUpdate = true;
        } else if (isFixedGlass) {
          targetMat.side = DoubleSide;
          if (targetMat.transparent) targetMat.depthWrite = false;
          targetMat.needsUpdate = true;
        } else if (isWheelRim) {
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

export function isMercedesAmgSl63Asset(assetPath: string): boolean {
  return MERCEDES_AMG_SL63_ASSET.test(assetPath);
}

/**
 * Builds the Mercedes-AMG SL 63 (R232) 2-frameless-door rig on a cloned USDZ scene.
 * Opens both frameless roadster doors cleanly around A-pillar hinges (48°) along with side
 * mirrors, turn-signal LEDs, frameless side glass, armrests, Alcantara/stitching/speaker trims.
 * Open-top Roadster soft-top, fenders, hood, rear trunk, seatbelts & badges stay fixed.
 */
export function createMercedesAmgSl63DoorRig(
  root: Object3D,
  assetPath: string,
): VehicleDoorRig | null {
  if (!isMercedesAmgSl63Asset(assetPath)) return null;

  const createdMaterials: Material[] = [];
  root.updateMatrixWorld(true);
  prepareSl63ClonedMaterials(root, createdMaterials);

  const wholeMeshes: Record<MercedesAmgSl63DoorKey, Mesh[]> = { L: [], R: [] };
  const partitionTargets: Array<{ mesh: Mesh; rule: (b: NormIslandStats) => boolean }> = [];

  root.traverse((obj) => {
    if (!(obj instanceof Mesh)) return;
    const wholeSide = Object.prototype.hasOwnProperty.call(WHOLE_DOOR_MESH_SIDE, obj.name)
      ? WHOLE_DOOR_MESH_SIDE[obj.name]
      : undefined;
    if (wholeSide) {
      wholeMeshes[wholeSide].push(obj);
      return;
    }
    const rule = Object.prototype.hasOwnProperty.call(PARTITION_RULES, obj.name)
      ? PARTITION_RULES[obj.name]
      : undefined;
    if (rule) {
      partitionTargets.push({ mesh: obj, rule });
    }
  });

  if (partitionTargets.length === 0) {
    for (const m of createdMaterials) m.dispose();
    return null;
  }

  const keys: readonly MercedesAmgSl63DoorKey[] = ['L', 'R'];
  const pivots = {} as Record<MercedesAmgSl63DoorKey, { pivot: Group; pose: (angle: number) => void }>;
  for (const key of keys) {
    const spec = HINGE_SPECS[key];
    const pivot = new Group();
    pivot.name = `MercedesAmgSl63DoorPivot_${key}`;
    pivot.position.copy(root.worldToLocal(new Vector3(spec.x, 0, spec.z)));
    const axis = root.worldToLocal(new Vector3(spec.x, 1, spec.z)).sub(pivot.position).normalize();
    root.add(pivot);
    pivots[key] = {
      pivot,
      pose: (angle: number) => pivot.quaternion.setFromAxisAngle(axis, angle),
    };
  }
  root.updateMatrixWorld(true);

  const invPivotWorld: Record<MercedesAmgSl63DoorKey, Matrix4> = {
    L: new Matrix4().copy(pivots.L.pivot.matrixWorld).invert(),
    R: new Matrix4().copy(pivots.R.pivot.matrixWorld).invert(),
  };

  for (const key of keys) {
    for (const mesh of wholeMeshes[key]) {
      attachWholeMeshToPivot(mesh, pivots[key].pivot, invPivotWorld[key]);
    }
  }

  const createdGeometries: BufferGeometry[] = [];
  const clonedGlassByOriginal = new Map<Material, Material>();
  const resolveDoubleSideGlass = (mat: Material): Material => {
    if (mat.userData?.__auto360Role) {
      mat.side = DoubleSide;
      if (mat.transparent) mat.depthWrite = false;
      mat.needsUpdate = true;
      return mat;
    }
    let cloned = clonedGlassByOriginal.get(mat);
    if (!cloned) {
      cloned = mat.clone();
      cloned.side = DoubleSide;
      if (cloned.transparent) cloned.depthWrite = false;
      cloned.needsUpdate = true;
      clonedGlassByOriginal.set(mat, cloned);
      createdMaterials.push(cloned);
    }
    return cloned;
  };

  for (const { mesh, rule } of partitionTargets) {
    const buckets = partitionSl63Mesh(mesh, rule);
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

    const doorMaterial =
      mesh.name === 'Object_447' && mesh.material
        ? Array.isArray(mesh.material)
          ? mesh.material.map(resolveDoubleSideGlass)
          : resolveDoubleSideGlass(mesh.material)
        : mesh.material;

    for (const key of keys) {
      const tris = buckets[key];
      if (tris.length === 0) continue;

      const doorGeom = buildSubGeometry(originalGeom, tris);
      createdGeometries.push(doorGeom);

      const doorMesh = new Mesh(doorGeom, doorMaterial);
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
