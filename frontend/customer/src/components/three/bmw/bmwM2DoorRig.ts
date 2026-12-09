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
import type { VehicleDoorRig } from './bmwDoorRig';

const BMW_M2_ASSET = /(?:^|\/)bmw-m2\.usdz(?:[?#]|$)/i;
const OPEN_ANGLE = Math.PI / 4; // 45° outward swing for both frameless G87 M2 Coupé doors
// BMW M2 USDZ spans ~0.0458 world units (~1 unit = 100 m), so 500,000 quantizes to ~0.2 mm.
const POSITION_WELD_QUANT = 500000;
const NORMAL_WELD_QUANT = 100;
const WORLD_TO_MM_SCALE = 1000;

// Paint_Material1_baseColor.jpg packs the solid body-paint patch in the top-right corner
// (u >= 0.845, GL v >= 0.812) and M Performance lettering + black accent graphics elsewhere.
const PAINT_SOLID_PATCH_U_MIN = 0.845;
const PAINT_SOLID_PATCH_V_MIN = 0.812;

export type BmwM2DoorKey = 'L' | 'R';
type BucketKey = BmwM2DoorKey | 'BODY';

// Measured in USDLoader world space (+Z forward, +Y up, +X driver left, -X passenger right):
// Anchored inside the leading door crease next to the physical upper/lower hinge pins (x=±8.55, z=6.86 mm).
const HINGE_SPECS: Record<BmwM2DoorKey, { x: number; z: number; sign: 1 | -1 }> = {
  L: { x: 0.00895, z: 0.00738, sign: -1 },
  R: { x: -0.00895, z: 0.00738, sign: 1 },
};

const PAINT_RE = /Paint_Material1_0$/i;
const COLOURED_RE = /Coloured_Material1_0$/i;
const SEATBELT_RE = /SeatBelt_Geo/i;
const CARBON_RE = /Carbon1_Material1_0$/i;
const WINDOW_RE = /Window_Material1_0$/i;
const WINDOW_INSIDE_RE = /WindowInside_Material/i;
const LIGHT_RE = /LightA_Material1_0$/i;
const INTERIOR_RE = /InteriorC_Material1_0$/i;
const GRILLE2_RE = /Grille2A_Material1_0$/i;
const GRILLE4_RE = /Grille4A_Material1_0$/i;
const GRILLE7_RE = /Grille7A_Material1_0$/i;
const CALIPER_RE = /CallipersCalliperA_Zone_Material1_0$/i;

function isCandidateDoorMesh(name: string): boolean {
  if (SEATBELT_RE.test(name)) return false;
  return (
    PAINT_RE.test(name) ||
    COLOURED_RE.test(name) ||
    CARBON_RE.test(name) ||
    WINDOW_RE.test(name) ||
    WINDOW_INSIDE_RE.test(name) ||
    LIGHT_RE.test(name) ||
    INTERIOR_RE.test(name) ||
    GRILLE2_RE.test(name) ||
    GRILLE4_RE.test(name) ||
    GRILLE7_RE.test(name)
  );
}

/**
 * Coloured_Material1 shares coincident seam vertices between the door mirror/beltline trim
 * and the A-pillar/roofline surround, so normal-aware welding cleanly separates the wing
 * mirror housings, beltline moldings, handle recesses, and latches from the body surround.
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

function classifyIsland(meshName: string, b: IslandBounds): BmwM2DoorKey | null {
  const minX = b.minX * WORLD_TO_MM_SCALE;
  const maxX = b.maxX * WORLD_TO_MM_SCALE;
  const minY = b.minY * WORLD_TO_MM_SCALE;
  const maxY = b.maxY * WORLD_TO_MM_SCALE;
  const minZ = b.minZ * WORLD_TO_MM_SCALE;
  const maxZ = b.maxZ * WORLD_TO_MM_SCALE;

  const isLeft = minX >= 5.85;
  const isRight = maxX <= -5.85;
  if (!isLeft && !isRight) return null;

  const key: BmwM2DoorKey = isLeft ? 'L' : 'R';
  const absXMin = isLeft ? minX : -maxX;
  const absXMax = isLeft ? maxX : -minX;
  const spanZ = maxZ - minZ;

  if (PAINT_RE.test(meshName)) {
    const isDoorSkin =
      absXMin >= 7.35 &&
      absXMax <= 9.2 &&
      minY >= 2.4 &&
      maxY <= 9.85 &&
      minZ >= -6.2 &&
      maxZ <= 7.65 &&
      spanZ >= 11.0;
    const isFlushDoorHandle =
      absXMin >= 8.65 &&
      absXMax <= 8.85 &&
      minY >= 8.25 &&
      maxY <= 8.55 &&
      minZ >= -4.55 &&
      maxZ <= -4.0;
    return isDoorSkin || isFlushDoorHandle ? key : null;
  }

  if (COLOURED_RE.test(meshName)) {
    const isMirrorAssembly =
      absXMin >= 6.9 && minY >= 8.15 && maxY <= 10.8 && minZ >= 2.75 && maxZ <= 6.8;
    const isDoorBeltlineAndEdge =
      absXMin >= 7.4 &&
      absXMax <= 8.25 &&
      minY >= 8.4 &&
      maxY <= 9.95 &&
      minZ >= -5.7 &&
      maxZ <= 6.8;
    const isDoorWeatherstrip =
      absXMin >= 7.4 &&
      absXMax <= 8.6 &&
      minY >= 3.05 &&
      maxY <= 8.7 &&
      minZ >= -5.6 &&
      maxZ <= 6.7;
    const isDoorHandleRecess =
      absXMin >= 8.25 &&
      absXMax <= 8.85 &&
      minY >= 7.95 &&
      maxY <= 8.55 &&
      minZ >= -5.05 &&
      maxZ <= -2.35;
    const isDoorLockPin =
      absXMin >= 7.05 &&
      absXMax <= 7.42 &&
      minY >= 9.65 &&
      maxY <= 10.05 &&
      minZ >= -4.45 &&
      maxZ <= -4.0;
    const isDoorLatch =
      absXMin >= 7.4 &&
      absXMax <= 8.35 &&
      minY >= 5.15 &&
      maxY <= 7.6 &&
      minZ >= -5.4 &&
      maxZ <= -4.7;
    return (
      isMirrorAssembly ||
      isDoorBeltlineAndEdge ||
      isDoorWeatherstrip ||
      isDoorHandleRecess ||
      isDoorLockPin ||
      isDoorLatch
    )
      ? key
      : null;
  }

  if (CARBON_RE.test(meshName)) {
    // M Carbon wing mirror caps only (excludes lower carbon side skirts & carbon seat backs)
    return absXMin >= 7.65 && minY >= 9.3 && maxY <= 10.75 && minZ >= 2.85 && maxZ <= 5.0
      ? key
      : null;
  }

  if (WINDOW_RE.test(meshName) || WINDOW_INSIDE_RE.test(meshName)) {
    const isFramelessDoorGlass =
      absXMin >= 5.85 &&
      absXMax <= 7.8 &&
      minY >= 9.15 &&
      maxY <= 13.15 &&
      minZ >= -6.3 &&
      maxZ <= 4.0 &&
      spanZ >= 7.0;
    const isMirrorSignalLens =
      absXMin >= 8.7 && minY >= 9.7 && maxY <= 10.2 && minZ >= 2.85 && maxZ <= 4.7;
    return isFramelessDoorGlass || isMirrorSignalLens ? key : null;
  }

  if (LIGHT_RE.test(meshName)) {
    return absXMin >= 8.7 && minY >= 9.7 && maxY <= 10.2 && minZ >= 2.85 && maxZ <= 4.7
      ? key
      : null;
  }

  if (GRILLE2_RE.test(meshName)) {
    return absXMin >= 7.35 &&
      absXMax <= 7.95 &&
      minY >= 6.85 &&
      maxY <= 8.25 &&
      minZ >= -1.0 &&
      maxZ <= 2.0
      ? key
      : null;
  }

  if (GRILLE4_RE.test(meshName)) {
    return absXMin >= 6.75 &&
      absXMax <= 7.4 &&
      minY >= 9.2 &&
      maxY <= 10.3 &&
      minZ >= 3.4 &&
      maxZ <= 4.55
      ? key
      : null;
  }

  if (GRILLE7_RE.test(meshName)) {
    return absXMin >= 7.05 &&
      absXMax <= 7.9 &&
      minY >= 6.6 &&
      maxY <= 8.3 &&
      minZ >= 1.45 &&
      maxZ <= 4.15
      ? key
      : null;
  }

  if (INTERIOR_RE.test(meshName)) {
    // Inner door cards, pull handles, window/mirror switches; excludes seats (|X|<=6.53),
    // illuminated M2 sill scuff plates (minY=3.20, maxY=3.72), kick panels (z>6.07), & dashboard.
    return absXMin >= 6.68 &&
      absXMax <= 7.95 &&
      minY >= 3.74 &&
      maxY <= 10.5 &&
      minZ >= -5.1 &&
      maxZ <= 6.1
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

function splitPaintTrianglesByUv(
  source: BufferGeometry,
  triIndices: number[],
): { paint: number[]; decal: number[] } {
  const uv = source.getAttribute('uv');
  if (!uv) return { paint: triIndices, decal: [] };

  const index = source.getIndex();
  const paint: number[] = [];
  const decal: number[] = [];

  for (let i = 0; i < triIndices.length; i++) {
    const t = triIndices[i];
    let uSum = 0;
    let vSum = 0;
    for (let k = 0; k < 3; k++) {
      const vi = index ? index.getX(t * 3 + k) : t * 3 + k;
      uSum += uv.getX(vi);
      vSum += uv.getY(vi);
    }
    const uAvg = uSum / 3;
    const vAvg = vSum / 3;
    if (uAvg >= PAINT_SOLID_PATCH_U_MIN && vAvg >= PAINT_SOLID_PATCH_V_MIN) {
      paint.push(t);
    } else {
      decal.push(t);
    }
  }

  return { paint, decal };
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

function clearDarkScalarMapsOnCalipers(root: Object3D): void {
  const seen = new Set<Material>();
  root.traverse((obj) => {
    if (!(obj instanceof Mesh) || !CALIPER_RE.test(obj.name)) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!mat || seen.has(mat)) continue;
      seen.add(mat);
      if (mat instanceof MeshStandardMaterial || mat instanceof MeshPhysicalMaterial) {
        // CalliperA_Zone ships a 32x32 dark-grey (#3a3a3a) albedo + metalness/roughness chips;
        // stripping them on cloned materials lets M Compound Red/Blue/Gold/Black pop vividly.
        mat.map = null;
        mat.metalnessMap = null;
        mat.roughnessMap = null;
        mat.needsUpdate = true;
      }
    }
  });
}

export function isBmwM2Asset(assetPath: string): boolean {
  return BMW_M2_ASSET.test(assetPath);
}

/**
 * Builds the BMW M2 Coupé (G87, M Performance Parts) 2-door hinged rig on a cloned USDZ scene.
 * Separates both frameless coupe doors (painted skins, flush handles, M Carbon wing mirrors,
 * mirror turn signals, frameless side glass, beltline trim, weatherstrips, door latches,
 * Harman Kardon door grilles, and inner door cards) around their front leading-edge hinges,
 * while also separating M Performance rocker/hood decal UVs from the clean BodyPaint material
 * and stripping dark scalar maps on cloned M Compound brake caliper materials.
 */
export function createBmwM2DoorRig(
  root: Object3D,
  assetPath: string,
): VehicleDoorRig | null {
  if (!isBmwM2Asset(assetPath)) return null;

  root.updateMatrixWorld(true);
  clearDarkScalarMapsOnCalipers(root);

  const candidateMeshes: Mesh[] = [];
  root.traverse((obj) => {
    if (obj instanceof Mesh && isCandidateDoorMesh(obj.name)) {
      candidateMeshes.push(obj);
    }
  });
  if (candidateMeshes.length === 0) return null;

  const partitions: Array<{ mesh: Mesh; buckets: Record<BucketKey, number[]> }> = [];
  for (const mesh of candidateMeshes) {
    const buckets = partitionMeshByDoorIslands(mesh, shouldUseNormalAwareWeld(mesh.name));
    if (buckets && (buckets.L.length > 0 || buckets.R.length > 0)) {
      partitions.push({ mesh, buckets });
    }
  }

  const hasLeft = partitions.some((p) => p.buckets.L.length > 0);
  const hasRight = partitions.some((p) => p.buckets.R.length > 0);
  if (!hasLeft || !hasRight) return null;

  const pivots = {} as Record<BmwM2DoorKey, { pivot: Group; pose: (angle: number) => void }>;
  for (const key of ['L', 'R'] as const) {
    const spec = HINGE_SPECS[key];
    const pivot = new Group();
    pivot.name = `BmwM2DoorPivot_${key}`;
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
  const createdMaterials: Material[] = [];
  const invPivotWorld: Record<BmwM2DoorKey, Matrix4> = {
    L: new Matrix4().copy(pivots.L.pivot.matrixWorld).invert(),
    R: new Matrix4().copy(pivots.R.pivot.matrixWorld).invert(),
  };

  for (const { mesh, buckets } of partitions) {
    const originalGeom = mesh.geometry;
    const meshWorld = mesh.matrixWorld.clone();

    // Special Paint_Material1 handling: preserve M Performance decals on their own material
    // while clearing the red-patch albedo texture on the cloned BodyPaint material so Zandvoort
    // Blue, Java Green, Brooklyn Grey, etc. render pure without dark-red multiplication.
    if (PAINT_RE.test(mesh.name)) {
      const paintMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      let decalMat: MeshPhysicalMaterial | null = null;
      if (paintMat instanceof MeshStandardMaterial || paintMat instanceof MeshPhysicalMaterial) {
        if (paintMat.map) {
          decalMat = new MeshPhysicalMaterial({
            name: `${paintMat.name || mesh.name}__MPerformanceDecal`,
            color: '#ffffff',
            map: paintMat.map,
            normalMap: paintMat.normalMap,
            metalness: 0.1,
            roughness: 0.32,
            clearcoat: 0.65,
            clearcoatRoughness: 0.12,
            side: DoubleSide,
          });
          createdMaterials.push(decalMat);
        }
        paintMat.map = null;
        paintMat.side = DoubleSide;
        paintMat.needsUpdate = true;
      }

      const bodySplit = splitPaintTrianglesByUv(originalGeom, buckets.BODY);
      if (bodySplit.paint.length > 0) {
        const bodyPaintGeom = buildSubGeometry(originalGeom, bodySplit.paint);
        createdGeometries.push(bodyPaintGeom);
        mesh.geometry = bodyPaintGeom;
      } else {
        mesh.visible = false;
      }

      if (bodySplit.decal.length > 0 && decalMat && mesh.parent) {
        const bodyDecalGeom = buildSubGeometry(originalGeom, bodySplit.decal);
        createdGeometries.push(bodyDecalGeom);
        const bodyDecalMesh = new Mesh(bodyDecalGeom, decalMat);
        bodyDecalMesh.name = `${mesh.name}__MPerformanceDecal`;
        bodyDecalMesh.position.copy(mesh.position);
        bodyDecalMesh.quaternion.copy(mesh.quaternion);
        bodyDecalMesh.scale.copy(mesh.scale);
        bodyDecalMesh.castShadow = mesh.castShadow;
        bodyDecalMesh.receiveShadow = mesh.receiveShadow;
        mesh.parent.add(bodyDecalMesh);
      }

      for (const key of ['L', 'R'] as const) {
        const tris = buckets[key];
        if (tris.length === 0) continue;

        const doorSplit = splitPaintTrianglesByUv(originalGeom, tris);
        const localMat = new Matrix4().multiplyMatrices(invPivotWorld[key], meshWorld);

        if (doorSplit.paint.length > 0) {
          const doorPaintGeom = buildSubGeometry(originalGeom, doorSplit.paint);
          createdGeometries.push(doorPaintGeom);
          const doorMesh = new Mesh(doorPaintGeom, mesh.material);
          doorMesh.name = `${mesh.name}__Door_${key}`;
          doorMesh.castShadow = mesh.castShadow;
          doorMesh.receiveShadow = mesh.receiveShadow;
          localMat.decompose(doorMesh.position, doorMesh.quaternion, doorMesh.scale);
          pivots[key].pivot.add(doorMesh);
        }

        if (doorSplit.decal.length > 0 && decalMat) {
          const doorDecalGeom = buildSubGeometry(originalGeom, doorSplit.decal);
          createdGeometries.push(doorDecalGeom);
          const doorDecalMesh = new Mesh(doorDecalGeom, decalMat);
          doorDecalMesh.name = `${mesh.name}__DoorDecal_${key}`;
          doorDecalMesh.castShadow = mesh.castShadow;
          doorDecalMesh.receiveShadow = mesh.receiveShadow;
          localMat.decompose(doorDecalMesh.position, doorDecalMesh.quaternion, doorDecalMesh.scale);
          pivots[key].pivot.add(doorDecalMesh);
        }
      }
      continue;
    }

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
