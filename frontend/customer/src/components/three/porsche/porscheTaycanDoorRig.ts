import {
  BufferAttribute,
  BufferGeometry,
  Group,
  type Material,
  Matrix3,
  Matrix4,
  MathUtils,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Vector3,
  type Object3D,
} from 'three';
import type { VehicleDoorRig } from '../bmw/bmwDoorRig';

const PORSCHE_TAYCAN_ASSET = /(?:^|\/)porsche-taycan\.usdz(?:[?#]|$)/i;
const OPEN_ANGLE = Math.PI / 4; // 45° outward swing for all 4 frameless sedan doors
// Taycan USDZ spans ~0.0497 world units (~1 unit = 100 m), so 500,000 quantizes to ~0.2 mm.
const POSITION_WELD_QUANT = 500000;
const NORMAL_WELD_QUANT = 100;
const WORLD_TO_MM_SCALE = 1000;

export type PorscheTaycanDoorKey = 'FL' | 'FR' | 'RL' | 'RR';
type BucketKey = PorscheTaycanDoorKey | 'BODY';

// Measured in USDLoader world space (+Z forward, +Y up, +X driver left, -X passenger right):
// All 4 frameless doors hinge cleanly at their outer leading seams without fender or B-pillar clipping.
const HINGE_SPECS: Record<PorscheTaycanDoorKey, { x: number; z: number; sign: 1 | -1 }> = {
  FL: { x: 0.00945, z: 0.00918, sign: -1 },
  FR: { x: -0.00945, z: 0.00918, sign: 1 },
  RL: { x: 0.00952, z: -0.00175, sign: -1 },
  RR: { x: -0.00952, z: -0.00175, sign: 1 },
};

const PAINT_RE = /Paint_Material1_0$/i;
const COLOURED_RE = /Coloured_Material1_0$/i;
const SEATBELT_RE = /SeatBelt_Geo/i;
const WINDOW_RE = /Window_Material1_0$/i;
const BASE_RE = /Base_Material1_0$/i;
const LIGHT_RE = /LightA_Material1_0$/i;
const INTERIOR_RE = /InteriorA_Material1_0$/i;
const TEXTURED_RE = /TexturedA_Material1_0$/i;
const GRILLE1_RE = /GrilleNoAlpha1A_Material1_0$/i;
const GRILLE9_RE = /GrilleNoAlpha9A_Material1_0$/i;
const CALIPER_FACEPLATE_RE = /CallipersCalliperA_Zon_f59837d1_0$/i;

function isCandidateDoorMesh(name: string): boolean {
  if (SEATBELT_RE.test(name)) return false;
  return (
    PAINT_RE.test(name) ||
    COLOURED_RE.test(name) ||
    WINDOW_RE.test(name) ||
    BASE_RE.test(name) ||
    LIGHT_RE.test(name) ||
    INTERIOR_RE.test(name) ||
    TEXTURED_RE.test(name) ||
    GRILLE1_RE.test(name) ||
    GRILLE9_RE.test(name)
  );
}

/**
 * Paint and Coloured share coincident vertices across the rear door shutline and front beltline
 * with sharp normal creases, so welding by (position, normal) isolates each factory-authored panel
 * cleanly without manual triangle slicing.
 */
function shouldUseNormalAwareWeld(meshName: string): boolean {
  return PAINT_RE.test(meshName) || COLOURED_RE.test(meshName);
}

interface IslandBounds {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
  triCount: number;
}

function classifyIsland(meshName: string, b: IslandBounds): PorscheTaycanDoorKey | null {
  const minX = b.minX * WORLD_TO_MM_SCALE;
  const maxX = b.maxX * WORLD_TO_MM_SCALE;
  const minY = b.minY * WORLD_TO_MM_SCALE;
  const maxY = b.maxY * WORLD_TO_MM_SCALE;
  const minZ = b.minZ * WORLD_TO_MM_SCALE;
  const maxZ = b.maxZ * WORLD_TO_MM_SCALE;

  const isLeft = minX >= 6.2;
  const isRight = maxX <= -6.2;
  if (!isLeft && !isRight) return null;

  const frontKey: PorscheTaycanDoorKey = isLeft ? 'FL' : 'FR';
  const rearKey: PorscheTaycanDoorKey = isLeft ? 'RL' : 'RR';
  const absXMin = isLeft ? minX : -maxX;
  const absXMax = isLeft ? maxX : -minX;

  if (PAINT_RE.test(meshName)) {
    // Front door: outer & inner painted skins, inner painted frame, wing mirror cap, flush handle, lower tab
    const isFrontSkin =
      absXMin >= 8.05 &&
      absXMax <= 9.65 &&
      minY >= 1.65 &&
      maxY <= 9.25 &&
      minZ >= -2.7 &&
      minZ <= 0.0 &&
      maxZ >= 7.0 &&
      maxZ <= 9.25;
    const isFrontInnerFrame =
      absXMin >= 7.8 &&
      absXMax <= 8.7 &&
      minY >= 2.8 &&
      maxY <= 8.6 &&
      minZ >= -1.7 &&
      minZ <= -1.0 &&
      maxZ >= 7.5 &&
      maxZ <= 8.4;
    const isMirrorCap =
      absXMin >= 8.65 && minY >= 8.65 && maxY <= 10.15 && minZ >= 4.25 && maxZ <= 6.8;
    const isFrontHandle =
      absXMin >= 9.25 && minY >= 7.45 && maxY <= 8.0 && minZ >= -1.45 && maxZ <= 0.95;
    const isFrontLowerTab =
      absXMin >= 8.3 && absXMax <= 8.7 && minY >= 3.0 && maxY <= 4.6 && minZ >= -1.25 && maxZ <= 0.0;
    if (isFrontSkin || isFrontInnerFrame || isMirrorCap || isFrontHandle || isFrontLowerTab) {
      return frontKey;
    }

    // Rear door: outer & inner painted skins (separated along shutline crease), inner frame, flush handle, lower tab
    const isRearSkin =
      absXMin >= 7.25 &&
      absXMax <= 9.88 &&
      minY >= 2.05 &&
      maxY <= 9.9 &&
      minZ >= -12.75 &&
      minZ <= -11.5 &&
      maxZ >= -2.5 &&
      maxZ <= -1.65;
    const isRearInnerFrame =
      absXMin >= 7.35 &&
      absXMax <= 8.65 &&
      minY >= 2.85 &&
      maxY <= 8.7 &&
      minZ >= -11.3 &&
      minZ <= -10.0 &&
      maxZ >= -3.0 &&
      maxZ <= -2.35;
    const isRearHandle =
      absXMin >= 9.18 && minY >= 7.7 && maxY <= 8.25 && minZ >= -10.95 && maxZ <= -8.55;
    const isRearLowerTab =
      absXMin >= 8.5 && absXMax <= 9.3 && minY >= 2.7 && maxY <= 4.0 && minZ >= -9.75 && maxZ <= -8.1;
    if (isRearSkin || isRearInnerFrame || isRearHandle || isRearLowerTab) {
      return rearKey;
    }
    return null;
  }

  if (COLOURED_RE.test(meshName)) {
    // Front door: mirror black stem/bezel/tip, exterior beltline, mirror corner gusset, inner trim bar & latch
    const isMirrorTrim =
      absXMin >= 8.5 && minY >= 8.25 && maxY <= 10.1 && minZ >= 4.45 && maxZ <= 7.05;
    const isFrontBeltline =
      absXMin >= 7.9 && absXMax <= 8.45 && minY >= 8.75 && maxY <= 9.35 && minZ >= -2.7 && maxZ <= 7.7;
    const isFrontCornerGusset =
      absXMin >= 7.7 && absXMax <= 8.2 && minY >= 8.85 && maxY <= 9.95 && minZ >= 5.7 && maxZ <= 7.3;
    const isFrontInnerBar =
      absXMin >= 7.15 && absXMax <= 7.55 && minY >= 7.65 && maxY <= 8.45 && minZ >= -1.15 && maxZ <= 5.2;
    const isFrontLatch =
      absXMin >= 7.9 && absXMax <= 8.7 && minY >= 4.75 && maxY <= 6.9 && minZ >= -1.4 && maxZ <= -0.3;
    if (isMirrorTrim || isFrontBeltline || isFrontCornerGusset || isFrontInnerBar || isFrontLatch) {
      return frontKey;
    }

    // Rear door: exterior beltline molding, inner trim bar & rear-edge latch mechanism
    const isRearBeltline =
      absXMin >= 7.05 && absXMax <= 8.3 && minY >= 9.1 && maxY <= 9.95 && minZ >= -11.55 && maxZ <= -2.55;
    const isRearInnerBar =
      absXMin >= 6.7 && absXMax <= 7.25 && minY >= 7.8 && maxY <= 8.6 && minZ >= -10.6 && maxZ <= -4.25;
    const isRearLatch =
      absXMin >= 7.5 && absXMax <= 8.68 && minY >= 4.5 && maxY <= 7.95 && minZ >= -11.2 && maxZ <= -8.8;
    if (isRearBeltline || isRearInnerBar || isRearLatch) {
      return rearKey;
    }
    return null;
  }

  if (WINDOW_RE.test(meshName)) {
    // Frameless front window glass (outer & inner) + wing mirror turn-signal clear lens
    const isFrontGlass =
      absXMin >= 6.4 && absXMax <= 8.2 && minY >= 8.8 && maxY <= 12.6 && minZ >= -3.2 && maxZ <= 6.3;
    const isMirrorLens =
      absXMin >= 9.45 && minY >= 8.65 && maxY <= 8.9 && minZ >= 5.05 && maxZ <= 5.85;
    if (isFrontGlass || isMirrorLens) return frontKey;

    // Frameless rear window glass (excludes fixed rear quarter glass minZ < -11.5)
    const isRearGlass =
      absXMin >= 6.35 && absXMax <= 8.05 && minY >= 9.15 && maxY <= 12.55 && minZ >= -11.05 && maxZ <= -3.4;
    if (isRearGlass) return rearKey;
    return null;
  }

  if (BASE_RE.test(meshName)) {
    const isFrontFrit =
      absXMin >= 6.4 && minY >= 8.65 && maxY <= 12.6 && minZ >= -3.2 && maxZ <= 7.6;
    if (isFrontFrit) return frontKey;
    const isRearFrit =
      absXMin >= 6.35 && minY >= 9.15 && maxY <= 12.55 && minZ >= -11.05 && maxZ <= -3.4;
    if (isRearFrit) return rearKey;
    return null;
  }

  if (LIGHT_RE.test(meshName)) {
    const isMirrorLed =
      absXMin >= 9.45 && minY >= 8.65 && maxY <= 8.9 && minZ >= 5.05 && maxZ <= 5.85;
    return isMirrorLed ? frontKey : null;
  }

  if (INTERIOR_RE.test(meshName)) {
    // Front door inner shell, pull handle & lower pocket (excludes body-side check strap at z >= 7.8)
    const isFrontCard =
      absXMin >= 6.75 &&
      minY >= 2.75 &&
      maxY <= 9.95 &&
      minZ >= -2.65 &&
      maxZ <= 8.48 &&
      !(absXMin >= 8.0 && minZ >= 7.8) &&
      !(absXMin >= 8.25 && maxZ <= -1.5);
    if (isFrontCard) return frontKey;

    // Rear door inner shell, speaker bezel & lower pocket (excludes body-side check strap at z >= -2.85)
    const isRearCard =
      absXMin >= 6.8 &&
      minY >= 2.75 &&
      maxY <= 9.95 &&
      minZ >= -11.55 &&
      maxZ <= -2.25 &&
      !(absXMin >= 8.0 && minZ >= -2.85);
    if (isRearCard) return rearKey;
    return null;
  }

  if (TEXTURED_RE.test(meshName)) {
    const isFrontTextured =
      absXMin >= 6.85 && absXMax <= 8.18 && minY >= 3.5 && maxY <= 9.55 && minZ >= -1.9 && maxZ <= 7.75;
    const isFrontKeyCap =
      absXMin >= 8.95 && minY >= 7.45 && maxY <= 8.0 && minZ >= -1.8 && maxZ <= -1.55;
    if (isFrontTextured || isFrontKeyCap) return frontKey;

    const isRearTextured =
      absXMin >= 6.5 && absXMax <= 8.2 && minY >= 3.3 && maxY <= 9.9 && minZ >= -10.8 && maxZ <= -2.75;
    if (isRearTextured) return rearKey;
    return null;
  }

  if (GRILLE1_RE.test(meshName)) {
    const isFrontSpeaker =
      absXMin >= 7.05 && minY >= 4.15 && maxY <= 7.3 && minZ >= 1.9 && maxZ <= 7.35;
    if (isFrontSpeaker) return frontKey;
    const isRearSpeaker =
      absXMin >= 7.15 && minY >= 4.15 && maxY <= 7.4 && minZ >= -7.8 && maxZ <= -3.4;
    if (isRearSpeaker) return rearKey;
    return null;
  }

  if (GRILLE9_RE.test(meshName)) {
    const isFrontTrim =
      absXMin >= 6.7 && minY >= 6.15 && maxY <= 9.85 && minZ >= 2.0 && maxZ <= 6.3;
    if (isFrontTrim) return frontKey;
    const isRearTrim =
      absXMin >= 7.05 && minY >= 6.15 && maxY <= 6.45 && minZ >= -7.25 && maxZ <= -6.6;
    if (isRearTrim) return rearKey;
    return null;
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

function partitionDoorMesh(mesh: Mesh): Record<BucketKey, BufferGeometry | null> | null {
  const srcGeom = mesh.geometry;
  const pos = srcGeom.getAttribute('position');
  if (!pos) return null;

  const idx = srcGeom.index ? srcGeom.index.array : null;
  const triCount = Math.floor((idx ? idx.length : pos.count) / 3);
  if (triCount === 0) return null;

  const norm = srcGeom.getAttribute('normal');
  const useNormalWeld = shouldUseNormalAwareWeld(mesh.name) && Boolean(norm);

  const worldMat = mesh.matrixWorld;
  const normalMat = useNormalWeld ? new Matrix3().getNormalMatrix(worldMat) : null;
  const v = new Vector3();
  const n = new Vector3();
  const worldPos = new Float32Array(pos.count * 3);
  const vertKeyToId = new Map<string, number>();
  const vertToCanon = new Int32Array(pos.count);
  let nextId = 0;

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(worldMat);
    worldPos[i * 3] = v.x;
    worldPos[i * 3 + 1] = v.y;
    worldPos[i * 3 + 2] = v.z;

    const posKey = `${Math.round(v.x * POSITION_WELD_QUANT)}_${Math.round(v.y * POSITION_WELD_QUANT)}_${Math.round(v.z * POSITION_WELD_QUANT)}`;
    let key = posKey;
    if (useNormalWeld && norm && normalMat) {
      n.fromBufferAttribute(norm, i).applyMatrix3(normalMat).normalize();
      key = `${posKey}_${Math.round(n.x * NORMAL_WELD_QUANT)}_${Math.round(n.y * NORMAL_WELD_QUANT)}_${Math.round(n.z * NORMAL_WELD_QUANT)}`;
    }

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
        triCount: 0,
      };
      islands.set(root, info);
    }
    info.triCount++;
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
  let hasAnyDoorIsland = false;
  for (const [root, bounds] of islands) {
    const bucket = classifyIsland(mesh.name, bounds);
    if (bucket) hasAnyDoorIsland = true;
    rootBucket.set(root, bucket ?? 'BODY');
  }
  if (!hasAnyDoorIsland) return null;

  const buckets: Record<BucketKey, number[]> = {
    FL: [],
    FR: [],
    RL: [],
    RR: [],
    BODY: [],
  };

  for (let t = 0; t < triCount; t++) {
    const bucket = rootBucket.get(triRoots[t]) ?? 'BODY';
    const i0 = idx ? idx[t * 3] : t * 3;
    const i1 = idx ? idx[t * 3 + 1] : t * 3 + 1;
    const i2 = idx ? idx[t * 3 + 2] : t * 3 + 2;
    buckets[bucket].push(i0, i1, i2);
  }

  if (
    buckets.FL.length === 0 &&
    buckets.FR.length === 0 &&
    buckets.RL.length === 0 &&
    buckets.RR.length === 0
  ) {
    return null;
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
 * Strip the dark charcoal baked baseColor/roughness/metalness textures from Taycan caliper
 * faceplates (`CallipersCalliperA_Zon_f59837d1_0`) on cloned BRAKE_CALIPER materials so PCCB
 * yellow/red/black recolors match the solid caliper body uniformly while preserving the crisp
 * PORSCHE lettering decals (`CalliperBadge_1693935_0`).
 */
function prepareTaycanCaliperMaterials(scene: Object3D): void {
  scene.traverse((obj) => {
    if (!(obj instanceof Mesh) || !CALIPER_FACEPLATE_RE.test(obj.name)) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (
        (mat instanceof MeshStandardMaterial || mat instanceof MeshPhysicalMaterial) &&
        mat.userData?.__auto360Role === 'BRAKE_CALIPER'
      ) {
        let changed = false;
        if (mat.map) {
          mat.map = null;
          changed = true;
        }
        if (mat.roughnessMap) {
          mat.roughnessMap = null;
          changed = true;
        }
        if (mat.metalnessMap) {
          mat.metalnessMap = null;
          changed = true;
        }
        if (changed) mat.needsUpdate = true;
      }
    }
  });
}

/**
 * Forza USDZ packs a material mask (not opacity) in `InteriorA_Material1_baseColor.png`'s alpha
 * channel, causing USDLoader to flag the cabin seats, dashboard & door cards as transparent and
 * ghost out against bright studio backdrops. Clone before mutating so cached USDLoader scenes
 * stay untouched.
 */
function fixTaycanInteriorOpacity(scene: Object3D, createdMaterials: Material[]): void {
  const clonedByOriginal = new Map<Material, Material>();
  scene.traverse((obj) => {
    if (!(obj instanceof Mesh) || !INTERIOR_RE.test(obj.name)) return;
    const fixOne = (mat: Material): Material => {
      if (!(mat instanceof MeshStandardMaterial || mat instanceof MeshPhysicalMaterial)) {
        return mat;
      }
      if (!mat.transparent && mat.depthWrite && mat.alphaTest === 0) return mat;
      const existing = clonedByOriginal.get(mat);
      if (existing) return existing;
      const cloned = mat.clone();
      cloned.transparent = false;
      cloned.opacity = 1;
      cloned.alphaTest = 0;
      cloned.depthWrite = true;
      cloned.needsUpdate = true;
      clonedByOriginal.set(mat, cloned);
      createdMaterials.push(cloned);
      return cloned;
    };

    if (Array.isArray(obj.material)) {
      obj.material = obj.material.map(fixOne);
    } else if (obj.material) {
      obj.material = fixOne(obj.material);
    }
  });
}

/**
 * Dedicated 4-door conventional hinged rig for the 2025 Porsche Taycan Turbo GT USDZ model.
 * Opens all 4 frameless doors (FL/FR/RL/RR) symmetrically outward to 45° with their painted
 * skins, handles, wing mirrors, frameless window glass + frit, exterior beltline moldings,
 * door speaker grilles, and inner door cards, while keeping pillars, roof rails, sills,
 * fixed quarter glass, cabin seats, and wheels fixed.
 */
export function createPorscheTaycanDoorRig(
  scene: Object3D,
  modelUrl: string,
): VehicleDoorRig | null {
  if (!PORSCHE_TAYCAN_ASSET.test(modelUrl)) return null;

  const createdMaterials: Material[] = [];
  prepareTaycanCaliperMaterials(scene);
  fixTaycanInteriorOpacity(scene, createdMaterials);

  const candidateMeshes: Mesh[] = [];
  scene.traverse((obj) => {
    if (obj instanceof Mesh && isCandidateDoorMesh(obj.name)) {
      candidateMeshes.push(obj);
    }
  });
  if (candidateMeshes.length === 0) {
    for (const mat of createdMaterials) mat.dispose();
    return null;
  }

  scene.updateMatrixWorld(true);

  const pivots = {} as Record<
    PorscheTaycanDoorKey,
    { pivot: Group; pose: (angle: number) => void }
  >;
  for (const key of ['FL', 'FR', 'RL', 'RR'] as const) {
    const spec = HINGE_SPECS[key];
    const pivot = new Group();
    pivot.name = `porsche_taycan_door_pivot_${key}`;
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

    for (const key of ['FL', 'FR', 'RL', 'RR'] as const) {
      const subGeom = parts[key];
      if (!subGeom) continue;
      createdGeometries.push(subGeom);

      const doorMesh = new Mesh(subGeom, mesh.material);
      doorMesh.name = `porsche_taycan_door_${key}_${mesh.name}`;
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
    for (const mat of createdMaterials) mat.dispose();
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
      for (const geom of createdGeometries) geom.dispose();
      createdGeometries.length = 0;
      for (const mat of createdMaterials) mat.dispose();
      createdMaterials.length = 0;
    },
  };
}
