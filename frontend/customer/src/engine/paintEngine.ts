import * as THREE from 'three';

export type PaintFinishType = 'Glossy' | 'Metallic' | 'Matte' | 'Pearl';

export type SemanticMaterialRole =
  | 'BODY_PAINT'
  | 'BRAKE_CALIPER'
  | 'WHEEL_RIM'
  | 'SEAT_LEATHER'
  | 'HEADLIGHT'
  | 'TAILLIGHT';

export interface BodyPaintZoneMaterials {
  primary: THREE.MeshPhysicalMaterial[];
  secondary: THREE.MeshPhysicalMaterial[];
}

export interface MaterialMappingRule {
  semanticRole: string;
  targetMaterialPattern: string;
  useRegex: boolean;
  defaultHexColor?: string | null;
}

export interface PaintTargetState {
  hexColor: string;
  finish: PaintFinishType;
  secondaryHexColor?: string | null;
  secondaryFinish?: PaintFinishType | null;
  metalness?: number | null;
  roughness?: number | null;
  clearcoat?: number | null;
  clearcoatRoughness?: number | null;
}

export interface PbrFinishParams {
  metalness: number;
  roughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  sheen: number;
  sheenRoughness: number;
  sheenColor: string;
  iridescence: number;
  iridescenceIOR: number;
  iridescenceThicknessMinimum: number;
  iridescenceThicknessMaximum: number;
  ior: number;
  envMapIntensity: number;
}

/**
 * Physically calibrated multi-layer automotive paint presets designed for neutral studio lighting.
 *
 * - Glossy: solid piano-lacquer basecoat with mirror clearcoat for deep reflections.
 * - Metallic: micro-flake metallic basecoat (0.42–0.48 metalness avoids chrome mirror look while
 *   preserving pigment saturation and crisp crease separation).
 * - Matte: satin/frozen automotive finish with broad, velvety highlight roll-off.
 * - Pearl: low-metalness ceramic basecoat with soft mica sheen + subtle iridescent clearcoat so
 *   bright whites keep panel creases and warm/cool pearlescence without greying out.
 */
export const PAINT_FINISH_PRESETS: Record<PaintFinishType, PbrFinishParams> = {
  Glossy: {
    metalness: 0.06,
    roughness: 0.24,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    sheen: 0.0,
    sheenRoughness: 0.5,
    sheenColor: '#ffffff',
    iridescence: 0.0,
    iridescenceIOR: 1.3,
    iridescenceThicknessMinimum: 100,
    iridescenceThicknessMaximum: 300,
    ior: 1.52,
    envMapIntensity: 1.02,
  },
  Metallic: {
    metalness: 0.44,
    roughness: 0.29,
    clearcoat: 0.96,
    clearcoatRoughness: 0.075,
    sheen: 0.0,
    sheenRoughness: 0.5,
    sheenColor: '#ffffff',
    iridescence: 0.0,
    iridescenceIOR: 1.3,
    iridescenceThicknessMinimum: 100,
    iridescenceThicknessMaximum: 300,
    ior: 1.5,
    envMapIntensity: 0.92,
  },
  Matte: {
    metalness: 0.24,
    roughness: 0.5,
    clearcoat: 0.18,
    clearcoatRoughness: 0.44,
    sheen: 0.24,
    sheenRoughness: 0.56,
    sheenColor: '#8d94a0',
    iridescence: 0.0,
    iridescenceIOR: 1.3,
    iridescenceThicknessMinimum: 100,
    iridescenceThicknessMaximum: 300,
    ior: 1.46,
    envMapIntensity: 0.9,
  },
  Pearl: {
    metalness: 0.1,
    roughness: 0.27,
    clearcoat: 1.0,
    clearcoatRoughness: 0.055,
    sheen: 0.45,
    sheenRoughness: 0.36,
    sheenColor: '#f3f7ff',
    iridescence: 0.28,
    iridescenceIOR: 1.38,
    iridescenceThicknessMinimum: 180,
    iridescenceThicknessMaximum: 380,
    ior: 1.52,
    envMapIntensity: 0.82,
  },
};

export type ResolvedRoleMaterials = Record<SemanticMaterialRole, THREE.MeshPhysicalMaterial[]>;

