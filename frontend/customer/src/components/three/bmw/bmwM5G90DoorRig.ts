import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Matrix3,
  Matrix4,
  MathUtils,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Vector3,
  type Material,
  type Object3D,
} from 'three';
import type { VehicleDoorRig } from './bmwDoorRig';

const BMW_M5_G90_ASSET = /(?:^|\/)bmw-m5-g90\.usdz(?:[?#]|$)/i;
const OPEN_ANGLE = Math.PI / 4; // 45° outward swing for all 4 G90 Sedan doors
// BMW M5 G90 USDZ spans ~0.0509 world units (~1 unit = 100 m), so 500,000 quantizes to ~0.2 mm.
const POSITION_WELD_QUANT = 500000;
const NORMAL_WELD_QUANT = 100;
const WORLD_TO_MM_SCALE = 1000;

export type BmwM5G90DoorKey = 'FL' | 'FR' | 'RL' | 'RR';
type BucketKey = BmwM5G90DoorKey | 'BODY';

// Measured in USDLoader world space (+Z forward, +Y up, +X driver left, -X passenger right):
// Anchored inside each door's leading vertical seam to clear the fenders & B-pillar when open 45°.
const HINGE_SPECS: Record<BmwM5G90DoorKey, { x: number; z: number; sign: 1 | -1 }> = {
  FL: { x: 0.00925, z: 0.00918, sign: -1 },
  FR: { x: -0.00925, z: 0.00918, sign: 1 },
  RL: { x: 0.00925, z: -0.00235, sign: -1 },
  RR: { x: -0.00925, z: -0.00235, sign: 1 },
};

const PAINT_RE = /Paint_Material1_0$/i;
const COLOURED_RE = /Coloured_Material1_0$/i;
const SEATBELT_RE = /SeatBelt_Geo/i;
const CARBON1_RE = /Carbon1_Material1_0$/i;
const CARBON2_RE = /Carbon2_Geo/i;
const BASE_RE = /Base_Material1_0$/i;
const WINDOW_RE = /Window_Material1_0$/i;
const WINDOW_INSIDE_RE = /WindowInside_Material/i;
const LIGHT_RE = /LightA_Material1_0$/i;
const INTERIOR_A_RE = /InteriorA_Material1_0$/i;
const GRILLE3_RE = /GrilleNoAlpha3A_Material1_0$/i;
const CALIPER_RE = /CallipersCalliperA_Zone_Material1_0$/i;
const SEAT_LEATHER_RE = /InteriorTilling(?:ColourZone_7b4ea15|A_Material1)_0$/i;

function isCandidateDoorMesh(name: string): boolean {
  if (SEATBELT_RE.test(name) || CARBON2_RE.test(name)) return false;
  return (
    PAINT_RE.test(name) ||
    COLOURED_RE.test(name) ||
    CARBON1_RE.test(name) ||
    BASE_RE.test(name) ||
    WINDOW_RE.test(name) ||
    WINDOW_INSIDE_RE.test(name) ||
    LIGHT_RE.test(name) ||
    INTERIOR_A_RE.test(name) ||
    GRILLE3_RE.test(name)
  );
}

/**
 * Coloured_Material1 shares coincident shutline vertices between the front mirror/beltline/frame
 * and stationary A-pillar/roof/rocker moldings, so normal-aware welding isolates every door trim
 * piece on all 4 doors without pulling in the stationary roof rails or C-pillar surround.
 */
function shouldUseNormalAwareWeld(meshName: string): boolean {
  return COLOURED_RE.test(meshName);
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

function classifyIsland(meshName: string, b: IslandBounds): BmwM5G90DoorKey | null {
  const minX = b.minX * WORLD_TO_MM_SCALE;
  const maxX = b.maxX * WORLD_TO_MM_SCALE;
  const minY = b.minY * WORLD_TO_MM_SCALE;
  const maxY = b.maxY * WORLD_TO_MM_SCALE;
  const minZ = b.minZ * WORLD_TO_MM_SCALE;
  const maxZ = b.maxZ * WORLD_TO_MM_SCALE;

  const isLeft = minX >= 5.5;
  const isRight = maxX <= -5.5;
  if (!isLeft && !isRight) return null;

  const side: 'L' | 'R' = isLeft ? 'L' : 'R';
  const absXMin = isLeft ? minX : -maxX;
  const absXMax = isLeft ? maxX : -minX;
  const spanZ = maxZ - minZ;

  if (PAINT_RE.test(meshName)) {
    const isFrontSkin =
      absXMin >= 6.0 &&
      absXMax <= 9.6 &&
      minY >= 2.9 &&
      maxY <= 14.4 &&
      minZ >= -3.5 &&
      maxZ <= 9.5 &&
      spanZ >= 10.0;
    const isRearSkin =
      absXMin >= 5.8 &&
      absXMax <= 9.6 &&
      minY >= 3.1 &&
      maxY <= 14.5 &&
      minZ >= -13.8 &&
      maxZ <= -1.7 &&
      spanZ >= 9.0;
    const isRearFlushHandle =
      absXMin >= 8.5 &&
      absXMax <= 9.3 &&
      minY >= 9.0 &&
      maxY <= 9.8 &&
      minZ >= -11.1 &&
      maxZ <= -8.4;

    if (isFrontSkin) return side === 'L' ? 'FL' : 'FR';
    if (isRearSkin || isRearFlushHandle) return side === 'L' ? 'RL' : 'RR';
    return null;
  }

  if (CARBON1_RE.test(meshName)) {
    const isMirrorCap =
      absXMin >= 8.1 && minY >= 10.1 && maxY <= 11.75 && minZ >= 4.7 && maxZ <= 7.35;
    const isFrontDoorCarbonTrim =
      absXMin >= 7.15 &&
      absXMax <= 7.9 &&
      minY >= 8.3 &&
      maxY <= 9.3 &&
      minZ >= 3.8 &&
      maxZ <= 6.4;
    return isMirrorCap || isFrontDoorCarbonTrim ? (side === 'L' ? 'FL' : 'FR') : null;
  }

  if (COLOURED_RE.test(meshName)) {
    // Excludes C-pillar embossed M5 badge surround (minZ < -14.0), roof rails (absXMax <= 6.25 && minY >= 13.9),
    // and lower rocker skirts (maxY < 2.5).
    const isFrontMirrorArmOrCamera =
      absXMin >= 7.65 && minY >= 9.7 && maxY <= 11.7 && minZ >= 4.7 && maxZ <= 8.9;
    const isFrontDoorFrame =
      absXMin >= 6.15 &&
      absXMax <= 8.65 &&
      minY >= 9.5 &&
      maxY <= 14.55 &&
      minZ >= -3.7 &&
      maxZ <= 9.15 &&
      spanZ >= 9.0;
    const isFrontBeltline =
      absXMin >= 8.1 &&
      absXMax <= 8.65 &&
      minY >= 9.65 &&
      maxY <= 10.7 &&
      minZ >= -2.75 &&
      maxZ <= 8.9 &&
      spanZ >= 7.0;
    const isFrontHandlePocket =
      absXMin >= 8.8 &&
      absXMax <= 9.35 &&
      minY >= 8.75 &&
      maxY <= 9.25 &&
      minZ >= -1.15 &&
      maxZ <= 1.45;
    if (
      isFrontMirrorArmOrCamera ||
      isFrontDoorFrame ||
      isFrontBeltline ||
      isFrontHandlePocket
    ) {
      return side === 'L' ? 'FL' : 'FR';
    }

    const isRearDoorUpperFrame =
      absXMin >= 6.1 &&
      absXMax <= 7.15 &&
      minY >= 12.55 &&
      maxY <= 14.55 &&
      minZ >= -13.75 &&
      maxZ <= -3.4 &&
      spanZ >= 8.0;
    const isRearBeltline =
      absXMin >= 7.65 &&
      absXMax <= 8.55 &&
      minY >= 10.25 &&
      maxY <= 11.3 &&
      minZ >= -13.6 &&
      maxZ <= -2.45 &&
      spanZ >= 5.5;
    const isRearQuarterDivider =
      absXMin >= 6.35 &&
      absXMax <= 8.1 &&
      minY >= 10.65 &&
      maxY <= 14.0 &&
      minZ >= -10.6 &&
      maxZ <= -9.5;
    const isRearHofmeisterFrame =
      absXMin >= 6.4 &&
      absXMax <= 8.05 &&
      minY >= 10.75 &&
      maxY <= 13.9 &&
      minZ >= -13.95 &&
      maxZ <= -9.9;
    const isRearBPillarFrameEdge =
      absXMin >= 6.25 &&
      absXMax <= 8.3 &&
      minY >= 10.4 &&
      maxY <= 14.35 &&
      minZ >= -4.35 &&
      maxZ <= -2.5;
    const isRearHandlePocket =
      absXMin >= 8.65 &&
      absXMax <= 9.2 &&
      minY >= 9.05 &&
      maxY <= 9.55 &&
      minZ >= -11.05 &&
      maxZ <= -8.45;
    if (
      isRearDoorUpperFrame ||
      isRearBeltline ||
      isRearQuarterDivider ||
      isRearHofmeisterFrame ||
      isRearBPillarFrameEdge ||
      isRearHandlePocket
    ) {
      return side === 'L' ? 'RL' : 'RR';
    }

    return null;
  }

  if (BASE_RE.test(meshName)) {
    const isFrontMirrorBase =
      absXMin >= 9.15 && minY >= 10.5 && maxY <= 11.1 && minZ >= 4.75 && maxZ <= 7.0;
    const isFrontGlassGasket =
      absXMin >= 6.25 &&
      absXMax <= 8.35 &&
      minY >= 9.9 &&
      maxY <= 14.3 &&
      minZ >= -3.1 &&
      maxZ <= 6.3 &&
      spanZ >= 7.0;
    const isFrontHandleOrEdgeSeal =
      absXMin >= 8.7 &&
      absXMax <= 9.35 &&
      minY >= 8.0 &&
      maxY <= 9.5 &&
      minZ >= -1.5 &&
      maxZ <= 1.45;
    if (isFrontMirrorBase || isFrontGlassGasket || isFrontHandleOrEdgeSeal) {
      return side === 'L' ? 'FL' : 'FR';
    }

    const isRearGlassGasket =
      absXMin >= 6.2 &&
      absXMax <= 8.2 &&
      minY >= 10.4 &&
      maxY <= 14.4 &&
      minZ >= -13.1 &&
      maxZ <= -3.55;
    const isRearHandleOrLatchSeal =
      absXMin >= 7.8 &&
      absXMax <= 9.2 &&
      minY >= 7.75 &&
      maxY <= 9.8 &&
      minZ >= -11.05 &&
      maxZ <= -8.45;
    if (isRearGlassGasket || isRearHandleOrLatchSeal) {
      return side === 'L' ? 'RL' : 'RR';
    }

    return null;
  }

  if (WINDOW_RE.test(meshName) || WINDOW_INSIDE_RE.test(meshName)) {
    const isMirrorSignalOrCamLens =
      absXMin >= 9.2 && minY >= 10.25 && maxY <= 11.1 && minZ >= 4.75 && maxZ <= 7.0;
    const isFrontDoorGlass =
      absXMin >= 6.25 &&
      absXMax <= 8.35 &&
      minY >= 9.9 &&
      maxY <= 14.3 &&
      minZ >= -3.1 &&
      maxZ <= 6.3 &&
      spanZ >= 7.0;
    const isFrontAmbientBarLens =
      absXMin >= 7.25 && absXMax <= 7.85 && minY >= 8.7 && maxY <= 9.6 && minZ >= -0.2 && maxZ <= 6.4;
    if (isMirrorSignalOrCamLens || isFrontDoorGlass || isFrontAmbientBarLens) {
      return side === 'L' ? 'FL' : 'FR';
    }

    const isRearMainOrQuarterGlass =
      absXMin >= 6.2 &&
      absXMax <= 8.2 &&
      minY >= 10.4 &&
      maxY <= 14.4 &&
      minZ >= -13.1 &&
      maxZ <= -3.55;
    if (isRearMainOrQuarterGlass) {
      return side === 'L' ? 'RL' : 'RR';
    }

    return null;
  }

  if (LIGHT_RE.test(meshName)) {
    return absXMin >= 9.25 && minY >= 10.55 && maxY <= 11.1 && minZ >= 4.75 && maxZ <= 7.0
      ? side === 'L'
        ? 'FL'
        : 'FR'
      : null;
  }

  if (GRILLE3_RE.test(meshName)) {
    const isFrontDoorSpeakerGrille =
      absXMin >= 6.45 && absXMax <= 7.65 && minY >= 5.0 && maxY <= 11.5 && minZ >= 4.25 && maxZ <= 7.3;
    const isRearDoorSpeakerGrille =
      absXMin >= 6.75 && absXMax <= 7.3 && minY >= 7.3 && maxY <= 9.75 && minZ >= -6.1 && maxZ <= -3.4;
    if (isFrontDoorSpeakerGrille) return side === 'L' ? 'FL' : 'FR';
    if (isRearDoorSpeakerGrille) return side === 'L' ? 'RL' : 'RR';
    return null;
  }

  if (INTERIOR_A_RE.test(meshName)) {
    // Excludes front sill scuff plates (maxY <= 4.35 && minZ >= 1.4), seat rails (absXMax <= 7.05 && maxY <= 5.2),
    // fixed B-pillar seatbelt anchor & climate air vent louvers (absX < 7.7 && z <= -2.3), kick panels & dash.
    const isFrontSillPlate = absXMin >= 7.6 && maxY <= 4.35 && minZ >= 1.4 && maxZ <= 6.6;
    if (isFrontSillPlate) return null;

    const isFrontDoorCardOrSeal =
      absXMin >= 5.9 &&
      absXMax <= 8.85 &&
      minY >= 3.55 &&
      maxY <= 14.55 &&
      minZ >= -3.7 &&
      maxZ <= 9.1 &&
      spanZ >= 9.0;
    const isFrontInnerPullHandle =
      absXMin >= 7.5 &&
      absXMax <= 8.05 &&
      minY >= 8.3 &&
      maxY <= 9.1 &&
      minZ >= 2.6 &&
      maxZ <= 4.55;
    const isFrontOuterPocketOrLatch =
      absXMin >= 7.8 &&
      absXMax <= 8.65 &&
      minY >= 7.15 &&
      maxY <= 8.35 &&
      minZ >= -2.0 &&
      maxZ <= -0.9;
    if (isFrontDoorCardOrSeal || isFrontInnerPullHandle || isFrontOuterPocketOrLatch) {
      return side === 'L' ? 'FL' : 'FR';
    }

    const isRearDoorCardOrSeal =
      absXMin >= 5.85 &&
      absXMax <= 9.4 &&
      minY >= 3.25 &&
      maxY <= 14.6 &&
      minZ >= -14.0 &&
      maxZ <= -2.15 &&
      spanZ >= 8.0;
    const isRearInnerHandleOrLatch =
      absXMin >= 7.15 &&
      absXMax <= 8.65 &&
      minY >= 7.5 &&
      maxY <= 9.75 &&
      minZ >= -11.1 &&
      maxZ <= -5.1;
    if (isRearDoorCardOrSeal || isRearInnerHandleOrLatch) {
      return side === 'L' ? 'RL' : 'RR';
    }

    return null;
  }

  return null;
}

function buildSubGeometry(source: BufferGeometry, triIndices: number[]): BufferGeometry {
  const index = source.getIndex();
  const vertCount = triIndices.length * 3;
  const sub = new BufferGeometry();

  for (const [attrName, rawAttr] of Object.entries(source.attributes)) {
    if (!(rawAttr instanceof BufferAttribute)) continue;
    const itemSize = rawAttr.itemSize;
    const Ctor = rawAttr.array.constructor as new (len: number) => Float32Array;
    const out = new Ctor(vertCount * itemSize);
    let cursor = 0;

    for (let i = 0; i < triIndices.length; i++) {
      const t = triIndices[i];
      for (let k = 0; k < 3; k++) {
        const vi = index ? index.getX(t * 3 + k) : t * 3 + k;
        const srcOffset = vi * itemSize;
        for (let c = 0; c < itemSize; c++) {
          out[cursor++] = rawAttr.array[srcOffset + c];
        }
      }
    }

    sub.setAttribute(attrName, new BufferAttribute(out, itemSize, rawAttr.normalized));
  }

  sub.computeBoundingBox();
  sub.computeBoundingSphere();
  return sub;
}

function partitionMeshByDoorIslands(
  mesh: Mesh,
  normalAware: boolean,
): Record<BucketKey, number[]> | null {
  const geom = mesh.geometry;
  const pos = geom.getAttribute('position');
  if (!pos) return null;

  const norm = normalAware ? geom.getAttribute('normal') : undefined;
  const idx = geom.getIndex();
  const triCount = Math.floor((idx ? idx.count : pos.count) / 3);
  if (triCount === 0) return null;

  const meshWorld = mesh.matrixWorld;
  const normalToWorld = normalAware ? new Matrix3().getNormalMatrix(meshWorld) : null;
  const parent = new Int32Array(triCount);
  for (let i = 0; i < triCount; i++) parent[i] = i;

  const find = (x: number): number => {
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

  const vMap = new Map<string, number>();
  const v = new Vector3();
  const n = new Vector3();
  const triMinX = new Float32Array(triCount);
  const triMinY = new Float32Array(triCount);
  const triMinZ = new Float32Array(triCount);
  const triMaxX = new Float32Array(triCount);
  const triMaxY = new Float32Array(triCount);
  const triMaxZ = new Float32Array(triCount);

  for (let t = 0; t < triCount; t++) {
    let minX = Infinity;
    let minY = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let maxZ = -Infinity;

    for (let k = 0; k < 3; k++) {
      const vi = idx ? idx.getX(t * 3 + k) : t * 3 + k;
      v.fromBufferAttribute(pos, vi).applyMatrix4(meshWorld);
      if (v.x < minX) minX = v.x;
      if (v.x > maxX) maxX = v.x;
      if (v.y < minY) minY = v.y;
      if (v.y > maxY) maxY = v.y;
      if (v.z < minZ) minZ = v.z;
      if (v.z > maxZ) maxZ = v.z;

      let key = `${Math.round(v.x * POSITION_WELD_QUANT)},${Math.round(v.y * POSITION_WELD_QUANT)},${Math.round(v.z * POSITION_WELD_QUANT)}`;
      if (normalAware && norm && normalToWorld) {
        n.fromBufferAttribute(norm, vi).applyMatrix3(normalToWorld).normalize();
        key += `|${Math.round(n.x * NORMAL_WELD_QUANT)},${Math.round(n.y * NORMAL_WELD_QUANT)},${Math.round(n.z * NORMAL_WELD_QUANT)}`;
      }
      const prev = vMap.get(key);
      if (prev !== undefined) union(t, prev);
      else vMap.set(key, t);
    }

    triMinX[t] = minX;
    triMinY[t] = minY;
    triMinZ[t] = minZ;
    triMaxX[t] = maxX;
    triMaxY[t] = maxY;
    triMaxZ[t] = maxZ;
  }

  const islandBounds = new Map<number, IslandBounds>();
  for (let t = 0; t < triCount; t++) {
    const r = find(t);
    let b = islandBounds.get(r);
    if (!b) {
      b = {
        minX: Infinity,
        minY: Infinity,
        minZ: Infinity,
        maxX: -Infinity,
        maxY: -Infinity,
        maxZ: -Infinity,
        triCount: 0,
      };
      islandBounds.set(r, b);
    }
    b.triCount++;
    if (triMinX[t] < b.minX) b.minX = triMinX[t];
    if (triMinY[t] < b.minY) b.minY = triMinY[t];
    if (triMinZ[t] < b.minZ) b.minZ = triMinZ[t];
    if (triMaxX[t] > b.maxX) b.maxX = triMaxX[t];
    if (triMaxY[t] > b.maxY) b.maxY = triMaxY[t];
    if (triMaxZ[t] > b.maxZ) b.maxZ = triMaxZ[t];
  }

  const islandBucket = new Map<number, BucketKey>();
  let anyDoorTri = false;
  for (const [rootId, bounds] of islandBounds.entries()) {
    const doorKey = classifyIsland(mesh.name, bounds);
    if (doorKey) {
      islandBucket.set(rootId, doorKey);
      anyDoorTri = true;
    } else {
      islandBucket.set(rootId, 'BODY');
    }
  }

  if (!anyDoorTri) return null;

  const buckets: Record<BucketKey, number[]> = { BODY: [], FL: [], FR: [], RL: [], RR: [] };
  for (let t = 0; t < triCount; t++) {
    const bKey = islandBucket.get(find(t)) ?? 'BODY';
    buckets[bKey].push(t);
  }
  return buckets;
}

/**
 * Restores solid depth rendering on cabin interior materials (fixing PNG alpha ghosting),
 * clears dark scalar chips on caliper materials, clears dark charcoal albedo on Merino seat
 * leather while preserving its stitching normalMap, and enables DoubleSide on BodyPaint.
 * Clones any uncloned USDLoader material first so cached source assets are never mutated.
 */
function prepareM5ClonedMaterials(root: Object3D, createdMaterials: Material[]): void {
  const clonedByOriginal = new Map<Material, Material>();
  const touched = new Set<Material>();

  root.traverse((obj) => {
    if (!(obj instanceof Mesh)) return;
    const isCaliper = CALIPER_RE.test(obj.name);
    const isSeat = SEAT_LEATHER_RE.test(obj.name);
    const isInteriorA = INTERIOR_A_RE.test(obj.name);
    const isPaint = PAINT_RE.test(obj.name);
    const isColoured = COLOURED_RE.test(obj.name);
    const isBase = BASE_RE.test(obj.name);
    const isCarbon = CARBON1_RE.test(obj.name);
    const isGrille = GRILLE3_RE.test(obj.name);
    const isLight = LIGHT_RE.test(obj.name);
    const isWindow = WINDOW_RE.test(obj.name) || WINDOW_INSIDE_RE.test(obj.name);
    if (
      !isCaliper &&
      !isSeat &&
      !isInteriorA &&
      !isPaint &&
      !isColoured &&
      !isBase &&
      !isCarbon &&
      !isGrille &&
      !isLight &&
      !isWindow
    ) {
      return;
    }

    const fixOne = (mat: Material): Material => {
      if (!(mat instanceof MeshStandardMaterial || mat instanceof MeshPhysicalMaterial)) {
        return mat;
      }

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
        if (isInteriorA) {
          // InteriorA_Material1_baseColor.png carries non-opaque alpha in gloss channels (79.86% < 255),
          // which causes USDLoader to set transparent = true and alpha-sort the cabin dashboard/doors.
          targetMat.transparent = false;
          targetMat.depthWrite = true;
          targetMat.opacity = 1;
          targetMat.alphaTest = 0;
          targetMat.side = DoubleSide;
          targetMat.needsUpdate = true;
        } else if (isCaliper) {
          targetMat.map = null;
          targetMat.metalnessMap = null;
          targetMat.roughnessMap = null;
          targetMat.needsUpdate = true;
        } else if (isSeat) {
          // Keep leather & perforation normalMap while clearing dark charcoal albedo map.
          targetMat.map = null;
          targetMat.metalness = 0.05;
          targetMat.roughness = 0.62;
          targetMat.needsUpdate = true;
        } else if (isWindow) {
          targetMat.side = DoubleSide;
          if (targetMat.transparent) {
            targetMat.depthWrite = false;
          }
          targetMat.needsUpdate = true;
        } else if (isPaint || isColoured || isBase || isCarbon || isGrille || isLight) {
          targetMat.side = DoubleSide;
          targetMat.needsUpdate = true;
        }
      }
      return targetMat;
    };

    if (Array.isArray(obj.material)) {
      obj.material = obj.material.map(fixOne);
    } else if (obj.material) {
      obj.material = fixOne(obj.material);
    }
  });
}

export function isBmwM5G90Asset(assetPath: string): boolean {
  return BMW_M5_G90_ASSET.test(assetPath);
}

/**
 * Builds the BMW M5 G90 Sedan 4-door hinged rig on a cloned USDZ scene.
 * Separates all 4 sedan doors (FL/FR/RL/RR: painted skins, flush handles, M Carbon wing mirrors,
 * mirror turn signals, main & rear-quarter glass, Interaction Bar ambient lenses, gloss-black
 * frames & beltline trim, Bowers & Wilkins speaker grilles, and inner door cards) around their
 * front leading-edge hinges while keeping pillars, C-pillar M5 logo trim, roof rails, illuminated
 * sills, Merino seats, dashboard, and wheels stationary.
 */
export function createBmwM5G90DoorRig(
  root: Object3D,
  assetPath: string,
): VehicleDoorRig | null {
  if (!isBmwM5G90Asset(assetPath)) return null;

  const createdMaterials: Material[] = [];
  root.updateMatrixWorld(true);
  prepareM5ClonedMaterials(root, createdMaterials);

  const candidateMeshes: Mesh[] = [];
  root.traverse((obj) => {
    if (obj instanceof Mesh && isCandidateDoorMesh(obj.name)) {
      candidateMeshes.push(obj);
    }
  });
  if (candidateMeshes.length === 0) {
    for (const m of createdMaterials) m.dispose();
    return null;
  }

  const partitions: Array<{ mesh: Mesh; buckets: Record<BucketKey, number[]> }> = [];
  for (const mesh of candidateMeshes) {
    const buckets = partitionMeshByDoorIslands(mesh, shouldUseNormalAwareWeld(mesh.name));
    if (
      buckets &&
      (buckets.FL.length > 0 ||
        buckets.FR.length > 0 ||
        buckets.RL.length > 0 ||
        buckets.RR.length > 0)
    ) {
      partitions.push({ mesh, buckets });
    }
  }

  const allKeys: readonly BmwM5G90DoorKey[] = ['FL', 'FR', 'RL', 'RR'];
  const hasAllDoors =
    allKeys.every((key) => partitions.some((p) => p.buckets[key].length > 0));
  if (!hasAllDoors) {
    for (const m of createdMaterials) m.dispose();
    return null;
  }

  const pivots = {} as Record<BmwM5G90DoorKey, { pivot: Group; pose: (angle: number) => void }>;
  for (const key of allKeys) {
    const spec = HINGE_SPECS[key];
    const pivot = new Group();
    pivot.name = `BmwM5G90DoorPivot_${key}`;
    pivot.position.copy(root.worldToLocal(new Vector3(spec.x, 0, spec.z)));
    const axis = root.worldToLocal(new Vector3(spec.x, 1, spec.z)).sub(pivot.position).normalize();
    root.add(pivot);
    pivots[key] = {
      pivot,
      pose: (angle: number) => pivot.quaternion.setFromAxisAngle(axis, angle),
    };
  }
  root.updateMatrixWorld(true);

  const createdGeometries: BufferGeometry[] = [];
  const invPivotWorld: Record<BmwM5G90DoorKey, Matrix4> = {
    FL: new Matrix4().copy(pivots.FL.pivot.matrixWorld).invert(),
    FR: new Matrix4().copy(pivots.FR.pivot.matrixWorld).invert(),
    RL: new Matrix4().copy(pivots.RL.pivot.matrixWorld).invert(),
    RR: new Matrix4().copy(pivots.RR.pivot.matrixWorld).invert(),
  };

  for (const { mesh, buckets } of partitions) {
    const originalGeom = mesh.geometry;
    const meshWorld = mesh.matrixWorld.clone();

    if (buckets.BODY.length > 0) {
      const bodyGeom = buildSubGeometry(originalGeom, buckets.BODY);
      createdGeometries.push(bodyGeom);
      mesh.geometry = bodyGeom;
    } else {
      mesh.visible = false;
    }

    for (const key of allKeys) {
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

  // Seal the lower trailing hem-to-card gap on rear doors (RL/RR) where Paint (minZ ~ -10.5)
  // extends behind InteriorA (minZ ~ -9.9) over the rear wheel arch.
  const jambMat = new MeshStandardMaterial({
    color: 0x16181c,
    roughness: 0.72,
    metalness: 0.08,
    side: DoubleSide,
  });
  let createdJamb = false;
  for (const key of ['RL', 'RR'] as const) {
    let rearPaint: Mesh | null = null;
    let rearInt: Mesh | null = null;
    pivots[key].pivot.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      if (/Paint_Material1_0__Door_/i.test(o.name)) rearPaint = o;
      else if (/InteriorA_Material1_0__Door_/i.test(o.name)) rearInt = o;
    });
    if (!rearPaint || !rearInt) continue;

    pivots[key].pivot.updateMatrixWorld(true);
    const getTrailingBand = (m: Mesh) => {
      const posAttr = m.geometry.getAttribute('position');
      const v = new Vector3();
      const mat = m.matrixWorld;
      const bandCount = 14;
      const yMin = 0.0034;
      const yMax = 0.0112;
      const best: { pt: Vector3; z: number }[] = Array.from({ length: bandCount }, () => ({
        pt: new Vector3(),
        z: Infinity,
      }));
      for (let i = 0; i < posAttr.count; i++) {
        v.fromBufferAttribute(posAttr, i).applyMatrix4(mat);
        if (v.y < yMin || v.y >= yMax) continue;
        const bi = Math.min(bandCount - 1, Math.floor(((v.y - yMin) / (yMax - yMin)) * bandCount));
        if (v.z < best[bi].z) {
          best[bi].z = v.z;
          best[bi].pt.copy(v);
        }
      }
      return best;
    };

    const paintBand = getTrailingBand(rearPaint);
    const intBand = getTrailingBand(rearInt);
    const positions: number[] = [];
    const normals: number[] = [];
    const validPairs: { o: Vector3; i: Vector3 }[] = [];
    for (let bi = 0; bi < paintBand.length; bi++) {
      if (!Number.isFinite(paintBand[bi].z) || !Number.isFinite(intBand[bi].z)) continue;
      // Nudge slightly forward into the cavity so closed outer Paint hem is never occluded
      const oPt = paintBand[bi].pt.clone().add(new Vector3(0, 0, 0.00004));
      const iPt = intBand[bi].pt.clone();
      oPt.applyMatrix4(invPivotWorld[key]);
      iPt.applyMatrix4(invPivotWorld[key]);
      validPairs.push({ o: oPt, i: iPt });
    }
    if (validPairs.length >= 2) {
      for (let s = 0; s < validPairs.length - 1; s++) {
        const a0 = validPairs[s].o;
        const a1 = validPairs[s].i;
        const b0 = validPairs[s + 1].o;
        const b1 = validPairs[s + 1].i;
        positions.push(
          a0.x, a0.y, a0.z,
          a1.x, a1.y, a1.z,
          b0.x, b0.y, b0.z,
          a1.x, a1.y, a1.z,
          b1.x, b1.y, b1.z,
          b0.x, b0.y, b0.z,
        );
        for (let k = 0; k < 6; k++) normals.push(0, 0, -1);
      }
      const jambGeom = new BufferGeometry();
      jambGeom.setAttribute('position', new Float32BufferAttribute(positions, 3));
      jambGeom.setAttribute('normal', new Float32BufferAttribute(normals, 3));
      jambGeom.computeVertexNormals();
      createdGeometries.push(jambGeom);

      const jambMesh = new Mesh(jambGeom, jambMat);
      jambMesh.name = `bmw_m5_door_jamb_${key}`;
      pivots[key].pivot.add(jambMesh);
      createdJamb = true;
    }
  }
  // Seal the stationary BODY C-pillar / rear wheel-arch aperture cavity (between BODY Paint
  // outer fender lip and cabin InteriorA) so side views with RL/RR open show solid jamb.
  const bodyPaintMeshes: Mesh[] = [];
  const bodyIntMeshes: Mesh[] = [];
  root.traverse((o) => {
    if (!(o instanceof Mesh) || !o.visible || o.name.includes('__Door_') || o.name.includes('bmw_m5_')) {
      return;
    }
    if (/Paint_Material1_0$/i.test(o.name)) bodyPaintMeshes.push(o);
    else if (/InteriorA_Material1_0$/i.test(o.name)) bodyIntMeshes.push(o);
  });
  for (const [side, sgn] of [
    ['L', 1],
    ['R', -1],
  ] as const) {
    const bandCount = 16;
    const yMin = 0.0038;
    const yMax = 0.0124;
    const outerBand = Array.from({ length: bandCount }, () => ({ pt: new Vector3(), maxX: -Infinity }));
    const outerFrontBand = Array.from({ length: bandCount }, () => ({ pt: new Vector3(), maxZ: -Infinity }));
    const innerBand = Array.from({ length: bandCount }, () => ({ pt: new Vector3(), maxZ: -Infinity }));
    const tmpV = new Vector3();

    for (const pm of bodyPaintMeshes) {
      const posAttr = pm.geometry.getAttribute('position');
      if (!posAttr) continue;
      for (let i = 0; i < posAttr.count; i++) {
        tmpV.fromBufferAttribute(posAttr, i).applyMatrix4(pm.matrixWorld);
        const absX = sgn * tmpV.x;
        if (absX < 0.0064 || tmpV.y < yMin || tmpV.y >= yMax || tmpV.z < -0.0138 || tmpV.z > -0.0075) {
          continue;
        }
        const bi = Math.min(bandCount - 1, Math.floor(((tmpV.y - yMin) / (yMax - yMin)) * bandCount));
        if (absX > outerBand[bi].maxX) {
          outerBand[bi].maxX = absX;
          outerBand[bi].pt.copy(tmpV);
        }
        if (tmpV.z > innerBand[bi].maxZ) {
          innerBand[bi].maxZ = tmpV.z;
          innerBand[bi].pt.copy(tmpV);
        }
      }
    }
    // Second pass: pick the front-most point near the outer arch profile (within 0.8mm of maxX per Y band)
    for (const pm of bodyPaintMeshes) {
      const posAttr = pm.geometry.getAttribute('position');
      if (!posAttr) continue;
      for (let i = 0; i < posAttr.count; i++) {
        tmpV.fromBufferAttribute(posAttr, i).applyMatrix4(pm.matrixWorld);
        const absX = sgn * tmpV.x;
        if (absX < 0.0064 || tmpV.y < yMin || tmpV.y >= yMax || tmpV.z < -0.0138 || tmpV.z > -0.0075) {
          continue;
        }
        const bi = Math.min(bandCount - 1, Math.floor(((tmpV.y - yMin) / (yMax - yMin)) * bandCount));
        if (absX >= outerBand[bi].maxX - 0.0009 && tmpV.z > outerFrontBand[bi].maxZ) {
          outerFrontBand[bi].maxZ = tmpV.z;
          outerFrontBand[bi].pt.copy(tmpV);
        }
      }
    }
    for (const im of bodyIntMeshes) {
      const posAttr = im.geometry.getAttribute('position');
      if (!posAttr) continue;
      for (let i = 0; i < posAttr.count; i++) {
        tmpV.fromBufferAttribute(posAttr, i).applyMatrix4(im.matrixWorld);
        const absX = sgn * tmpV.x;
        if (absX < 0.0064 || absX > 0.0086 || tmpV.y < yMin || tmpV.y >= yMax || tmpV.z < -0.0138 || tmpV.z > -0.0075) {
          continue;
        }
        const bi = Math.min(bandCount - 1, Math.floor(((tmpV.y - yMin) / (yMax - yMin)) * bandCount));
        if (tmpV.z > innerBand[bi].maxZ) {
          innerBand[bi].maxZ = tmpV.z;
          innerBand[bi].pt.copy(tmpV);
        }
      }
    }

    const archPositions: number[] = [];
    const archPairs: Array<{ o: Vector3; i: Vector3 }> = [];
    for (let bi = 0; bi < bandCount; bi++) {
      if (!Number.isFinite(outerFrontBand[bi].maxZ)) continue;
      const oPtWorld = outerFrontBand[bi].pt.clone().add(new Vector3(-sgn * 0.00018, 0, 0.00005));
      const oAbsX = Math.abs(oPtWorld.x);
      const oPt = root.worldToLocal(oPtWorld);
      const baseInnerZ = Number.isFinite(innerBand[bi].maxZ)
        ? Math.max(innerBand[bi].maxZ, outerFrontBand[bi].pt.z + 0.0021)
        : outerFrontBand[bi].pt.z + 0.0021;
      const clampedInnerAbsX = Math.max(0.0062, Math.min(oAbsX - 0.0004, 0.0077));
      const iPtWorld = new Vector3(
        sgn * clampedInnerAbsX,
        Number.isFinite(innerBand[bi].maxZ) ? innerBand[bi].pt.y : outerFrontBand[bi].pt.y,
        baseInnerZ,
      );
      const iPt = root.worldToLocal(iPtWorld);
      archPairs.push({ o: oPt, i: iPt });
    }
    if (archPairs.length >= 2) {
      for (let s = 0; s < archPairs.length - 1; s++) {
        const a0 = archPairs[s].o;
        const a1 = archPairs[s].i;
        const b0 = archPairs[s + 1].o;
        const b1 = archPairs[s + 1].i;
        archPositions.push(a0.x, a0.y, a0.z, a1.x, a1.y, a1.z, b0.x, b0.y, b0.z);
        archPositions.push(a1.x, a1.y, a1.z, b1.x, b1.y, b1.z, b0.x, b0.y, b0.z);
      }
      const archGeom = new BufferGeometry();
      archGeom.setAttribute('position', new Float32BufferAttribute(archPositions, 3));
      archGeom.computeVertexNormals();
      archGeom.computeBoundingBox();
      archGeom.computeBoundingSphere();
      createdGeometries.push(archGeom);

      const archMesh = new Mesh(archGeom, jambMat);
      archMesh.name = `bmw_m5_arch_jamb_${side}`;
      root.add(archMesh);
      createdJamb = true;
    }
  }

  if (createdJamb) {
    createdMaterials.push(jambMat);
  } else {
    jambMat.dispose();
  }

  let progress = 0;
  const applyAngles = () => {
    for (const key of allKeys) {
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
