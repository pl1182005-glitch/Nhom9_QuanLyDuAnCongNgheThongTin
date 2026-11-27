import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import type { Asset3DMetadata } from '../data/pocOptions';
import {
  cloneAndPrepareMaterials,
  disposeResources,
  stepAccentColorInterpolation,
  stepPaintInterpolation,
  type PaintTargetState,
} from '../engine/paintEngine';

interface CarModelRigProps {
  metadata: Asset3DMetadata;
  paintTarget: PaintTargetState;
  caliperHex: string;
  rimHex: string;
  interiorHex: string;
  showRearWing: boolean;
  headlightsOn: boolean;
  reducedMotion: boolean;
  onModelLoaded: () => void;
}

export function CarModelRig({
  metadata,
  paintTarget,
  caliperHex,
  rimHex,
  interiorHex,
  showRearWing,
  headlightsOn,
  reducedMotion,
  onModelLoaded,
}: CarModelRigProps) {
  const gltf = useGLTF(metadata.glbUrl);
  const paintTargetRef = useRef(paintTarget);
  const caliperRef = useRef(caliperHex);
  const rimRef = useRef(rimHex);
  const interiorRef = useRef(interiorHex);
  const headlightsRef = useRef(headlightsOn);

  paintTargetRef.current = paintTarget;
  caliperRef.current = caliperHex;
  rimRef.current = rimHex;
  interiorRef.current = interiorHex;
  headlightsRef.current = headlightsOn;

  // Clone the scene & mapped materials ONCE per GLB asset load — NEVER on paint changes!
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
      metadata.materialMappings,
    );
    return { clonedScene, roleMaterials, clonedMaterials };
  }, [gltf.scene, metadata.materialMappings]);

  useEffect(() => {
    onModelLoaded();
  }, [prepared, onModelLoaded]);

  // Apply MeshMapping toggles cleanly without reloading GLB
  useEffect(() => {
    const wingRule = metadata.meshMappings.find((m) => m.optionCode === 'EXT_REAR_WING_CARBON');
    if (!wingRule) return;
    prepared.clonedScene.traverse((obj) => {
      if (obj.name.toLowerCase() === wingRule.targetMeshPattern.toLowerCase()) {
        obj.visible = showRearWing;
      }
    });
  }, [prepared.clonedScene, metadata.meshMappings, showRearWing]);

  // Dispose cloned GPU materials cleanly on unmount
  useEffect(() => {
    return () => {
      disposeResources(prepared.clonedMaterials);
    };
  }, [prepared.clonedMaterials]);

  // Smooth frame-by-frame PBR color & finish interpolation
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
    const targetHeadlightIntensity = headlightsRef.current ? 3.2 : 0.08;
    const targetTaillightIntensity = headlightsRef.current ? 2.6 : 0.35;
    const dt = Math.min(delta, 0.1);
    const alpha = reducedMotion ? 1 : 1 - Math.exp(-8 * dt);

    for (const mat of roleMaterials.HEADLIGHT) {
      mat.emissiveIntensity = THREE.MathUtils.lerp(
        mat.emissiveIntensity,
        targetHeadlightIntensity,
        alpha,
      );
    }
    for (const mat of roleMaterials.TAILLIGHT) {
      mat.emissiveIntensity = THREE.MathUtils.lerp(
        mat.emissiveIntensity,
        targetTaillightIntensity,
        alpha,
      );
    }
  });

  return <primitive object={prepared.clonedScene} />;
}