export function normalizeSemanticRole(raw: string): SemanticMaterialRole | null {
  const key = raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  switch (key) {
    case 'BODYPAINT':
      return 'BODY_PAINT';
    case 'BRAKECALIPER':
      return 'BRAKE_CALIPER';
    case 'WHEELRIM':
      return 'WHEEL_RIM';
    case 'SEATLEATHER':
      return 'SEAT_LEATHER';
    case 'HEADLIGHT':
      return 'HEADLIGHT';
    case 'TAILLIGHT':
      return 'TAILLIGHT';
    default:
      return null;
  }
}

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

/**
 * Detects 1×1 or 2×2 uniform placeholder textures commonly emitted by USD/USDC exporters
 * for scalar metallic/roughness/baseColor constants. Real detailed textures (>2px) return false
 * so normal maps, AO maps, perforated leather grain, and textured GLB/USDZ maps are preserved.
 */
export function isConstantPlaceholderTexture(texture: THREE.Texture | null | undefined): boolean {
  if (!texture) return false;
  const img = texture.image as
    | { width?: number; height?: number; naturalWidth?: number; naturalHeight?: number }
    | undefined
    | null;
  if (!img) return false;
  const width = img.naturalWidth ?? img.width;
  const height = img.naturalHeight ?? img.height;
  if (typeof width !== 'number' || typeof height !== 'number' || width <= 0 || height <= 0) {
    return false;
  }
  return width <= 2 && height <= 2;
}

/**
 * Detects dark-baked albedo maps (for example USDZ black/dark-grey wheel rim textures where
 * luminance < 0.38) that would multiply target metallic/Aurum rim tint toward black if kept.
 */
export function isDarkBakedAlbedoTexture(
  texture: THREE.Texture | null | undefined,
  threshold = 0.38,
): boolean {
  if (!texture || typeof document === 'undefined') return false;
  const img = texture.image as
    | { width?: number; height?: number; naturalWidth?: number; naturalHeight?: number }
    | undefined
    | null;
  if (!img) return false;
  const width = img.naturalWidth ?? img.width;
  const height = img.naturalHeight ?? img.height;
  if (typeof width !== 'number' || typeof height !== 'number' || width <= 2 || height <= 2) {
    return false;
  }
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 16;
    const ctx = canvas.getContext('2d');
    if (!ctx || typeof ctx.drawImage !== 'function') return false;
    ctx.drawImage(img as CanvasImageSource, 0, 0, 16, 16);
    const data = ctx.getImageData(0, 0, 16, 16).data;
    let totalLum = 0;
    let nonGutterCount = 0;
    let fallbackLum = 0;
    const pixelCount = data.length / 4;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      fallbackLum += lum;
      if (r + g + b >= 6) {
        totalLum += lum;
        nonGutterCount++;
      }
    }
    const meanLum = nonGutterCount > 0 ? totalLum / nonGutterCount : fallbackLum / Math.max(1, pixelCount);
    return meanLum < threshold;
  } catch {
    return false;
  }
}

const probeColor = new THREE.Color();
const probeHsl = { h: 0, s: 0, l: 0 };

/**
 * Resolves calibrated automotive PBR parameters for a paint selection.
 * Applies subtle perceptual luminance/saturation compensation so:
 * - High-luminance silver metallic stays fine-flake automotive aluminum rather than bare chrome.
 * - Saturated red & cobalt retain vivid midtone chroma without blowing out highlights.
 * - Bright pearl whites keep visible panel creases without clipping to flat 255 white.
 */
export function resolveAutomotivePaintPbr(target: PaintTargetState): PbrFinishParams {
  const preset = PAINT_FINISH_PRESETS[target.finish] ?? PAINT_FINISH_PRESETS.Metallic;
  probeColor.set(target.hexColor);
  probeColor.getHSL(probeHsl);

  let metalness = target.metalness ?? preset.metalness;
  let roughness = target.roughness ?? preset.roughness;
  let clearcoat = target.clearcoat ?? preset.clearcoat;
  let clearcoatRoughness = target.clearcoatRoughness ?? preset.clearcoatRoughness;
  let envMapIntensity = preset.envMapIntensity;

  if (target.finish === 'Metallic' && target.metalness == null && target.roughness == null) {
    // Low-saturation bright metallic (e.g. Titanium Silver #9EA5AE): keep fine metallic grain, avoid mirror chrome
    if (probeHsl.s < 0.16 && probeHsl.l > 0.45) {
      metalness = 0.46;
      roughness = 0.33;
      clearcoat = 0.9;
      clearcoatRoughness = 0.085;
      envMapIntensity = 0.86;
    } else if (probeHsl.s > 0.5) {
      // Vivid motorsport hues (Racing Red #D71920, Cobalt Blue #15428B): preserve deep basecoat chroma + crisp clearcoat
      metalness = 0.38;
      roughness = 0.28;
      clearcoat = 0.98;
      clearcoatRoughness = 0.065;
      envMapIntensity = 0.94;
    }
  } else if (target.finish === 'Pearl' && probeHsl.l > 0.72) {
    // High-luminance pearl white: protect highlight roll-off so hood & fender creases stay readable
    envMapIntensity = 0.8;
  }

  return {
    ...preset,
    metalness,
    roughness,
    clearcoat,
    clearcoatRoughness,
    envMapIntensity,
  };
}

