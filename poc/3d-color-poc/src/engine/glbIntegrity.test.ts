import { describe, expect, it } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { cloneAndPrepareMaterials, stepPaintInterpolation } from './paintEngine';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..', '..', '..', '..');

describe('GLB 2.0 binary asset integrity (storage/models/poc-coupe.glb)', () => {
  const glbPath = path.join(repoRoot, 'storage', 'models', 'poc-coupe.glb');
  const metadataPath = path.join(repoRoot, 'storage', 'models', 'poc-coupe.metadata.json');

  it('exists and starts with valid glTF 2.0 binary header & JSON/BIN chunks', () => {
    expect(fs.existsSync(glbPath)).toBe(true);
    const buf = fs.readFileSync(glbPath);

    // glTF 2.0 binary header: magic="glTF" (0x46546C67), version=2, totalLength=buf.length
    expect(buf.readUInt32LE(0)).toBe(0x46546c67);
    expect(buf.readUInt32LE(4)).toBe(2);
    expect(buf.readUInt32LE(8)).toBe(buf.byteLength);

    // Chunk 0 must be JSON (0x4E4F534A)
    const jsonChunkLen = buf.readUInt32LE(12);
    const jsonChunkType = buf.readUInt32LE(16);
    expect(jsonChunkType).toBe(0x4e4f534a);

    const jsonStr = buf.subarray(20, 20 + jsonChunkLen).toString('utf8').trim();
    const gltf = JSON.parse(jsonStr);

    expect(gltf.asset.version).toBe('2.0');
    expect(gltf.meshes.length).toBeGreaterThanOrEqual(20);

    const materialNames = gltf.materials.map((m: { name: string }) => m.name);
    expect(materialNames).toContain('Mat_BodyPaint');
    expect(materialNames).toContain('Mat_BrakeCaliper');
    expect(materialNames).toContain('Mat_RimMetal');
    expect(materialNames).toContain('Mat_InteriorLeather');
    expect(materialNames).toContain('Mat_Headlight');
    expect(materialNames).toContain('Mat_Taillight');

    const meshNames = gltf.meshes.map((m: { name: string }) => m.name);
    expect(meshNames).toContain('Body_Shell');
    expect(meshNames).toContain('Rear_Wing');

    // Chunk 1 must be BIN\0 (0x004E4942)
    const binHeaderOffset = 20 + jsonChunkLen;
    expect(buf.readUInt32LE(binHeaderOffset + 4)).toBe(0x004e4942);
  });

  it('matches metadata SHA-256 checksum and explicitly flags isPlaceholder = true', () => {
    expect(fs.existsSync(metadataPath)).toBe(true);
    const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
    const buf = fs.readFileSync(glbPath);
    const actualSha256 = crypto.createHash('sha256').update(buf).digest('hex');

    expect(metadata.isPlaceholder).toBe(true);
    expect(metadata.fileSizeBytes).toBe(buf.byteLength);
    expect(metadata.sha256Checksum).toBe(actualSha256);
  });

  it('loads cleanly with Three.js GLTFLoader, maps semantic materials, and interpolates paint without reload', async () => {
    const buf = fs.readFileSync(glbPath);
    const arrayBuffer = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));

    const loader = new GLTFLoader();
    const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
      loader.parse(arrayBuffer, '', resolve, reject);
    });

    const clonedScene = gltf.scene.clone(true);
    const { roleMaterials, clonedMaterials } = cloneAndPrepareMaterials(
      clonedScene,
      metadata.materialMappings,
    );

    expect(roleMaterials.BODY_PAINT.length).toBe(1);
    expect(roleMaterials.BRAKE_CALIPER.length).toBe(1);
    expect(roleMaterials.WHEEL_RIM.length).toBe(1);
    expect(roleMaterials.SEAT_LEATHER.length).toBe(1);
    expect(roleMaterials.HEADLIGHT.length).toBe(1);
    expect(roleMaterials.TAILLIGHT.length).toBe(1);
    expect(clonedMaterials.length).toBe(6);

    const bodyPaint = roleMaterials.BODY_PAINT[0];
    expect(bodyPaint).toBeInstanceOf(THREE.MeshPhysicalMaterial);

    // Verify smooth convergence to Stealth Matte (#2D3138) on the real parsed GLB material
    let converged = false;
    for (let i = 0; i < 90; i++) {
      converged = stepPaintInterpolation(
        bodyPaint,
        { hexColor: '#2D3138', finish: 'Matte' },
        1 / 60,
        false,
      );
    }
    expect(converged).toBe(true);
    expect(bodyPaint.clearcoat).toBeCloseTo(0.12, 2);
  });
});
