'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { USDLoader } from 'three/examples/jsm/loaders/USDLoader.js';
import type { Asset3DDetailResponse } from '../../services/apiClient';
import {
  cloneAndPrepareMaterials,
  disposeResources,
  stepAccentColorInterpolation,
  stepVehiclePaintInterpolation,
  stepWheelRimInterpolation,
  type PaintTargetState,
  type SemanticMaterialRole,
} from '../../engine/paintEngine';
import { computeNormalizedCarTransform, isUsdModelUrl } from './porsche/modelUtils';
import { createVehicleDoorRig } from './vehicleDoorRig';

export interface Car3DRuntimeCapabilities {
  supportsDoors: boolean;
  supportsTwoTonePaint?: boolean;
  matchedRoles: SemanticMaterialRole[];
  matchedMeshOptionCodes: string[];
  matchedSwapOptionCodes: string[];
}

interface InspectableCanvasElement extends HTMLCanvasElement {
  __auto360Inspect?: () => unknown;
}

interface CarModelRigProps {
  asset: Asset3DDetailResponse;
  paintTarget: PaintTargetState;
  caliperHex: string;
  rimHex: string;
  interiorHex: string;
  selectedOptionCodes: Set<string>;
  headlightsOn: boolean;
  doorsOpen: boolean;
  reducedMotion: boolean;
  onModelLoaded?: (capabilities: Car3DRuntimeCapabilities) => void;
}

interface CarSceneRigProps extends CarModelRigProps {
  sourceScene: THREE.Object3D;
  normalizeTransform: boolean;
}