export interface ResolvedAutomotivePaintTarget extends Omit<PbrFinishParams, 'sheenColor'> {
  color: THREE.Color;
  sheenColor: THREE.Color;
}

/**
 * Resolves calibrated automotive PBR parameters and Color objects for a paint selection.
 * Accepts optional scratch THREE.Color instances to avoid per-frame allocations inside useFrame.
 */
export function resolveAutomotivePaintTarget(
  target: PaintTargetState,
  outColor: THREE.Color = new THREE.Color(),
  outSheenColor: THREE.Color = new THREE.Color(),
): ResolvedAutomotivePaintTarget {
  const params = resolveAutomotivePaintPbr(target);
  outColor.set(target.hexColor);
  outSheenColor.set(params.sheenColor);
  return {
    color: outColor,
    metalness: params.metalness,
    roughness: params.roughness,
    clearcoat: params.clearcoat,
    clearcoatRoughness: params.clearcoatRoughness,
    sheen: params.sheen,
    sheenRoughness: params.sheenRoughness,
    sheenColor: outSheenColor,
    iridescence: params.iridescence,
    iridescenceIOR: params.iridescenceIOR,
    iridescenceThicknessMinimum: params.iridescenceThicknessMinimum,
    iridescenceThicknessMaximum: params.iridescenceThicknessMaximum,
    ior: params.ior,
    envMapIntensity: params.envMapIntensity,
  };
}

function upgradeToPhysicalClone(source: THREE.Material): THREE.MeshPhysicalMaterial {
  if (source instanceof THREE.MeshPhysicalMaterial) {
    return source.clone();
  }
  const std = source instanceof THREE.MeshStandardMaterial ? source : null;
  return new THREE.MeshPhysicalMaterial({
    name: source.name,
    color: std ? std.color.clone() : new THREE.Color('#ffffff'),
    metalness: std ? std.metalness : 0.5,
    roughness: std ? std.roughness : 0.3,
    emissive: std ? std.emissive.clone() : new THREE.Color('#000000'),
    emissiveIntensity: std ? std.emissiveIntensity : 1.0,
    emissiveMap: std?.emissiveMap ?? null,
    transparent: source.transparent,
    opacity: source.opacity,
    side: source.side,
    map: std?.map ?? null,
    normalMap: std?.normalMap ?? null,
    roughnessMap: std?.roughnessMap ?? null,
    metalnessMap: std?.metalnessMap ?? null,
    aoMap: std?.aoMap ?? null,
    aoMapIntensity: std?.aoMapIntensity ?? 1.0,
    clearcoat: 0.85,
    clearcoatRoughness: 0.08,
  });
}

