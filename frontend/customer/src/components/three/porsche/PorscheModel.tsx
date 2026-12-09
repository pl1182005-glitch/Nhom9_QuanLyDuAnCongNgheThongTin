'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import { Center, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { USDLoader } from 'three/examples/jsm/loaders/USDLoader.js';
import {
  cloneAndPrepareMaterials,
  isConstantPlaceholderTexture,
  resolveAutomotivePaintTarget,
  type MaterialMappingRule,
  type PaintFinishType,
} from '../../../engine/paintEngine';
import { computeNormalizedCarTransform, isUsdModelUrl } from './modelUtils';
import { createVehicleDoorRig } from '../vehicleDoorRig';

export interface PorscheModelProps {
  /** Path to `.glb`/`.gltf` (Draco-ready) or `.usdz`/`.usdc` 3D model */
  modelUrl?: string;
  /** Optional Catalog metadata rules so the shared showroom viewer drives any vehicle's paint & lights */
  materialMappings?: MaterialMappingRule[];
  /** Target length of the vehicle in Three.js world meters (default 4.5m) */
  targetLength?: number;
  /** Optional real-time exterior paint override hex (null preserves model's factory finish) */
  paintHex?: string | null;
  /** Surface clearcoat/metallic preset applied when customizing exterior paint */
  paintFinish?: PaintFinishType;
  /** Optional upper-zone paint hex for verified two-tone models (e.g. Mercedes-Maybach S680) */
  secondaryPaintHex?: string | null;
  /** Optional finish for the upper two-tone zone */
  secondaryPaintFinish?: PaintFinishType | null;
  /** Honors prefers-reduced-motion by snapping paint changes instead of interpolating */
  reducedMotion?: boolean;
  doorsOpen?: boolean;
  /** Invoked once the 3D scene graph is parsed, aligned, and ready to display */
  onLoaded?: (supportsDoors: boolean) => void;
}

const BODY_PAINT_PATTERN = /(?:body_main|mat_bodypaint|^paint$)/i;
const HEADLIGHT_PATTERN = /(?:headlights_flash_lights|mat_headlight)/i;
const TAILLIGHT_PATTERN = /(?:red_light_back_red_light_main|mat_taillight)/i;

const scratchColor = new THREE.Color();
const scratchSheen = new THREE.Color();

interface PreparedSceneProps {
  sourceScene: THREE.Object3D;
  modelUrl: string;
  materialMappings?: MaterialMappingRule[];
  targetLength: number;
  paintHex: string | null;
  paintFinish: PaintFinishType;
  secondaryPaintHex: string | null;
  secondaryPaintFinish: PaintFinishType | null;
  reducedMotion: boolean;
  doorsOpen: boolean;
  onLoaded?: PorscheModelProps['onLoaded'];
}

