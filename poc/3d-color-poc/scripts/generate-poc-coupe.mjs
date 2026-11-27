/**
 * AUTO360 Phase 0 – Procedural Sculpted Sports Coupe glTF 2.0 (.glb) Generator
 *
 * Generates a 100% valid, copyright-free glTF 2.0 binary (.glb) technical placeholder model
 * with semantic named meshes and PBR materials (including KHR_materials_clearcoat) so the
 * 3D Rendering Engine & Smooth Color Interpolation can be verified without proprietary assets.
 *
 * Output:
 *  - d:\doanauto360\storage\models\poc-coupe.glb
 *  - d:\doanauto360\storage\models\poc-coupe.metadata.json
 *  - d:\doanauto360\poc\3d-color-poc\public\models\poc-coupe.glb (synced for Vite serving)
 *  - d:\doanauto360\poc\3d-color-poc\public\models\poc-coupe.metadata.json
 */
import * as THREE from 'three';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..', '..', '..');
const storageModelsDir = path.join(repoRoot, 'storage', 'models');
const pocPublicModelsDir = path.join(repoRoot, 'poc', '3d-color-poc', 'public', 'models');

fs.mkdirSync(storageModelsDir, { recursive: true });
fs.mkdirSync(pocPublicModelsDir, { recursive: true });

// ---- Material Definitions (glTF 2.0 PBR + KHR_materials_clearcoat) ----
const materials = [
  {
    name: 'Mat_BodyPaint',
    pbrMetallicRoughness: {
      baseColorFactor: [0.843, 0.098, 0.125, 1.0], // Racing Red #D71920
      metallicFactor: 0.78,
      roughnessFactor: 0.24,
    },
    extensions: {
      KHR_materials_clearcoat: {
        clearcoatFactor: 1.0,
        clearcoatRoughnessFactor: 0.08,
      },
    },
  },
  {
    name: 'Mat_CarbonTrim',
    pbrMetallicRoughness: {
      baseColorFactor: [0.08, 0.085, 0.095, 1.0],
      metallicFactor: 0.35,
      roughnessFactor: 0.36,
    },
  },
  {
    name: 'Mat_CabinGlass',
    pbrMetallicRoughness: {
      baseColorFactor: [0.07, 0.09, 0.12, 0.58],
      metallicFactor: 0.1,
      roughnessFactor: 0.06,
    },
    alphaMode: 'BLEND',
    doubleSided: true,
  },
  {
    name: 'Mat_InteriorLeather',
    pbrMetallicRoughness: {
      baseColorFactor: [0.16, 0.14, 0.13, 1.0],
      metallicFactor: 0.02,
      roughnessFactor: 0.78,
    },
  },
  {
    name: 'Mat_TireRubber',
    pbrMetallicRoughness: {
      baseColorFactor: [0.05, 0.052, 0.056, 1.0],
      metallicFactor: 0.0,
      roughnessFactor: 0.88,
    },
  },
  {
    name: 'Mat_RimMetal',
    pbrMetallicRoughness: {
      baseColorFactor: [0.76, 0.78, 0.81, 1.0],
      metallicFactor: 0.92,
      roughnessFactor: 0.18,
    },
  },
  {
    name: 'Mat_BrakeDisc',
    pbrMetallicRoughness: {
      baseColorFactor: [0.46, 0.48, 0.51, 1.0],
      metallicFactor: 0.85,
      roughnessFactor: 0.35,
    },
  },
  {
    name: 'Mat_BrakeCaliper',
    pbrMetallicRoughness: {
      baseColorFactor: [0.843, 0.098, 0.125, 1.0],
      metallicFactor: 0.45,
      roughnessFactor: 0.26,
    },
  },
  {
    name: 'Mat_Headlight',
    pbrMetallicRoughness: {
      baseColorFactor: [0.95, 0.97, 1.0, 1.0],
      metallicFactor: 0.2,
      roughnessFactor: 0.08,
    },
    emissiveFactor: [0.85, 0.92, 1.0],
  },
  {
    name: 'Mat_Taillight',
    pbrMetallicRoughness: {
      baseColorFactor: [0.75, 0.04, 0.06, 1.0],
      metallicFactor: 0.15,
      roughnessFactor: 0.12,
    },
    emissiveFactor: [0.9, 0.06, 0.08],
  },
];

