import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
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
import type { VehicleDoorRig } from '../bmw/bmwDoorRig';

const AUDI_RS7_ASSET = /(?:^|\/)audi-rs7\.usdz(?:[?#]|$)/i;
const OPEN_ANGLE = Math.PI / 4; // 45° outward swing for all 4 frameless Sportback doors
// RS 7 USDZ spans ~0.0501 world units (~1 unit = 100 m), so 500,000 quantizes to ~0.2 mm.
const POSITION_WELD_QUANT = 500000;
const NORMAL_WELD_QUANT = 100;
const WORLD_TO_MM_SCALE = 1000;

export type AudiRs7DoorKey = 'FL' | 'FR' | 'RL' | 'RR';
type BucketKey = AudiRs7DoorKey | 'BODY';

// Measured in USDLoader world space (+Z forward, +Y up, +X driver left, -X passenger right):
// All 4 frameless doors hinge cleanly at their outer leading seams without fender or B-pillar clipping.
const HINGE_SPECS: Record<AudiRs7DoorKey, { x: number; z: number; sign: 1 | -1 }> = {
  FL: { x: 0.00948, z: 0.00984, sign: -1 },
  FR: { x: -0.00948, z: 0.00984, sign: 1 },
  RL: { x: 0.00945, z: -0.0013, sign: -1 },
  RR: { x: -0.00945, z: -0.0013, sign: 1 },
};

const PAINT_RE = /Paint_Material1_0$/i;
const COLOURED_RE = /Coloured_Material1_0$/i;
const SEATBELT_RE = /SeatBelt_Geo/i;
const TEXTURED_RE = /TexturedB_Material1_0$/i;
const WINDOW_RE = /Window_Material1_0$/i;
const BASE_RE = /Base_Material1_0$/i;
const LIGHT_RE = /LightA_Material1_0$/i;
const INTERIOR_RE = /InteriorA_Material1_0$/i;
const CARBON_RE = /Carbon1M_Material1_0$/i;
const GRILLE5_RE = /Grille5A_Material1_0$/i;
const GRILLE9_RE = /Grille9A_Material1_0$/i;
const SEAT_LEATHER_RE = /InteriorTillingB_Material1_0$/i;

function isCandidateDoorMesh(name: string): boolean {
  if (SEATBELT_RE.test(name)) return false;
  return (
    PAINT_RE.test(name) ||
    COLOURED_RE.test(name) ||
    TEXTURED_RE.test(name) ||
    WINDOW_RE.test(name) ||
    BASE_RE.test(name) ||
    LIGHT_RE.test(name) ||
    INTERIOR_RE.test(name) ||
    CARBON_RE.test(name) ||
    GRILLE5_RE.test(name) ||
    GRILLE9_RE.test(name)
  );
}

/**
 * Paint, Coloured, Textured, and Interior share coincident seam vertices across the door
 * shutlines and window beltlines with sharp normal creases, so welding by (position, normal)
 * isolates every door panel, metallic beltline molding, and inner door card cleanly without
 * manual triangle slicing.
 */
function shouldUseNormalAwareWeld(meshName: string): boolean {
  return (
    PAINT_RE.test(meshName) ||
    COLOURED_RE.test(meshName) ||
    TEXTURED_RE.test(meshName) ||
    INTERIOR_RE.test(meshName)
  );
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

function classifyIsland(meshName: string, b: IslandBounds): AudiRs7DoorKey | null {
  const minX = b.minX * WORLD_TO_MM_SCALE;
  const maxX = b.maxX * WORLD_TO_MM_SCALE;
  const minY = b.minY * WORLD_TO_MM_SCALE;
  const maxY = b.maxY * WORLD_TO_MM_SCALE;
  const minZ = b.minZ * WORLD_TO_MM_SCALE;
  const maxZ = b.maxZ * WORLD_TO_MM_SCALE;

  const isLeft = minX >= 6.1;
  const isRight = maxX <= -6.1;
  if (!isLeft && !isRight) return null;

  const frontKey: AudiRs7DoorKey = isLeft ? 'FL' : 'FR';
  const rearKey: AudiRs7DoorKey = isLeft ? 'RL' : 'RR';
  const absXMin = isLeft ? minX : -maxX;
  const absXMax = isLeft ? maxX : -minX;

  if (PAINT_RE.test(meshName)) {
    // Front door: outer & inner painted skins, handle assembly, mirror door base & lower reinforcement
    const isFrontSkin =
      absXMin >= 7.4 &&
      absXMax <= 9.52 &&
      minY >= 2.45 &&
      maxY <= 9.95 &&
      minZ >= -2.1 &&
      minZ <= -1.0 &&
      maxZ >= 8.5 &&
      maxZ <= 9.92;
    const isFrontHandle =
      absXMin >= 8.95 && minY >= 7.95 && maxY <= 8.58 && minZ >= -1.25 && maxZ <= 1.4;
    const isMirrorBase =
      absXMin >= 8.1 && absXMax <= 8.65 && minY >= 8.85 && maxY <= 9.55 && minZ >= 5.95 && maxZ <= 7.25;
    const isFrontLowerTab =
      absXMin >= 8.85 && absXMax <= 9.3 && minY >= 3.45 && maxY <= 5.25 && minZ >= -1.15 && maxZ <= 0.2;
    if (isFrontSkin || isFrontHandle || isMirrorBase || isFrontLowerTab) return frontKey;

    // Rear door: outer & inner painted skins and rear door handle assembly
    const isRearSkin =
      absXMin >= 7.45 &&
      absXMax <= 9.7 &&
      minY >= 2.75 &&
      maxY <= 10.18 &&
      minZ >= -12.0 &&
      minZ <= -11.0 &&
      maxZ >= -2.0 &&
      maxZ <= -1.2;
    const isRearHandle =
      absXMin >= 8.9 && minY >= 8.15 && maxY <= 8.75 && minZ >= -10.8 && maxZ <= -8.1;
    if (isRearSkin || isRearHandle) return rearKey;
    return null;
  }

  if (TEXTURED_RE.test(meshName)) {
    // Wing mirror metallic cap & inner mirror bezel
    const isMirrorCap =
      absXMin >= 8.28 && minY >= 9.42 && maxY <= 11.0 && minZ >= 5.15 && maxZ <= 7.52;
    // Front door exterior metallic beltline strip (isolated from 537/311/292 upper roof surround)
    const isFrontBeltline =
      absXMin >= 7.8 && absXMax <= 8.25 && minY >= 9.3 && maxY <= 10.1 && minZ >= -2.15 && maxZ <= 9.25;
    if (isMirrorCap || isFrontBeltline) return frontKey;

    // Rear door exterior metallic beltline strip
    const isRearBeltline =
      absXMin >= 7.5 && absXMax <= 8.2 && minY >= 9.75 && maxY <= 10.3 && minZ >= -11.5 && maxZ <= -1.95;
    if (isRearBeltline) return rearKey;
    return null;
  }

  if (COLOURED_RE.test(meshName)) {
    // Front door: mirror black stem/housing/bezel/camera, inner belt seal, inner trim bar & speaker ring
    const isMirrorTrim =
      absXMin >= 8.1 && minY >= 8.92 && maxY <= 10.85 && minZ >= 5.32 && maxZ <= 7.45;
    const isFrontBeltSeal =
      absXMin >= 7.8 && absXMax <= 8.1 && minY >= 9.55 && maxY <= 10.08 && minZ >= -2.15 && maxZ <= 7.4;
    const isFrontInnerBar =
      absXMin >= 6.85 && absXMax <= 7.6 && minY >= 7.55 && maxY <= 8.85 && minZ >= -0.25 && maxZ <= 6.0;
    const isFrontSpeakerRing =
      absXMin >= 6.9 && absXMax <= 7.28 && minY >= 4.85 && maxY <= 6.3 && minZ >= 4.8 && maxZ <= 7.85;
    if (isMirrorTrim || isFrontBeltSeal || isFrontInnerBar || isFrontSpeakerRing) return frontKey;

    // Rear door: inner belt seal, inner trim bar & speaker ring
    const isRearBeltSeal =
      absXMin >= 7.5 && absXMax <= 8.05 && minY >= 9.92 && maxY <= 10.32 && minZ >= -11.4 && maxZ <= -2.0;
    const isRearInnerBar =
      absXMin >= 6.8 && absXMax <= 7.55 && minY >= 7.7 && maxY <= 8.88 && minZ >= -9.75 && maxZ <= -4.0;
    const isRearSpeakerRing =
      absXMin >= 6.85 && absXMax <= 7.4 && minY >= 4.8 && maxY <= 6.3 && minZ >= -5.45 && maxZ <= -2.8;
    if (isRearBeltSeal || isRearInnerBar || isRearSpeakerRing) return rearKey;
    return null;
  }

  if (WINDOW_RE.test(meshName)) {
    // Frameless front window glass (outer & inner) + mirror turn-signal clear lens
    const isFrontGlass =
      absXMin >= 6.15 && absXMax <= 8.05 && minY >= 9.55 && maxY <= 13.35 && minZ >= -2.5 && maxZ <= 7.4;
    const isMirrorLens =
      absXMin >= 8.95 && minY >= 9.65 && maxY <= 10.1 && minZ >= 5.35 && maxZ <= 7.25;
    if (isFrontGlass || isMirrorLens) return frontKey;

    // Frameless rear window glass (excludes fixed rear quarter glass minZ < -12.0)
    const isRearGlass =
      absXMin >= 6.15 && absXMax <= 8.0 && minY >= 9.92 && maxY <= 13.35 && minZ >= -11.0 && maxZ <= -2.75;
    if (isRearGlass) return rearKey;
    return null;
  }

  if (BASE_RE.test(meshName)) {
    const isFrontFrit =
      absXMin >= 7.4 && absXMax <= 8.05 && minY >= 9.5 && maxY <= 10.7 && minZ >= -1.35 && maxZ <= 7.45;
    if (isFrontFrit) return frontKey;
    const isRearFrit =
      absXMin >= 7.45 && absXMax <= 8.0 && minY >= 9.9 && maxY <= 10.3 && minZ >= -11.0 && maxZ <= -2.75;
    if (isRearFrit) return rearKey;
    return null;
  }

  if (LIGHT_RE.test(meshName)) {
    const isMirrorLed =
      absXMin >= 8.95 && minY >= 9.65 && maxY <= 10.1 && minZ >= 5.35 && maxZ <= 7.25;
    return isMirrorLed ? frontKey : null;
  }

  if (CARBON_RE.test(meshName)) {
    // Carbon door trim inlays (excludes dashboard end-cap absXMin < 6.5)
    const isFrontCarbon =
      absXMin >= 7.0 && minY >= 8.1 && maxY <= 9.7 && minZ >= 0.65 && maxZ <= 7.05;
    if (isFrontCarbon) return frontKey;
    const isRearCarbon =
      absXMin >= 7.0 && minY >= 8.1 && maxY <= 9.75 && minZ >= -9.0 && maxZ <= -2.9;
    if (isRearCarbon) return rearKey;
    return null;
  }

  if (GRILLE5_RE.test(meshName)) {
    const isFrontSpeaker =
      absXMin >= 6.9 && minY >= 4.95 && maxY <= 6.25 && minZ >= 5.0 && maxZ <= 7.75;
    if (isFrontSpeaker) return frontKey;
    const isRearSpeaker =
      absXMin >= 6.85 && minY >= 4.9 && maxY <= 6.25 && minZ >= -5.25 && maxZ <= -2.85;
    if (isRearSpeaker) return rearKey;
    return null;
  }

  if (GRILLE9_RE.test(meshName)) {
    const isRearTweeter =
      absXMin >= 7.0 && minY >= 8.95 && maxY <= 9.65 && minZ >= -5.0 && maxZ <= -3.4;
    return isRearTweeter ? rearKey : null;
  }

  if (INTERIOR_RE.test(meshName)) {
    // The lower front card reaches 6.798 in loader coordinates; the adjacent kick panel stays fixed.
    const isFrontCard =
      absXMin >= 6.79 &&
      minY >= 3.85 &&
      maxY <= 10.45 &&
      minZ >= -1.15 &&
      maxZ <= 8.2 &&
      !(absXMin >= 7.8 && minZ >= 6.8);
    if (isFrontCard) return frontKey;

    // Rear door inner cards, armrest & upper belt pad (excludes body aperture trim maxY > 10.3 & sill y < 3.85)
    const isRearCard =
      absXMin >= 6.7 &&
      minY >= 3.85 &&
      maxY <= 10.25 &&
      minZ >= -10.8 &&
      maxZ <= -2.25 &&
      !(absXMin >= 7.95 && minZ >= -3.65);
    if (isRearCard) return rearKey;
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
    let bucket = rootBucket.get(triRoots[t]) ?? 'BODY';
    const i0 = idx ? idx[t * 3] : t * 3;
    const i1 = idx ? idx[t * 3 + 1] : t * 3 + 1;
    const i2 = idx ? idx[t * 3 + 2] : t * 3 + 2;

    if (bucket === 'BODY' && (COLOURED_RE.test(mesh.name) || INTERIOR_RE.test(mesh.name))) {
      const x0 = worldPos[i0 * 3] * WORLD_TO_MM_SCALE;
      const x1 = worldPos[i1 * 3] * WORLD_TO_MM_SCALE;
      const x2 = worldPos[i2 * 3] * WORLD_TO_MM_SCALE;
      const cx = (x0 + x1 + x2) / 3;
      const cy =
        ((worldPos[i0 * 3 + 1] + worldPos[i1 * 3 + 1] + worldPos[i2 * 3 + 1]) / 3) * WORLD_TO_MM_SCALE;
      const cz =
        ((worldPos[i0 * 3 + 2] + worldPos[i1 * 3 + 2] + worldPos[i2 * 3 + 2]) / 3) * WORLD_TO_MM_SCALE;
      const triAbsMinX = Math.min(Math.abs(x0), Math.abs(x1), Math.abs(x2));
      const triAbsMaxX = Math.max(Math.abs(x0), Math.abs(x1), Math.abs(x2));

      if (
        COLOURED_RE.test(mesh.name) &&
        cz >= -1.25 &&
        cz <= 6.85 &&
        cy >= 9.45 &&
        cy <= 10.05 &&
        triAbsMinX >= 7.72 &&
        triAbsMaxX <= 8.12
      ) {
        bucket = cx >= 0 ? 'FL' : 'FR';
      } else if (
        INTERIOR_RE.test(mesh.name) &&
        cz >= -10.95 &&
        cz <= -2.65 &&
        cy >= 9.9 &&
        cy <= 10.25 &&
        triAbsMinX >= 7.45 &&
        triAbsMaxX <= 7.95
      ) {
        bucket = cx >= 0 ? 'RL' : 'RR';
      }
    }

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
 * Prepares RS 7 cloned materials safely without mutating raw cached USDLoader materials:
 * - Strips dark charcoal maps from mapped SEAT_LEATHER while keeping its 3D honeycomb normalMap.
 * - Enables DoubleSide across painted skins (preserving BODY_PAINT sync), sills/door cards
 *   (InteriorA, Coloured, Base, TexturedB), carbon inlays, grilles, lights, and glazing
 *   (with depthWrite = false when transparent) so all 4 frameless doors & sills stay solid.
 */
function prepareRs7ClonedMaterials(scene: Object3D, createdMaterials: Material[]): void {
  const clonedByOriginal = new Map<Material, Material>();
  const touched = new Set<Material>();

  scene.traverse((obj) => {
    if (!(obj instanceof Mesh) || !obj.material) return;
    const isSeat = SEAT_LEATHER_RE.test(obj.name);
    const isWindow = WINDOW_RE.test(obj.name) || /WindowInside_Material/i.test(obj.name);
    const isDoubleSideBodyOrDoor =
      PAINT_RE.test(obj.name) ||
      INTERIOR_RE.test(obj.name) ||
      COLOURED_RE.test(obj.name) ||
      BASE_RE.test(obj.name) ||
      TEXTURED_RE.test(obj.name) ||
      CARBON_RE.test(obj.name) ||
      GRILLE5_RE.test(obj.name) ||
      GRILLE9_RE.test(obj.name) ||
      LIGHT_RE.test(obj.name);

    if (!isSeat && !isWindow && !isDoubleSideBodyOrDoor) return;

    const fixOne = (mat: Material): Material => {
      let targetMat: Material = mat;
      if (!mat.userData?.__auto360Role) {
        const existing = clonedByOriginal.get(mat);
        if (existing) {
          targetMat = existing;
        } else {
          const cloned = mat.clone();
          clonedByOriginal.set(mat, cloned);
          createdMaterials.push(cloned);
          targetMat = cloned;
        }
      }

      if (touched.has(targetMat)) return targetMat;
      touched.add(targetMat);

      if (
        isSeat &&
        (targetMat instanceof MeshStandardMaterial || targetMat instanceof MeshPhysicalMaterial) &&
        targetMat.userData?.__auto360Role === 'SEAT_LEATHER'
      ) {
        targetMat.map = null;
        targetMat.roughnessMap = null;
        targetMat.metalnessMap = null;
        targetMat.needsUpdate = true;
      } else if (isWindow) {
        targetMat.side = DoubleSide;
        if (targetMat.transparent) {
          targetMat.depthWrite = false;
        }
        targetMat.needsUpdate = true;
      } else if (isDoubleSideBodyOrDoor) {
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
 * Dedicated 4-door conventional hinged rig for the Audi RS 7 Sportback C8 USDZ model.
 * Opens all 4 frameless doors (FL/FR/RL/RR) symmetrically outward to 45° with their painted
 * skins, handles, wing mirrors, frameless window glass + frit, metallic & rubber beltline
 * moldings, carbon door inlays, speaker grilles, and inner door cards, while keeping pillars,
 * roof rails, door jamb cavities, fixed rear quarter glass, seats, and wheels stationary.
 */
export function createAudiRs7DoorRig(
  scene: Object3D,
  modelUrl: string,
): VehicleDoorRig | null {
  if (!AUDI_RS7_ASSET.test(modelUrl)) return null;

  const createdMaterials: Material[] = [];
  prepareRs7ClonedMaterials(scene, createdMaterials);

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

  const pivots = {} as Record<AudiRs7DoorKey, { pivot: Group; pose: (angle: number) => void }>;
  for (const key of ['FL', 'FR', 'RL', 'RR'] as const) {
    const spec = HINGE_SPECS[key];
    const pivot = new Group();
    pivot.name = `audi_rs7_door_pivot_${key}`;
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
      doorMesh.name = `audi_rs7_door_${key}_${mesh.name}`;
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
