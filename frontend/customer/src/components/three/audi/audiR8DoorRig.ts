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
  MeshStandardMaterial,
  Vector3,
  type Material,
  type Object3D,
} from 'three';
import type { VehicleDoorRig } from '../bmw/bmwDoorRig';

const AUDI_R8_ASSET = /(?:^|\/)audi-r8\.usdz(?:[?#]|$)/i;
const OPEN_ANGLE = Math.PI / 4; // 45° outward swing for both frameless R8 Coupé doors
// R8 USDZ spans ~0.0450 world units (~1 unit = 100 m), so 500,000 quantizes to ~0.2 mm.
const POSITION_WELD_QUANT = 500000;
const NORMAL_WELD_QUANT = 100;
const WORLD_TO_MM_SCALE = 1000;

export type AudiR8DoorKey = 'L' | 'R';
type BucketKey = AudiR8DoorKey | 'BODY';

// Measured in USDLoader world space (+Z forward, +Y up, +X driver left, -X passenger right):
// Both coupe doors hinge cleanly inside their front leading seam without fender clipping.
const HINGE_SPECS: Record<AudiR8DoorKey, { x: number; z: number; sign: 1 | -1 }> = {
  L: { x: 0.00912, z: 0.00795, sign: -1 },
  R: { x: -0.00912, z: 0.00795, sign: 1 },
};

const PAINT_RE = /Paint_Material1_0$/i;
const COLOURED_RE = /Coloured_Material1_0$/i;
const SEATBELT_RE = /SeatBelt_Geo/i;
const CARBON_RE = /Carbon1_Material1_0$/i;
const WINDOW_RE = /Window_Material1_0$/i;
const WINDOW_INSIDE_RE = /WindowInside_Material/i;
const BASE_RE = /Base_Material1_0$/i;
const LIGHT_RE = /LightA_Material1_0$/i;
const INTERIOR_RE = /InteriorC_Material1_0$/i;
const INTERIOR_TILLING_RE = /InteriorTillingB_Material1_0$/i;
const GRILLE7_RE = /Grille7A_Material1_0$/i;

function isCandidateDoorMesh(name: string): boolean {
  if (SEATBELT_RE.test(name)) return false;
  return (
    PAINT_RE.test(name) ||
    COLOURED_RE.test(name) ||
    CARBON_RE.test(name) ||
    WINDOW_RE.test(name) ||
    WINDOW_INSIDE_RE.test(name) ||
    BASE_RE.test(name) ||
    LIGHT_RE.test(name) ||
    INTERIOR_RE.test(name) ||
    INTERIOR_TILLING_RE.test(name) ||
    GRILLE7_RE.test(name)
  );
}

/**
 * Normals separate adjoining exterior surfaces at shutlines. InteriorC uses
 * position alone so hard edges do not detach pieces of the fixed cabin trim.
 */
function shouldUseNormalAwareWeld(meshName: string): boolean {
  return (
    PAINT_RE.test(meshName) ||
    COLOURED_RE.test(meshName) ||
    CARBON_RE.test(meshName)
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

function classifyIsland(meshName: string, b: IslandBounds): AudiR8DoorKey | null {
  const minX = b.minX * WORLD_TO_MM_SCALE;
  const maxX = b.maxX * WORLD_TO_MM_SCALE;
  const minY = b.minY * WORLD_TO_MM_SCALE;
  const maxY = b.maxY * WORLD_TO_MM_SCALE;
  const minZ = b.minZ * WORLD_TO_MM_SCALE;
  const maxZ = b.maxZ * WORLD_TO_MM_SCALE;

  const isLeft = minX >= 5.8;
  const isRight = maxX <= -5.8;
  if (!isLeft && !isRight) return null;

  const key: AudiR8DoorKey = isLeft ? 'L' : 'R';
  const absXMin = isLeft ? minX : -maxX;
  const absXMax = isLeft ? maxX : -minX;
  const spanZ = maxZ - minZ;

  if (PAINT_RE.test(meshName)) {
    const isDoorSkin =
      absXMin >= 6.9 &&
      absXMax <= 9.45 &&
      minY >= 2.0 &&
      maxY <= 8.85 &&
      minZ >= -5.45 &&
      maxZ <= 8.25 &&
      spanZ >= 10.0;
    const isDoorHandle =
      absXMin >= 8.55 &&
      absXMax <= 9.15 &&
      minY >= 6.75 &&
      maxY <= 7.45 &&
      minZ >= -4.25 &&
      maxZ <= -1.75;
    const isDoorLeadingEdge =
      absXMin >= 7.35 &&
      absXMax <= 9.32 &&
      minY >= 2.0 &&
      maxY <= 8.42 &&
      minZ >= 7.7 &&
      maxZ <= 8.22;
    return isDoorSkin || isDoorHandle || isDoorLeadingEdge ? key : null;
  }

  if (COLOURED_RE.test(meshName)) {
    const isMirrorAssembly =
      absXMin >= 8.05 && minY >= 7.65 && maxY <= 9.6 && minZ >= 4.3 && maxZ <= 6.6;
    const isDoorBeltline =
      absXMin >= 7.1 &&
      absXMax <= 7.88 &&
      minY >= 8.28 &&
      maxY <= 8.9 &&
      minZ >= -5.4 &&
      maxZ <= 7.9 &&
      spanZ >= 10.0;
    const isDoorHandleTrim =
      absXMin >= 8.48 &&
      absXMax <= 9.02 &&
      minY >= 6.95 &&
      maxY <= 7.38 &&
      minZ >= -3.45 &&
      maxZ <= -2.15;
    return isMirrorAssembly || isDoorBeltline || isDoorHandleTrim ? key : null;
  }

  if (CARBON_RE.test(meshName)) {
    const isMirrorCap =
      absXMin >= 8.05 && minY >= 8.45 && maxY <= 9.6 && minZ >= 4.35 && maxZ <= 6.6;
    const isDoorCardCarbon =
      absXMin >= 5.82 &&
      absXMax <= 7.08 &&
      minY >= 6.52 &&
      maxY <= 8.22 &&
      minZ >= 4.62 &&
      maxZ <= 6.48;
    return isMirrorCap || isDoorCardCarbon ? key : null;
  }

  if (WINDOW_RE.test(meshName) || WINDOW_INSIDE_RE.test(meshName)) {
    const isDoorGlass =
      absXMin >= 5.8 &&
      absXMax <= 7.62 &&
      minY >= 8.32 &&
      maxY <= 11.48 &&
      minZ >= -4.22 &&
      maxZ <= 6.38 &&
      spanZ >= 7.0;
    const isMirrorSignalLens =
      absXMin >= 8.15 && minY >= 8.35 && maxY <= 8.72 && minZ >= 4.35 && maxZ <= 6.6;
    return isDoorGlass || isMirrorSignalLens ? key : null;
  }

  if (LIGHT_RE.test(meshName)) {
    return absXMin >= 8.15 && minY >= 8.35 && maxY <= 8.72 && minZ >= 4.35 && maxZ <= 6.6
      ? key
      : null;
  }

  if (BASE_RE.test(meshName)) {
    return absXMin >= 6.82 &&
      absXMax <= 7.62 &&
      minY >= 8.32 &&
      maxY <= 9.58 &&
      minZ >= -3.72 &&
      maxZ <= 6.38 &&
      spanZ >= 7.0
      ? key
      : null;
  }

  if (INTERIOR_TILLING_RE.test(meshName)) {
    // Left & right Alcantara door top bolsters; central dashboard spans [-6.64, +6.64] -> excluded above
    return absXMin >= 5.82 &&
      absXMax <= 7.6 &&
      minY >= 6.32 &&
      maxY <= 8.88 &&
      minZ >= -3.45 &&
      maxZ <= 6.72
      ? key
      : null;
  }

  if (GRILLE7_RE.test(meshName)) {
    return absXMin >= 6.2 &&
      absXMax <= 7.62 &&
      minY >= 3.92 &&
      maxY <= 7.15 &&
      minZ >= 0.5 &&
      maxZ <= 6.45
      ? key
      : null;
  }

  if (INTERIOR_RE.test(meshName)) {
    // Inner door cards, armrests, door handles & trim; excludes seats (|X|<5.84),
    // lower seat-side lever/track handle, passenger seatbelt buckle,
    // illuminated R8 GT sill scuff plates (Y<2.62), A-pillar/roof (Y>8.82) & B-pillar striker backing (Z<-3.35).
    const isSeatSideLever =
      absXMax <= 6.35 && maxY <= 4.0 && minZ >= 2.4 && maxZ <= 3.2;
    const isRearSeatbeltBuckle =
      absXMax <= 6.75 && minY >= 5.3 && maxY <= 6.1 && maxZ <= -2.8;
    return absXMin >= 5.84 &&
      absXMax <= 8.32 &&
      minY >= 2.62 &&
      maxY <= 8.82 &&
      minZ >= -3.35 &&
      maxZ <= 7.15 &&
      !isSeatSideLever &&
      !isRearSeatbeltBuckle
      ? key
      : null;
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

  const buckets: Record<BucketKey, number[]> = { BODY: [], L: [], R: [] };
  for (let t = 0; t < triCount; t++) {
    const bKey = islandBucket.get(find(t)) ?? 'BODY';
    buckets[bKey].push(t);
  }
  return buckets;
}

export function isAudiR8Asset(assetPath: string): boolean {
  return AUDI_R8_ASSET.test(assetPath);
}

/**
 * Enables DoubleSide on Paint_Material1_0 (mutating mapped BODY_PAINT in-place to preserve
 * synchronized paint swaps across body and open doors) and cloned door/cabin/sill trim materials
 * (Carbon1, Coloured, InteriorC, InteriorTillingB, Base, Grille7A, LightA, Window with
 * depthWrite = false when transparent) without mutating cached raw USDLoader source materials.
 */
function prepareR8ClonedMaterials(root: Object3D, createdMaterials: Material[]): void {
  const clonedByOriginal = new Map<Material, Material>();
  const touched = new Set<Material>();

  root.traverse((obj) => {
    if (!(obj instanceof Mesh) || !obj.material) return;
    const isWindow = WINDOW_RE.test(obj.name) || WINDOW_INSIDE_RE.test(obj.name);
    const isOpaqueDoubleSide =
      PAINT_RE.test(obj.name) ||
      CARBON_RE.test(obj.name) ||
      COLOURED_RE.test(obj.name) ||
      INTERIOR_RE.test(obj.name) ||
      INTERIOR_TILLING_RE.test(obj.name) ||
      BASE_RE.test(obj.name) ||
      GRILLE7_RE.test(obj.name) ||
      LIGHT_RE.test(obj.name);
    if (!isOpaqueDoubleSide && !isWindow) return;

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
      if (!touched.has(targetMat)) {
        touched.add(targetMat);
        targetMat.side = DoubleSide;
        if (isWindow && targetMat.transparent) {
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
 * Builds the Audi R8 Coupé V10 GT RWD 2-door hinged rig on a cloned USDZ scene.
 * Separates both frameless coupe doors (painted skins, door handles, carbon wing mirrors,
 * frameless glass, beltline moldings, Alcantara door tops, B&O speaker grilles & inner door cards)
 * around their front leading-edge hinges while keeping A-pillars, carbon sideblades, quarter glass,
 * illuminated sills, dashboard, and seats stationary.
 */
export function createAudiR8DoorRig(
  root: Object3D,
  assetPath: string,
): VehicleDoorRig | null {
  if (!isAudiR8Asset(assetPath)) return null;

  const createdMaterials: Material[] = [];
  root.updateMatrixWorld(true);
  prepareR8ClonedMaterials(root, createdMaterials);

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
    if (buckets && (buckets.L.length > 0 || buckets.R.length > 0)) {
      partitions.push({ mesh, buckets });
    }
  }

  const hasLeft = partitions.some((p) => p.buckets.L.length > 0);
  const hasRight = partitions.some((p) => p.buckets.R.length > 0);
  if (!hasLeft || !hasRight) {
    for (const m of createdMaterials) m.dispose();
    return null;
  }

  const pivots = {} as Record<AudiR8DoorKey, { pivot: Group; pose: (angle: number) => void }>;
  for (const key of ['L', 'R'] as const) {
    const spec = HINGE_SPECS[key];
    const pivot = new Group();
    pivot.name = `AudiR8DoorPivot_${key}`;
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
  const invPivotWorld: Record<AudiR8DoorKey, Matrix4> = {
    L: new Matrix4().copy(pivots.L.pivot.matrixWorld).invert(),
    R: new Matrix4().copy(pivots.R.pivot.matrixWorld).invert(),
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

    for (const key of ['L', 'R'] as const) {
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

  // Bridge the open 7.72..8.24mm sill trench between InteriorC (Y~3.36) and outer Paint skirt (Y~2.90)
  // completely inside the closed door envelope so top-down open-door views show a solid sill step.
  const sillBridgeMat = new MeshStandardMaterial({
    color: 0x16181c,
    roughness: 0.72,
    metalness: 0.1,
    side: DoubleSide,
  });
  createdMaterials.push(sillBridgeMat);
  const invRootWorld = new Matrix4().copy(root.matrixWorld).invert();
  for (const key of ['L', 'R'] as const) {
    const sgn = key === 'L' ? 1 : -1;
    const xInner = sgn * 0.00772;
    const xOuter = sgn * 0.00824;
    const yInner = 0.00332;
    const yOuter = 0.00288;
    const zBack = -0.0024;
    const zFront = 0.0065;
    const p00 = new Vector3(xInner, yInner, zBack).applyMatrix4(invRootWorld);
    const p10 = new Vector3(xOuter, yOuter, zBack).applyMatrix4(invRootWorld);
    const p01 = new Vector3(xInner, yInner, zFront).applyMatrix4(invRootWorld);
    const p11 = new Vector3(xOuter, yOuter, zFront).applyMatrix4(invRootWorld);
    const sillGeom = new BufferGeometry();
    sillGeom.setAttribute(
      'position',
      new Float32BufferAttribute(
        [
          p00.x, p00.y, p00.z,
          p10.x, p10.y, p10.z,
          p01.x, p01.y, p01.z,
          p10.x, p10.y, p10.z,
          p11.x, p11.y, p11.z,
          p01.x, p01.y, p01.z,
        ],
        3,
      ),
    );
    sillGeom.computeVertexNormals();
    createdGeometries.push(sillGeom);
    const sillMesh = new Mesh(sillGeom, sillBridgeMat);
    sillMesh.name = `audi_r8_sill_bridge_${key}`;
    root.add(sillMesh);
  }

  let progress = 0;
  const applyAngles = () => {
    for (const key of ['L', 'R'] as const) {
      pivots[key].pose(HINGE_SPECS[key].sign * OPEN_ANGLE * progress);
    }
  };
  applyAngles();

  return {
    step(open: boolean, delta: number, reducedMotion: boolean) {
      const target = open ? 1 : 0;
      if (progress === target) return;

      progress = MathUtils.damp(progress, target, 9, Math.min(Math.max(delta, 0), 0.1));
      if (reducedMotion || Math.abs(target - progress) < 0.001) {
        progress = target;
      }
      applyAngles();
    },
    dispose() {
      for (const m of createdMaterials) {
        m.dispose();
      }
      createdMaterials.length = 0;
      for (const geom of createdGeometries) {
        geom.dispose();
      }
      createdGeometries.length = 0;
    },
  };
}