const MAT = Object.fromEntries(materials.map((m, idx) => [m.name, idx]));

// ---- Geometry Helpers ----
function prepareGeometry(geom, transformMatrix = null) {
  let g = geom.index ? geom.toNonIndexed() : geom.clone();
  if (transformMatrix) {
    g.applyMatrix4(transformMatrix);
  }
  g.computeVertexNormals();
  return g;
}

function mergeNonIndexed(geometries) {
  let totalVerts = 0;
  for (const g of geometries) {
    totalVerts += g.attributes.position.count;
  }
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  let offset = 0;
  for (const g of geometries) {
    const pos = g.attributes.position.array;
    const norm = g.attributes.normal.array;
    positions.set(pos, offset);
    normals.set(norm, offset);
    offset += pos.length;
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return merged;
}

function makeTransform({ pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1] }) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2]));
  m.compose(
    new THREE.Vector3(pos[0], pos[1], pos[2]),
    q,
    new THREE.Vector3(scale[0], scale[1], scale[2]),
  );
  return m;
}

/**
 * Builds a sleek extruded coupe side-profile shape oriented along +Z (forward),
 * centered symmetrically on X = 0, wheels touching Y = 0.
 */
function buildSculptedLowerBody() {
  const shape = new THREE.Shape();
  // Side profile in 2D (x = Z coordinate from rear -2.25 to front +2.25, y = Y height)
  shape.moveTo(-2.22, 0.34);
  shape.lineTo(-2.12, 0.24); // rear diffuser undercut
  shape.lineTo(-1.72, 0.24);
  // rear wheel arch cutout
  shape.absarc(-1.35, 0.36, 0.4, Math.PI, 0, true);
  shape.lineTo(0.95, 0.22); // lower rocker sill
  // front wheel arch cutout
  shape.absarc(1.35, 0.36, 0.4, Math.PI, 0, true);
  shape.lineTo(2.16, 0.24); // front splitter lip
  shape.quadraticCurveTo(2.3, 0.36, 2.24, 0.56); // aerodynamic nose
  shape.quadraticCurveTo(1.85, 0.78, 1.05, 0.84); // hood line
  shape.lineTo(-1.15, 0.9); // beltline shoulder
  shape.quadraticCurveTo(-1.95, 0.92, -2.22, 0.78); // muscular rear deck
  shape.lineTo(-2.26, 0.46);
  shape.closePath();

  const extrude = new THREE.ExtrudeGeometry(shape, {
    depth: 1.72,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.08,
    bevelSegments: 4,
    curveSegments: 20,
  });

  // Extrude is in XY with depth along +Z -> center depth, rotate so X-profile maps to +Z forward
  extrude.translate(0, 0, -0.86);
  const rotY = new THREE.Matrix4().makeRotationY(-Math.PI / 2);
  return prepareGeometry(extrude, rotY);
}

function buildSculptedCabinRoof() {
  const shape = new THREE.Shape();
  shape.moveTo(-1.45, 0.84);
  shape.quadraticCurveTo(-0.78, 1.32, 0.02, 1.3); // fastback coupe apex
  shape.quadraticCurveTo(0.56, 1.28, 1.02, 0.84); // windshield rake
  shape.lineTo(-1.45, 0.84);
  shape.closePath();

  const extrude = new THREE.ExtrudeGeometry(shape, {
    depth: 1.18,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.06,
    bevelSegments: 4,
    curveSegments: 20,
  });
  extrude.translate(0, 0, -0.59);
  const rotY = new THREE.Matrix4().makeRotationY(-Math.PI / 2);
  return prepareGeometry(extrude, rotY);
}

function buildFastbackRoofCap() {
  const shape = new THREE.Shape();
  shape.moveTo(-1.58, 0.88);
  shape.quadraticCurveTo(-0.82, 1.35, -0.02, 1.33);
  shape.lineTo(0.28, 1.26);
  shape.quadraticCurveTo(-0.52, 1.24, -1.25, 0.86);
  shape.closePath();

  const extrude = new THREE.ExtrudeGeometry(shape, {
    depth: 1.12,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.04,
    bevelSegments: 3,
    curveSegments: 16,
  });
  extrude.translate(0, 0, -0.56);
  const rotY = new THREE.Matrix4().makeRotationY(-Math.PI / 2);
  return prepareGeometry(extrude, rotY);
}