function prepareMaterialForRole(
  cloned: THREE.MeshPhysicalMaterial,
  role: SemanticMaterialRole,
  defaultHexColor?: string | null,
): void {
  let dirty = false;

  if (role === 'BODY_PAINT') {
    // Strip ONLY 1x1 constant maps emitted by USDZ exporters; keep real multi-pixel textures & AO maps intact
    if (isConstantPlaceholderTexture(cloned.metalnessMap)) {
      cloned.metalnessMap = null;
      dirty = true;
    }
    if (isConstantPlaceholderTexture(cloned.roughnessMap)) {
      cloned.roughnessMap = null;
      dirty = true;
    }
    if (isConstantPlaceholderTexture(cloned.map)) {
      cloned.map = null;
      dirty = true;
    }
    if (cloned.aoMap) {
      // Soften overly dark baked AO slightly so lower rocker panels & creases stay sculptural
      cloned.aoMapIntensity = Math.min(cloned.aoMapIntensity, 0.88);
    }
    cloned.ior = 1.5;
    cloned.specularIntensity = 1.0;
  } else if (role === 'BRAKE_CALIPER') {
    if (isConstantPlaceholderTexture(cloned.metalnessMap)) {
      cloned.metalnessMap = null;
      dirty = true;
    }
    if (isConstantPlaceholderTexture(cloned.roughnessMap)) {
      cloned.roughnessMap = null;
      dirty = true;
    }
    if (isConstantPlaceholderTexture(cloned.map) || isDarkBakedAlbedoTexture(cloned.map)) {
      cloned.map = null;
      dirty = true;
    }
    if (defaultHexColor && !cloned.map && cloned.color.r + cloned.color.g + cloned.color.b < 0.01) {
      cloned.color.set(defaultHexColor);
    }
    cloned.metalness = 0.28;
    cloned.roughness = 0.28;
    cloned.clearcoat = 0.85;
    cloned.clearcoatRoughness = 0.12;
    cloned.envMapIntensity = 0.95;
  } else if (role === 'WHEEL_RIM') {
    if (isConstantPlaceholderTexture(cloned.metalnessMap)) {
      cloned.metalnessMap = null;
      dirty = true;
    }
    if (isConstantPlaceholderTexture(cloned.roughnessMap)) {
      cloned.roughnessMap = null;
      dirty = true;
    }
    if (isConstantPlaceholderTexture(cloned.map) || isDarkBakedAlbedoTexture(cloned.map)) {
      cloned.map = null;
      dirty = true;
    }
    if (defaultHexColor && !cloned.map && cloned.color.r + cloned.color.g + cloned.color.b < 0.01) {
      cloned.color.set(defaultHexColor);
    }
    cloned.metalness = 0.78;
    cloned.roughness = 0.28;
    cloned.clearcoat = 0.35;
    cloned.clearcoatRoughness = 0.16;
    cloned.envMapIntensity = 1.05;
  } else if (role === 'SEAT_LEATHER') {
    // Remove ONLY 1x1 constant baseColor/metalness placeholders (e.g. leather_int_baseColor 1x1 charcoal)
    // while strictly preserving real 512x512 leather grain roughnessMap & perforated normalMap!
    if (isConstantPlaceholderTexture(cloned.map)) {
      cloned.map = null;
      dirty = true;
    }
    if (isConstantPlaceholderTexture(cloned.metalnessMap)) {
      cloned.metalnessMap = null;
      dirty = true;
    }
    if (isConstantPlaceholderTexture(cloned.roughnessMap)) {
      cloned.roughnessMap = null;
      dirty = true;
    }
    if (defaultHexColor && !cloned.map && cloned.color.r + cloned.color.g + cloned.color.b < 0.01) {
      cloned.color.set(defaultHexColor);
    }
    cloned.metalness = 0.04;
    cloned.roughness = cloned.roughnessMap ? 1.0 : 0.74;
    cloned.clearcoat = 0.04;
    cloned.clearcoatRoughness = 0.65;
    cloned.sheen = 0.18;
    cloned.sheenRoughness = 0.68;
    cloned.envMapIntensity = 0.7;
  } else if (role === 'HEADLIGHT') {
    if (cloned.emissive.getHex() === 0x000000) {
      cloned.emissive.set(cloned.emissiveMap ? '#ffffff' : '#eaf4ff');
    }
  }

  if (dirty) {
    cloned.needsUpdate = true;
  }
}

const GENERIC_USD_MESH_NAME = /^Object_\d+$/i;
const MAYBACH_SECONDARY_PAINT_RE = /^M_M_CarPaint(?:Normal)?_Max_M_phong6SG1_0$/i;

function isSecondaryBodyPaintZone(obj: THREE.Mesh, rule: MaterialMappingRule): boolean {
  if (/secondary|twotone|upper/i.test(rule.semanticRole)) {
    return true;
  }
  if (MAYBACH_SECONDARY_PAINT_RE.test(obj.name)) {
    return true;
  }
  let ancestor: THREE.Object3D | null = obj.parent;
  for (let depth = 0; depth < 2 && ancestor; depth++) {
    if (MAYBACH_SECONDARY_PAINT_RE.test(ancestor.name)) {
      return true;
    }
    ancestor = ancestor.parent;
  }
  return false;
}

