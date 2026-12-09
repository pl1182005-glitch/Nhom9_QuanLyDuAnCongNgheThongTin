import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  MathUtils,
  Matrix3,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Vector3,
  type Material,
  type Object3D,
} from 'three';
import type { VehicleDoorRig } from '../bmw/bmwDoorRig';

const LAMBORGHINI_REVUELTO_ASSET = /(?:^|\/)lamborghini-revuelto\.usdz(?:[?#]|$)/i;

// Authentic Lamborghini Scissor Doors: canted hinge pin lifts the rear up 56°
// while flaring outward 16° from the A-pillar edge so doors & mirrors clear cleanly.
const SCISSOR_LIFT_ANGLE = MathUtils.degToRad(56);
const SCISSOR_CANT_ANGLE = MathUtils.degToRad(16);

const AXIS_L = new Vector3(
  0,
  -Math.sin(SCISSOR_CANT_ANGLE),
  Math.cos(SCISSOR_CANT_ANGLE),
).normalize();

const AXIS_R = new Vector3(
  0,
  Math.sin(SCISSOR_CANT_ANGLE),
  Math.cos(SCISSOR_CANT_ANGLE),
).normalize();

const PIVOT_L_POS = new Vector3(0.46, 0.63, 0.95);
const PIVOT_R_POS = new Vector3(0.46, 0.63, -0.95);

const LEFT_DOOR_MESHES = new Set([
  'Object_550', // Outer painted door skin
  'Object_820', // Outer painted door wing
  'Object_817', // Inner painted door wing
  'Object_557', // Upper beltline trim
  'Object_545', // Frameless side window glass
  'Object_582', // Side mirror carbon cap
  'Object_477', // Side mirror shell
  'Object_691', // Side mirror glossy base
  'Object_699', // Side mirror matte housing
  'Object_311', // Mirror glass plane
  'Object_475', // Mirror sensor/detail
  'Object_690', // Mirror stalk upper
  'Object_476', // Mirror stalk base
  'Object_698', // Rear door carbon intake duct
  'Object_694', // Door latch trim
  'Object_696', // Door handle button
  'Object_90',  // Armrest switch bezel
  'Object_91',  // Armrest switch glossy
  'Object_190', // Door outer seal clip
]);

const RIGHT_DOOR_MESHES = new Set([
  'Object_548', // Outer painted door skin
  'Object_818', // Outer painted door wing
  'Object_819', // Inner painted door wing
  'Object_553', // Upper beltline trim
  'Object_543', // Frameless side window glass
  'Object_689', // Side mirror carbon cap
  'Object_474', // Side mirror shell
  'Object_701', // Side mirror glossy base
  'Object_692', // Side mirror matte housing
  'Object_472', // Mirror sensor/detail
  'Object_700', // Mirror stalk upper
  'Object_473', // Mirror stalk base
  'Object_697', // Rear door carbon intake duct
  'Object_693', // Door latch trim
  'Object_695', // Door handle button
  'Object_92',  // Armrest switch bezel
  'Object_93',  // Armrest switch glossy
]);

// Symmetric inner door-card & speaker grille meshes cleanly separated across Z = 0 (minAbsZ >= 0.671)
const SYMMETRIC_INNER_DOOR_MESHES = new Set([
  'Object_188', // Main inner door card (Alcantara)
  'Object_347', // Upper door belt sill
  'Object_305', // Lower door trim pocket
  'Object_152', // Carbon door card accent
  'Object_377', // Arancio door card stitching
  'Object_68',  // Arancio leather bolster on door
  'Object_356', // Black stitching on door
  'Object_371', // Perforated Alcantara door insert
  'Object_348', // Inner black glossy trim
  'Object_155', // Inner handle bezel glossy
  'Object_154', // Inner handle pull Alcantara
  'Object_156', // Inner handle switch trim
  'Object_186', // Upper door speaker grille
  'Object_187', // Lower door speaker grille
]);

const LIGHT_LENS_MESHES = new Set([
  'Object_794',
  'Object_525',
  'Object_533',
  'Object_527',
  'Object_652',
  'Object_651',
  'Object_656',
  'Object_654',
  'Object_678',
  'Object_667',
  'Object_682',
  'Object_681',
]);

// Floating front door aero-blades: single-surface painted CAD meshes that need DoubleSide.
// Main door skins (Object_550/548) stay FrontSide so their interior cavity is backed by the dark conformal jamb.
const DOOR_PAINT_DOUBLE_SIDE_MESHES = new Set([
  'Object_820',
  'Object_817',
  'Object_818',
  'Object_819',
]);

// Dark door inner-card, beltline, intake-duct, latch, handle, mirror, seal & switch-icon meshes.
// Cloned to DoubleSide so lifted scissor doors stay solid from rear 3/4 angles while keeping
// Arancio bolster (Object_68) & stitching (Object_377) FrontSide to avoid orange backside bleed.
const DOOR_INNER_DOUBLE_SIDE_MESHES = new Set([
  'Object_188',
  'Object_347',
  'Object_348',
  'Object_305',
  'Object_371',
  'Object_152',
  'Object_154',
  'Object_155',
  'Object_156',
  'Object_186',
  'Object_187',
  'Object_557',
  'Object_553',
  'Object_698',
  'Object_697',
  'Object_694',
  'Object_693',
  'Object_696',
  'Object_695',
  'Object_90',
  'Object_91',
  'Object_92',
  'Object_93',
  'Object_582',
  'Object_477',
  'Object_691',
  'Object_699',
  'Object_311',
  'Object_475',
  'Object_690',
  'Object_476',
  'Object_190',
  'Object_689',
  'Object_474',
  'Object_701',
  'Object_692',
  'Object_472',
  'Object_700',
  'Object_473',
  'Object_356',
  'Object_346',
]);

// Raising the doors exposes inward/downward-facing sill walls, skirts, jambs, undertrays, footwell & arch liners.
const DOOR_OPENING_DOUBLE_SIDE_MESHES = new Set([
  'Object_496', // Right undertray
  'Object_497', // Left undertray
  'Object_714', // Left front wheel-arch liner
  'Object_720', // Right front wheel-arch liner
  'Object_716', // Left front footwell/arch liner
  'Object_719', // Right front footwell/arch liner
  'Object_353', // Left front inner sill/footwell tub
  'Object_354', // Right front inner sill/footwell tub
  'Object_513', // Cabin monocoque tub & vertical outer sill walls
  'Object_600', // Left carbon side skirt
  'Object_599', // Right carbon side skirt
  'Object_631', // Left front lower fender/sill jamb
  'Object_630', // Right front lower fender/sill jamb
  'Object_310', // Left front hinge-jamb bulkhead
  'Object_309', // Right front hinge-jamb bulkhead
  'Object_628', // Left rear carbon skirt
  'Object_626', // Right rear carbon skirt
  'Object_627', // Left rear skirt underside
  'Object_625', // Right rear skirt underside
  'Object_542', // Left rear undertray
  'Object_544', // Right rear undertray
  'Object_556', // Left front undertray behind wheel
  'Object_558', // Right front undertray behind wheel
  'Object_728', // Right front hinge trim
  'Object_733', // Left front hinge trim
  'Object_554', // Right lower sill interior flange
  'Object_555', // Left lower sill interior flange
  'Object_559', // Left cabin floor/sill carpet lip
  'Object_560', // Right cabin floor/sill carpet lip
  'Object_575', // Under-sill longitudinal floor liner
  'Object_795', // Right skirt/arch grille trim
  'Object_796', // Right accent trim
  'Object_797', // Left skirt/arch grille trim
  'Object_798', // Left accent trim
]);

// Hidden cavity & sill-jamb liners: finish as dark matte composite to prevent piano-gloss glare streaks.
const SILL_LINER_MATTE_MESHES = new Set([
  'Object_714',
  'Object_720',
  'Object_631',
  'Object_630',
]);

// Dedicated 4 brake caliper ancestor prims (FL Object_389, FR Object_390, RL Object_392, RR Object_395)
// managed by paintEngine's BRAKE_CALIPER role — never clobber them in polishRevueltoMaterials.
const BRAKE_CALIPER_MATERIAL_PATTERN = /^CarPaintBlack_material_(?:739|741|745|751)$/i;

// Armrest & center-console switch icons: split |Z| > 0.65 onto doors while keeping center console stationary.
const DOOR_SWITCH_ICONS_MESH = 'Object_346';
const DOOR_SWITCH_ICONS_SPLIT_Z = 0.65;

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

function cloneToPhysical(source: Material, opts: {
  color?: string;
  roughness?: number;
  metalness?: number;
  clearcoat?: number;
  clearcoatRoughness?: number;
  transparent?: boolean;
  opacity?: number;
  depthWrite?: boolean;
  side?: MeshPhysicalMaterial['side'];
}): MeshPhysicalMaterial {
  const std = source instanceof MeshStandardMaterial ? source : null;
  const mat = new MeshPhysicalMaterial({
    name: source.name,
    color: opts.color ? new Color(opts.color) : std ? std.color.clone() : new Color('#1b1d23'),
    metalness: opts.metalness ?? (std ? std.metalness : 0),
    roughness: opts.roughness ?? (std ? std.roughness : 0.6),
    emissive: std ? std.emissive.clone() : new Color('#000000'),
    emissiveIntensity: std ? std.emissiveIntensity : 1.0,
    emissiveMap: std?.emissiveMap ?? null,
    map: std?.map ?? null,
    normalMap: std?.normalMap ?? null,
    roughnessMap: std?.roughnessMap ?? null,
    metalnessMap: std?.metalnessMap ?? null,
    aoMap: std?.aoMap ?? null,
    aoMapIntensity: std?.aoMapIntensity ?? 1.0,
    transparent: opts.transparent ?? source.transparent,
    opacity: opts.opacity ?? source.opacity,
    depthWrite: opts.depthWrite ?? source.depthWrite,
    side: opts.side ?? source.side,
    clearcoat: opts.clearcoat ?? 0,
    clearcoatRoughness: opts.clearcoatRoughness ?? 0.08,
  });
  return mat;
}

function polishRevueltoMaterials(meshes: Mesh[], ownedMaterials: Material[]): void {
  const sharedClones = new Map<string, Material>();

  const getOrCreate = (
    orig: Material,
    key: string,
    factory: () => Material,
  ): Material => {
    const cacheKey = `${orig.uuid}::${key}`;
    let cloned = sharedClones.get(cacheKey);
    if (!cloned) {
      cloned = factory();
      sharedClones.set(cacheKey, cloned);
      ownedMaterials.push(cloned);
    }
    return cloned;
  };

  for (const mesh of meshes) {
    const gp = mesh.parent?.parent?.name ?? '';
    const showBackFace =
      DOOR_OPENING_DOUBLE_SIDE_MESHES.has(mesh.name) ||
      DOOR_INNER_DOUBLE_SIDE_MESHES.has(mesh.name);
    const isSillLinerMatte = SILL_LINER_MATTE_MESHES.has(mesh.name);
    const applyOne = (mat: Material): Material => {
      // Leave any material claimed by paintEngine (plus BodyPaint, BrakeCaliper, Headlight, Taillight) untouched
      // Leave paintEngine roles untouched in color (only ensuring DoubleSide when showBackFace),
      // plus Headlight/Caliper and non-opening BodyPaint/Taillight materials.
      if (mat.userData?.__auto360Role) {
        if (showBackFace && mat.side !== DoubleSide) {
          mat.side = DoubleSide;
          mat.needsUpdate = true;
        }
        return mat;
      }
      if (
        (!showBackFace && /^MAT_CarpaintMain_material/i.test(gp)) ||
        BRAKE_CALIPER_MATERIAL_PATTERN.test(gp) ||
        /^Light_material/i.test(gp) ||
        (!showBackFace && /^Color__000000ff_001_material/i.test(gp))
      ) {
        return mat;
      }

      if (/^Vetro_material/i.test(gp)) {
        const isLens = LIGHT_LENS_MESHES.has(mesh.name);
        return getOrCreate(mat, isLens ? 'vetro_lens' : 'vetro_glass', () =>
          cloneToPhysical(
            mat,
            isLens
              ? {
                  color: '#1b222c',
                  transparent: true,
                  opacity: 0.22,
                  roughness: 0.04,
                  metalness: 0.08,
                  clearcoat: 1.0,
                  clearcoatRoughness: 0.03,
                  depthWrite: false,
                }
              : {
                  color: '#0e141c',
                  transparent: true,
                  opacity: 0.36,
                  roughness: 0.06,
                  metalness: 0.15,
                  clearcoat: 1.0,
                  clearcoatRoughness: 0.04,
                  depthWrite: false,
                  side: DoubleSide,
                },
          ),
        );
      }

      if (/^PelleArancio_material/i.test(gp)) {
        return getOrCreate(mat, 'pelle_arancio', () =>
          cloneToPhysical(mat, { color: '#d9581a', roughness: 0.62, metalness: 0.03 }),
        );
      }

      if (/^Cuciture_Arancio_material/i.test(gp)) {
        return getOrCreate(mat, 'cuciture_arancio', () =>
          cloneToPhysical(mat, { color: '#f56e28', roughness: 0.72, metalness: 0.02 }),
        );
      }

      if (/^Red_material/i.test(gp)) {
        return getOrCreate(mat, 'red_accent', () =>
          cloneToPhysical(mat, { color: '#cf1919', roughness: 0.32, metalness: 0.18 }),
        );
      }

      if (/^Alcantara(?:Forato)?_material/i.test(gp)) {
        return getOrCreate(mat, showBackFace ? 'alcantara_double_side' : 'alcantara', () =>
          cloneToPhysical(mat, {
            color: '#1b1d23',
            roughness: 0.92,
            metalness: 0.0,
            side: showBackFace ? DoubleSide : mat.side,
          }),
        );
      }

      if (/^PelleNera_material/i.test(gp)) {
        return getOrCreate(mat, showBackFace ? 'pelle_nera_double_side' : 'pelle_nera', () =>
          cloneToPhysical(mat, {
            color: '#20232a',
            roughness: 0.56,
            metalness: 0.04,
            side: showBackFace ? DoubleSide : mat.side,
          }),
        );
      }

      if (/^CarPaintBlack(?:_002)?_material/i.test(gp)) {
        if (isSillLinerMatte) {
          return getOrCreate(mat, 'sill_liner_matte_double_side', () =>
            cloneToPhysical(mat, {
              color: '#14171c',
              roughness: 0.78,
              metalness: 0.08,
              clearcoat: 0,
              side: DoubleSide,
            }),
          );
        }
        return getOrCreate(mat, showBackFace ? 'carpaint_black_double_side' : 'carpaint_black', () =>
          cloneToPhysical(mat, {
            color: '#111419',
            roughness: 0.16,
            metalness: 0.28,
            clearcoat: 0.95,
            clearcoatRoughness: 0.07,
            side: showBackFace ? DoubleSide : mat.side,
          }),
        );
      }

      if (/^BlackGlossy_material/i.test(gp)) {
        return getOrCreate(mat, showBackFace ? 'black_glossy_double_side' : 'black_glossy', () =>
          cloneToPhysical(mat, {
            color: '#14171d',
            roughness: 0.18,
            metalness: 0.2,
            clearcoat: 0.85,
            clearcoatRoughness: 0.08,
            side: showBackFace ? DoubleSide : mat.side,
          }),
        );
      }

      if (showBackFace) {
        return getOrCreate(mat, 'door_opening_double_side', () => {
          const clone = mat.clone();
          clone.side = DoubleSide;
          return clone;
        });
      }

      return mat;
    };

    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map(applyOne);
    } else if (mesh.material) {
      mesh.material = applyOne(mesh.material);
    }
  }
}

function splitSymmetricInnerMesh(
  mesh: Mesh,
  pivotL: Group,
  pivotR: Group,
  ownedGeometries: BufferGeometry[],
): void {
  const sourceGeom = mesh.geometry;
  const posAttr = sourceGeom?.getAttribute('position');
  if (!posAttr || posAttr.count === 0) return;

  const indexAttr = sourceGeom.getIndex();
  const vertCount = indexAttr ? indexAttr.count : posAttr.count;
  const v = new Vector3();

  const leftTris: number[] = [];
  const rightTris: number[] = [];

  for (let i = 0; i + 2 < vertCount; i += 3) {
    const i0 = indexAttr ? indexAttr.getX(i) : i;
    const i1 = indexAttr ? indexAttr.getX(i + 1) : i + 1;
    const i2 = indexAttr ? indexAttr.getX(i + 2) : i + 2;

    let sumZ = 0;
    v.fromBufferAttribute(posAttr, i0).applyMatrix4(mesh.matrixWorld);
    sumZ += v.z;
    v.fromBufferAttribute(posAttr, i1).applyMatrix4(mesh.matrixWorld);
    sumZ += v.z;
    v.fromBufferAttribute(posAttr, i2).applyMatrix4(mesh.matrixWorld);
    sumZ += v.z;

    if (sumZ / 3 >= 0) {
      leftTris.push(i0, i1, i2);
    } else {
      rightTris.push(i0, i1, i2);
    }
  }

  const parent = mesh.parent;
  const attachHalf = (triVerts: number[], side: 'L' | 'R', pivot: Group) => {
    if (triVerts.length === 0) return;
    const geom = buildCompactGeometry(sourceGeom, triVerts);
    ownedGeometries.push(geom);
    const halfMesh = new Mesh(geom, mesh.material);
    halfMesh.name = `lambo_revuelto_door_${side}_${mesh.name}`;
    halfMesh.castShadow = mesh.castShadow;
    halfMesh.receiveShadow = mesh.receiveShadow;
    if (parent) {
      parent.add(halfMesh);
      halfMesh.position.copy(mesh.position);
      halfMesh.quaternion.copy(mesh.quaternion);
      halfMesh.scale.copy(mesh.scale);
      halfMesh.updateMatrixWorld(true);
    }
    pivot.attach(halfMesh);
  };

  attachHalf(leftTris, 'L', pivotL);
  attachHalf(rightTris, 'R', pivotR);

  if (leftTris.length > 0 || rightTris.length > 0) {
    mesh.visible = false;
  }
}

function splitDoorSwitchIconsMesh(
  mesh: Mesh,
  pivotL: Group,
  pivotR: Group,
  ownedGeometries: BufferGeometry[],
): void {
  const sourceGeom = mesh.geometry;
  const posAttr = sourceGeom?.getAttribute('position');
  if (!posAttr || posAttr.count === 0) return;

  const indexAttr = sourceGeom.getIndex();
  const vertCount = indexAttr ? indexAttr.count : posAttr.count;
  const v = new Vector3();

  const leftTris: number[] = [];
  const rightTris: number[] = [];
  const centerTris: number[] = [];

  for (let i = 0; i + 2 < vertCount; i += 3) {
    const i0 = indexAttr ? indexAttr.getX(i) : i;
    const i1 = indexAttr ? indexAttr.getX(i + 1) : i + 1;
    const i2 = indexAttr ? indexAttr.getX(i + 2) : i + 2;

    let sumZ = 0;
    v.fromBufferAttribute(posAttr, i0).applyMatrix4(mesh.matrixWorld);
    sumZ += v.z;
    v.fromBufferAttribute(posAttr, i1).applyMatrix4(mesh.matrixWorld);
    sumZ += v.z;
    v.fromBufferAttribute(posAttr, i2).applyMatrix4(mesh.matrixWorld);
    sumZ += v.z;

    const avgZ = sumZ / 3;
    if (avgZ > DOOR_SWITCH_ICONS_SPLIT_Z) {
      leftTris.push(i0, i1, i2);
    } else if (avgZ < -DOOR_SWITCH_ICONS_SPLIT_Z) {
      rightTris.push(i0, i1, i2);
    } else {
      centerTris.push(i0, i1, i2);
    }
  }

  const parent = mesh.parent;
  const attachHalf = (triVerts: number[], side: 'L' | 'R', pivot: Group) => {
    if (triVerts.length === 0) return;
    const geom = buildCompactGeometry(sourceGeom, triVerts);
    ownedGeometries.push(geom);
    const halfMesh = new Mesh(geom, mesh.material);
    halfMesh.name = `lambo_revuelto_door_${side}_${mesh.name}`;
    halfMesh.castShadow = mesh.castShadow;
    halfMesh.receiveShadow = mesh.receiveShadow;
    if (parent) {
      parent.add(halfMesh);
      halfMesh.position.copy(mesh.position);
      halfMesh.quaternion.copy(mesh.quaternion);
      halfMesh.scale.copy(mesh.scale);
      halfMesh.updateMatrixWorld(true);
    }
    pivot.attach(halfMesh);
  };

  attachHalf(leftTris, 'L', pivotL);
  attachHalf(rightTris, 'R', pivotR);

  if (centerTris.length > 0 && (leftTris.length > 0 || rightTris.length > 0)) {
    const centerGeom = buildCompactGeometry(sourceGeom, centerTris);
    ownedGeometries.push(centerGeom);
    mesh.geometry = centerGeom;
  } else if (leftTris.length > 0 || rightTris.length > 0) {
    mesh.visible = false;
  }
}

interface WeldedMeshData {
  verts: Vector3[];
  tris: [number, number, number][];
  boundaryEdges: [number, number][];
}

function weldWorldTriangles(mesh: Mesh, sideFilter?: 1 | -1): WeldedMeshData {
  const sourceGeom = mesh.geometry;
  const posAttr = sourceGeom?.getAttribute('position');
  if (!posAttr || posAttr.count === 0) {
    return { verts: [], tris: [], boundaryEdges: [] };
  }

  const indexAttr = sourceGeom.getIndex();
  const count = indexAttr ? indexAttr.count : posAttr.count;
  const keyToId = new Map<string, number>();
  const verts: Vector3[] = [];
  const tris: [number, number, number][] = [];

  const getId = (p: Vector3): number => {
    // 0.5 mm weld grid (2000 ticks per meter)
    const key = `${Math.round(p.x * 2000)},${Math.round(p.y * 2000)},${Math.round(p.z * 2000)}`;
    let id = keyToId.get(key);
    if (id === undefined) {
      id = verts.length;
      keyToId.set(key, id);
      verts.push(p.clone());
    }
    return id;
  };

  const p0 = new Vector3();
  const p1 = new Vector3();
  const p2 = new Vector3();

  for (let i = 0; i + 2 < count; i += 3) {
    const i0 = indexAttr ? indexAttr.getX(i) : i;
    const i1 = indexAttr ? indexAttr.getX(i + 1) : i + 1;
    const i2 = indexAttr ? indexAttr.getX(i + 2) : i + 2;

    p0.fromBufferAttribute(posAttr, i0).applyMatrix4(mesh.matrixWorld);
    p1.fromBufferAttribute(posAttr, i1).applyMatrix4(mesh.matrixWorld);
    p2.fromBufferAttribute(posAttr, i2).applyMatrix4(mesh.matrixWorld);

    if (sideFilter !== undefined) {
      const avgZ = (p0.z + p1.z + p2.z) / 3;
      if (sideFilter > 0 ? avgZ < 0 : avgZ >= 0) continue;
    }

    const a = getId(p0);
    const b = getId(p1);
    const c = getId(p2);
    if (a === b || b === c || c === a) continue;
    tris.push([a, b, c]);
  }

  const edgeCounts = new Map<string, number>();
  for (const [a, b, c] of tris) {
    for (const [u, w] of [
      [a, b],
      [b, c],
      [c, a],
    ] as const) {
      const key = u < w ? `${u}_${w}` : `${w}_${u}`;
      edgeCounts.set(key, (edgeCounts.get(key) ?? 0) + 1);
    }
  }

  const boundaryEdges: [number, number][] = [];
  for (const [key, cnt] of edgeCounts.entries()) {
    if (cnt !== 1) continue;
    const sep = key.indexOf('_');
    boundaryEdges.push([Number(key.slice(0, sep)), Number(key.slice(sep + 1))]);
  }

  return { verts, tris, boundaryEdges };
}

function extractLargestClosedLoop(verts: Vector3[], boundaryEdges: [number, number][]): number[] {
  const adj = new Map<number, number[]>();
  for (const [u, w] of boundaryEdges) {
    let listU = adj.get(u);
    if (!listU) {
      listU = [];
      adj.set(u, listU);
    }
    listU.push(w);
    let listW = adj.get(w);
    if (!listW) {
      listW = [];
      adj.set(w, listW);
    }
    listW.push(u);
  }

  const visitedEdges = new Set<string>();
  let bestLoop: number[] = [];
  let bestArea = -1;

  for (const [start, neighbors] of adj.entries()) {
    for (const firstNext of neighbors) {
      const firstKey = start < firstNext ? `${start}_${firstNext}` : `${firstNext}_${start}`;
      if (visitedEdges.has(firstKey)) continue;
      visitedEdges.add(firstKey);

      const loop: number[] = [start];
      let curr = firstNext;
      let guard = 0;
      while (curr !== start && guard++ < 5000) {
        loop.push(curr);
        const nextList = adj.get(curr) ?? [];
        let chosen = -1;
        for (const n of nextList) {
          const edgeKey = curr < n ? `${curr}_${n}` : `${n}_${curr}`;
          if (!visitedEdges.has(edgeKey)) {
            chosen = n;
            visitedEdges.add(edgeKey);
            break;
          }
        }
        if (chosen === -1) break;
        curr = chosen;
      }

      if (curr !== start || loop.length < 3) continue;

      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const id of loop) {
        const p = verts[id];
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
      const area = (maxX - minX) * (maxY - minY);
      if (area > bestArea) {
        bestArea = area;
        bestLoop = loop;
      }
    }
  }

  return bestLoop;
}

function buildConformalDoorJamb(
  skinMesh: Mesh,
  innerCardMesh: Mesh,
  side: 'L' | 'R',
  pivot: Group,
  jambMaterial: Material,
): BufferGeometry | null {
  const sideSign: 1 | -1 = side === 'L' ? 1 : -1;
  const skin = weldWorldTriangles(skinMesh);
  if (skin.verts.length === 0 || skin.tris.length === 0) return null;

  const outerLoop = extractLargestClosedLoop(skin.verts, skin.boundaryEdges);
  if (outerLoop.length < 3) return null;

  const innerCard = weldWorldTriangles(innerCardMesh, sideSign);
  const innerLoop = extractLargestClosedLoop(innerCard.verts, innerCard.boundaryEdges);
  if (innerLoop.length < 3) return null;
  const innerLoopPts = innerLoop.map((id) => innerCard.verts[id]);

  // Compute smooth outward normals per welded skin vertex, oriented consistently with skin vertex normals.
  const smoothNormals = skin.verts.map(() => new Vector3());
  const attrNormalMap = new Map<string, Vector3>();
  const posAttr = skinMesh.geometry.getAttribute('position');
  const normAttr = skinMesh.geometry.getAttribute('normal');
  if (posAttr && normAttr) {
    const nMat = new Matrix3().getNormalMatrix(skinMesh.matrixWorld);
    const pTmp = new Vector3();
    const nTmp = new Vector3();
    for (let i = 0; i < posAttr.count; i++) {
      pTmp.fromBufferAttribute(posAttr, i).applyMatrix4(skinMesh.matrixWorld);
      const key = `${Math.round(pTmp.x * 2000)},${Math.round(pTmp.y * 2000)},${Math.round(pTmp.z * 2000)}`;
      nTmp.fromBufferAttribute(normAttr, i).applyMatrix3(nMat).normalize();
      let acc = attrNormalMap.get(key);
      if (!acc) {
        acc = new Vector3();
        attrNormalMap.set(key, acc);
      }
      acc.add(nTmp);
    }
  }

  const e1 = new Vector3();
  const e2 = new Vector3();
  const fn = new Vector3();
  for (const [a, b, c] of skin.tris) {
    const va = skin.verts[a];
    const vb = skin.verts[b];
    const vc = skin.verts[c];
    e1.subVectors(vb, va);
    e2.subVectors(vc, va);
    fn.crossVectors(e1, e2);

    const keyA = `${Math.round(va.x * 2000)},${Math.round(va.y * 2000)},${Math.round(va.z * 2000)}`;
    const refN = attrNormalMap.get(keyA);
    if (refN && fn.dot(refN) < 0) {
      fn.negate();
    } else if (!refN && fn.z * sideSign < 0) {
      fn.negate();
    }

    smoothNormals[a].add(fn);
    smoothNormals[b].add(fn);
    smoothNormals[c].add(fn);
  }
  for (let i = 0; i < smoothNormals.length; i++) {
    if (smoothNormals[i].lengthSq() > 1e-12) {
      smoothNormals[i].normalize();
    } else {
      smoothNormals[i].set(0, 0, sideSign);
    }
  }

  // XY centroid of outer boundary loop for nudging boundary vertices 3 mm inward
  let cx = 0;
  let cy = 0;
  for (const id of outerLoop) {
    cx += skin.verts[id].x;
    cy += skin.verts[id].y;
  }
  cx /= outerLoop.length;
  cy /= outerLoop.length;

  const boundaryVertSet = new Set<number>();
  for (const [u, w] of skin.boundaryEdges) {
    boundaryVertSet.add(u);
    boundaryVertSet.add(w);
  }

  // Inset every skin vertex 5 mm along -normal (min 3 mm inboard in Z; boundary verts nudged 3 mm toward XY centroid)
  const insetVerts = skin.verts.map((p, idx) => {
    const inset = p.clone().addScaledVector(smoothNormals[idx], -0.005);
    const maxAbsZ = Math.abs(p.z) - 0.003;
    if (Math.abs(inset.z) > maxAbsZ) {
      inset.z = sideSign * maxAbsZ;
    }
    if (boundaryVertSet.has(idx)) {
      const dx = cx - inset.x;
      const dy = cy - inset.y;
      const len = Math.hypot(dx, dy);
      if (len > 1e-6) {
        inset.x += (dx / len) * 0.003;
        inset.y += (dy / len) * 0.003;
      }
    }
    return inset;
  });

  // Build 2-stage perimeter ribbon: outerRim -> midRim -> innerRim
  const loopLen = outerLoop.length;
  const outerRim = outerLoop.map((id) => insetVerts[id]);
  const innerRim: Vector3[] = new Array<Vector3>(loopLen);
  const midRim: Vector3[] = new Array<Vector3>(loopLen);

  for (let i = 0; i < loopLen; i++) {
    const o = outerRim[i];
    let bestQ = innerLoopPts[0];
    let bestScore = Infinity;
    for (let j = 0; j < innerLoopPts.length; j++) {
      const q = innerLoopPts[j];
      const wx = 1.4 * (o.x - q.x);
      const wy = 1.4 * (o.y - q.y);
      const wz = 0.4 * (o.z - q.z);
      const score = wx * wx + wy * wy + wz * wz;
      if (score < bestScore) {
        bestScore = score;
        bestQ = q;
      }
    }

    // Place innerRim 2 mm outboard of Object_188 (strictly behind the cabin door card while remaining >20 mm inside outer skin)
    const innerAbsZ = Math.abs(bestQ.z) + 0.002;
    const innerPt = new Vector3(bestQ.x, bestQ.y, sideSign * innerAbsZ);
    innerRim[i] = innerPt;

    const floorZ =
      o.x < 0.48 && o.y < 0.25
        ? 0.862
        : o.x >= 0.48 && o.x <= 1.15 && o.y >= 0.2
          ? 0.844
          : 0.79;
    const midAbsZ = Math.min(Math.abs(o.z) - 0.003, Math.max(Math.abs(innerPt.z), floorZ));
    midRim[i] = new Vector3(o.x, o.y, sideSign * midAbsZ);
  }

  // Assemble vertices in pivot-local space: [insetVerts, midRim, innerRim]
  const totalVerts = insetVerts.length + loopLen * 2;
  const positions = new Float32Array(totalVerts * 3);
  const localPt = new Vector3();
  const writeVertex = (dstIdx: number, worldPt: Vector3) => {
    localPt.copy(worldPt);
    pivot.worldToLocal(localPt);
    positions[dstIdx * 3] = localPt.x;
    positions[dstIdx * 3 + 1] = localPt.y;
    positions[dstIdx * 3 + 2] = localPt.z;
  };

  for (let i = 0; i < insetVerts.length; i++) {
    writeVertex(i, insetVerts[i]);
  }
  const midBase = insetVerts.length;
  const innerBase = insetVerts.length + loopLen;
  for (let i = 0; i < loopLen; i++) {
    writeVertex(midBase + i, midRim[i]);
    writeVertex(innerBase + i, innerRim[i]);
  }

  const indices: number[] = [];
  // Conformal dark inner shell with reversed winding
  for (const [a, b, c] of skin.tris) {
    indices.push(a, c, b);
  }
  // 2-stage perimeter ribbon quads (outerRim -> midRim -> innerRim)
  for (let i = 0; i < loopLen; i++) {
    const next = (i + 1) % loopLen;
    const o0 = outerLoop[i];
    const o1 = outerLoop[next];
    const m0 = midBase + i;
    const m1 = midBase + next;
    const n0 = innerBase + i;
    const n1 = innerBase + next;

    indices.push(o0, o1, m1, o0, m1, m0);
    indices.push(m0, m1, n1, m0, n1, n0);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  const indexArr = totalVerts > 65535 ? new Uint32Array(indices) : new Uint16Array(indices);
  geometry.setIndex(new BufferAttribute(indexArr, 1));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const jambMesh = new Mesh(geometry, jambMaterial);
  jambMesh.name = `lambo_revuelto_door_jamb_${side}`;
  jambMesh.castShadow = skinMesh.castShadow;
  jambMesh.receiveShadow = skinMesh.receiveShadow;
  pivot.add(jambMesh);
  return geometry;
}

function bridgeUndertrayGap(scene: Object3D, undertray: Mesh, side: 'L' | 'R'): BufferGeometry {
  // 3-quad contour-matched closing plate bridging the exported front arch-to-undertray pan,
  // mid sill-to-skirt seam, and rear sill-to-rear-skirt corner without protruding outside the carbon skirt lip.
  const floorY = -0.0004;
  const s = side === 'L' ? 1 : -1;
  const geometry = new BufferGeometry().setFromPoints(
    [
      // Quad 1 (front arch-to-undertray pan)
      new Vector3(0.41, floorY, s * 0.55),
      new Vector3(0.41, floorY, s * 0.89),
      new Vector3(0.86, floorY, s * 0.91),
      new Vector3(0.86, floorY, s * 0.55),
      // Quad 2 (mid sill-to-skirt seam)
      new Vector3(0.86, floorY, s * 0.84),
      new Vector3(0.86, floorY, s * 0.91),
      new Vector3(1.47, floorY, s * 0.92),
      new Vector3(1.47, floorY, s * 0.84),
      // Quad 3 (rear sill-to-rear-skirt corner)
      new Vector3(1.47, floorY, s * 0.84),
      new Vector3(1.47, floorY, s * 0.92),
      new Vector3(1.55, floorY, s * 0.96),
      new Vector3(1.55, floorY, s * 0.84),
    ].map((point) => scene.worldToLocal(point)),
  );
  geometry.setIndex(
    s > 0
      ? [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 8, 9, 10, 8, 10, 11]
      : [0, 2, 1, 0, 3, 2, 4, 6, 5, 4, 7, 6, 8, 10, 9, 8, 11, 10],
  );
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const bridge = new Mesh(geometry, undertray.material);
  bridge.name = `lambo_revuelto_undertray_${side}`;
  bridge.castShadow = undertray.castShadow;
  bridge.receiveShadow = undertray.receiveShadow;
  scene.add(bridge);
  return geometry;
}

export function createLamborghiniRevueltoDoorRig(
  scene: Object3D,
  modelUrl: string,
): VehicleDoorRig | null {
  if (!LAMBORGHINI_REVUELTO_ASSET.test(modelUrl)) return null;

  scene.updateMatrixWorld(true);

  const allMeshes: Mesh[] = [];
  scene.traverse((obj) => {
    if (obj instanceof Mesh) {
      allMeshes.push(obj);
    }
  });

  if (allMeshes.length === 0) return null;

  const ownedMaterials: Material[] = [];
  const ownedGeometries: BufferGeometry[] = [];

  // Polish USDZ CAD materials BEFORE reparenting door meshes so parent.parent.name stays intact
  polishRevueltoMaterials(allMeshes, ownedMaterials);

  const pivotL = new Group();
  pivotL.name = 'lambo_revuelto_door_pivot_L';
  // USDLoader root scenes often carry a unit-conversion scale (e.g. 0.01 cm->m with 100 on child Meshes),
  // so convert measured world hinge coordinates into `scene`'s local space before parenting.
  pivotL.position.copy(scene.worldToLocal(PIVOT_L_POS.clone()));

  const pivotR = new Group();
  pivotR.name = 'lambo_revuelto_door_pivot_R';
  pivotR.position.copy(scene.worldToLocal(PIVOT_R_POS.clone()));

  scene.add(pivotL);
  scene.add(pivotR);
  pivotL.updateMatrixWorld(true);
  pivotR.updateMatrixWorld(true);

  let attachedCount = 0;

  const applyDoubleSide = (mesh: Mesh) => {
    if (!DOOR_PAINT_DOUBLE_SIDE_MESHES.has(mesh.name)) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      if (mat && mat.side !== DoubleSide) {
        mat.side = DoubleSide;
        mat.needsUpdate = true;
      }
    }
  };

  for (const mesh of allMeshes) {
    if (LEFT_DOOR_MESHES.has(mesh.name)) {
      applyDoubleSide(mesh);
      pivotL.attach(mesh);
      attachedCount++;
    } else if (RIGHT_DOOR_MESHES.has(mesh.name)) {
      applyDoubleSide(mesh);
      pivotR.attach(mesh);
      attachedCount++;
    } else if (SYMMETRIC_INNER_DOOR_MESHES.has(mesh.name)) {
      splitSymmetricInnerMesh(mesh, pivotL, pivotR, ownedGeometries);
      attachedCount++;
    } else if (mesh.name === DOOR_SWITCH_ICONS_MESH) {
      splitDoorSwitchIconsMesh(mesh, pivotL, pivotR, ownedGeometries);
      attachedCount++;
    }
  }

  if (attachedCount === 0) {
    pivotL.removeFromParent();
    pivotR.removeFromParent();
    for (const geom of ownedGeometries) geom.dispose();
    for (const mat of ownedMaterials) mat.dispose();
    return null;
  }

  scene.updateMatrixWorld(true);
  const innerCardMesh = allMeshes.find((mesh) => mesh.name === 'Object_188');
  const skinL = allMeshes.find((mesh) => mesh.name === 'Object_550');
  const skinR = allMeshes.find((mesh) => mesh.name === 'Object_548');
  if (innerCardMesh && (skinL || skinR)) {
    const jambMaterial = new MeshPhysicalMaterial({
      name: 'lambo_revuelto_door_jamb_material',
      color: new Color('#14171d'),
      roughness: 0.78,
      metalness: 0.08,
      clearcoat: 0.05,
      clearcoatRoughness: 0.35,
      side: DoubleSide,
    });
    ownedMaterials.push(jambMaterial);
    if (skinL) {
      const jambGeomL = buildConformalDoorJamb(skinL, innerCardMesh, 'L', pivotL, jambMaterial);
      if (jambGeomL) ownedGeometries.push(jambGeomL);
    }
    if (skinR) {
      const jambGeomR = buildConformalDoorJamb(skinR, innerCardMesh, 'R', pivotR, jambMaterial);
      if (jambGeomR) ownedGeometries.push(jambGeomR);
    }
  }

  for (const [side, name] of [['L', 'Object_497'], ['R', 'Object_496']] as const) {
    const undertray = allMeshes.find((mesh) => mesh.name === name);
    if (undertray) ownedGeometries.push(bridgeUndertrayGap(scene, undertray, side));
  }

  let currentAngle = 0;

  const applyAngle = (angle: number) => {
    pivotL.quaternion.setFromAxisAngle(AXIS_L, angle);
    pivotR.quaternion.setFromAxisAngle(AXIS_R, angle);
  };

  return {
    step(doorsOpen: boolean, delta: number, reducedMotion: boolean) {
      const targetAngle = doorsOpen ? SCISSOR_LIFT_ANGLE : 0;
      if (reducedMotion) {
        currentAngle = targetAngle;
      } else {
        const dt = Math.min(delta, 0.1);
        const alpha = 1 - Math.exp(-6.5 * dt);
        currentAngle = MathUtils.lerp(currentAngle, targetAngle, alpha);
        if (Math.abs(currentAngle - targetAngle) < 0.0005) {
          currentAngle = targetAngle;
        }
      }
      applyAngle(currentAngle);
    },
    dispose() {
      for (const geom of ownedGeometries) {
        geom.dispose();
      }
      for (const mat of ownedMaterials) {
        mat.dispose();
      }
    },
  };
}