function PreparedPorscheScene({
  sourceScene,
  modelUrl,
  materialMappings,
  targetLength,
  paintHex,
  paintFinish,
  secondaryPaintHex,
  secondaryPaintFinish,
  reducedMotion,
  doorsOpen,
  onLoaded,
}: PreparedSceneProps) {
  const paintHexRef = useRef<string | null>(paintHex);
  const paintFinishRef = useRef<PaintFinishType>(paintFinish);
  const secondaryPaintHexRef = useRef<string | null>(secondaryPaintHex);
  const secondaryPaintFinishRef = useRef<PaintFinishType | null>(secondaryPaintFinish);

  useEffect(() => {
    paintHexRef.current = paintHex;
    paintFinishRef.current = paintFinish;
    secondaryPaintHexRef.current = secondaryPaintHex;
    secondaryPaintFinishRef.current = secondaryPaintFinish;
  }, [paintHex, paintFinish, secondaryPaintHex, secondaryPaintFinish]);

  const prepared = useMemo(() => {
    const clonedScene = sourceScene.clone(true);
    let clonedMaterials: THREE.Material[] = [];
    const bodyPaintMaterials: {
      material: THREE.MeshPhysicalMaterial;
      factoryColor: THREE.Color;
      zone: 'primary' | 'secondary';
    }[] = [];

    if (materialMappings && materialMappings.length > 0) {
      clonedScene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
        }
      });
      const mapped = cloneAndPrepareMaterials(clonedScene, materialMappings);
      clonedMaterials = mapped.clonedMaterials;
      const secondarySet = new Set(mapped.bodyPaintZones.secondary);
      for (const mat of mapped.roleMaterials.BODY_PAINT) {
        bodyPaintMaterials.push({
          material: mat,
          factoryColor: mat.color.clone(),
          zone: secondarySet.has(mat) ? 'secondary' : 'primary',
        });
      }
      for (const mat of mapped.roleMaterials.HEADLIGHT) {
        mat.emissiveIntensity = 1.85;
      }
      for (const mat of mapped.roleMaterials.TAILLIGHT) {
        mat.emissiveIntensity = 1.9;
      }
    } else {
      const clonedByOriginal = new Map<THREE.Material, THREE.MeshPhysicalMaterial>();

      clonedScene.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        obj.castShadow = true;
        obj.receiveShadow = true;

        const enhanceMaterial = (mat: THREE.Material): THREE.Material => {
          const keyName = mat.name || obj.name;
          const isBodyPaint = BODY_PAINT_PATTERN.test(keyName);
          const isHeadlight = HEADLIGHT_PATTERN.test(keyName);
          const isTaillight = TAILLIGHT_PATTERN.test(keyName);

          if (!isBodyPaint && !isHeadlight && !isTaillight) {
            return mat;
          }

          const existing = clonedByOriginal.get(mat);
          if (existing) return existing;

          const cloned =
            mat instanceof THREE.MeshPhysicalMaterial
              ? mat.clone()
              : new THREE.MeshPhysicalMaterial({
                  name: mat.name || obj.name,
                  color:
                    mat instanceof THREE.MeshStandardMaterial
                      ? mat.color.clone()
                      : new THREE.Color('#858370'),
                  metalness: mat instanceof THREE.MeshStandardMaterial ? mat.metalness : 0.72,
                  roughness: mat instanceof THREE.MeshStandardMaterial ? mat.roughness : 0.22,
                  aoMap: mat instanceof THREE.MeshStandardMaterial ? mat.aoMap : null,
                  normalMap: mat instanceof THREE.MeshStandardMaterial ? mat.normalMap : null,
                  map: mat instanceof THREE.MeshStandardMaterial ? mat.map : null,
                  emissive:
                    mat instanceof THREE.MeshStandardMaterial
                      ? mat.emissive.clone()
                      : new THREE.Color('#000000'),
                  emissiveMap: mat instanceof THREE.MeshStandardMaterial ? mat.emissiveMap : null,
                  emissiveIntensity:
                    mat instanceof THREE.MeshStandardMaterial ? mat.emissiveIntensity : 1.0,
                });

          if (isBodyPaint) {
            // Strip only constant <=2x2 USDZ scalar-chip maps; preserve real high-res AO/normal/roughness maps
            if (isConstantPlaceholderTexture(cloned.metalnessMap)) cloned.metalnessMap = null;
            if (isConstantPlaceholderTexture(cloned.roughnessMap)) cloned.roughnessMap = null;
            if (isConstantPlaceholderTexture(cloned.map)) cloned.map = null;
            cloned.ior = 1.52;
            cloned.iridescenceThicknessMinimum = 180;
            cloned.iridescenceThicknessMaximum = 380;
            cloned.metalness = 0.48;
            cloned.roughness = 0.28;
            cloned.clearcoat = 1.0;
            cloned.clearcoatRoughness = 0.05;
            cloned.envMapIntensity = 0.96;
            cloned.needsUpdate = true;
            bodyPaintMaterials.push({
              material: cloned,
              factoryColor: cloned.color.clone(),
              zone: 'primary',
            });
          } else if (isHeadlight) {
            if (cloned.emissive.getHex() === 0x000000) {
              cloned.emissive.set('#e8f2ff');
            }
            cloned.emissiveIntensity = 1.8;
          } else if (isTaillight) {
            cloned.emissiveIntensity = 1.9;
          }

          clonedByOriginal.set(mat, cloned);
          clonedMaterials.push(cloned);
          return cloned;
        };

        if (Array.isArray(obj.material)) {
          obj.material = obj.material.map(enhanceMaterial);
        } else if (obj.material) {
          obj.material = enhanceMaterial(obj.material);
        }
      });
    }

    const doors = createVehicleDoorRig(clonedScene, modelUrl);
    const transform = computeNormalizedCarTransform(clonedScene, targetLength, modelUrl);
    return { clonedScene, clonedMaterials, bodyPaintMaterials, doors, transform };
  }, [sourceScene, modelUrl, materialMappings, targetLength]);

  useEffect(() => {
    onLoaded?.(Boolean(prepared.doors));
  }, [prepared, onLoaded]);

  // StrictMode-safe cleanup: dispose ONLY cloned materials & split door geometries, never shared loader assets
  useEffect(() => {
    return () => {
      prepared.doors?.dispose?.();
      for (const mat of prepared.clonedMaterials) {
        mat.dispose();
      }
    };
  }, [prepared.clonedMaterials, prepared.doors]);

  useFrame((_, delta) => {
    prepared.doors?.step(doorsOpen, delta, reducedMotion);
    const targetHex = paintHexRef.current;
    const finish = paintFinishRef.current;
    const targetSecondaryHex = secondaryPaintHexRef.current;
    const targetSecondaryFinish = secondaryPaintFinishRef.current;
    const alpha = reducedMotion ? 1 : 1 - Math.exp(-6.5 * Math.min(delta, 0.1));

    for (const entry of prepared.bodyPaintMaterials) {
      const useSecondary = entry.zone === 'secondary' && Boolean(targetSecondaryHex);
      const zoneHex = useSecondary ? targetSecondaryHex : targetHex;
      const zoneFinish = useSecondary ? (targetSecondaryFinish ?? finish) : finish;
      const resolved = resolveAutomotivePaintTarget(
        {
          hexColor: zoneHex ?? `#${entry.factoryColor.getHexString()}`,
          finish: zoneFinish,
        },
        scratchColor,
        scratchSheen,
      );
      if (reducedMotion) {
        entry.material.color.copy(resolved.color);
        entry.material.metalness = resolved.metalness;
        entry.material.roughness = resolved.roughness;
        entry.material.clearcoat = resolved.clearcoat;
        entry.material.clearcoatRoughness = resolved.clearcoatRoughness;
        entry.material.sheen = resolved.sheen;
        entry.material.sheenRoughness = resolved.sheenRoughness;
        entry.material.sheenColor.copy(resolved.sheenColor);
        entry.material.iridescence = resolved.iridescence;
        entry.material.iridescenceIOR = resolved.iridescenceIOR;
        entry.material.envMapIntensity = resolved.envMapIntensity;
      } else {
        entry.material.color.lerp(resolved.color, alpha);
        entry.material.metalness = THREE.MathUtils.lerp(entry.material.metalness, resolved.metalness, alpha);
        entry.material.roughness = THREE.MathUtils.lerp(entry.material.roughness, resolved.roughness, alpha);
        entry.material.clearcoat = THREE.MathUtils.lerp(entry.material.clearcoat, resolved.clearcoat, alpha);
        entry.material.clearcoatRoughness = THREE.MathUtils.lerp(
          entry.material.clearcoatRoughness,
          resolved.clearcoatRoughness,
          alpha,
        );
        entry.material.sheen = THREE.MathUtils.lerp(entry.material.sheen, resolved.sheen, alpha);
        entry.material.sheenRoughness = THREE.MathUtils.lerp(
          entry.material.sheenRoughness,
          resolved.sheenRoughness,
          alpha,
        );
        entry.material.sheenColor.lerp(resolved.sheenColor, alpha);
        entry.material.iridescence = THREE.MathUtils.lerp(
          entry.material.iridescence,
          resolved.iridescence,
          alpha,
        );
        entry.material.iridescenceIOR = THREE.MathUtils.lerp(
          entry.material.iridescenceIOR,
          resolved.iridescenceIOR,
          alpha,
        );
        entry.material.envMapIntensity = THREE.MathUtils.lerp(
          entry.material.envMapIntensity,
          resolved.envMapIntensity,
          alpha,
        );
      }
    }
  });

  const { scale, offset, rotationY, isChassisAnchored } = prepared.transform;

  // Uses Drei <Center top> for auto floor-grounding; preserves chassis X/Z centerline when an open door is present
  return (
    <Center top disableX={isChassisAnchored} disableZ={isChassisAnchored}>
      <group rotation={[0, rotationY, 0]} scale={scale}>
        <primitive object={prepared.clonedScene} position={offset} />
      </group>
    </Center>
  );
}

