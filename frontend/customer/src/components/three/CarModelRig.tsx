import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import type { Asset3DDetailResponse } from '../../services/apiClient';
import {
  cloneAndPrepareMaterials,
  disposeResources,
  stepAccentColorInterpolation,
  stepPaintInterpolation,
  type PaintTargetState,
} from '../../engine/paintEngine';

interface CarModelRigProps {
  asset: Asset3DDetailResponse;
  paintTarget: PaintTargetState;
  caliperHex: string;
  rimHex: string;
  interiorHex: string;
  selectedOptionCodes: Set<string>;
  headlightsOn: boolean;
  reducedMotion: boolean;
  onModelLoaded?: () => void;
}

export function CarModelRig({
  asset,
  paintTarget,
  caliperHex,
  rimHex,
  interiorHex,
  selectedOptionCodes,
  headlightsOn,
  reducedMotion,
  onModelLoaded,
}: CarModelRigProps) {
  const gltf = useGLTF(asset.glbPath);
  const paintTargetRef = useRef(paintTarget);
  const caliperRef = useRef(caliperHex);
  const rimRef = useRef(rimHex);
  const interiorRef = useRef(interiorHex);
  const headlightsRef = useRef(headlightsOn);

  // Sync animation target refs safely inside useEffect (React 19 concurrent-safe)
  useEffect(() => {
    paintTargetRef.current = paintTarget;
    caliperRef.current = caliperHex;
    rimRef.current = rimHex;
    interiorRef.current = interiorHex;
    headlightsRef.current = headlightsOn;
  }, [paintTarget, caliperHex, rimHex, interiorHex, headlightsOn]);

  const prepared = useMemo(() => {
    const clonedScene = gltf.scene.clone(true);
    clonedScene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    const { roleMaterials, clonedMaterials } = cloneAndPrepareMaterials(
      clonedScene,
      asset.materialMappings,
    );
    return { clonedScene, roleMaterials, clonedMaterials };
  }, [gltf.scene, asset.materialMappings]);

  useEffect(() => {
    onModelLoaded?.();
  }, [prepared, onModelLoaded]);

  // Metadata-driven MeshMappings (supports both ToggleVisibility and SwapGroup cleanly)
  useEffect(() => {
    const swapRules = asset.meshMappings.filter((m) => m.actionType === 'SwapGroup');
    const activeSwapSelected = swapRules.some((r) => selectedOptionCodes.has(r.optionCode));

    for (const rule of asset.meshMappings) {
      const shouldShow =
        rule.actionType === 'SwapGroup'
          ? activeSwapSelected
            ? selectedOptionCodes.has(rule.optionCode)
            : rule.defaultVisible
          : selectedOptionCodes.has(rule.optionCode);

      prepared.clonedScene.traverse((obj) => {
        if (obj.name.toLowerCase() === rule.targetMeshPattern.toLowerCase()) {
          obj.visible = shouldShow;
        }
      });
    }
  }, [prepared.clonedScene, asset.meshMappings, selectedOptionCodes]);

  useEffect(() => {
    return () => {
      disposeResources(prepared.clonedMaterials);
    };
  }, [prepared.clonedMaterials]);

  useFrame((_, delta) => {
    const { roleMaterials } = prepared;
    for (const mat of roleMaterials.BODY_PAINT) {
      stepPaintInterpolation(mat, paintTargetRef.current, delta, reducedMotion);
    }
    for (const mat of roleMaterials.BRAKE_CALIPER) {
      stepAccentColorInterpolation(mat, caliperRef.current, delta, reducedMotion);
    }
    for (const mat of roleMaterials.WHEEL_RIM) {
      stepAccentColorInterpolation(mat, rimRef.current, delta, reducedMotion);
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

  return <primitive object={prepared.clonedScene} />;
}
