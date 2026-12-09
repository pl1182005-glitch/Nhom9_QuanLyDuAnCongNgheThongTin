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

const TOYOTA_GR_SUPRA_ASSET = /(?:^|\/)toyota-gr-supra\.usdz(?:[?#]|$)/i;
const OPEN_ANGLE = Math.PI / 4; // 45° outward swing
const POSITION_WELD_QUANT = 5000; // 0.2mm weld grid in meter-scale Supra world space

export type ToyotaGrSupraDoorKey = 'L' | 'R';
type BucketKey = ToyotaGrSupraDoorKey | 'BODY';

// Measured in USDLoader world space (+Z forward, +Y up, +X driver left, -X passenger right):
// Leading door hinges anchored cleanly at outer front door seam (x = ±1.06, z = +0.76).
const HINGE_SPECS: Record<ToyotaGrSupraDoorKey, { x: number; z: number; sign: 1 | -1 }> = {
  L: { x: 1.06, z: 0.76, sign: -1 },
  R: { x: -1.06, z: 0.76, sign: 1 },
};

const PAINT_MESH = 'Plane_004_Toyota_Supra_2020_with_Interior__noTTo3Ds_carpaint_001_0';
const GLOSSY_TRIM_MESH = 'Plane_003_Toyota_Supra_2020_with_Interior__noTTo3Ds_plasticGlossy_001_0';
const MATTE_SHELL_MESH = 'Plane_031_Toyota_Supra_2020_with_Interior__noTTo3Ds_plasticblack_matt_001_0';
const GLASS_DARK_MESH = 'Plane_037_Toyota_Supra_2020_with_Interior__noTTo3Ds_glass_dark_001_0';
const LEATHER_BLACK_MESH = 'Plane_042_Toyota_Supra_2020_with_Interior__noTTo3Ds_leather_001_0';
const LEATHER_RED_MESH = 'Plane_044_Toyota_Supra_2020_with_Interior__noTTo3Ds_leatherRed_001_0';
const MIRROR_GLASS_MESH = 'Plane_046_Toyota_Supra_2020_with_Interior__noTTo3Ds_chrome_001_0';
const MIRROR_LENS_MESH = 'Plane_010_Toyota_Supra_2020_with_Interior__noTTo3Ds_glass_clear_001_0';
const MIRROR_REFLECT_MESH = 'Plane_045_Toyota_Supra_2020_with_Interior__noTTo3Ds_reflect_001_0';
const DOOR_HANDLE_MESH = 'Plane_047__Color_A02__001_0';
const SIDE_SCOOP_MESH = 'Plane_048_Toyota_Supra_2020_with_Interior__noTTo3Ds_plasticblack_001_0';
const DOOR_TRIM_BLACK_MESH = 'Plane_001_Toyota_Supra_2020_with_Interior__noTTo3Ds_plasticblack_001_0';
const DOOR_CHROME_LATCH_MESH = 'Plane_002_Toyota_Supra_2020_with_Interior__noTTo3Ds_chrome_001_0';
const DOOR_INNER_CHROME_MESH = 'Plane_022_Toyota_Supra_2020_with_Interior__noTTo3Ds_chrome_001_0';
const DOOR_SPEAKER_PERF_MESH = 'Plane_006_Toyota_Supra_2020_with_Interior__noTTo3Ds_plasticBlack_perf_0';
const DOOR_COURTESY_LENS_MESH = 'Plane_029_Toyota_Supra_2020_with_Interior__noTTo3Ds_glass_clear_001_0';

const ALLOW_DOOR_MESHES = new Set([
  PAINT_MESH,
  GLOSSY_TRIM_MESH,
  MATTE_SHELL_MESH,
  GLASS_DARK_MESH,
  LEATHER_BLACK_MESH,
  LEATHER_RED_MESH,
  MIRROR_GLASS_MESH,
  MIRROR_LENS_MESH,
  MIRROR_REFLECT_MESH,
  DOOR_HANDLE_MESH,
  SIDE_SCOOP_MESH,
  DOOR_TRIM_BLACK_MESH,
  DOOR_CHROME_LATCH_MESH,
  DOOR_INNER_CHROME_MESH,
  DOOR_SPEAKER_PERF_MESH,
  DOOR_COURTESY_LENS_MESH,
]);

function classifyIsland(
  meshName: string,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number,
): ToyotaGrSupraDoorKey | null {
  const isLeft = minX >= 0.7;
  const isRight = maxX <= -0.7;
  if (!isLeft && !isRight) return null;

  const side: ToyotaGrSupraDoorKey = isLeft ? 'L' : 'R';
  const absXMin = isLeft ? minX : -maxX;
  const absXMax = isLeft ? maxX : -minX;

  if (meshName === PAINT_MESH) {
    // Outer painted door shells (excludes recessed body jambs minZ < -0.92 / maxZ > 0.82)
    return absXMin >= 0.85 && minY >= 0.22 && maxY <= 1.05 && minZ >= -0.9 && maxZ <= 0.8
      ? side
      : null;
  }

  if (meshName === GLOSSY_TRIM_MESH) {
    // Wing mirror housing/stem (excludes A-pillar maxY > 1.25), inner armrest gloss trim, courtesy bezel
    const isMirror = absXMin >= 0.79 && minY >= 0.95 && maxY <= 1.23 && minZ >= 0.17 && maxZ <= 0.62;
    const isArmrestGloss = absXMin >= 0.78 && minY >= 0.6 && maxY <= 0.82 && minZ >= -0.12 && maxZ <= 0.38;
    const isDoorBezel = absXMin >= 0.94 && minY >= 0.45 && maxY <= 0.56 && minZ >= -0.62 && maxZ <= -0.53;
    return isMirror || isArmrestGloss || isDoorBezel ? side : null;
  }

  if (meshName === MATTE_SHELL_MESH) {
    // The narrow horizontal belt seals are separate from the taller fixed aperture seals.
    const isDoorInnerShell = absXMax >= 1.04 && minY <= 0.28 && minZ >= -0.89 && maxZ <= 0.78;
    const isInnerBeltSeal =
      absXMin >= 0.86 && absXMax <= 0.94 &&
      minY >= 0.97 && maxY <= 1.045 &&
      minZ >= -0.77 && maxZ <= 0.38 && maxZ - minZ >= 1.1;
    const isDoorLatchPad = absXMin >= 0.94 && minY >= 0.8 && maxY <= 0.86 && minZ >= -0.7 && maxZ <= -0.64;
    const isRearDoorSeal = absXMin >= 0.83 && minY >= 0.93 && maxY <= 1.04 && minZ >= -0.85 && maxZ <= -0.65;
    return isDoorInnerShell || isInnerBeltSeal || isDoorLatchPad || isRearDoorSeal ? side : null;
  }

  if (meshName === GLASS_DARK_MESH) {
    // Frameless side door windows (excludes fixed rear quarter glass maxZ < -0.65)
    return absXMin >= 0.72 && minY >= 0.96 && maxY <= 1.36 && minZ >= -0.83 && maxZ >= 0.5 && maxZ <= 0.64
      ? side
      : null;
  }

  if (meshName === LEATHER_BLACK_MESH) {
    // Black leather door cards
    return absXMin >= 0.76 && minY >= 0.38 && maxY <= 1.06 && minZ >= -0.68 && maxZ <= 0.6 ? side : null;
  }

  if (meshName === LEATHER_RED_MESH) {
    // Driver-side red leather door armrest insert (excludes seats absXMin < 0.76)
    return absXMin >= 0.78 && minY >= 0.44 && maxY <= 0.82 && minZ >= -0.6 && maxZ <= 0.58 ? side : null;
  }

  if (meshName === MIRROR_GLASS_MESH) {
    // Wing mirror reflective glass
    return absXMin >= 0.95 && minY >= 1.0 && maxY <= 1.2 && minZ >= 0.18 && maxZ <= 0.35 ? side : null;
  }

  if (meshName === MIRROR_LENS_MESH) {
    // Wing mirror turn-signal clear lens
    return absXMin >= 1.04 && minY >= 1.04 && maxY <= 1.12 && minZ >= 0.18 && maxZ <= 0.42 ? side : null;
  }

  if (meshName === MIRROR_REFLECT_MESH) {
    // Mirror turn-signal reflector & lower door reflector
    const isMirrorRefl = absXMin >= 1.04 && minY >= 1.04 && maxY <= 1.12 && minZ >= 0.18 && maxZ <= 0.42;
    const isDoorRefl = absXMin >= 0.95 && minY >= 0.46 && maxY <= 0.55 && minZ >= -0.61 && maxZ <= -0.54;
    return isMirrorRefl || isDoorRefl ? side : null;
  }

  if (meshName === DOOR_HANDLE_MESH) {
    // Exterior door handles
    return absXMin >= 0.96 && minY >= 0.8 && maxY <= 0.9 && minZ >= -0.7 && maxZ <= -0.38 ? side : null;
  }

  if (meshName === SIDE_SCOOP_MESH) {
    // Exterior side aero scoop mounted on trailing half of doors (excludes dash A/C vents absXMin < 0.82)
    return absXMin >= 0.98 && minY >= 0.41 && maxY <= 0.85 && minZ >= -0.86 && maxZ <= -0.24 ? side : null;
  }

  if (meshName === DOOR_TRIM_BLACK_MESH) {
    // Interior door speaker trims, handle pockets, armrest switches & latch trim
    const isSeatBeltFitting =
      absXMin >= 0.785 && absXMax <= 0.85 &&
      minY >= 0.715 && maxY <= 0.76 &&
      minZ >= -0.686 && maxZ <= -0.61;
    if (isSeatBeltFitting) return null;

    const isDoorPanelBit =
      absXMin >= 0.78 && minY >= 0.5 && maxY <= 1.16 && minZ >= -0.7 && maxZ <= 0.5;
    const isLowerDoorStrip =
      absXMin >= 0.93 && minY >= 0.3 && maxY <= 0.44 && minZ >= -0.46 && maxZ <= 0.58;
    return isDoorPanelBit || isLowerDoorStrip ? side : null;
  }

  if (meshName === DOOR_CHROME_LATCH_MESH) {
    // Door trailing-edge latch hardware
    return absXMin >= 0.77 && minY >= 0.41 && maxY <= 0.76 && minZ >= -0.68 && maxZ <= -0.54 ? side : null;
  }

  if (meshName === DOOR_INNER_CHROME_MESH) {
    // Interior pull handle chrome & lower chrome door sill trim
    const isInnerHandle = absXMin >= 0.82 && minY >= 0.74 && maxY <= 0.88 && minZ >= 0.02 && maxZ <= 0.2;
    const isLowerTrim = absXMin >= 0.94 && minY >= 0.31 && maxY <= 0.42 && minZ >= -0.34 && maxZ <= 0.5;
    return isInnerHandle || isLowerTrim ? side : null;
  }

  if (meshName === DOOR_SPEAKER_PERF_MESH) {
    // Door speaker grilles (excludes rear bulkhead speakers minZ < -0.75)
    return absXMin >= 0.8 && minY >= 0.56 && maxY <= 0.98 && minZ >= 0.22 && maxZ <= 0.44 ? side : null;
  }

  if (meshName === DOOR_COURTESY_LENS_MESH) {
    // Door courtesy lamp lens
    return absXMin >= 0.95 && minY >= 0.46 && maxY <= 0.55 && minZ >= -0.62 && maxZ <= -0.54 ? side : null;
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

  const buckets: Record<BucketKey, number[]> = { L: [], R: [], BODY: [] };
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
 * The GR Supra USDZ exporter wrote metallic chrome (`chrome_001_0`) with transparent=true and opacity~0.193,
 * making wheel chrome hardware, mirror glass, and trim appear ghosted. Clone before mutating so shared
 * USDLoader assets remain untouched.
 */
function fixSupraChromeOpacity(scene: Object3D, createdMaterials: Material[]): void {
  const clonedByOriginal = new Map<Material, Material>();
  scene.traverse((obj) => {
    if (!(obj instanceof Mesh) || !/chrome_001_0$/i.test(obj.name)) return;
    const fixOne = (mat: Material): Material => {
      if (!(mat instanceof MeshStandardMaterial || mat instanceof MeshPhysicalMaterial)) {
        return mat;
      }
      if (!mat.transparent && mat.opacity >= 0.99) return mat;
      const existing = clonedByOriginal.get(mat);
      if (existing) return existing;
      const cloned = mat.clone();
      cloned.transparent = false;
      cloned.opacity = 1;
      cloned.depthWrite = true;
      cloned.metalness = 0.92;
      cloned.roughness = 0.16;
      cloned.color.set('#d2d6dc');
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
 * The stationary underbody floor pan (`Plane_032_*`) is authored with downward-facing normals
 * (`FrontSide`), so high-angle views looking into the open GR Supra door sill see thin studio/garage
 * floor slivers along the lower sill seam. Clone its material onto DoubleSide on cloned instances.
 */
const SUPRA_DOUBLE_SIDE_MESH_RE =
  /^Plane_0(?:01|02|03|04|05|06|07|09|10|11|22|29|31|32|33|34|37|42|44|45|46|47|48|49)_/i;

function prepareSupraClonedMaterials(scene: Object3D, createdMaterials: Material[]): void {
  const clonedByOriginal = new Map<Material, Material>();
  const existingOwned = new Set<Material>(createdMaterials);
  const touched = new Set<Material>();

  scene.traverse((obj) => {
    if (
      !(obj instanceof Mesh) ||
      (!ALLOW_DOOR_MESHES.has(obj.name) && !SUPRA_DOUBLE_SIDE_MESH_RE.test(obj.name)) ||
      !obj.material
    ) {
      return;
    }

    const isGlassMesh =
      obj.name === GLASS_DARK_MESH ||
      obj.name === MIRROR_LENS_MESH ||
      obj.name === DOOR_COURTESY_LENS_MESH;

    const fixOne = (mat: Material): Material => {
      let targetMat: Material = mat;
      if (!mat.userData?.__auto360Role && !existingOwned.has(mat)) {
        const existing = clonedByOriginal.get(mat);
        if (existing) {
          targetMat = existing;
        } else {
          const cloned = mat.clone();
          clonedByOriginal.set(mat, cloned);
          createdMaterials.push(cloned);
          existingOwned.add(cloned);
          targetMat = cloned;
        }
      }
      if (!touched.has(targetMat)) {
        touched.add(targetMat);
        targetMat.side = DoubleSide;
        if (isGlassMesh || targetMat.transparent) {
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

// Measured world-space GR Supra door-sill canyon profile between carpet sill (|X|~=0.84) and
// outer matte rocker (|X|~=0.94): bridges the 16cm drop down to underbody Plane_032 while keeping >=15mm
// vertical clearance beneath the closed door skin at every longitudinal station.
const SUPRA_SILL_PROFILE: ReadonlyArray<readonly [z: number, yInner: number, yOuter: number]> = [
  [-0.55, 0.328, 0.505],
  [-0.45, 0.316, 0.45],
  [-0.35, 0.305, 0.43],
  [-0.25, 0.298, 0.415],
  [-0.15, 0.293, 0.402],
  [-0.05, 0.29, 0.39],
  [0.05, 0.287, 0.382],
  [0.15, 0.286, 0.376],
  [0.25, 0.286, 0.372],
  [0.35, 0.289, 0.37],
  [0.45, 0.299, 0.37],
  [0.55, 0.318, 0.385],
];

function bridgeSupraSillGap(
  scene: Object3D,
  createdGeometries: BufferGeometry[],
  createdMaterials: Material[],
): void {
  const sillMaterial = new MeshStandardMaterial({
    color: '#16171a',
    roughness: 0.78,
    metalness: 0.06,
    side: DoubleSide,
  });
  createdMaterials.push(sillMaterial);

  for (const [side, s] of [
    ['L', 1],
    ['R', -1],
  ] as const) {
    const pts: Vector3[] = [];
    for (const [z, yInner, yOuter] of SUPRA_SILL_PROFILE) {
      pts.push(
        scene.worldToLocal(new Vector3(s * 0.832, yInner - 0.008, z)),
        scene.worldToLocal(new Vector3(s * 0.842, yInner - 0.002, z)),
        scene.worldToLocal(new Vector3(s * 0.935, yOuter, z)),
        scene.worldToLocal(new Vector3(s * 0.945, yInner - 0.045, z)),
      );
    }

    const indices: number[] = [];
    const stride = 4;
    for (let i = 0; i < SUPRA_SILL_PROFILE.length - 1; i++) {
      const a0 = i * stride;
      const b0 = (i + 1) * stride;
      for (let j = 0; j < stride - 1; j++) {
        const p00 = a0 + j;
        const p01 = a0 + j + 1;
        const p10 = b0 + j;
        const p11 = b0 + j + 1;
        if (s > 0) {
          indices.push(p00, p01, p11, p00, p11, p10);
        } else {
          indices.push(p00, p11, p01, p00, p10, p11);
        }
      }
    }

    const geometry = new BufferGeometry().setFromPoints(pts);
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    createdGeometries.push(geometry);

    const mesh = new Mesh(geometry, sillMaterial);
    mesh.name = `toyota_gr_supra_sill_bridge_${side}`;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
}

/**
 * Dedicated 2-door conventional hinged rig for the Toyota GR Supra USDZ model.
 * Isolates both coupe doors (paint, frameless glass, mirrors, aero scoops, exterior handles,
 * and leather door cards) around their front fender hinges while restoring opaque metallic chrome.
 */
export function createToyotaGrSupraDoorRig(
  scene: Object3D,
  modelUrl: string,
): VehicleDoorRig | null {
  if (!TOYOTA_GR_SUPRA_ASSET.test(modelUrl)) return null;

  const createdMaterials: Material[] = [];
  fixSupraChromeOpacity(scene, createdMaterials);
  prepareSupraClonedMaterials(scene, createdMaterials);

  const candidateMeshes: Mesh[] = [];
  scene.traverse((obj) => {
    if (obj instanceof Mesh && ALLOW_DOOR_MESHES.has(obj.name)) {
      candidateMeshes.push(obj);
    }
  });
  if (candidateMeshes.length === 0) {
    for (const mat of createdMaterials) mat.dispose();
    return null;
  }

  scene.updateMatrixWorld(true);

  const pivots = {} as Record<ToyotaGrSupraDoorKey, { pivot: Group; pose: (angle: number) => void }>;
  for (const key of ['L', 'R'] as const) {
    const spec = HINGE_SPECS[key];
    const pivot = new Group();
    pivot.name = `toyota_gr_supra_door_pivot_${key}`;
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
      doorMesh.name = `toyota_gr_supra_door_${key}_${mesh.name}`;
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
    for (const mat of createdMaterials) mat.dispose();
    return null;
  }

  bridgeSupraSillGap(scene, createdGeometries, createdMaterials);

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
      for (const geom of createdGeometries) geom.dispose();
      createdGeometries.length = 0;
      for (const mat of createdMaterials) mat.dispose();
      createdMaterials.length = 0;
    },
  };
}