function UsdPorscheAsset(props: Omit<PorscheModelProps, 'modelUrl'> & { modelUrl: string }) {
  const usdGroup = useLoader(USDLoader, props.modelUrl);
  return (
    <PreparedPorscheScene
      sourceScene={usdGroup}
      modelUrl={props.modelUrl}
      materialMappings={props.materialMappings}
      targetLength={props.targetLength ?? 4.5}
      paintHex={props.paintHex ?? null}
      paintFinish={props.paintFinish ?? 'Metallic'}
      secondaryPaintHex={props.secondaryPaintHex ?? null}
      secondaryPaintFinish={props.secondaryPaintFinish ?? null}
      reducedMotion={props.reducedMotion ?? false}
      doorsOpen={props.doorsOpen ?? false}
      onLoaded={props.onLoaded}
    />
  );
}

function GltfPorscheAsset(props: Omit<PorscheModelProps, 'modelUrl'> & { modelUrl: string }) {
  // Second parameter `true` enables Drei's Draco decoder automatically for Draco-compressed `.glb` assets
  const gltf = useGLTF(props.modelUrl, true);
  return (
    <PreparedPorscheScene
      sourceScene={gltf.scene}
      modelUrl={props.modelUrl}
      materialMappings={props.materialMappings}
      targetLength={props.targetLength ?? 4.5}
      paintHex={props.paintHex ?? null}
      paintFinish={props.paintFinish ?? 'Metallic'}
      secondaryPaintHex={props.secondaryPaintHex ?? null}
      secondaryPaintFinish={props.secondaryPaintFinish ?? null}
      reducedMotion={props.reducedMotion ?? false}
      doorsOpen={props.doorsOpen ?? false}
      onLoaded={props.onLoaded}
    />
  );
}

