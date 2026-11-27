import * as THREE from 'three';

export type PaintFinishType = 'Glossy' | 'Metallic' | 'Matte' | 'Pearl';

export type SemanticMaterialRole =
  | 'BODY_PAINT'
  | 'BRAKE_CALIPER'
  | 'WHEEL_RIM'
  | 'SEAT_LEATHER'
  | 'HEADLIGHT'
  | 'TAILLIGHT';

export interface MaterialMappingRule {
  semanticRole: SemanticMaterialRole;
  targetMaterialPattern: string;
  useRegex: boolean;
}

export interface MeshMappingRule {
  optionCode: string;
  targetMeshPattern: string;
  actionType: 'ToggleVisibility' | 'SwapGroup';
  defaultVisible: boolean;
}

export interface PaintTargetState {
  hexColor: string;
  finish: PaintFinishType;
}

export interface PbrFinishParams {
  metalness: number;
  roughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  sheen: number;
  sheenRoughness: number;
}

export const PAINT_FINISH_PRESETS: Record<PaintFinishType, PbrFinishParams> = {
  Glossy: {
    metalness: 0.15,
    roughness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    sheen: 0.0,
    sheenRoughness: 0.5,
  },
  Metallic: {
    metalness: 0.78,
    roughness: 0.24,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    sheen: 0.0,
    sheenRoughness: 0.5,
  },
  Matte: {
    metalness: 0.45,
    roughness: 0.62,
    clearcoat: 0.12,
    clearcoatRoughness: 0.45,
    sheen: 0.15,
    sheenRoughness: 0.65,
  },
  Pearl: {
    metalness: 0.62,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    sheen: 0.45,
    sheenRoughness: 0.28,
  },
};

export type ResolvedRoleMaterials = Record<SemanticMaterialRole, THREE.MeshPhysicalMaterial[]>;

function matchesPattern(name: string, pattern: string, useRegex: boolean): boolean {
  if (!name) return false;
  if (useRegex) {
    try {
      return new RegExp(pattern, 'i').test(name);
    } catch {
      return false;
    }
  }
  return name.toLowerCase() === pattern.toLowerCase();
}

function upgradeToPhysicalClone(source: THREE.Material): THREE.MeshPhysicalMaterial {
  if (source instanceof THREE.MeshPhysicalMaterial) {
    return source.clone();
  }

  const std = source instanceof THREE.MeshStandardMaterial ? source : null;
  const physical = new THREE.MeshPhysicalMaterial({
    name: source.name,
    color: std ? std.color.clone() : new THREE.Color('#ffffff'),
    metalness: std ? std.metalness : 0.5,
    roughness: std ? std.roughness : 0.3,
    emissive: std ? std.emissive.clone() : new THREE.Color('#000000'),
    emissiveIntensity: std ? std.emissiveIntensity : 1.0,
    transparent: source.transparent,
    opacity: source.opacity,
    side: source.side,
    map: std?.map ?? null,
    normalMap: std?.normalMap ?? null,
    roughnessMap: std?.roughnessMap ?? null,
    metalnessMap: std?.metalnessMap ?? null,
    aoMap: std?.aoMap ?? null,
    clearcoat: 0.85,
    clearcoatRoughness: 0.08,
  });

  return physical;
}

/**
 * Traverses a cloned GLTF scene, clones and upgrades every material matching a semantic
 * mapping into an independent MeshPhysicalMaterial (preventing shared cache mutation),
 * and returns a lookup map by SemanticMaterialRole.
 */
export function cloneAndPrepareMaterials(
  root: THREE.Object3D,
  mappings: MaterialMappingRule[],
): {
  roleMaterials: ResolvedRoleMaterials;
  clonedMaterials: THREE.Material[];
} {
  const roleMaterials: ResolvedRoleMaterials = {
    BODY_PAINT: [],
    BRAKE_CALIPER: [],
    WHEEL_RIM: [],
    SEAT_LEATHER: [],
    HEADLIGHT: [],
    TAILLIGHT: [],
  };

  const clonedByOriginal = new Map<THREE.Material, THREE.MeshPhysicalMaterial>();
  const clonedMaterials: THREE.Material[] = [];

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.material) return;

    const assignCloned = (mat: THREE.Material): THREE.Material => {
      const matchedRule = mappings.find((m) =>
        matchesPattern(mat.name, m.targetMaterialPattern, m.useRegex),
      );
      if (!matchedRule) return mat;

      let cloned = clonedByOriginal.get(mat);
      if (!cloned) {
        cloned = upgradeToPhysicalClone(mat);
        clonedByOriginal.set(mat, cloned);
        clonedMaterials.push(cloned);
        roleMaterials[matchedRule.semanticRole].push(cloned);
      }
      return cloned;
    };

    if (Array.isArray(obj.material)) {
      obj.material = obj.material.map(assignCloned);
    } else {
      obj.material = assignCloned(obj.material);
    }
  });

  return { roleMaterials, clonedMaterials };
}

