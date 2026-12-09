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

const LAMBORGHINI_URUS_SE_ASSET = /(?:^|\/)lamborghini-urus-se\.usdz(?:[?#]|$)/i;
const OPEN_ANGLE = Math.PI / 4; // 45° outward swing for all 4 SUV doors
// Urus SE USDZ spans ~0.0512 world units (~1 unit = 100 m), so 500,000 quantizes to ~0.2 mm.
const POSITION_WELD_QUANT = 500000;
const WORLD_TO_MM_SCALE = 1000;

export type LamborghiniUrusSeDoorKey = 'FL' | 'FR' | 'RL' | 'RR';
type BucketKey = LamborghiniUrusSeDoorKey | 'BODY';

// Measured in USDLoader world space (+Z forward, +Y up, +X driver left, -X passenger right):
// All 4 doors hinge conventionally at their leading seams without fender or B-pillar clipping.
const HINGE_SPECS: Record<LamborghiniUrusSeDoorKey, { x: number; z: number; sign: 1 | -1 }> = {
  FL: { x: 0.00965, z: 0.00945, sign: -1 },
  FR: { x: -0.00965, z: 0.00945, sign: 1 },
  RL: { x: 0.00975, z: -0.00165, sign: -1 },
  RR: { x: -0.00975, z: -0.00165, sign: 1 },
};

const PAINT_RE = /Paint_Material1_0$/i;
const COLOURED_RE = /Coloured_Material1_0$/i;
const SEATBELT_RE = /SeatBelt_Geo/i;
const WINDOW_RE = /Window_Material1_0$/i;
const BASE_RE = /Base_Material1_0$/i;
const LIGHT_RE = /LightA_Material1_0$/i;
const INTERIOR_RE = /InteriorB_Material1_0$/i;
const GRILLE_DOOR_RE = /GrilleNoAlpha[78]A_Material1_0$/i;
const BADGE_RE = /BadgeB_Material1_0$/i;
const CALIPER_BODY_RE = /CallipersCallip_0fc65a1_0$/i;

function isCandidateDoorMesh(name: string): boolean {
  if (SEATBELT_RE.test(name)) return false;
  return (
    PAINT_RE.test(name) ||
    COLOURED_RE.test(name) ||
    WINDOW_RE.test(name) ||
    BASE_RE.test(name) ||
    LIGHT_RE.test(name) ||
    INTERIOR_RE.test(name) ||
    GRILLE_DOOR_RE.test(name) ||
    BADGE_RE.test(name)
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

function classifyIsland(
  meshName: string,
  b: IslandBounds,
): LamborghiniUrusSeDoorKey | 'SLICE_SURROUND' | 'SLICE_INTERIOR' | null {
  const minX = b.minX * WORLD_TO_MM_SCALE;
  const maxX = b.maxX * WORLD_TO_MM_SCALE;
  const minY = b.minY * WORLD_TO_MM_SCALE;
  const maxY = b.maxY * WORLD_TO_MM_SCALE;
  const minZ = b.minZ * WORLD_TO_MM_SCALE;
  const maxZ = b.maxZ * WORLD_TO_MM_SCALE;

  // Main welded interior tub spans both sides (-9.85..+9.85): slice door cards per-triangle.
  if (INTERIOR_RE.test(meshName) && minX < -5.0 && maxX > 5.0 && b.triCount > 5000) {
    return 'SLICE_INTERIOR';
  }

  const isLeft = minX >= 5.5;
  const isRight = maxX <= -5.5;
  if (!isLeft && !isRight) return null;

  const frontKey: LamborghiniUrusSeDoorKey = isLeft ? 'FL' : 'FR';
  const rearKey: LamborghiniUrusSeDoorKey = isLeft ? 'RL' : 'RR';
  const absXMin = isLeft ? minX : -maxX;
  const absXMax = isLeft ? maxX : -minX;

  if (PAINT_RE.test(meshName)) {
    // Front door: outer skin, inner frame, painted mirror cap, exterior handle, lower mounting clips
    const isFrontSkin = absXMin >= 8.0 && minZ >= -2.5 && maxZ <= 9.7 && maxY <= 12.0;
    const isFrontInner =
      absXMin >= 7.7 && absXMax <= 9.1 && minZ >= -1.7 && maxZ <= 8.6 && maxY <= 11.0;
    const isMirrorCap =
      absXMin >= 8.3 && minY >= 11.8 && maxY <= 13.3 && minZ >= 5.0 && maxZ <= 7.7;
    const isFrontHandle =
      absXMin >= 9.4 && minY >= 9.0 && maxY <= 9.8 && minZ >= -1.6 && maxZ <= 1.3;
    const isFrontLowerTab =
      absXMin >= 8.2 && maxY <= 4.9 && minZ >= -1.1 && maxZ <= 8.8;
    if (isFrontSkin || isFrontInner || isMirrorCap || isFrontHandle || isFrontLowerTab) {
      return frontKey;
    }

    // Rear door: outer skin, lower/inner surround, inner structure, handle, C-seam edge, lower clips
    const isRearSkin = absXMin >= 7.6 && minZ >= -13.6 && maxZ <= -1.3 && maxY <= 12.6;
    const isRearLower = absXMin >= 8.0 && minZ >= -13.3 && maxZ <= -1.4 && maxY <= 12.1;
    const isRearInner = absXMin >= 7.7 && minZ >= -12.3 && maxZ <= -2.1 && maxY <= 11.7;
    const isRearHandle =
      absXMin >= 9.2 && minY >= 9.8 && maxY <= 10.6 && minZ >= -12.8 && maxZ <= -9.9;
    const isRearEdge =
      absXMin >= 8.7 && minY >= 6.2 && maxY <= 10.1 && minZ >= -12.7 && maxZ <= -10.0;
    const isRearLowerTab =
      absXMin >= 8.2 && maxY <= 5.5 && minZ >= -9.8 && maxZ <= -2.2;
    if (
      isRearSkin ||
      isRearLower ||
      isRearInner ||
      isRearHandle ||
      isRearEdge ||
      isRearLowerTab
    ) {
      return rearKey;
    }
    return null;
  }

  if (COLOURED_RE.test(meshName)) {
    // 807-tri window surround combines A-pillar, roof rail, quarter surround & front door beltline.
    if (
      absXMin >= 6.2 &&
      minY >= 11.0 &&
      maxY >= 15.0 &&
      minZ <= -14.0 &&
      maxZ >= 8.5 &&
      b.triCount >= 400
    ) {
      return 'SLICE_SURROUND';
    }

    // Front door mirror housing, stem triangle, camera tip, lower cladding & inner trim bar
    const isMirrorTrim =
      absXMin >= 8.1 && minY >= 11.3 && maxY <= 13.3 && minZ >= 5.0 && maxZ <= 7.9;
    const isFrontCladding =
      absXMin >= 8.8 && minY >= 2.1 && maxY <= 4.6 && minZ >= -2.1 && maxZ <= 9.6;
    const isFrontInnerBar =
      absXMin >= 7.4 && minY >= 10.2 && maxY <= 11.2 && minZ >= 1.7 && maxZ <= 6.9;
    if (isMirrorTrim || isFrontCladding || isFrontInnerBar) return frontKey;

    // Rear door lower cladding + B-seam seal, exterior beltline molding & inner trim bar
    const isRearCladding =
      absXMin >= 8.2 && minY >= 2.3 && maxY <= 11.9 && minZ >= -13.1 && maxZ <= -1.3;
    const isRearBeltline =
      absXMin >= 7.6 && minY >= 11.5 && maxY <= 12.6 && minZ >= -12.4 && maxZ <= -2.2;
    const isRearInnerBar =
      absXMin >= 7.0 && minY >= 10.6 && maxY <= 11.7 && minZ >= -8.9 && maxZ <= -3.6;
    if (isRearCladding || isRearBeltline || isRearInnerBar) return rearKey;

    return null;
  }

  if (WINDOW_RE.test(meshName)) {
    // Front door glass (outer & inner) + mirror turn-signal clear lens
    const isFrontGlass =
      absXMin >= 6.4 && minY >= 11.3 && maxY <= 15.3 && minZ >= -2.7 && maxZ <= 6.6;
    const isMirrorLens =
      absXMin >= 10.5 && minY >= 12.0 && maxY <= 12.4 && minZ >= 5.1 && maxZ <= 6.6;
    if (isFrontGlass || isMirrorLens) return frontKey;

    // Rear door glass (excludes fixed rear quarter glass minZ < -12.0)
    const isRearGlass =
      absXMin >= 6.4 && minY >= 11.7 && maxY <= 15.3 && minZ >= -11.7 && maxZ <= -2.9;
    if (isRearGlass) return rearKey;
    return null;
  }

  if (BASE_RE.test(meshName)) {
    const isFrontFrit =
      absXMin >= 7.4 && minY >= 11.3 && maxY <= 13.4 && minZ >= -1.7 && maxZ <= 6.6;
    if (isFrontFrit) return frontKey;
    const isRearFrit =
      absXMin >= 7.6 && minY >= 11.7 && maxY <= 12.6 && minZ >= -11.7 && maxZ <= -2.9;
    if (isRearFrit) return rearKey;
    return null;
  }

  if (LIGHT_RE.test(meshName)) {
    const isMirrorLed =
      absXMin >= 10.5 && minY >= 12.0 && maxY <= 12.4 && minZ >= 5.1 && maxZ <= 6.6;
    return isMirrorLed ? frontKey : null;
  }

  if (GRILLE_DOOR_RE.test(meshName)) {
    const isFrontSpeaker =
      absXMin >= 7.0 && minY >= 4.8 && maxY <= 7.8 && minZ >= 4.3 && maxZ <= 7.5;
    if (isFrontSpeaker) return frontKey;
    const isRearSpeaker =
      absXMin >= 7.0 && minY >= 4.8 && maxY <= 7.6 && minZ >= -6.4 && maxZ <= -3.2;
    const isRearTweeter =
      absXMin >= 7.0 && minY >= 9.8 && maxY <= 10.8 && minZ >= -3.5 && maxZ <= -2.6;
    if (isRearSpeaker || isRearTweeter) return rearKey;
    return null;
  }

  if (BADGE_RE.test(meshName)) {
    // Rear door lower cladding Lamborghini badge only (keep stationary sill scuff plates on BODY).
    const isRearDoorBadge =
      absXMin >= 9.5 && minY >= 3.5 && maxY <= 4.2 && minZ >= -9.8 && maxZ <= -7.4;
    return isRearDoorBadge ? rearKey : null;
  }

  if (INTERIOR_RE.test(meshName)) {
    // Separate door card sub-components (armrest handles, speaker bezels, door latch trims).
    const isFrontMain =
      absXMin >= 7.05 && minY >= 4.35 && maxY <= 11.9 && minZ >= -1.5 && maxZ <= 8.35;
    const isFrontArmrestGrip =
      absXMin >= 6.85 && minY >= 8.0 && maxY <= 9.7 && minZ >= 0.0 && maxZ <= 5.5;
    if (isFrontMain || isFrontArmrestGrip) {
      return frontKey;
    }
    const isRearMain =
      absXMin >= 7.0 && minY >= 4.38 && maxY <= 12.2 && minZ >= -11.9 && maxZ <= -2.45;
    const isRearArmrestGrip =
      absXMin >= 6.72 && minY >= 8.0 && maxY <= 9.8 && minZ >= -10.0 && maxZ <= -4.4;
    if (isRearMain || isRearArmrestGrip) {
      return rearKey;
    }
    return null;
  }

  return null;
}

function classifySlicedSurroundTriangle(
  cxMm: number,
  cyMm: number,
  czMm: number,
): BucketKey {
  const absX = Math.abs(cxMm);
  const frontKey: LamborghiniUrusSeDoorKey = cxMm >= 0 ? 'FL' : 'FR';
  // Extract ONLY the horizontal front door beltline strip while preserving A-pillar, roof rail & C-pillar on BODY.
  const isMainFrontBelt = czMm >= -2.65 && czMm <= 6.45 && cyMm <= 11.95 && absX >= 8.15;
  const isFrontCornerBelt = czMm > 6.45 && czMm <= 9.15 && cyMm <= 11.58 && absX >= 8.2;
  return isMainFrontBelt || isFrontCornerBelt ? frontKey : 'BODY';
}

function classifySlicedInteriorTriangle(
  cxMm: number,
  cyMm: number,
  czMm: number,
  triMinYMm: number,
  triMinZMm: number,
  triMaxZMm: number,
  triMinAbsXMm: number,
  ny: number,
): BucketKey {
  const absX = Math.abs(cxMm);
  // Keep stationary door sill deck (Y <= 4.43 and upward-facing sill step) strictly on BODY.
  if (cyMm < 4.43 || triMinYMm < 4.35 || cyMm > 12.2) return 'BODY';
  if (cyMm < 4.65 && ny > 0.45) return 'BODY';

  const isLeft = cxMm >= 0;
  // Front door card + inward-bulging front armrest (stops strictly before dash endcap & A-pillar).
  const isFrontCard =
    absX >= 7.1 &&
    cyMm <= 11.9 &&
    czMm >= -1.5 &&
    czMm <= 8.35 &&
    triMinZMm >= -1.85 &&
    triMaxZMm <= 8.35 &&
    (czMm <= 5.5 || triMinAbsXMm >= 7.0);
  const isFrontArmrest =
    absX >= 6.86 &&
    cyMm >= 7.8 &&
    cyMm <= 9.65 &&
    czMm >= 0.1 &&
    czMm <= 5.5 &&
    triMinZMm >= -1.85;
  if (isFrontCard || isFrontArmrest) {
    return isLeft ? 'FL' : 'FR';
  }

  // Rear door card + inward-bulging rear armrest (stops strictly before rear seat bolster at Z < -10.0).
  const isRearCard =
    absX >= 7.04 && czMm >= -11.9 && czMm <= -2.45 && triMaxZMm <= -2.2;
  const isRearArmrest =
    absX >= 6.72 &&
    cyMm >= 7.8 &&
    cyMm <= 9.7 &&
    czMm >= -10.0 &&
    czMm <= -4.5 &&
    triMaxZMm <= -2.2;
  if (isRearCard || isRearArmrest) {
    return isLeft ? 'RL' : 'RR';
  }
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

  const rootAction = new Map<
    number,
    LamborghiniUrusSeDoorKey | 'SLICE_SURROUND' | 'SLICE_INTERIOR' | 'BODY'
  >();
  let hasAnyDoorAction = false;
  for (const [root, bounds] of islands) {
    const action = classifyIsland(mesh.name, bounds);
    if (action) hasAnyDoorAction = true;
    rootAction.set(root, action ?? 'BODY');
  }
  if (!hasAnyDoorAction) return null;

  const buckets: Record<BucketKey, number[]> = {
    FL: [],
    FR: [],
    RL: [],
    RR: [],
    BODY: [],
  };

  for (let t = 0; t < triCount; t++) {
    const action = rootAction.get(triRoots[t]) ?? 'BODY';
    const i0 = idx ? idx[t * 3] : t * 3;
    const i1 = idx ? idx[t * 3 + 1] : t * 3 + 1;
    const i2 = idx ? idx[t * 3 + 2] : t * 3 + 2;

    if (action === 'SLICE_SURROUND' || action === 'SLICE_INTERIOR') {
      const x0 = worldPos[i0 * 3];
      const y0 = worldPos[i0 * 3 + 1];
      const z0 = worldPos[i0 * 3 + 2];
      const x1 = worldPos[i1 * 3];
      const y1 = worldPos[i1 * 3 + 1];
      const z1 = worldPos[i1 * 3 + 2];
      const x2 = worldPos[i2 * 3];
      const y2 = worldPos[i2 * 3 + 1];
      const z2 = worldPos[i2 * 3 + 2];
      const cxMm = ((x0 + x1 + x2) / 3) * WORLD_TO_MM_SCALE;
      const cyMm = ((y0 + y1 + y2) / 3) * WORLD_TO_MM_SCALE;
      const czMm = ((z0 + z1 + z2) / 3) * WORLD_TO_MM_SCALE;
      let targetBucket: BucketKey;
      if (action === 'SLICE_SURROUND') {
        targetBucket = classifySlicedSurroundTriangle(cxMm, cyMm, czMm);
      } else {
        const e1x = x1 - x0;
        const e1y = y1 - y0;
        const e1z = z1 - z0;
        const e2x = x2 - x0;
        const e2y = y2 - y0;
        const e2z = z2 - z0;
        const nx = e1y * e2z - e1z * e2y;
        const nyRaw = e1z * e2x - e1x * e2z;
        const nz = e1x * e2y - e1y * e2x;
        const nLen = Math.hypot(nx, nyRaw, nz);
        const ny = nLen > 1e-12 ? nyRaw / nLen : 0;
        targetBucket = classifySlicedInteriorTriangle(
          cxMm,
          cyMm,
          czMm,
          Math.min(y0, y1, y2) * WORLD_TO_MM_SCALE,
          Math.min(z0, z1, z2) * WORLD_TO_MM_SCALE,
          Math.max(z0, z1, z2) * WORLD_TO_MM_SCALE,
          Math.min(Math.abs(x0), Math.abs(x1), Math.abs(x2)) * WORLD_TO_MM_SCALE,
          ny,
        );
      }
      buckets[targetBucket].push(i0, i1, i2);
    } else {
      buckets[action].push(i0, i1, i2);
    }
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
 * Prepares cloned Urus SE materials without mutating cached USDLoader source assets:
 * - Strips the dark charcoal 32x32 baked baseColor texture from brake caliper bodies
 *   (`CallipersCallip_0fc65a1_0`) on cloned materials so PCCB recolors stay vivid while preserving
 *   separate Lamborghini lettering decals (`CallipersCallip_a4c3078_0`).
 * - Enables DoubleSide on shared Paint_Material1_0 (BODY_PAINT), cloned Base_Material1_0,
 *   InteriorB_Material1_0, Coloured_Material1_0 (including BODY C-pillar/quarter surround),
 *   door grilles/badges/lights, and Window_Material1_0 (with depthWrite = false when transparent)
 *   so rear/oblique open-door views never show single-sided culling holes or z-occlusion.
 */
function prepareUrusClonedMaterials(scene: Object3D, createdMaterials: Material[]): void {
  const clonedByOriginal = new Map<Material, Material>();
  const touched = new Set<Material>();

  scene.traverse((obj) => {
    if (!(obj instanceof Mesh) || !obj.material) return;
    const isCaliper = CALIPER_BODY_RE.test(obj.name);
    const isPaint = PAINT_RE.test(obj.name);
    const isBase = BASE_RE.test(obj.name);
    const isInteriorB = INTERIOR_RE.test(obj.name);
    const isColoured = COLOURED_RE.test(obj.name);
    const isDoorTrim = GRILLE_DOOR_RE.test(obj.name) || BADGE_RE.test(obj.name) || LIGHT_RE.test(obj.name);
    const isWindow = WINDOW_RE.test(obj.name) || /WindowInside_Material/i.test(obj.name);
    if (!isCaliper && !isPaint && !isBase && !isInteriorB && !isColoured && !isDoorTrim && !isWindow) {
      return;
    }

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
          (targetMat instanceof MeshStandardMaterial || targetMat instanceof MeshPhysicalMaterial) &&
          targetMat.userData?.__auto360Role === 'BRAKE_CALIPER' &&
          targetMat.map
        ) {
          targetMat.map = null;
          targetMat.needsUpdate = true;
        }
      } else if (isWindow) {
        targetMat.side = DoubleSide;
        if (targetMat.transparent) {
          targetMat.depthWrite = false;
        }
        targetMat.needsUpdate = true;
      } else if (isPaint || isBase || isInteriorB || isColoured || isDoorTrim) {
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
 * Dedicated 4-door conventional hinged rig for the 2025 Lamborghini Urus SE PHEV USDZ model.
 * Opens all 4 SUV doors (FL/FR/RL/RR) symmetrically outward to 45° with their painted skins,
 * glass, wing mirrors, beltline moldings, lower cladding, speaker grilles, and inner door cards,
 * while keeping the A/B/C pillars, roof rails, sills, quarter glass, seats, and wheels fixed.
 */
export function createLamborghiniUrusSeDoorRig(
  scene: Object3D,
  modelUrl: string,
): VehicleDoorRig | null {
  if (!LAMBORGHINI_URUS_SE_ASSET.test(modelUrl)) return null;

  const createdMaterials: Material[] = [];
  prepareUrusClonedMaterials(scene, createdMaterials);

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
    LamborghiniUrusSeDoorKey,
    { pivot: Group; pose: (angle: number) => void }
  >;
  for (const key of ['FL', 'FR', 'RL', 'RR'] as const) {
    const spec = HINGE_SPECS[key];
    const pivot = new Group();
    pivot.name = `lambo_urus_se_door_pivot_${key}`;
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
  const doorDoubleSideByOriginal = new Map<Material, Material>();
  const cloneDoorDoubleSide = (mat: Material): Material => {
    const existing = doorDoubleSideByOriginal.get(mat);
    if (existing) return existing;
    const cloned = mat.clone();
    cloned.side = DoubleSide;
    cloned.needsUpdate = true;
    doorDoubleSideByOriginal.set(mat, cloned);
    createdMaterials.push(cloned);
    return cloned;
  };
  const resolveDoorMaterial = (sourceMesh: Mesh): Material | Material[] => {
    if (!(INTERIOR_RE.test(sourceMesh.name) || COLOURED_RE.test(sourceMesh.name))) {
      return sourceMesh.material;
    }
    return Array.isArray(sourceMesh.material)
      ? sourceMesh.material.map(cloneDoorDoubleSide)
      : cloneDoorDoubleSide(sourceMesh.material);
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
      mesh.visible = false;
    }

    const doorMaterial = resolveDoorMaterial(mesh);
    for (const key of ['FL', 'FR', 'RL', 'RR'] as const) {
      const subGeom = parts[key];
      if (!subGeom) continue;
      createdGeometries.push(subGeom);

      const doorMesh = new Mesh(subGeom, doorMaterial);
      doorMesh.name = `lambo_urus_se_door_${key}_${mesh.name}`;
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