export function PorscheModel({
  modelUrl = '/models/porsche-911-turbo-s.usdz',
  materialMappings,
  targetLength = 4.5,
  paintHex = null,
  paintFinish = 'Metallic',
  secondaryPaintHex = null,
  secondaryPaintFinish = null,
  reducedMotion = false,
  doorsOpen = false,
  onLoaded,
}: PorscheModelProps) {
  if (isUsdModelUrl(modelUrl)) {
    return (
      <UsdPorscheAsset
        modelUrl={modelUrl}
        materialMappings={materialMappings}
        targetLength={targetLength}
        paintHex={paintHex}
        paintFinish={paintFinish}
        secondaryPaintHex={secondaryPaintHex}
        secondaryPaintFinish={secondaryPaintFinish}
        reducedMotion={reducedMotion}
        doorsOpen={doorsOpen}
        onLoaded={onLoaded}
      />
    );
  }

  return (
    <GltfPorscheAsset
      modelUrl={modelUrl}
      materialMappings={materialMappings}
      targetLength={targetLength}
      paintHex={paintHex}
      paintFinish={paintFinish}
      secondaryPaintHex={secondaryPaintHex}
      secondaryPaintFinish={secondaryPaintFinish}
      reducedMotion={reducedMotion}
      doorsOpen={doorsOpen}
      onLoaded={onLoaded}
    />
  );
}
