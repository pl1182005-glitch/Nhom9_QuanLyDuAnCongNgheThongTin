import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  MathUtils,
  Vector3,
  type Material,
  type Object3D,
} from 'three';
import type { VehicleDoorRig } from '../bmw/bmwDoorRig';

const LAMBORGHINI_TEMERARIO_ASSET = /(?:^|\/)lamborghini-temerario\.usdz(?:[?#]|$)/i;
const OPEN_ANGLE = Math.PI / 4; // 45° outward swing
const POSITION_WELD_QUANT = 500; // 2mm weld grid in USDLoader meter world space

export type LamborghiniTemerarioDoorKey = 'L' | 'R';
type BucketKey = LamborghiniTemerarioDoorKey | 'BODY';

// Measured in USDLoader world space (+Z forward, +Y up, +X driver left, -X passenger right):
// Leading door hinges anchored cleanly at upper/lower front fender hinge pins (x = ±0.925, z = +0.713).
const HINGE_SPECS: Record<LamborghiniTemerarioDoorKey, { x: number; z: number; sign: 1 | -1 }> = {
  L: { x: 0.925, z: 0.713, sign: -1 },
  R: { x: -0.925, z: 0.713, sign: 1 },
};

const PAINT_MESH_NAME = 'body_Paint_Geo_lodA_Lamborghini_LB634_2024Paint_Material_0';
const ACCENT_PAINT_MESH_NAME = 'body_Paint_Geo_lodA_PANIT_2_0';
const COLOURED_MESH_NAME = 'Coloured_Geo_lodA_Lamborghini_LB634_2024Coloured_Material_0';
const CARBON1_MESH_NAME = 'Carbon1_Geo_lodA_Lamborghini_LB634_2024Carbon1_Material_0';
const BASE_MESH_NAME = 'Base_Geo_lodA_Lamborghini_LB634_2024Base_Material_0';
const WINDOW_MESH_NAME = 'Window_Geo_lodA_Lamborghini_LB634_2024Window_Material_0';
const WINDOW_INSIDE_MESH_NAME = 'WindowInside_Geo_lodA_Lamborghini_LB634_2024Window_Material_0';
const GRILLE9_MESH_NAME = 'GrilleAlpha9_Geo_lodA_Lamborghini_LB634_2024GrilleAlpha9A_Material_0';
const BADGE_MESH_NAME = 'Badge_Geo_lodA_Lamborghini_LB634_2024BadgeA_Material_0';
const INTERIOR_MESH_NAME = 'Interior_Geo_lodA_Lamborghini_LB634_2024InteriorA_Material_0';
const CALIPER_SUFFIX = 'Lamborghini_LB634_2024_CallipersCalliperA_Zone_Material_0';

const ALLOW_DOOR_MESHES = new Set([
  PAINT_MESH_NAME,
  ACCENT_PAINT_MESH_NAME,
  COLOURED_MESH_NAME,
  CARBON1_MESH_NAME,
  BASE_MESH_NAME,
  WINDOW_MESH_NAME,
  WINDOW_INSIDE_MESH_NAME,
  GRILLE9_MESH_NAME,
  BADGE_MESH_NAME,
  INTERIOR_MESH_NAME,
]);

function classifyIsland(
  meshName: string,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number,
): LamborghiniTemerarioDoorKey | null {
  const isLeft = minX >= 0.6;
  const isRight = maxX <= -0.6;
  if (!isLeft && !isRight) return null;

  const side: LamborghiniTemerarioDoorKey = isLeft ? 'L' : 'R';
  const absXMin = isLeft ? minX : -maxX;

  if (meshName === PAINT_MESH_NAME) {
    // Outer door panel & inner painted sill/shell (excludes lower sills z < -0.64 and body-side hinge bosses at z >= 0.67)
    const isHingeBoss = minZ >= 0.67 && maxZ <= 0.74 && maxY - minY < 0.08;
    return absXMin >= 0.75 && minY >= 0.19 && minZ >= -0.64 && maxZ <= 0.77 && !isHingeBoss ? side : null;
  }

  if (meshName === ACCENT_PAINT_MESH_NAME) {
    // Mirror cap accent stripe
    return absXMin >= 0.89 && minY >= 0.84 && minZ >= 0.46 && maxZ <= 0.75 ? side : null;
  }

  if (meshName === WINDOW_MESH_NAME || meshName === WINDOW_INSIDE_MESH_NAME) {
    // Frameless side door glass, mirror turn-signal lens, and interior door switch lenses
    const isDoorGlass = absXMin >= 0.6 && minY >= 0.74 && minZ >= -0.45 && maxZ <= 0.63;
    const isMirrorLens = absXMin >= 1.05 && minY >= 0.8 && minZ >= 0.5 && maxZ <= 0.58;
    const isDoorSwitchLens = absXMin >= 0.7 && minY >= 0.35 && maxY <= 0.62 && minZ >= -0.4 && maxZ <= 0.1;
    return isDoorGlass || isMirrorLens || isDoorSwitchLens ? side : null;
  }

  if (meshName === COLOURED_MESH_NAME) {
    // Wing mirror stem/housing, door beltline seal, and pocket trim
    const isMirror = absXMin >= 0.88 && minY >= 0.68 && minZ >= 0.45 && maxZ <= 0.7;
    const isDoorTrim = absXMin >= 0.75 && minY >= 0.5 && minZ >= -0.55 && maxZ <= 0.74;
    return isMirror || isDoorTrim ? side : null;
  }

  if (meshName === CARBON1_MESH_NAME) {
    // Carbon door panel & carbon mirror housing (excludes chassis scuff plates minY < 0.34)
    const isDoorCard = absXMin >= 0.67 && minY >= 0.34 && minZ >= -0.42 && maxZ <= 0.62;
    const isMirrorCap = absXMin >= 0.89 && minY >= 0.8 && minZ >= 0.47 && maxZ <= 0.75;
    return isDoorCard || isMirrorCap ? side : null;
  }

  if (meshName === BASE_MESH_NAME) {
    // Door upper weatherstrip and speaker backing (excludes A-pillar triangle z > 0.66 and rear quarter z < -0.42)
    return absXMin >= 0.67 && minY >= 0.38 && maxY <= 0.87 && minZ >= -0.42 && maxZ <= 0.66 ? side : null;
  }

  if (meshName === GRILLE9_MESH_NAME) {
    return absXMin >= 0.67 && minY >= 0.38 && minZ >= 0.2 && maxZ <= 0.6 ? side : null;
  }

  if (meshName === BADGE_MESH_NAME) {
    return absXMin >= 0.72 && minY >= 0.68 && maxY <= 0.78 && minZ >= 0.3 && maxZ <= 0.55 ? side : null;
  }

  if (meshName === INTERIOR_MESH_NAME) {
    // Door pull handle, switch cluster, speaker bezel, and trim on inner door card
    return absXMin >= 0.67 && minY >= 0.34 && maxY <= 0.86 && minZ >= -0.5 && maxZ <= 0.66 ? side : null;
  }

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
    geom.setAttribute(attrName, new BufferAttribute(dst as unknown as Float32Array, itemSize, attr.normalized));
  }

  const indexArr = vertCount > 65535 ? new Uint32Array(newIndices) : new Uint16Array(newIndices);
  geom.setIndex(new BufferAttribute(indexArr, 1));
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
  return geom;
}

function partitionDoorMesh(mesh: Mesh): Record<BucketKey, BufferGeometry | null> | null {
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
    maxY: number;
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
        maxY: -Infinity,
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
      if (y > info.maxY) info.maxY = y;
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
      bounds.maxY,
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
    let bucket = rootBucket.get(triRoots[t]) ?? 'BODY';
    const i0 = idx ? idx[t * 3] : t * 3;
    const i1 = idx ? idx[t * 3 + 1] : t * 3 + 1;
    const i2 = idx ? idx[t * 3 + 2] : t * 3 + 2;

    if (bucket === 'BODY' && mesh.name === INTERIOR_MESH_NAME) {
      const cz = (worldPos[i0 * 3 + 2] + worldPos[i1 * 3 + 2] + worldPos[i2 * 3 + 2]) / 3;
      const cy = (worldPos[i0 * 3 + 1] + worldPos[i1 * 3 + 1] + worldPos[i2 * 3 + 1]) / 3;
      const cx = (worldPos[i0 * 3] + worldPos[i1 * 3] + worldPos[i2 * 3]) / 3;
      const triAbsMinX = Math.min(
        Math.abs(worldPos[i0 * 3]),
        Math.abs(worldPos[i1 * 3]),
        Math.abs(worldPos[i2 * 3]),
      );
      const triAbsMaxX = Math.max(
        Math.abs(worldPos[i0 * 3]),
        Math.abs(worldPos[i1 * 3]),
        Math.abs(worldPos[i2 * 3]),
      );
      const yEst = 0.811 - 0.115 * cz;
      if (
        cz >= -0.375 &&
        cz <= 0.52 &&
        Math.abs(cy - yEst) <= 0.028 &&
        triAbsMinX >= 0.755 &&
        triAbsMaxX <= 0.875
      ) {
        bucket = cx >= 0 ? 'L' : 'R';
      }
    }

    buckets[bucket].push(i0, i1, i2);
  }

  return {
    L: buckets.L.length > 0 ? buildCompactGeometry(srcGeom, buckets.L) : null,
    R: buckets.R.length > 0 ? buildCompactGeometry(srcGeom, buckets.R) : null,
    BODY: buckets.BODY.length > 0 ? buildCompactGeometry(srcGeom, buckets.BODY) : null,
  };
}