function buildFenderHaunches() {
  const parts = [];
  const positions = [
    [-0.92, 0.62, -1.32, 0.22, 0.34, 0.62],
    [0.92, 0.62, -1.32, 0.22, 0.34, 0.62],
    [-0.9, 0.56, 1.34, 0.18, 0.28, 0.56],
    [0.9, 0.56, 1.34, 0.18, 0.28, 0.56],
  ];
  for (const [x, y, z, sx, sy, sz] of positions) {
    const sphere = new THREE.SphereGeometry(1, 18, 12);
    parts.push(prepareGeometry(sphere, makeTransform({ pos: [x, y, z], scale: [sx, sy, sz] })));
  }
  return mergeNonIndexed(parts);
}

function buildWheelSet(xSign, zPos) {
  const wheelX = xSign * 0.89;
  const wheelY = 0.35;
  const rotZ = Math.PI / 2;

  const tire = prepareGeometry(
    new THREE.CylinderGeometry(0.35, 0.35, 0.28, 32),
    makeTransform({ pos: [wheelX, wheelY, zPos], rot: [0, 0, rotZ] }),
  );

  // Multi-spoke rim geometry (outer barrel + center hub + 5 twin spokes)
  const rimParts = [
    prepareGeometry(
      new THREE.CylinderGeometry(0.255, 0.255, 0.29, 28),
      makeTransform({ pos: [wheelX, wheelY, zPos], rot: [0, 0, rotZ] }),
    ),
    prepareGeometry(
      new THREE.CylinderGeometry(0.08, 0.08, 0.305, 16),
      makeTransform({ pos: [wheelX, wheelY, zPos], rot: [0, 0, rotZ] }),
    ),
  ];
  for (let i = 0; i < 5; i++) {
    const angle = (i * Math.PI * 2) / 5;
    const spoke = new THREE.BoxGeometry(0.035, 0.44, 0.045);
    rimParts.push(
      prepareGeometry(
        spoke,
        makeTransform({
          pos: [wheelX + xSign * 0.12, wheelY, zPos],
          rot: [angle, 0, 0],
        }),
      ),
    );
  }
  const rim = mergeNonIndexed(rimParts);

  const disc = prepareGeometry(
    new THREE.CylinderGeometry(0.2, 0.2, 0.05, 24),
    makeTransform({ pos: [wheelX - xSign * 0.03, wheelY, zPos], rot: [0, 0, rotZ] }),
  );

  const caliper = prepareGeometry(
    new THREE.BoxGeometry(0.085, 0.16, 0.11),
    makeTransform({ pos: [wheelX + xSign * 0.02, wheelY + 0.04, zPos - 0.13] }),
  );

  return { tire, rim, disc, caliper };
}

// ---- Assemble All Semantic Nodes ----
const sceneMeshes = [];

// 1. Body shell + muscular haunches + fastback roof
const bodyParts = mergeNonIndexed([
  buildSculptedLowerBody(),
  buildFenderHaunches(),
  buildFastbackRoofCap(),
]);
sceneMeshes.push({ name: 'Body_Shell', materialIndex: MAT.Mat_BodyPaint, geometry: bodyParts });

// 2. Cabin glass greenhouse
sceneMeshes.push({
  name: 'Cabin_Glass',
  materialIndex: MAT.Mat_CabinGlass,
  geometry: buildSculptedCabinRoof(),
});

// 3. Interior Seats & Dashboard (visible through glass & Interior Camera)
const interiorParts = mergeNonIndexed([
  prepareGeometry(new THREE.BoxGeometry(0.46, 0.56, 0.16), makeTransform({ pos: [-0.36, 0.8, -0.32], rot: [-0.24, 0, 0] })),
  prepareGeometry(new THREE.BoxGeometry(0.46, 0.56, 0.16), makeTransform({ pos: [0.36, 0.8, -0.32], rot: [-0.24, 0, 0] })),
  prepareGeometry(new THREE.BoxGeometry(0.46, 0.14, 0.46), makeTransform({ pos: [-0.36, 0.54, -0.08] })),
  prepareGeometry(new THREE.BoxGeometry(0.46, 0.14, 0.46), makeTransform({ pos: [0.36, 0.54, -0.08] })),
  prepareGeometry(new THREE.BoxGeometry(1.22, 0.24, 0.36), makeTransform({ pos: [0, 0.78, 0.62] })),
]);
sceneMeshes.push({
  name: 'Interior_Seats',
  materialIndex: MAT.Mat_InteriorLeather,
  geometry: interiorParts,
});

