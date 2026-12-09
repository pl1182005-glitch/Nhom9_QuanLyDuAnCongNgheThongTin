import * as THREE from 'three';

const USD_EXTENSION_REGEX = /\.(usdz|usdc|usda|usd)(?:[?#].*)?$/i;
const CHASSIS_ANCHOR_REGEX = /(?:^body_all_body_main|^ao_tire_main_tires)/i;
const REVERSE_FACING_USD_ASSET = /(?:^|\/)audi-rs-etron-gt\.usdz(?:[?#]|$)/i;
const NEG_X_FACING_USD_ASSET = /(?:^|\/)lamborghini-revuelto\.usdz(?:[?#]|$)/i;

export interface NormalizedCarTransform {
  scale: number;
  offset: [number, number, number];
  rotationY: number;
  isChassisAnchored: boolean;
}

export function isUsdModelUrl(url: string): boolean {
  return USD_EXTENSION_REGEX.test(url);
}

/**
 * Computes consistent showroom scale, floor grounding (Y = 0), and forward alignment (+Z)
 * for both GLB and USDZ vehicle assets.
 *
 * When chassis & tire anchor meshes are present (e.g. Porsche 911 Turbo S USDZ with an open
 * door showcasing the interior), the bounding center is derived from the chassis/tires so the
 * open door never pulls the vehicle off the turntable axis.
 */
export function computeNormalizedCarTransform(
  root: THREE.Object3D,
  targetLength = 4.5,
  modelUrl?: string,
): NormalizedCarTransform {
  root.updateMatrixWorld(true);

  const chassisBox = new THREE.Box3();
  let hasChassisAnchors = false;

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && CHASSIS_ANCHOR_REGEX.test(obj.name)) {
      chassisBox.expandByObject(obj);
      hasChassisAnchors = true;
    }
  });

  const fullBox = new THREE.Box3().setFromObject(root);
  const referenceBox = hasChassisAnchors && !chassisBox.isEmpty() ? chassisBox : fullBox;

  if (referenceBox.isEmpty()) {
    return {
      scale: 1,
      offset: [0, 0, 0],
      rotationY: 0,
      isChassisAnchored: false,
    };
  }

  const size = referenceBox.getSize(new THREE.Vector3());
  const center = referenceBox.getCenter(new THREE.Vector3());
  const longestHorizontal = Math.max(size.x, size.z, 0.001);
  const scale = targetLength / longestHorizontal;
  const floorY = Number.isFinite(fullBox.min.y) ? Math.min(referenceBox.min.y, fullBox.min.y) : referenceBox.min.y;

  // Porsche 911 USDZ exports with nose along +X (length X > width Z); rotating -90° around Y aligns front to +Z.
  // Lamborghini Revuelto USDZ exports with nose along -X; rotating +90° around Y aligns front to +Z.
  // Audi RS e-tron GT USDZ exports with nose along -Z; rotating 180° around Y aligns front to +Z.
  const needsQuarterTurn = size.x > size.z * 1.15;
  const needsHalfTurn = !needsQuarterTurn && Boolean(modelUrl && REVERSE_FACING_USD_ASSET.test(modelUrl));
  const quarterTurnAngle =
    modelUrl && NEG_X_FACING_USD_ASSET.test(modelUrl) ? Math.PI / 2 : -Math.PI / 2;

  return {
    scale,
    offset: [-center.x, -floorY, -center.z],
    rotationY: needsQuarterTurn ? quarterTurnAngle : needsHalfTurn ? Math.PI : 0,
    isChassisAnchored: hasChassisAnchors,
  };
}