function CarSceneRig({
  sourceScene,
  normalizeTransform,
  asset,
  paintTarget,
  caliperHex,
  rimHex,
  interiorHex,
  selectedOptionCodes,
  headlightsOn,
  doorsOpen,
  reducedMotion,
  onModelLoaded,
}: CarSceneRigProps) {
  const paintTargetRef = useRef(paintTarget);
  const caliperRef = useRef(caliperHex);
  const rimRef = useRef(rimHex);
  const interiorRef = useRef(interiorHex);
  const headlightsRef = useRef(headlightsOn);
  const doorsOpenRef = useRef(doorsOpen);
  const { gl } = useThree();

  // Sync animation target refs safely inside useEffect (React 19 concurrent-safe)
  useEffect(() => {
    paintTargetRef.current = paintTarget;
    caliperRef.current = caliperHex;
    rimRef.current = rimHex;
    interiorRef.current = interiorHex;
    headlightsRef.current = headlightsOn;
    doorsOpenRef.current = doorsOpen;
  }, [paintTarget, caliperHex, rimHex, interiorHex, headlightsOn, doorsOpen]);

  const materialMappingsKey = JSON.stringify(asset.materialMappings);
  const meshMappingsKey = JSON.stringify(asset.meshMappings);
  const stableMaterialMappings = useMemo(
    () => JSON.parse(materialMappingsKey) as Asset3DDetailResponse['materialMappings'],
    [materialMappingsKey],
  );
  const stableMeshMappings = useMemo(
    () => JSON.parse(meshMappingsKey) as Asset3DDetailResponse['meshMappings'],
    [meshMappingsKey],
  );

  const prepared = useMemo(() => {
    const clonedScene = sourceScene.clone(true);
    clonedScene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    const { roleMaterials, bodyPaintZones, clonedMaterials } = cloneAndPrepareMaterials(
      clonedScene,
      stableMaterialMappings,
    );
    const doors = createVehicleDoorRig(clonedScene, asset.glbPath);
    const transform = normalizeTransform
      ? computeNormalizedCarTransform(clonedScene, 4.5, asset.glbPath)
      : null;

    const matchedMeshSet = new Set<string>();
    const matchedSwapSet = new Set<string>();
    if (stableMeshMappings.length > 0) {
      const ruleTargets = stableMeshMappings.map((rule) => ({
        rule,
        lower: rule.targetMeshPattern.toLowerCase(),
      }));
      clonedScene.traverse((obj) => {
        const lowerName = obj.name.toLowerCase();
        for (const entry of ruleTargets) {
          if (lowerName === entry.lower) {
            matchedMeshSet.add(entry.rule.optionCode);
            if (entry.rule.actionType === 'SwapGroup') {
              matchedSwapSet.add(entry.rule.optionCode);
            }
          }
        }
      });
    }

    const matchedRoles = (Object.keys(roleMaterials) as SemanticMaterialRole[]).filter(
      (role) => roleMaterials[role].length > 0,
    );

    const capabilities: Car3DRuntimeCapabilities = {
      supportsDoors: Boolean(doors),
      supportsTwoTonePaint:
        bodyPaintZones.primary.length > 0 && bodyPaintZones.secondary.length > 0,
      matchedRoles,
      matchedMeshOptionCodes: Array.from(matchedMeshSet),
      matchedSwapOptionCodes: Array.from(matchedSwapSet),
    };

    return {
      clonedScene,
      roleMaterials,
      bodyPaintZones,
      clonedMaterials,
      doors,
      transform,
      capabilities,
    };
  }, [sourceScene, asset.glbPath, stableMaterialMappings, stableMeshMappings, normalizeTransform]);

  useEffect(() => {
    onModelLoaded?.(prepared.capabilities);
  }, [prepared, onModelLoaded]);

  // Metadata-driven MeshMappings (supports per-group SwapGroup and ToggleVisibility with clean restore)
  useEffect(() => {
    const activeSwapGroups = new Set<string>();
    for (const rule of stableMeshMappings) {
      if (rule.actionType === 'SwapGroup' && selectedOptionCodes.has(rule.optionCode)) {
        activeSwapGroups.add(rule.groupKey ?? 'default');
      }
    }

    for (const rule of stableMeshMappings) {
      const groupKey = rule.groupKey ?? 'default';
      const isSelected = selectedOptionCodes.has(rule.optionCode);
      const shouldShow =
        rule.actionType === 'SwapGroup'
          ? activeSwapGroups.has(groupKey)
            ? isSelected
            : rule.defaultVisible
          : rule.defaultVisible
            ? !isSelected
            : isSelected;

      const targetLower = rule.targetMeshPattern.toLowerCase();
      prepared.clonedScene.traverse((obj) => {
        if (obj.name.toLowerCase() === targetLower) {
          obj.visible = shouldShow;
        }
      });
    }
  }, [prepared.clonedScene, stableMeshMappings, selectedOptionCodes]);

  // Read-only runtime inspection hook for Playwright Three.js scene verification
  useEffect(() => {
    const canvas = gl.domElement as InspectableCanvasElement;
    canvas.__auto360Inspect = () => {
      const roles: Record<string, unknown> = {};
      for (const role of Object.keys(prepared.roleMaterials) as SemanticMaterialRole[]) {
        const mats = prepared.roleMaterials[role];
        const uniqueHexes = Array.from(new Set(mats.map((m) => `#${m.color.getHexString()}`)));
        roles[role] = {
          count: mats.length,
          hexColors: uniqueHexes,
          hasMapCount: mats.filter((m) => Boolean(m.map)).length,
          firstMetalness: mats[0]?.metalness ?? null,
          firstRoughness: mats[0]?.roughness ?? null,
        };
      }

      const meshes = stableMeshMappings.map((rule) => {
        const lower = rule.targetMeshPattern.toLowerCase();
        const states: boolean[] = [];
        prepared.clonedScene.traverse((obj) => {
          if (obj.name.toLowerCase() === lower) {
            states.push(obj.visible);
          }
        });
        return {
          optionCode: rule.optionCode,
          targetMeshPattern: rule.targetMeshPattern,
          actionType: rule.actionType,
          matchedCount: states.length,
          visible: states.length > 0 ? states.every(Boolean) : null,
        };
      });

      const nonMappedCheck: Record<string, string | null> = {};
      prepared.clonedScene.traverse((obj) => {
        if (obj instanceof THREE.Mesh && /plast_leather_all|NeroLowGloss|PelleArancio/i.test(obj.name + '|' + (obj.parent?.parent?.name ?? ''))) {
          const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
          if (mat && 'color' in mat && mat.color instanceof THREE.Color) {
            const key = obj.name;
            if (!(key in nonMappedCheck)) {
              nonMappedCheck[key] = `#${mat.color.getHexString()}`;
            }
          }
        }
      });

      return {
        glbPath: asset.glbPath,
        doorsOpen: doorsOpenRef.current,
        capabilities: prepared.capabilities,
        roles,
        bodyPaintZones: {
          primaryCount: prepared.bodyPaintZones.primary.length,
          secondaryCount: prepared.bodyPaintZones.secondary.length,
          primaryHexes: Array.from(
            new Set(prepared.bodyPaintZones.primary.map((m) => `#${m.color.getHexString()}`)),
          ),
          secondaryHexes: Array.from(
            new Set(prepared.bodyPaintZones.secondary.map((m) => `#${m.color.getHexString()}`)),
          ),
        },
        meshes,
        nonMappedCheck,
      };
    };
    return () => {
      delete canvas.__auto360Inspect;
    };
  }, [gl, asset.glbPath, prepared, stableMeshMappings]);

  useEffect(() => {
    return () => {
      prepared.doors?.dispose?.();
      disposeResources(prepared.clonedMaterials);
    };
  }, [prepared.clonedMaterials, prepared.doors]);

  useFrame((_, delta) => {
    const { roleMaterials, bodyPaintZones } = prepared;
    prepared.doors?.step(doorsOpen, delta, reducedMotion);
    stepVehiclePaintInterpolation(
      roleMaterials,
      bodyPaintZones,
      paintTargetRef.current,
      delta,
      reducedMotion,
    );
    for (const mat of roleMaterials.BRAKE_CALIPER) {
      stepAccentColorInterpolation(mat, caliperRef.current, delta, reducedMotion);
    }
    for (const mat of roleMaterials.WHEEL_RIM) {
      stepWheelRimInterpolation(mat, rimRef.current, delta, reducedMotion);
    }
    for (const mat of roleMaterials.SEAT_LEATHER) {
      stepAccentColorInterpolation(mat, interiorRef.current, delta, reducedMotion);
    }

    const dt = Math.min(delta, 0.1);
    const alpha = reducedMotion ? 1 : 1 - Math.exp(-8 * dt);
    const targetHead = headlightsRef.current ? 3.2 : 0.08;
    const targetTail = headlightsRef.current ? 2.6 : 0.35;

    for (const mat of roleMaterials.HEADLIGHT) {
      mat.emissiveIntensity = THREE.MathUtils.lerp(mat.emissiveIntensity, targetHead, alpha);
    }
    for (const mat of roleMaterials.TAILLIGHT) {
      mat.emissiveIntensity = THREE.MathUtils.lerp(mat.emissiveIntensity, targetTail, alpha);
    }
  });

  if (prepared.transform) {
    return (
      <group rotation={[0, prepared.transform.rotationY, 0]} scale={prepared.transform.scale}>
        <primitive object={prepared.clonedScene} position={prepared.transform.offset} />
      </group>
    );
  }

  return <primitive object={prepared.clonedScene} />;
}

function UsdCarModelRig(props: CarModelRigProps) {
  const usdGroup = useLoader(USDLoader, props.asset.glbPath);
  return <CarSceneRig {...props} sourceScene={usdGroup} normalizeTransform />;
}

function GltfCarModelRig(props: CarModelRigProps) {
  const gltf = useGLTF(props.asset.glbPath, true);
  return <CarSceneRig {...props} sourceScene={gltf.scene} normalizeTransform={false} />;
}

export function CarModelRig(props: CarModelRigProps) {
  if (isUsdModelUrl(props.asset.glbPath)) {
    return <UsdCarModelRig {...props} />;
  }
  return <GltfCarModelRig {...props} />;
}