// 4. Lower Aero Trim (Splitter, Diffuser, Side Skirts)
const aeroTrim = mergeNonIndexed([
  prepareGeometry(new THREE.BoxGeometry(1.92, 0.06, 0.26), makeTransform({ pos: [0, 0.21, 2.22] })),
  prepareGeometry(new THREE.BoxGeometry(1.86, 0.14, 0.24), makeTransform({ pos: [0, 0.24, -2.2] })),
  prepareGeometry(new THREE.BoxGeometry(0.12, 0.08, 1.85), makeTransform({ pos: [-0.94, 0.21, 0] })),
  prepareGeometry(new THREE.BoxGeometry(0.12, 0.08, 1.85), makeTransform({ pos: [0.94, 0.21, 0] })),
]);
sceneMeshes.push({ name: 'Aero_Trim', materialIndex: MAT.Mat_CarbonTrim, geometry: aeroTrim });

// 5. Toggleable Carbon Rear GT Wing (used to verify MeshMapping visibility toggle!)
const rearWing = mergeNonIndexed([
  prepareGeometry(new THREE.BoxGeometry(1.76, 0.045, 0.28), makeTransform({ pos: [0, 1.07, -2.06], rot: [0.1, 0, 0] })),
  prepareGeometry(new THREE.BoxGeometry(0.04, 0.24, 0.18), makeTransform({ pos: [-0.52, 0.94, -2.04] })),
  prepareGeometry(new THREE.BoxGeometry(0.04, 0.24, 0.18), makeTransform({ pos: [0.52, 0.94, -2.04] })),
  prepareGeometry(new THREE.BoxGeometry(0.03, 0.15, 0.32), makeTransform({ pos: [-0.88, 1.07, -2.06] })),
  prepareGeometry(new THREE.BoxGeometry(0.03, 0.15, 0.32), makeTransform({ pos: [0.88, 1.07, -2.06] })),
]);
sceneMeshes.push({ name: 'Rear_Wing', materialIndex: MAT.Mat_CarbonTrim, geometry: rearWing });

// 6. Headlights & Full-width Taillight LED Bar
const headlights = mergeNonIndexed([
  prepareGeometry(new THREE.BoxGeometry(0.42, 0.1, 0.14), makeTransform({ pos: [-0.66, 0.62, 2.18], rot: [0.22, -0.18, 0] })),
  prepareGeometry(new THREE.BoxGeometry(0.42, 0.1, 0.14), makeTransform({ pos: [0.66, 0.62, 2.18], rot: [0.22, 0.18, 0] })),
]);
sceneMeshes.push({ name: 'Headlights', materialIndex: MAT.Mat_Headlight, geometry: headlights });

const taillightBar = prepareGeometry(
  new THREE.BoxGeometry(1.66, 0.065, 0.08),
  makeTransform({ pos: [0, 0.72, -2.25] }),
);
sceneMeshes.push({ name: 'Taillight_Bar', materialIndex: MAT.Mat_Taillight, geometry: taillightBar });

// 7. Four Wheels (Tires, Rims, Discs, Brake Calipers)
const wheelCoords = [
  ['FL', 1, 1.35],
  ['FR', -1, 1.35],
  ['RL', 1, -1.35],
  ['RR', -1, -1.35],
];
for (const [label, xSign, zPos] of wheelCoords) {
  const w = buildWheelSet(xSign, zPos);
  sceneMeshes.push({ name: `Tire_${label}`, materialIndex: MAT.Mat_TireRubber, geometry: w.tire });
  sceneMeshes.push({ name: `Rim_${label}`, materialIndex: MAT.Mat_RimMetal, geometry: w.rim });
  sceneMeshes.push({ name: `BrakeDisc_${label}`, materialIndex: MAT.Mat_BrakeDisc, geometry: w.disc });
  sceneMeshes.push({ name: `BrakeCaliper_${label}`, materialIndex: MAT.Mat_BrakeCaliper, geometry: w.caliper });
}