function prepareTemerarioClonedMaterials(scene: Object3D, createdMaterials: Material[]): void {
  const clonedByOriginal = new Map<Material, Material>();
  const touched = new Set<Material>();

  scene.traverse((obj) => {
    if (!(obj instanceof Mesh) || !obj.material) return;
    const isPaint = obj.name === PAINT_MESH_NAME;
    const isCaliper = obj.name.endsWith(CALIPER_SUFFIX);
    if (!isPaint && !isCaliper) return;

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

      if (isCaliper) {
        if (
          (targetMat instanceof MeshPhysicalMaterial || targetMat instanceof MeshStandardMaterial) &&
          targetMat.userData?.__auto360Role === 'BRAKE_CALIPER' &&
          targetMat.map
        ) {
          targetMat.map = null;
          targetMat.needsUpdate = true;
        }
      } else if (isPaint) {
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

/**
 * Dedicated 2-door hinged rig for the 2025 Lamborghini Temerario USDZ model.
 * Keeps geometry slicing, pivot hierarchy, and caliper map cleanup isolated from other vehicle rigs.
 */
export function createLamborghiniTemerarioDoorRig(scene: Object3D, modelUrl: string): VehicleDoorRig | null {
  if (!LAMBORGHINI_TEMERARIO_ASSET.test(modelUrl)) return null;

  const candidateMeshes: Mesh[] = [];
  scene.traverse((obj) => {
    if (obj instanceof Mesh && ALLOW_DOOR_MESHES.has(obj.name)) {
      candidateMeshes.push(obj);
    }
  });
  if (candidateMeshes.length === 0) return null;

  const createdMaterials: Material[] = [];
  prepareTemerarioClonedMaterials(scene, createdMaterials);

  scene.updateMatrixWorld(true);

  const pivots = {} as Record<LamborghiniTemerarioDoorKey, { pivot: Group; pose: (angle: number) => void }>;
  for (const key of ['L', 'R'] as const) {
    const spec = HINGE_SPECS[key];
    const pivot = new Group();
    pivot.name = `lambo_temerario_door_pivot_${key}`;
    const hingePoint = new Vector3(spec.x, 0, spec.z);
    pivot.position.copy(scene.worldToLocal(hingePoint));

    const axis = scene.worldToLocal(new Vector3(spec.x, 1, spec.z)).sub(pivot.position).normalize();

    scene.add(pivot);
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
      doorMesh.name = `lambo_temerario_door_${key}_${mesh.name}`;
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
    for (const mat of createdMaterials) {
      mat.dispose();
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
      for (const mat of createdMaterials) {
        mat.dispose();
      }
      createdMaterials.length = 0;
    },
  };
}