const tempTargetColor = new THREE.Color();

/**
 * Smoothly interpolates RGB color and PBR clearcoat/roughness/metalness/sheen properties
 * toward the target paint state using framerate-independent exponential damping.
 */
export function stepPaintInterpolation(
  material: THREE.MeshPhysicalMaterial,
  target: PaintTargetState,
  deltaSeconds: number,
  reducedMotion = false,
  lambda = 6.5,
): boolean {
  const preset = PAINT_FINISH_PRESETS[target.finish];
  tempTargetColor.set(target.hexColor);

  if (reducedMotion || deltaSeconds <= 0) {
    material.color.copy(tempTargetColor);
    material.metalness = preset.metalness;
    material.roughness = preset.roughness;
    material.clearcoat = preset.clearcoat;
    material.clearcoatRoughness = preset.clearcoatRoughness;
    material.sheen = preset.sheen;
    material.sheenRoughness = preset.sheenRoughness;
    return true;
  }

  // Clamp delta so background tab switches never overshoot
  const dt = Math.min(deltaSeconds, 0.1);
  const alpha = 1 - Math.exp(-lambda * dt);

  material.color.lerp(tempTargetColor, alpha);
  material.metalness = THREE.MathUtils.lerp(material.metalness, preset.metalness, alpha);
  material.roughness = THREE.MathUtils.lerp(material.roughness, preset.roughness, alpha);
  material.clearcoat = THREE.MathUtils.lerp(material.clearcoat, preset.clearcoat, alpha);
  material.clearcoatRoughness = THREE.MathUtils.lerp(
    material.clearcoatRoughness,
    preset.clearcoatRoughness,
    alpha,
  );
  material.sheen = THREE.MathUtils.lerp(material.sheen, preset.sheen, alpha);
  material.sheenRoughness = THREE.MathUtils.lerp(
    material.sheenRoughness,
    preset.sheenRoughness,
    alpha,
  );

  const colorDiff =
    Math.abs(material.color.r - tempTargetColor.r) +
    Math.abs(material.color.g - tempTargetColor.g) +
    Math.abs(material.color.b - tempTargetColor.b);
  const pbrDiff =
    Math.abs(material.metalness - preset.metalness) +
    Math.abs(material.roughness - preset.roughness) +
    Math.abs(material.clearcoat - preset.clearcoat);

  return colorDiff < 0.002 && pbrDiff < 0.002;
}

/**
 * Smoothly interpolates a single accent color (calipers, rims, interior leather) without reload.
 */
export function stepAccentColorInterpolation(
  material: THREE.MeshPhysicalMaterial,
  hexColor: string,
  deltaSeconds: number,
  reducedMotion = false,
  lambda = 7.0,
): void {
  tempTargetColor.set(hexColor);
  if (reducedMotion || deltaSeconds <= 0) {
    material.color.copy(tempTargetColor);
    return;
  }
  const dt = Math.min(deltaSeconds, 0.1);
  const alpha = 1 - Math.exp(-lambda * dt);
  material.color.lerp(tempTargetColor, alpha);
}

/**
 * Disposes cloned materials and (optionally) geometries & textures to prevent GPU memory leaks.
 */
export function disposeResources(
  clonedMaterials: THREE.Material[],
  rootToDisposeGeometries?: THREE.Object3D,
): void {
  const disposedTextures = new Set<THREE.Texture>();

  const disposeMaterial = (mat: THREE.Material) => {
    for (const value of Object.values(mat)) {
      if (value instanceof THREE.Texture && !disposedTextures.has(value)) {
        value.dispose();
        disposedTextures.add(value);
      }
    }
    mat.dispose();
  };

  for (const mat of clonedMaterials) {
    disposeMaterial(mat);
  }

  if (rootToDisposeGeometries) {
    const disposedGeos = new Set<THREE.BufferGeometry>();
    rootToDisposeGeometries.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.geometry && !disposedGeos.has(obj.geometry)) {
        obj.geometry.dispose();
        disposedGeos.add(obj.geometry);
      }
    });
  }
}
