import type { Object3D } from 'three';
import { createPorscheDoorRig } from './porsche/doorRig';
import { createPorscheTaycanDoorRig } from './porsche/porscheTaycanDoorRig';
import { createBmwM4DoorRig, type VehicleDoorRig } from './bmw/bmwDoorRig';
import { createBmwM2DoorRig } from './bmw/bmwM2DoorRig';
import { createBmwM5G90DoorRig } from './bmw/bmwM5G90DoorRig';
import { createMaybachDoorRig } from './mercedes/maybachDoorRig';
import { createMercedesAmgG63DoorRig } from './mercedes/mercedesAmgG63DoorRig';
import { createMercedesAmgSl63DoorRig } from './mercedes/mercedesAmgSl63DoorRig';
import { createAudiRsEtronGtDoorRig } from './audi/audiDoorRig';
import { createAudiRs7DoorRig } from './audi/audiRs7DoorRig';
import { createAudiR8DoorRig } from './audi/audiR8DoorRig';
import { createFerrari296DoorRig } from './ferrari/ferrari296DoorRig';
import { createFerrari12CilindriDoorRig } from './ferrari/ferrari12CilindriDoorRig';
import { createFerrariPurosangueDoorRig } from './ferrari/ferrariPurosangueDoorRig';
import { createLamborghiniRevueltoDoorRig } from './lamborghini/lamborghiniRevueltoDoorRig';
import { createLamborghiniTemerarioDoorRig } from './lamborghini/lamborghiniTemerarioDoorRig';
import { createLamborghiniUrusSeDoorRig } from './lamborghini/lamborghiniUrusSeDoorRig';
import { createToyotaCamryDoorRig } from './toyota/toyotaCamryDoorRig';
import { createToyotaGrSupraDoorRig } from './toyota/toyotaGrSupraDoorRig';
import { createToyotaLandCruiser300DoorRig } from './toyota/toyotaLandCruiser300DoorRig';

/**
 * Dispatches verified vehicle-specific door hinge rigs while keeping each model's
 * geometry and pivot logic completely isolated.
 */
export function createVehicleDoorRig(scene: Object3D, modelUrl: string): VehicleDoorRig | null {
  return (
    createPorscheDoorRig(scene, modelUrl) ??
    createPorscheTaycanDoorRig(scene, modelUrl) ??
    createBmwM4DoorRig(scene, modelUrl) ??
    createBmwM2DoorRig(scene, modelUrl) ??
    createBmwM5G90DoorRig(scene, modelUrl) ??
    createMaybachDoorRig(scene, modelUrl) ??
    createMercedesAmgG63DoorRig(scene, modelUrl) ??
    createMercedesAmgSl63DoorRig(scene, modelUrl) ??
    createAudiRsEtronGtDoorRig(scene, modelUrl) ??
    createAudiRs7DoorRig(scene, modelUrl) ??
    createAudiR8DoorRig(scene, modelUrl) ??
    createFerrari296DoorRig(scene, modelUrl) ??
    createFerrari12CilindriDoorRig(scene, modelUrl) ??
    createFerrariPurosangueDoorRig(scene, modelUrl) ??
    createLamborghiniRevueltoDoorRig(scene, modelUrl) ??
    createLamborghiniTemerarioDoorRig(scene, modelUrl) ??
    createLamborghiniUrusSeDoorRig(scene, modelUrl) ??
    createToyotaCamryDoorRig(scene, modelUrl) ??
    createToyotaGrSupraDoorRig(scene, modelUrl) ??
    createToyotaLandCruiser300DoorRig(scene, modelUrl)
  );
}
