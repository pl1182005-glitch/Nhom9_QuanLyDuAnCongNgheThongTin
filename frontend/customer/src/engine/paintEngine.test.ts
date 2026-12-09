import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  cloneAndPrepareMaterials,
  isConstantPlaceholderTexture,
  normalizeSemanticRole,
  resolveAutomotivePaintTarget,
  stepPaintInterpolation,
  stepVehiclePaintInterpolation,
  stepWheelRimInterpolation,
} from './paintEngine';

function createSizedTexture(width: number, height: number): THREE.Texture {
  const tex = new THREE.Texture();
  tex.image = { width, height };
  return tex;
}

describe('AUTO360 Customer 3D Paint Engine', () => {
  it('normalizes PascalCase SQL Server SemanticRole values into runtime roles', () => {
    expect(normalizeSemanticRole('BodyPaint')).toBe('BODY_PAINT');
    expect(normalizeSemanticRole('BODY_PAINT')).toBe('BODY_PAINT');
    expect(normalizeSemanticRole('BrakeCaliper')).toBe('BRAKE_CALIPER');
    expect(normalizeSemanticRole('WheelRim')).toBe('WHEEL_RIM');
    expect(normalizeSemanticRole('SeatLeather')).toBe('SEAT_LEATHER');
    expect(normalizeSemanticRole('UnknownRole')).toBeNull();
  });

  it('clones materials without mutating shared source material and interpolates smoothly', () => {
    const sharedMat = new THREE.MeshStandardMaterial({ name: 'Mat_BodyPaint', color: '#D71920' });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), sharedMat);
    const group = new THREE.Group();
    group.add(mesh);

    const { roleMaterials } = cloneAndPrepareMaterials(group, [
      { semanticRole: 'BodyPaint', targetMaterialPattern: 'Mat_BodyPaint', useRegex: false },
    ]);

    expect(roleMaterials.BODY_PAINT).toHaveLength(1);
    const cloned = roleMaterials.BODY_PAINT[0];
    expect(cloned).not.toBe(sharedMat);

    // Step smooth Matte interpolation
    stepPaintInterpolation(cloned, { hexColor: '#2D3138', finish: 'Matte' }, 0.016, false);
    // Source shared material stays completely untouched!
    expect(sharedMat.color.getHexString()).toBe('d71920');
    // Cloned material moved partially toward target without instant jump
    expect(cloned.color.getHexString()).not.toBe('d71920');
    expect(cloned.color.getHexString()).not.toBe('2d3138');

    // Reduced motion snaps immediately with calibrated Pearl parameters
    const converged = stepPaintInterpolation(cloned, { hexColor: '#ECEEF1', finish: 'Pearl' }, 0.016, true);
    expect(converged).toBe(true);
    expect(cloned.clearcoat).toBe(1.0);
    expect(cloned.sheen).toBe(0.45);
    expect(cloned.iridescence).toBeGreaterThan(0.2);
    expect(cloned.metalness).toBeLessThan(0.2);
  });

  it('strips only 1x1 constant placeholder maps and preserves high-resolution detail textures per asset', () => {
    const aoMap512 = createSizedTexture(512, 512);
    const normalMap512 = createSizedTexture(512, 512);
    const roughMap512 = createSizedTexture(512, 512);
    const chipMetal1x1 = createSizedTexture(1, 1);
    const chipRough1x1 = createSizedTexture(1, 1);
    const chipLeatherColor1x1 = createSizedTexture(1, 1);

    expect(isConstantPlaceholderTexture(chipMetal1x1)).toBe(true);
    expect(isConstantPlaceholderTexture(aoMap512)).toBe(false);

    // USDZ body mesh: 1x1 metal/roughness chips should clear, 512x512 AO stays
    const bodyMat = new THREE.MeshPhysicalMaterial({
      name: '',
      color: '#858370',
      metalness: 1,
      roughness: 1,
      aoMap: aoMap512,
      metalnessMap: chipMetal1x1,
      roughnessMap: chipRough1x1,
    });
    const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), bodyMat);
    bodyMesh.name = 'body_all_body_main_0';

    // Asset with REAL 512x512 roughness map on body paint must NOT lose it!
    const detailedBodyMat = new THREE.MeshPhysicalMaterial({
      name: 'Mat_DetailedBody',
      color: '#ffffff',
      roughnessMap: roughMap512,
      aoMap: aoMap512,
    });
    const detailedBodyMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), detailedBodyMat);

    // USDZ leather mesh: 1x1 dark baseColor chip clears so Bordeaux/Cognac show, 512x512 perforated normal & roughness stay!
    const leatherMat = new THREE.MeshPhysicalMaterial({
      name: '',
      color: '#ffffff',
      map: chipLeatherColor1x1,
      metalnessMap: chipMetal1x1,
      roughnessMap: roughMap512,
      normalMap: normalMap512,
    });
    const leatherMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), leatherMat);
    leatherMesh.name = 'leather_all_leather_perforated_0';

    const headlightMat = new THREE.MeshPhysicalMaterial({
      name: '',
      color: '#323232',
      emissive: '#000000',
    });
    const headlightMesh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), headlightMat);
    headlightMesh.name = 'headlights_flash_lights_0';

    const group = new THREE.Group();
    group.add(bodyMesh, detailedBodyMesh, leatherMesh, headlightMesh);

    const { roleMaterials } = cloneAndPrepareMaterials(group, [
      { semanticRole: 'BodyPaint', targetMaterialPattern: 'body_main|Mat_DetailedBody', useRegex: true },
      { semanticRole: 'SeatLeather', targetMaterialPattern: 'leather_perforated', useRegex: true },
      { semanticRole: 'Headlight', targetMaterialPattern: 'headlights_flash_lights', useRegex: true },
    ]);

    expect(roleMaterials.BODY_PAINT).toHaveLength(2);
    expect(roleMaterials.BODY_PAINT[0].aoMap).toBe(aoMap512);
    expect(roleMaterials.BODY_PAINT[0].metalnessMap).toBeNull();
    expect(roleMaterials.BODY_PAINT[0].roughnessMap).toBeNull();
    expect(roleMaterials.BODY_PAINT[1].roughnessMap).toBe(roughMap512);
    // Source USDZ material remains untouched
    expect(bodyMat.metalnessMap).toBe(chipMetal1x1);

    expect(roleMaterials.SEAT_LEATHER).toHaveLength(1);
    expect(roleMaterials.SEAT_LEATHER[0].map).toBeNull();
    expect(roleMaterials.SEAT_LEATHER[0].normalMap).toBe(normalMap512);
    expect(roleMaterials.SEAT_LEATHER[0].roughnessMap).toBe(roughMap512);
    expect(leatherMat.map).toBe(chipLeatherColor1x1);

    expect(roleMaterials.HEADLIGHT).toHaveLength(1);
    expect(roleMaterials.HEADLIGHT[0].emissive.getHex()).not.toBe(0x000000);
  });

  it('calibrates distinct automotive finishes and Satin vs Metallic alloy rims', () => {
    const glossy = resolveAutomotivePaintTarget({ hexColor: '#111317', finish: 'Glossy' });
    const redMet = resolveAutomotivePaintTarget({ hexColor: '#D71920', finish: 'Metallic' });
    const silverMet = resolveAutomotivePaintTarget({ hexColor: '#9EA5AE', finish: 'Metallic' });
    const pearl = resolveAutomotivePaintTarget({ hexColor: '#ECEEF1', finish: 'Pearl' });
    const matte = resolveAutomotivePaintTarget({ hexColor: '#2D3138', finish: 'Matte' });

    // Distinct finish separation
    expect(glossy.metalness).toBeLessThan(0.15);
    expect(glossy.clearcoatRoughness).toBeLessThan(0.05);

    expect(silverMet.metalness).toBeLessThan(0.6); // avoids bare chrome mirror
    expect(redMet.metalness).toBeGreaterThan(0.35);
    expect(redMet.metalness).toBeLessThan(0.55);

    expect(pearl.metalness).toBeLessThan(0.2);
    expect(pearl.iridescence).toBeGreaterThan(0.2);
    expect(pearl.envMapIntensity).toBeLessThan(0.9); // preserves white crease detail

    expect(matte.roughness).toBeGreaterThan(0.42);
    expect(matte.clearcoat).toBeLessThan(0.25);
    expect(matte.clearcoatRoughness).toBeGreaterThan(0.35);

    // Rim satin vs metallic differentiation
    const rimMat = new THREE.MeshPhysicalMaterial();
    stepWheelRimInterpolation(rimMat, '#1E2025', 0.016, true);
    const satinRoughness = rimMat.roughness;
    stepWheelRimInterpolation(rimMat, '#C2C6CD', 0.016, true);
    const alloyRoughness = rimMat.roughness;
    expect(satinRoughness).toBeGreaterThan(alloyRoughness + 0.1);
  });

  it('matches Sketchfab USDZ ancestor prim names for generic Object_NNN meshes while excluding glass/trim', () => {
    const ao512 = createSizedTexture(512, 512);
    const chip1x1 = createSizedTexture(1, 1);
    const emissive512 = createSizedTexture(512, 512);

    const root = new THREE.Group();

    const makeUsdBranch = (grandparentName: string, meshName: string, mat: THREE.Material) => {
      const gp = new THREE.Group();
      gp.name = grandparentName;
      const parent = new THREE.Group();
      parent.name = 'Object_600';
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
      mesh.name = meshName;
      parent.add(mesh);
      gp.add(parent);
      root.add(gp);
      return mesh;
    };

    const bodyMat = new THREE.MeshPhysicalMaterial({
      name: '',
      color: '#aeaeae',
      aoMap: ao512,
      metalnessMap: chip1x1,
      roughnessMap: chip1x1,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({ name: '', transparent: true, opacity: 0.4 });
    const trimMat = new THREE.MeshPhysicalMaterial({ name: '', color: '#111111' });
    const caliperMat = new THREE.MeshPhysicalMaterial({ name: '', color: '#a20000', aoMap: ao512, roughnessMap: chip1x1 });
    const emissiveMat = new THREE.MeshPhysicalMaterial({ name: '', emissive: '#000000', emissiveMap: emissive512 });

    makeUsdBranch('m4_body_Mesh_0_car_body_m4_car_body1_0_430', 'Object_199', bodyMat);
    makeUsdBranch('m4_body_Mesh_0_car_body_m4_car_glass1_0_431', 'Object_200', glassMat);
    makeUsdBranch('m4_bodykit_Mesh_1_car_bodykit_m4_car_bodykit_plast1_0_426', 'Object_201', trimMat);
    makeUsdBranch('brake_pad_front_red_caliper_0_440', 'Object_205', caliperMat);
    makeUsdBranch('m4_body_Mesh_0_car_body_m4_car_emissive1_0_437', 'Object_206', emissiveMat);

    const { roleMaterials } = cloneAndPrepareMaterials(root, [
      { semanticRole: 'BodyPaint', targetMaterialPattern: 'm4_car_(?:body1|bodykit1|hood1)_0', useRegex: true },
      { semanticRole: 'BrakeCaliper', targetMaterialPattern: 'red_caliper_0', useRegex: true },
      { semanticRole: 'Headlight', targetMaterialPattern: 'm4_car_emissive1_0', useRegex: true },
    ]);

    expect(roleMaterials.BODY_PAINT).toHaveLength(1);
    expect(roleMaterials.BODY_PAINT[0].aoMap).toBe(ao512);
    expect(roleMaterials.BODY_PAINT[0].metalnessMap).toBeNull();
    expect(roleMaterials.BRAKE_CALIPER).toHaveLength(1);
    expect(roleMaterials.HEADLIGHT).toHaveLength(1);
    // Preserves white multiplier so multi-color emissiveMap (white DRL + red taillight) keeps true hues
    expect(roleMaterials.HEADLIGHT[0].emissive.getHex()).toBe(0xffffff);
  });

  it('applies defaultHexColor to raw #000000 USDZ WheelRim and SeatLeather materials when unmapped to textures', () => {
    const blackRimMat = new THREE.MeshStandardMaterial({ name: '', color: '#000000' });
    const blackSeatMat = new THREE.MeshStandardMaterial({ name: '', color: '#000000' });

    const root = new THREE.Group();
    const gpRim = new THREE.Group();
    gpRim.name = 'CarPaintBlack_material_374';
    const pRim = new THREE.Group();
    pRim.name = 'Object_500';
    const rimMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), blackRimMat);
    rimMesh.name = 'Object_199';
    pRim.add(rimMesh);
    gpRim.add(pRim);

    const gpSeat = new THREE.Group();
    gpSeat.name = 'PelleNera_material_1629';
    const pSeat = new THREE.Group();
    pSeat.name = 'Object_900';
    const seatMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), blackSeatMat);
    seatMesh.name = 'Object_835';
    pSeat.add(seatMesh);
    gpSeat.add(pSeat);

    root.add(gpRim, gpSeat);

    const { roleMaterials } = cloneAndPrepareMaterials(root, [
      { semanticRole: 'WheelRim', targetMaterialPattern: '^CarPaintBlack_material_374$', useRegex: true, defaultHexColor: '#C2C6CD' },
      { semanticRole: 'SeatLeather', targetMaterialPattern: '^PelleNera_material_1629$', useRegex: true, defaultHexColor: '#232428' },
    ]);

    expect(roleMaterials.WHEEL_RIM).toHaveLength(1);
    expect(roleMaterials.WHEEL_RIM[0].color.getHexString()).toBe('c2c6cd');
    expect(roleMaterials.WHEEL_RIM[0].userData.__auto360Role).toBe('WHEEL_RIM');
    expect(roleMaterials.SEAT_LEATHER).toHaveLength(1);
    expect(roleMaterials.SEAT_LEATHER[0].color.getHexString()).toBe('232428');
    expect(blackRimMat.color.getHexString()).toBe('000000');
  });

  it('splits Maybach S680 upper and lower carpaint meshes and interpolates two-tone zones independently', () => {
    const lowerMat = new THREE.MeshStandardMaterial({ name: '', color: '#3b1100' });
    const upperMat = new THREE.MeshStandardMaterial({ name: '', color: '#e7d6b1' });
    const upperTrimMat = new THREE.MeshStandardMaterial({ name: '', color: '#e7d6b1' });

    const root = new THREE.Group();
    const wrap = (groupName: string, leafName: string, mat: THREE.Material) => {
      const grp = new THREE.Group();
      grp.name = groupName;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
      mesh.name = leafName;
      grp.add(mesh);
      root.add(grp);
    };

    wrap('M_M_CarPaint_Max_M_phong4SG1_0', 'Object_10', lowerMat);
    wrap('M_M_CarPaint_Max_M_phong6SG1_0', 'Object_11', upperMat);
    wrap('M_M_CarPaintNormal_Max_M_phong6SG1_0', 'Object_12', upperTrimMat);

    const { roleMaterials, bodyPaintZones } = cloneAndPrepareMaterials(root, [
      { semanticRole: 'BodyPaint', targetMaterialPattern: 'M_M_CarPaint.*_0', useRegex: true },
    ]);

    expect(roleMaterials.BODY_PAINT).toHaveLength(3);
    expect(bodyPaintZones.primary).toHaveLength(1);
    expect(bodyPaintZones.secondary).toHaveLength(2);

    stepVehiclePaintInterpolation(
      roleMaterials,
      bodyPaintZones,
      { hexColor: '#6B1A16', finish: 'Metallic', secondaryHexColor: '#C6B089', secondaryFinish: 'Metallic' },
      0.1,
      true,
    );
    expect(bodyPaintZones.primary[0].color.getHexString()).toBe('6b1a16');
    expect(bodyPaintZones.secondary[0].color.getHexString()).toBe('c6b089');
    expect(bodyPaintZones.secondary[1].color.getHexString()).toBe('c6b089');

    stepVehiclePaintInterpolation(
      roleMaterials,
      bodyPaintZones,
      { hexColor: '#181A1F', finish: 'Metallic', secondaryHexColor: null },
      0.1,
      true,
    );
    for (const mat of roleMaterials.BODY_PAINT) {
      expect(mat.color.getHexString()).toBe('181a1f');
    }
  });
});