function matchesMaterialOrMesh(
  mat: THREE.Material,
  obj: THREE.Mesh,
  pattern: string,
  useRegex: boolean,
): boolean {
  if (matchesPattern(mat.name, pattern, useRegex) || matchesPattern(obj.name, pattern, useRegex)) {
    return true;
  }
  // Sketchfab-exported USDZ scenes parsed by Three.js USDLoader assign empty material names
  // and generic Object_NNN leaf mesh names while placing semantic prim names 1-2 ancestors up.
  if (!mat.name && GENERIC_USD_MESH_NAME.test(obj.name)) {
    let ancestor: THREE.Object3D | null = obj.parent;
    for (let depth = 0; depth < 2 && ancestor; depth++) {
      if (matchesPattern(ancestor.name, pattern, useRegex)) {
        return true;
      }
      ancestor = ancestor.parent;
    }
  }
  return false;
}

export function cloneAndPrepareMaterials(
  root: THREE.Object3D,
  mappings: MaterialMappingRule[],
): {
  roleMaterials: ResolvedRoleMaterials;
  bodyPaintZones: BodyPaintZoneMaterials;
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
  const bodyPaintZones: BodyPaintZoneMaterials = {
    primary: [],
    secondary: [],
  };

  const clonedByKey = new Map<string, THREE.MeshPhysicalMaterial>();
  const clonedMaterials: THREE.Material[] = [];

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.material) return;

    const assignCloned = (mat: THREE.Material): THREE.Material => {
      // Match material.name -> mesh.name -> USDZ ancestor prim name (for generic Object_NNN leaves)
      const matchedRule = mappings.find((m) =>
        matchesMaterialOrMesh(mat, obj, m.targetMaterialPattern, m.useRegex),
      );
      if (!matchedRule) return mat;

      const role = normalizeSemanticRole(matchedRule.semanticRole);
      if (!role) return mat;

      const isSecondaryZone = role === 'BODY_PAINT' && isSecondaryBodyPaintZone(obj, matchedRule);
      const zoneTag = role === 'BODY_PAINT' ? (isSecondaryZone ? '::secondary' : '::primary') : '';
      const cacheKey = `${mat.uuid}::${role}${zoneTag}`;
      let cloned = clonedByKey.get(cacheKey);
      if (!cloned) {
        cloned = upgradeToPhysicalClone(mat);
        cloned.userData = {
          ...cloned.userData,
          __auto360Role: role,
          ...(role === 'BODY_PAINT' ? { __auto360PaintZone: isSecondaryZone ? 'secondary' : 'primary' } : {}),
        };
        prepareMaterialForRole(cloned, role, matchedRule.defaultHexColor);
        clonedByKey.set(cacheKey, cloned);
        clonedMaterials.push(cloned);
        roleMaterials[role].push(cloned);
        if (role === 'BODY_PAINT') {
          if (isSecondaryZone) {
            bodyPaintZones.secondary.push(cloned);
          } else {
            bodyPaintZones.primary.push(cloned);
          }
        }
      }
      return cloned;
    };

    if (Array.isArray(obj.material)) {
      obj.material = obj.material.map(assignCloned);
    } else {
      obj.material = assignCloned(obj.material);
    }
  });

  return { roleMaterials, bodyPaintZones, clonedMaterials };
}

const tempTargetColor = new THREE.Color();
const tempSheenColor = new THREE.Color();