// ---- Encode into Valid Binary glTF 2.0 (.glb) ----
const binChunks = [];
let binByteOffset = 0;

function align4(n) {
  return (n + 3) & ~3;
}

function appendTypedArray(typedArray) {
  const raw = Buffer.from(typedArray.buffer, typedArray.byteOffset, typedArray.byteLength);
  const paddedLen = align4(raw.byteLength);
  const offset = binByteOffset;
  binChunks.push(raw);
  if (paddedLen > raw.byteLength) {
    binChunks.push(Buffer.alloc(paddedLen - raw.byteLength));
  }
  binByteOffset += paddedLen;
  return { byteOffset: offset, byteLength: raw.byteLength };
}

function computeMinMaxVec3(arr) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < arr.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      if (arr[i + k] < min[k]) min[k] = arr[i + k];
      if (arr[i + k] > max[k]) max[k] = arr[i + k];
    }
  }
  return { min, max };
}

const bufferViews = [];
const accessors = [];
const gltfMeshes = [];
const gltfNodes = [];

for (const item of sceneMeshes) {
  const posArr = new Float32Array(item.geometry.attributes.position.array);
  const normArr = new Float32Array(item.geometry.attributes.normal.array);
  const count = posArr.length / 3;

  const posSlice = appendTypedArray(posArr);
  const posBvIdx = bufferViews.length;
  bufferViews.push({
    buffer: 0,
    byteOffset: posSlice.byteOffset,
    byteLength: posSlice.byteLength,
    target: 34962, // ARRAY_BUFFER
  });
  const { min, max } = computeMinMaxVec3(posArr);
  const posAccIdx = accessors.length;
  accessors.push({
    bufferView: posBvIdx,
    componentType: 5126, // FLOAT
    count,
    type: 'VEC3',
    min,
    max,
  });

  const normSlice = appendTypedArray(normArr);
  const normBvIdx = bufferViews.length;
  bufferViews.push({
    buffer: 0,
    byteOffset: normSlice.byteOffset,
    byteLength: normSlice.byteLength,
    target: 34962,
  });
  const normAccIdx = accessors.length;
  accessors.push({
    bufferView: normBvIdx,
    componentType: 5126,
    count,
    type: 'VEC3',
  });

  const meshIdx = gltfMeshes.length;
  gltfMeshes.push({
    name: item.name,
    primitives: [
      {
        attributes: {
          POSITION: posAccIdx,
          NORMAL: normAccIdx,
        },
        material: item.materialIndex,
      },
    ],
  });

  gltfNodes.push({
    name: item.name,
    mesh: meshIdx,
  });
}

const binBuffer = Buffer.concat(binChunks);

const gltfJson = {
  asset: {
    version: '2.0',
    generator: 'AUTO360 Phase 0 Procedural Coupe GLB Generator',
    copyright: 'AUTO360 Technical Placeholder Model (Copyright-Free)',
  },
  extensionsUsed: ['KHR_materials_clearcoat'],
  scene: 0,
  scenes: [
    {
      name: 'AUTO360_POC_Coupe',
      nodes: gltfNodes.map((_, i) => i),
    },
  ],
  nodes: gltfNodes,
  meshes: gltfMeshes,
  materials,
  accessors,
  bufferViews,
  buffers: [{ byteLength: binBuffer.byteLength }],
};

let jsonBuf = Buffer.from(JSON.stringify(gltfJson), 'utf8');
const jsonPaddedLen = align4(jsonBuf.byteLength);
if (jsonPaddedLen > jsonBuf.byteLength) {
  // glTF 2.0 spec requires JSON chunk padding with ASCII spaces (0x20)
  jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(jsonPaddedLen - jsonBuf.byteLength, 0x20)]);
}

const totalLength = 12 + 8 + jsonBuf.byteLength + 8 + binBuffer.byteLength;
const header = Buffer.alloc(12);
header.writeUInt32LE(0x46546c67, 0); // "glTF"
header.writeUInt32LE(2, 4); // version 2
header.writeUInt32LE(totalLength, 8);

