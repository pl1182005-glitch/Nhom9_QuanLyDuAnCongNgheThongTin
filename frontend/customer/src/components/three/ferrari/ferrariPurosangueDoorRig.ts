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

const FERRARI_PUROSANGUE_ASSET = /(?:^|\/)ferrari-purosangue\.usdz(?:[?#]|$)/i;
const OPEN_ANGLE = Math.PI / 4; // 45° outward swing
const POSITION_WELD_QUANT = 200000;

export type FerrariPurosangueDoorKey = 'FL' | 'FR' | 'RL' | 'RR';
type BucketKey = FerrariPurosangueDoorKey | 'BODY';

// Measured in USDLoader world space (+Z forward, +Y up, +X driver left, -X passenger right):
// Front doors hinge conventionally at A-pillar (x = ±0.00975, z = +0.00715);
// Rear Welcome Doors hinge rearward at C-pillar (x = ±0.00965, z = -0.01360) with opposite rotation sign.
const HINGE_SPECS: Record<FerrariPurosangueDoorKey, { x: number; z: number; sign: 1 | -1 }> = {
  FL: { x: 0.00975, z: 0.00715, sign: -1 },
  FR: { x: -0.00975, z: 0.00715, sign: 1 },
  RL: { x: 0.00965, z: -0.0136, sign: 1 },
  RR: { x: -0.00965, z: -0.0136, sign: -1 },
};

const PAINT_MESH_NAME = 'Paint_Geo_lodA_Ferrari_PurosangueRewardRecycled_2023Paint_Material_0';
const CARBON2_MESH_NAME = 'Carbon2_Geo_lodA_Ferrari_PurosangueRewardRecycled_2023Carbon2_Material_0';
const COLOURED_MESH_NAME =
  'Coloured_Geo_lodA_Ferrari_PurosangueRewardRecycled_2023Coloured_Material_0';
const BASE_MESH_NAME = 'Base_Geo_lodA_Ferrari_PurosangueRewardRecycled_2023Base_Material_0';
const GRILLE5_MESH_NAME = 'Grille5_Geo_lodA_Ferrari_PurosangueRewardRecycled_2023Grille5A_Material_0';
const WINDOW_MESH_NAME = 'Window_Geo_lodA_Ferrari_PurosangueRewardRecycled_2023Window_Material_0';
const WINDOW_INSIDE_MESH_NAME =
  'WindowInside_Geo_lodA_Ferrari_PurosangueRewardRecycled_2023WindowInside_Material_0';
const LIGHT_MESH_NAME = 'Light_Geo_lodA_Ferrari_PurosangueRewardRecycled_2023LightA_Material_0';
const INTERIOR_MESH_NAME =
  'Interior_Geo_lodA_Ferrari_PurosangueRewardRecycled_2023InteriorA_Material_0';

const ALLOW_DOOR_MESHES = new Set([
  PAINT_MESH_NAME,
  CARBON2_MESH_NAME,
  COLOURED_MESH_NAME,
  BASE_MESH_NAME,
  GRILLE5_MESH_NAME,
  WINDOW_MESH_NAME,
  WINDOW_INSIDE_MESH_NAME,
  LIGHT_MESH_NAME,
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
  triCount: number,
): FerrariPurosangueDoorKey | null {
  const isLeft = minX >= 0.0065;
  const isRight = maxX <= -0.0065;
  if (!isLeft && !isRight) return null;
  if (minY < 0.002) return null;

  const side = isLeft ? 'L' : 'R';
  const absXMin = isLeft ? minX : -maxX;
  const absXMax = isLeft ? maxX : -minX;

  if (meshName === PAINT_MESH_NAME) {
    if (absXMin >= 0.0079 && minZ >= -0.005 && maxZ <= 0.0073 && minZ <= 0.0045) {
      return `F${side}` as FerrariPurosangueDoorKey;
    }
    if (absXMin >= 0.0075 && minZ >= -0.0139 && maxZ <= -0.0031) {
      return `R${side}` as FerrariPurosangueDoorKey;
    }
    return null;
  }

  if (meshName === CARBON2_MESH_NAME) {
    if (absXMin >= 0.0068 && minZ >= -0.0036 && maxZ <= 0.0065 && (minY >= 0.0045 || absXMin >= 0.0086)) {
      return `F${side}` as FerrariPurosangueDoorKey;
    }
    if (absXMin >= 0.0066 && minZ >= -0.0136 && maxZ <= -0.0028 && (minY >= 0.0045 || absXMin >= 0.0086)) {
      return `R${side}` as FerrariPurosangueDoorKey;
    }
    return null;
  }

  if (meshName === COLOURED_MESH_NAME) {
    if (absXMin >= 0.0068 && minY >= 0.0075 && minZ >= 0 && maxZ <= 0.0038) {
      return `F${side}` as FerrariPurosangueDoorKey;
    }
    if (absXMin >= 0.0068 && minY >= 0.0075 && minZ >= -0.009 && maxZ <= -0.0047) {
      return `R${side}` as FerrariPurosangueDoorKey;
    }
    return null;
  }

  if (meshName === BASE_MESH_NAME) {
    if (absXMin >= 0.0075 && minY >= 0.0105 && minZ >= -0.0045 && maxZ <= 0.0038) {
      return `F${side}` as FerrariPurosangueDoorKey;
    }
    if (absXMin >= 0.0072 && minZ >= -0.0136 && maxZ <= -0.0048 && maxY <= 0.0124) {
      return `R${side}` as FerrariPurosangueDoorKey;
    }
    return null;
  }

  if (meshName === GRILLE5_MESH_NAME) {
    if (absXMin >= 0.0068 && minZ >= -0.002 && maxZ <= 0.0056) {
      return `F${side}` as FerrariPurosangueDoorKey;
    }
    if (absXMin >= 0.0066 && minZ >= -0.0115 && maxZ <= -0.0045) {
      return `R${side}` as FerrariPurosangueDoorKey;
    }
    return null;
  }

  if (meshName === WINDOW_MESH_NAME || meshName === WINDOW_INSIDE_MESH_NAME) {
    if (absXMin >= 0.0065 && minZ >= -0.0055 && maxZ <= 0.004) {
      return `F${side}` as FerrariPurosangueDoorKey;
    }
    if (absXMin >= 0.0065 && minZ >= -0.0122 && maxZ <= -0.0055) {
      return `R${side}` as FerrariPurosangueDoorKey;
    }
    return null;
  }

  if (meshName === LIGHT_MESH_NAME) {
    return absXMin >= 0.0105 && minZ >= 0.0015 && maxZ <= 0.0032
      ? (`F${side}` as FerrariPurosangueDoorKey)
      : null;
  }

  // INTERIOR_MESH_NAME
  if (
    absXMin >= 0.0069 &&
    minZ >= -0.005 &&
    maxZ <= 0.008 &&
    !(triCount <= 120 && minY >= 0.011 && absXMax <= 0.0076)
  ) {
    return `F${side}` as FerrariPurosangueDoorKey;
  }
  if (
    absXMin >= 0.00655 &&
    minZ >= -0.0139 &&
    maxZ <= -0.0028 &&
    minZ < -0.0052 &&
    !(triCount <= 120 && minY >= 0.011 && minZ >= -0.0062)
  ) {
    return `R${side}` as FerrariPurosangueDoorKey;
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
    tris: number;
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
        tris: 0,
        minX: Infinity,
        minY: Infinity,
        minZ: Infinity,
        maxX: -Infinity,
        maxY: -Infinity,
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
      if (y > info.maxY) info.maxY = y;
      if (z > info.maxZ) info.maxZ = z;
    }
  }

  const rootBucket = new Map<number, { bucket: BucketKey; isBodySurround: boolean }>();
  let hasAnyDoor = false;
  for (const [root, bounds] of islands) {
    // Coloured_Geo_lodA welds both mirror lower arms and front/rear door window beltlines into the full body trim surround
    const isBodySurround =
      mesh.name === COLOURED_MESH_NAME &&
      bounds.tris > 5000 &&
      bounds.minX < -0.0105 &&
      bounds.maxX > 0.0105;
    const door = isBodySurround
      ? null
      : classifyIsland(
          mesh.name,
          bounds.minX,
          bounds.minY,
          bounds.minZ,
          bounds.maxX,
          bounds.maxY,
          bounds.maxZ,
          bounds.tris,
        );
    if (door || isBodySurround) hasAnyDoor = true;
    rootBucket.set(root, { bucket: door ?? 'BODY', isBodySurround });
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
    if (assignment?.isBodySurround) {
      const x0 = worldPos[i0 * 3];
      const x1 = worldPos[i1 * 3];
      const x2 = worldPos[i2 * 3];
      const y0 = worldPos[i0 * 3 + 1];
      const y1 = worldPos[i1 * 3 + 1];
      const y2 = worldPos[i2 * 3 + 1];
      const z0 = worldPos[i0 * 3 + 2];
      const z1 = worldPos[i1 * 3 + 2];
      const z2 = worldPos[i2 * 3 + 2];
      const cx = (x0 + x1 + x2) / 3;
      const cy = (y0 + y1 + y2) / 3;
      const cz = (z0 + z1 + z2) / 3;
      const absX = Math.abs(cx);
      const minAbsX = Math.min(Math.abs(x0), Math.abs(x1), Math.abs(x2));
      const minY = Math.min(y0, y1, y2);
      const maxY = Math.max(y0, y1, y2);
      const minZ = Math.min(z0, z1, z2);
      const maxZ = Math.max(z0, z1, z2);
      const side = cx > 0 ? 'L' : 'R';

      // 1) Mirror lower arms / housings welded into body surround
      const isMirrorArm =
        absX >= 0.00845 && cy >= 0.0107 && cy <= 0.0125 && cz >= 0.0017 && cz <= 0.005;

      // 2) Front door upper window beltline molding (ends cleanly at z = -0.00486 before B-pillar gap;
      //    excludes vertical A/B-pillar faces maxY > 0.01136 and lower B-pillar jamb minY < 0.01116)
      const isFrontBeltline =
        minAbsX >= 0.00808 &&
        minY >= 0.01098 &&
        maxY <= 0.01136 &&
        minZ >= -0.00486 &&
        maxZ <= 0.00382 &&
        (cz >= -0.0038 || minY >= 0.01116);

      // 3) Rear Welcome Door upper window beltline molding (z = -0.01330..-0.00486, following the curved
      //    shoulder line up to the rear door paint seam at z = -0.01328; excludes fixed B-pillar & C-pillar divider)
      const rearDz = Math.max(0, -0.005 - cz);
      const expectedRearBeltY = 0.0113 + 0.036 * rearDz + 8.6 * rearDz * rearDz;
      const isRearBeltline =
        minAbsX >= 0.00728 &&
        maxZ <= -0.00486 &&
        minZ >= -0.0133 &&
        minY >= expectedRearBeltY - 0.00016 &&
        maxY <= expectedRearBeltY + 0.00018 &&
        maxY <= 0.01225;

      if (isMirrorArm || isFrontBeltline) {
        bucket = `F${side}` as FerrariPurosangueDoorKey;
      } else if (isRearBeltline) {
        bucket = `R${side}` as FerrariPurosangueDoorKey;
      }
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
 * Clones transparent window glazing materials (Window_Material_0 & WindowInside_Material_0) on the
 * Purosangue instance and sets depthWrite = false so high-angle views looking through the panoramic
 * glass roof into the cabin avoid depth-sorting wedges without mutating raw cached USDZ materials.
 */
function preparePurosangueClonedMaterials(scene: Object3D, createdMaterials: Material[]): void {
  const clonedByOriginal = new Map<string, Material>();
  const touched = new Set<Material>();

  scene.traverse((obj) => {
    if (!(obj instanceof Mesh) || !ALLOW_DOOR_MESHES.has(obj.name) || !obj.material) {
      return;
    }

    const isWindowGlass = obj.name === WINDOW_MESH_NAME || obj.name === WINDOW_INSIDE_MESH_NAME;

    const fixOne = (mat: Material): Material => {
      let targetMat: Material = mat;
      if (!mat.userData?.__auto360Role) {
        const cloneKey = `${mat.uuid}::${isWindowGlass || mat.transparent ? 'win' : 'solid'}`;
        const existing = clonedByOriginal.get(cloneKey);
        if (existing) {
          targetMat = existing;
        } else {
          const cloned = mat.clone();
          clonedByOriginal.set(cloneKey, cloned);
          createdMaterials.push(cloned);
          targetMat = cloned;
        }
      }
      if (!touched.has(targetMat)) {
        touched.add(targetMat);
        targetMat.side = DoubleSide;
        if (isWindowGlass || targetMat.transparent) {
          targetMat.depthWrite = false;
        }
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
 * Dedicated 4-door Coach-Door ("Welcome Door") hinged rig for the 2023 Ferrari Purosangue USDZ model.
 * Front doors swing forward around A-pillars; rear doors swing rearward around C-pillars.
 */
export function createFerrariPurosangueDoorRig(
  scene: Object3D,
  modelUrl: string,
): VehicleDoorRig | null {
  if (!FERRARI_PUROSANGUE_ASSET.test(modelUrl)) return null;

  const createdMaterials: Material[] = [];
  preparePurosangueClonedMaterials(scene, createdMaterials);

  const candidateMeshes: Mesh[] = [];
  scene.traverse((obj) => {
    if (obj instanceof Mesh && ALLOW_DOOR_MESHES.has(obj.name)) {
      candidateMeshes.push(obj);
    }
  });
  if (candidateMeshes.length === 0) {
    for (const m of createdMaterials) m.dispose();
    return null;
  }

  let anchorParent: Object3D | null = null;
  scene.traverse((obj) => {
    if (!anchorParent && !(obj instanceof Mesh) && obj.name === 'Body_lodA') {
      anchorParent = obj;
    }
  });
  const sharedParent = anchorParent ?? scene;

  scene.updateMatrixWorld(true);

  const pivots = {} as Record<FerrariPurosangueDoorKey, { pivot: Group; pose: (angle: number) => void }>;
  for (const key of ['FL', 'FR', 'RL', 'RR'] as const) {
    const spec = HINGE_SPECS[key];
    const pivot = new Group();
    pivot.name = `ferrari_puro_door_pivot_${key}`;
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

    for (const key of ['FL', 'FR', 'RL', 'RR'] as const) {
      const subGeom = parts[key];
      if (!subGeom) continue;
      createdGeometries.push(subGeom);

      const doorMesh = new Mesh(subGeom, mesh.material);
      doorMesh.name = `ferrari_puro_door_${key}_${mesh.name}`;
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
    for (const m of createdMaterials) m.dispose();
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