export function stepPaintInterpolation(
  material: THREE.MeshPhysicalMaterial,
  target: PaintTargetState,
  deltaSeconds: number,
  reducedMotion = false,
  lambda = 6.5,
): boolean {
  const params = resolveAutomotivePaintPbr(target);
  tempTargetColor.set(target.hexColor);
  tempSheenColor.set(params.sheenColor);

  material.ior = params.ior;
  material.iridescenceIOR = params.iridescenceIOR;
  material.iridescenceThicknessMinimum = params.iridescenceThicknessMinimum;
  material.iridescenceThicknessMaximum = params.iridescenceThicknessMaximum;

  if (reducedMotion || deltaSeconds <= 0) {
    material.color.copy(tempTargetColor);
    material.metalness = params.metalness;
    material.roughness = params.roughness;
    material.clearcoat = params.clearcoat;
    material.clearcoatRoughness = params.clearcoatRoughness;
    material.sheen = params.sheen;
    material.sheenRoughness = params.sheenRoughness;
    material.sheenColor.copy(tempSheenColor);
    material.iridescence = params.iridescence;
    material.envMapIntensity = params.envMapIntensity;
    return true;
  }

  const dt = Math.min(deltaSeconds, 0.1);
  const alpha = 1 - Math.exp(-lambda * dt);

  material.color.lerp(tempTargetColor, alpha);
  material.metalness = THREE.MathUtils.lerp(material.metalness, params.metalness, alpha);
  material.roughness = THREE.MathUtils.lerp(material.roughness, params.roughness, alpha);
  material.clearcoat = THREE.MathUtils.lerp(material.clearcoat, params.clearcoat, alpha);
  material.clearcoatRoughness = THREE.MathUtils.lerp(
    material.clearcoatRoughness,
    params.clearcoatRoughness,
    alpha,
  );
  material.sheen = THREE.MathUtils.lerp(material.sheen, params.sheen, alpha);
  material.sheenRoughness = THREE.MathUtils.lerp(material.sheenRoughness, params.sheenRoughness, alpha);
  material.sheenColor.lerp(tempSheenColor, alpha);
  material.iridescence = THREE.MathUtils.lerp(material.iridescence, params.iridescence, alpha);
  material.envMapIntensity = THREE.MathUtils.lerp(material.envMapIntensity, params.envMapIntensity, alpha);

  const colorDiff =
    Math.abs(material.color.r - tempTargetColor.r) +
    Math.abs(material.color.g - tempTargetColor.g) +
    Math.abs(material.color.b - tempTargetColor.b);
  const pbrDiff =
    Math.abs(material.metalness - params.metalness) +
    Math.abs(material.roughness - params.roughness) +
    Math.abs(material.clearcoat - params.clearcoat) +
    Math.abs(material.iridescence - params.iridescence);

  return colorDiff < 0.002 && pbrDiff < 0.002;
}

export function stepVehiclePaintInterpolation(
  roleMaterials: ResolvedRoleMaterials,
  bodyPaintZones: BodyPaintZoneMaterials,
  target: PaintTargetState,
  deltaSeconds: number,
  reducedMotion = false,
  lambda = 6.5,
): void {
  if (target.secondaryHexColor && bodyPaintZones.secondary.length > 0) {
    const primaryTarget: PaintTargetState = {
      hexColor: target.hexColor,
      finish: target.finish,
      metalness: target.metalness,
      roughness: target.roughness,
      clearcoat: target.clearcoat,
      clearcoatRoughness: target.clearcoatRoughness,
    };
    const secondaryTarget: PaintTargetState = {
      hexColor: target.secondaryHexColor,
      finish: target.secondaryFinish ?? target.finish,
    };
    for (const mat of bodyPaintZones.primary) {
      stepPaintInterpolation(mat, primaryTarget, deltaSeconds, reducedMotion, lambda);
    }
    for (const mat of bodyPaintZones.secondary) {
      stepPaintInterpolation(mat, secondaryTarget, deltaSeconds, reducedMotion, lambda);
    }
    return;
  }

  for (const mat of roleMaterials.BODY_PAINT) {
    stepPaintInterpolation(mat, target, deltaSeconds, reducedMotion, lambda);
  }
}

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
 * Smoothly updates alloy rim color and satin/forged surface roughness (e.g. Satin Black 21"
 * reads visibly satin while Titanium Silver & Forged Aurum read as crisp metallic alloy).
 */
export function stepWheelRimInterpolation(
  material: THREE.MeshPhysicalMaterial,
  hexColor: string,
  deltaSeconds: number,
  reducedMotion = false,
  lambda = 7.0,
): void {
  tempTargetColor.set(hexColor);
  tempTargetColor.getHSL(probeHsl);
  const isDarkSatin = probeHsl.l < 0.18;
  const targetRoughness = isDarkSatin ? 0.38 : 0.25;
  const targetMetalness = isDarkSatin ? 0.62 : 0.82;

  if (reducedMotion || deltaSeconds <= 0) {
    material.color.copy(tempTargetColor);
    material.roughness = targetRoughness;
    material.metalness = targetMetalness;
    return;
  }

  const dt = Math.min(deltaSeconds, 0.1);
  const alpha = 1 - Math.exp(-lambda * dt);
  material.color.lerp(tempTargetColor, alpha);
  material.roughness = THREE.MathUtils.lerp(material.roughness, targetRoughness, alpha);
  material.metalness = THREE.MathUtils.lerp(material.metalness, targetMetalness, alpha);
}

/**
 * Disposes ONLY the cloned Material instances created per mount.
 * Never disposes shared THREE.Texture objects borrowed from Drei's useGLTF / useLoader cache!
 */
export function disposeResources(clonedMaterials: THREE.Material[]): void {
  for (const mat of clonedMaterials) {
    mat.dispose();
  }
}