const jsonChunkHeader = Buffer.alloc(8);
jsonChunkHeader.writeUInt32LE(jsonBuf.byteLength, 0);
jsonChunkHeader.writeUInt32LE(0x4e4f534a, 4); // "JSON"

const binChunkHeader = Buffer.alloc(8);
binChunkHeader.writeUInt32LE(binBuffer.byteLength, 0);
binChunkHeader.writeUInt32LE(0x004e4942, 4); // "BIN\0"

const glb = Buffer.concat([header, jsonChunkHeader, jsonBuf, binChunkHeader, binBuffer]);
const sha256 = crypto.createHash('sha256').update(glb).digest('hex');

const storageGlbPath = path.join(storageModelsDir, 'poc-coupe.glb');
const publicGlbPath = path.join(pocPublicModelsDir, 'poc-coupe.glb');
fs.writeFileSync(storageGlbPath, glb);
fs.writeFileSync(publicGlbPath, glb);

const metadata = {
  assetId: 'poc-coupe-v1',
  version: 1,
  isPlaceholder: true,
  licenseNote:
    'Procedural glTF 2.0 binary generated by AUTO360 Phase 0 script — 100% copyright-free technical placeholder.',
  glbPath: 'storage/models/poc-coupe.glb',
  glbUrl: '/models/poc-coupe.glb',
  fallbackImageUrl: '/models/poc-coupe-fallback.svg',
  fileSizeBytes: glb.byteLength,
  sha256Checksum: sha256,
  compressionType: 'None',
  transform: { scale: 1.0, position: [0, 0, 0], rotationY: 0 },
  materialMappings: [
    { semanticRole: 'BODY_PAINT', targetMaterialPattern: 'Mat_BodyPaint', useRegex: false },
    { semanticRole: 'BRAKE_CALIPER', targetMaterialPattern: 'Mat_BrakeCaliper', useRegex: false },
    { semanticRole: 'WHEEL_RIM', targetMaterialPattern: 'Mat_RimMetal', useRegex: false },
    { semanticRole: 'SEAT_LEATHER', targetMaterialPattern: 'Mat_InteriorLeather', useRegex: false },
    { semanticRole: 'HEADLIGHT', targetMaterialPattern: 'Mat_Headlight', useRegex: false },
    { semanticRole: 'TAILLIGHT', targetMaterialPattern: 'Mat_Taillight', useRegex: false },
  ],
  meshMappings: [
    {
      optionCode: 'EXT_REAR_WING_CARBON',
      targetMeshPattern: 'Rear_Wing',
      actionType: 'ToggleVisibility',
      defaultVisible: true,
    },
  ],
  cameraPresets: [
    { code: 'CINEMATIC', label: 'Điện ảnh', position: [4.5, 1.75, 4.6], target: [0, 0.55, 0], fov: 38 },
    { code: 'FRONT', label: 'Phía trước', position: [0, 1.35, 5.4], target: [0, 0.55, 0], fov: 38 },
    { code: 'REAR', label: 'Phía sau', position: [0, 1.45, -5.4], target: [0, 0.55, 0], fov: 38 },
    { code: 'LEFT', label: 'Bên trái', position: [-5.6, 1.35, 0], target: [0, 0.55, 0], fov: 36 },
    { code: 'RIGHT', label: 'Bên phải', position: [5.6, 1.35, 0], target: [0, 0.55, 0], fov: 36 },
    { code: 'WHEELS', label: 'Mâm & Phanh', position: [2.7, 0.72, 2.25], target: [0.85, 0.36, 1.35], fov: 34 },
    { code: 'INTERIOR', label: 'Nội thất', position: [0.35, 1.25, -0.35], target: [0, 0.76, 0.65], fov: 50 },
  ],
};

fs.writeFileSync(
  path.join(storageModelsDir, 'poc-coupe.metadata.json'),
  JSON.stringify(metadata, null, 2),
);
fs.writeFileSync(
  path.join(pocPublicModelsDir, 'poc-coupe.metadata.json'),
  JSON.stringify(metadata, null, 2),
);

console.log(
  `Generated valid glTF 2.0 GLB: ${storageGlbPath} (${glb.byteLength} bytes, ${gltfMeshes.length} meshes, SHA-256: ${sha256.slice(0, 16)}...)`,
);
