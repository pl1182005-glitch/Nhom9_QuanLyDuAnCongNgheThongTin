import type { PaintFinishType } from '../engine/paintEngine';

export interface CatalogColorSwatch {
  id: string;
  label: string;
  hex: string;
  imageUrl: string;
  finish?: PaintFinishType;
}

export interface VehicleDetailHighlight {
  id: string;
  title: string;
  caption: string;
  badgeLabel: string;
  targetMode: '3d' | 'gallery';
  galleryImageUrl?: string;
  thumbnailUrl?: string;
  camera?: {
    position: [number, number, number];
    target: [number, number, number];
    fov: number;
  };
  openDoors?: boolean;
  swatchId?: string;
}

export interface SignaturePaintPreset {
  id: string;
  label: string;
  hex: string;
  finish: PaintFinishType;
  secondaryHex?: string;
  secondaryFinish?: PaintFinishType;
  isPreviewOnly: true;
  photoUrl?: string;
}

export interface StudioSwatch {
  id: string;
  label: string;
  hex: string | null;
  previewHex: string;
  finish: PaintFinishType;
  secondaryHex?: string | null;
  secondaryPreviewHex?: string | null;
  secondaryFinish?: PaintFinishType | null;
}

export interface CameraViewTuple {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}

export interface VehicleShowroomProfile {
  slug: string;
  supportsTwoTonePaint?: boolean;
  catalogSwatches: readonly CatalogColorSwatch[];
  highlights: readonly VehicleDetailHighlight[];
  signaturePaints: readonly SignaturePaintPreset[];
  preferredBackendPaintOrder: readonly string[];
  studioSwatches: readonly StudioSwatch[];
  initial3DOverviewCamera?: CameraViewTuple;
}

export interface TwoToneZoneColorOption {
  id: string;
  label: string;
  hex: string;
  finish: PaintFinishType;
}

export const MAYBACH_TWO_TONE_UPPER_COLORS: readonly TwoToneZoneColorOption[] = [
  { id: 'upper-champagne-factory', label: 'Vàng Champagne nguyên bản', hex: '#E7D6B1', finish: 'Metallic' },
  { id: 'upper-kalahari-gold', label: 'Vàng Kalahari Gold MANUFAKTUR', hex: '#C6B089', finish: 'Metallic' },
  { id: 'upper-hightech-silver', label: 'Bạc High-Tech Metallic', hex: '#B4BCC6', finish: 'Metallic' },
  { id: 'upper-obsidian-black', label: 'Đen Obsidian Metallic', hex: '#181A1F', finish: 'Metallic' },
];

export const MAYBACH_TWO_TONE_LOWER_COLORS: readonly TwoToneZoneColorOption[] = [
  { id: 'lower-haute-factory', label: 'Nâu Rubellite Trầm nguyên bản', hex: '#3B1100', finish: 'Metallic' },
  { id: 'lower-rubellite-red', label: 'Đỏ Rubellite Ánh Kim', hex: '#6B1A16', finish: 'Metallic' },
  { id: 'lower-nautical-blue', label: 'Xanh Nautical Blue Metallic', hex: '#162C4A', finish: 'Metallic' },
  { id: 'lower-obsidian-black', label: 'Đen Obsidian Metallic', hex: '#181A1F', finish: 'Metallic' },
];

const DEFAULT_BACKEND_PAINT_ORDER = [
  'PAINT_RACING_RED_MET',
  'PAINT_COBALT_MET',
  'PAINT_TITANIUM_MET',
  'PAINT_OBSIDIAN_GLOSS',
  'PAINT_STEALTH_MATTE',
  'PAINT_PLATINUM_PEARL',
] as const;

const PROFILES: Record<string, VehicleShowroomProfile> = {
  // ===========================================================================
  // PORSCHE
  // ===========================================================================
  'porsche-911-carrera': {
    slug: 'porsche-911-carrera',
    catalogSwatches: [
      {
        id: 'crayon-ice',
        label: 'Trắng Xám Crayon',
        hex: '#E5E6E4',
        imageUrl: '/storage/images/porsche/911-carrera/front-three-quarter.webp',
        finish: 'Glossy',
      },
    ],
    highlights: [
      {
        id: '911-wheels',
        title: 'Mâm Carrera & Kẹp phanh Đỏ',
        caption: 'Góc cận mâm rèn và kẹp phanh hiệu năng cao 3D.',
        badgeLabel: 'Góc 3D · Mâm & phanh',
        targetMode: '3d',
        galleryImageUrl: '/storage/images/porsche/911-carrera/wheels.webp',
        thumbnailUrl: '/storage/images/porsche/911-carrera/wheels.webp',
        camera: { position: [2.45, 0.62, 2.02], target: [0.85, 0.36, 1.24], fov: 32 },
      },
      {
        id: '911-cockpit',
        title: 'Khoang lái thể thao Porsche',
        caption: 'Vô-lăng GT Sport kết hợp bảng đồng hồ 5 vòng tròn đặc trưng.',
        badgeLabel: 'Ảnh cận cảnh',
        targetMode: 'gallery',
        galleryImageUrl: '/storage/images/porsche/911-carrera/cockpit.webp',
        thumbnailUrl: '/storage/images/porsche/911-carrera/cockpit.webp',
      },
      {
        id: '911-flyline',
        title: 'Đường mái Flyline 911',
        caption: 'Tỷ lệ coupe động cơ đặt sau không đổi qua nhiều thế hệ.',
        badgeLabel: 'Ảnh cận cảnh',
        targetMode: 'gallery',
        galleryImageUrl: '/storage/images/porsche/911-carrera/side.webp',
        thumbnailUrl: '/storage/images/porsche/911-carrera/side.webp',
      },
    ],
    signaturePaints: [
      { id: 'carmine-red', label: 'Đỏ Đậm Carmine Red', hex: '#9E1B24', finish: 'Glossy', isPreviewOnly: true },
      { id: 'chalk-factory', label: 'Xám Chalk nguyên bản', hex: '#9C9A8A', finish: 'Glossy', isPreviewOnly: true },
      { id: 'gentian-blue', label: 'Xanh Gentian Blue', hex: '#183768', finish: 'Metallic', isPreviewOnly: true },
    ],
    preferredBackendPaintOrder: [
      'PAINT_RACING_RED_MET',
      'PAINT_PLATINUM_PEARL',
      'PAINT_TITANIUM_MET',
      'PAINT_COBALT_MET',
      'PAINT_OBSIDIAN_GLOSS',
      'PAINT_STEALTH_MATTE',
    ],
    studioSwatches: [
      { id: 'carmine-red', label: 'Đỏ Đậm Carmine Red', hex: '#9E1B24', previewHex: '#9E1B24', finish: 'Glossy' },
      { id: 'chalk', label: 'Chalk nguyên bản', hex: null, previewHex: '#9C9A8A', finish: 'Metallic' },
      { id: 'guards-red', label: 'Guards Red', hex: '#C8102E', previewHex: '#C8102E', finish: 'Metallic' },
      { id: 'gt-silver', label: 'GT Silver Metallic', hex: '#AEB5BE', previewHex: '#AEB5BE', finish: 'Metallic' },
      { id: 'gentian-blue', label: 'Gentian Blue', hex: '#183768', previewHex: '#183768', finish: 'Metallic' },
    ],
    initial3DOverviewCamera: { position: [-4.25, 1.48, 4.45], target: [0, 0.52, 0], fov: 36 },
  },

  'porsche-cayenne-coupe': {
    slug: 'porsche-cayenne-coupe',
    catalogSwatches: [
      {
        id: 'quarzite-grey',
        label: 'Xám Ánh Kim Quarzite Grey',
        hex: '#6E7478',
        imageUrl: '/storage/images/porsche/cayenne-coupe/front-three-quarter.webp',
        finish: 'Metallic',
      },
    ],
    highlights: [
      {
        id: 'cayenne-roofline',
        title: 'Đường mái Coupé nhìn ngang',
        caption: 'Ảnh góc ngang làm rõ đường mái vuốt dốc thể thao của Cayenne Coupé.',
        badgeLabel: 'Ảnh cận cảnh · Góc ngang',
        targetMode: 'gallery',
        galleryImageUrl: '/storage/images/porsche/cayenne-coupe/side-driving.webp',
        thumbnailUrl: '/storage/images/porsche/cayenne-coupe/thumbs/side-driving.webp',
      },
      {
        id: 'cayenne-rear',
        title: 'Dải đèn hậu 3D & Đuôi Coupé',
        caption: 'Cụm đèn hậu trải ngang đặc trưng kết hợp cánh gió chủ động.',
        badgeLabel: 'Ảnh cận cảnh',
        targetMode: 'gallery',
        galleryImageUrl: '/storage/images/porsche/cayenne-coupe/rear-three-quarter.webp',
        thumbnailUrl: '/storage/images/porsche/cayenne-coupe/thumbs/rear-three-quarter.webp',
      },
      {
        id: 'cayenne-seats',
        title: 'Ghế thể thao họa tiết Pepita',
        caption: 'Ghế ôm thân người bọc da cao cấp giữ tinh thần di sản Porsche.',
        badgeLabel: 'Ảnh cận cảnh · Nội thất',
        targetMode: 'gallery',
        galleryImageUrl: '/storage/images/porsche/cayenne-coupe/interior-sport-seat.webp',
        thumbnailUrl: '/storage/images/porsche/cayenne-coupe/thumbs/interior-sport-seat.webp',
      },
    ],
    signaturePaints: [
      {
        id: 'quarzite-grey',
        label: 'Xám Ánh Kim Quarzite Grey',
        hex: '#6E7478',
        finish: 'Metallic',
        isPreviewOnly: true,
        photoUrl: '/storage/images/porsche/cayenne-coupe/front-three-quarter.webp',
      },
      {
        id: 'chromite-black',
        label: 'Đen Chromite Metallic',
        hex: '#191C21',
        finish: 'Metallic',
        isPreviewOnly: true,
      },
    ],
    preferredBackendPaintOrder: [
      'PAINT_TITANIUM_MET',
      'PAINT_STEALTH_MATTE',
      'PAINT_OBSIDIAN_GLOSS',
      'PAINT_PLATINUM_PEARL',
      'PAINT_COBALT_MET',
      'PAINT_RACING_RED_MET',
    ],
    studioSwatches: [],
  },

  'porsche-taycan': {
    slug: 'porsche-taycan',
    catalogSwatches: [
      {
        id: 'frozen-blue',
        label: 'Xanh Băng Frozen Blue',
        hex: '#A7BDC7',
        imageUrl: '/storage/images/porsche/taycan/front-three-quarter.webp',
        finish: 'Metallic',
      },
    ],
    highlights: [
      {
        id: 'taycan-taillight',
        title: 'Dải đèn hậu LED toàn chiều rộng',
        caption: 'Góc 3D phía sau làm nổi bật dải đèn hậu kính chữ PORSCHE phát sáng.',
        badgeLabel: 'Góc 3D · Đuôi xe',
        targetMode: '3d',
        galleryImageUrl: '/storage/images/porsche/taycan/rear-three-quarter.webp',
        thumbnailUrl: '/storage/images/porsche/taycan/thumbs/rear-three-quarter.webp',
        camera: { position: [1.58, 1.08, -3.62], target: [0, 0.66, -1.94], fov: 33 },
      },
      {
        id: 'taycan-aero',
        title: 'Mâm khí động học Aero',
        caption: 'Bộ mâm tối ưu luồng gió và tản nhiệt phanh hiệu năng cao.',
        badgeLabel: 'Góc 3D · Mâm & phanh',
        targetMode: '3d',
        galleryImageUrl: '/storage/images/porsche/taycan/wheels-aero.webp',
        thumbnailUrl: '/storage/images/porsche/taycan/thumbs/wheels-aero.webp',
        camera: { position: [2.42, 0.58, 2.08], target: [0.77, 0.33, 1.34], fov: 32 },
      },
      {
        id: 'taycan-charging',
        title: 'Kiến trúc sạc 800V',
        caption: 'Góc chính diện đầu xe Taycan với khe gió Air Curtain đặc trưng.',
        badgeLabel: 'Ảnh cận cảnh',
        targetMode: 'gallery',
        galleryImageUrl: '/storage/images/porsche/taycan/front-charging.webp',
        thumbnailUrl: '/storage/images/porsche/taycan/thumbs/front-charging.webp',
      },
    ],
    signaturePaints: [
      { id: 'frozen-blue', label: 'Xanh Băng Frozen Blue', hex: '#A7BDC7', finish: 'Metallic', isPreviewOnly: true },
      { id: 'purple-sky-factory', label: 'Tím Purple Sky nguyên bản', hex: '#36005B', finish: 'Metallic', isPreviewOnly: true },
      { id: 'carrara-white', label: 'Trắng Carrara Ngọc Trai', hex: '#ECEEF1', finish: 'Pearl', isPreviewOnly: true },
    ],
    preferredBackendPaintOrder: [
      'PAINT_COBALT_MET',
      'PAINT_PLATINUM_PEARL',
      'PAINT_TITANIUM_MET',
      'PAINT_STEALTH_MATTE',
      'PAINT_OBSIDIAN_GLOSS',
      'PAINT_RACING_RED_MET',
    ],
    studioSwatches: [
      { id: 'frozen-blue', label: 'Xanh Băng Frozen Blue', hex: '#A7BDC7', previewHex: '#A7BDC7', finish: 'Metallic' },
      { id: 'purple-sky-factory', label: 'Tím Purple Sky nguyên bản', hex: null, previewHex: '#36005B', finish: 'Metallic' },
      { id: 'carmine-red', label: 'Đỏ Carmine', hex: '#9E1B24', previewHex: '#9E1B24', finish: 'Glossy' },
      { id: 'carrara-white', label: 'Trắng Carrara', hex: '#ECEEF1', previewHex: '#ECEEF1', finish: 'Pearl' },
      { id: 'jet-black', label: 'Đen Jet Black', hex: '#16181D', previewHex: '#16181D', finish: 'Metallic' },
    ],
    initial3DOverviewCamera: { position: [-4.25, 1.48, 4.45], target: [0, 0.52, 0], fov: 36 },
  },

  // ===========================================================================
  // BMW
  // ===========================================================================
  'bmw-m2': {
    slug: 'bmw-m2',
    catalogSwatches: [
      {
        id: 'zandvoort-blue',
        label: 'Xanh Zandvoort Blue',
        hex: '#74B5E6',
        imageUrl: '/storage/images/bmw/m2/exterior-01.webp',
        finish: 'Glossy',
      },
      {
        id: 'java-green',
        label: 'Xanh Java Green',
        hex: '#4E8C22',
        imageUrl: '/storage/images/bmw/m2/exterior-03.webp',
        finish: 'Metallic',
      },
    ],
    highlights: [
      {
        id: 'm2-wheels',
        title: 'Mâm rèn M 930M & Phanh M Compound',
        caption: 'Góc cận mâm hợp kim rèn M thiết kế nan chữ Y và kẹp phanh hiệu năng.',
        badgeLabel: 'Góc 3D · Mâm & phanh',
        targetMode: '3d',
        camera: { position: [2.92, 0.64, 2.18], target: [0.79, 0.34, 1.38], fov: 32 },
      },
      {
        id: 'm2-front',
        title: 'Lưới tản nhiệt nan ngang & Hốc gió vuông',
        caption: 'Thiết kế đầu xe M2 (G87) mở rộng hốc làm mát động cơ S58.',
        badgeLabel: 'Ảnh cận cảnh',
        targetMode: 'gallery',
        galleryImageUrl: '/storage/images/bmw/m2/exterior-02.webp',
        thumbnailUrl: '/storage/images/bmw/m2/thumbs/exterior-02.webp',
      },
      {
        id: 'm2-cockpit',
        title: 'Vô-lăng M Alcantara & BMW Curved Display',
        caption: 'Khoang lái thể thao đánh dấu đỏ góc 12 giờ cùng ốp sợi carbon.',
        badgeLabel: 'Ảnh cận cảnh · Nội thất',
        targetMode: 'gallery',
        galleryImageUrl: '/storage/images/bmw/m2/interior-01.webp',
        thumbnailUrl: '/storage/images/bmw/m2/thumbs/interior-01.webp',
      },
    ],
    signaturePaints: [
      { id: 'zandvoort-blue', label: 'Xanh Zandvoort Blue', hex: '#74B5E6', finish: 'Glossy', isPreviewOnly: true },
      { id: 'java-green', label: 'Xanh Individual Java Green', hex: '#4E8C22', finish: 'Metallic', isPreviewOnly: true },
      { id: 'toronto-red', label: 'Đỏ Toronto Red Ánh Kim', hex: '#C8191E', finish: 'Metallic', isPreviewOnly: true },
    ],
    preferredBackendPaintOrder: [
      'PAINT_COBALT_MET',
      'PAINT_RACING_RED_MET',
      'PAINT_TITANIUM_MET',
      'PAINT_OBSIDIAN_GLOSS',
      'PAINT_STEALTH_MATTE',
      'PAINT_PLATINUM_PEARL',
    ],
    studioSwatches: [
      { id: 'zandvoort-blue-factory', label: 'Xanh Zandvoort Blue nguyên bản', hex: '#74B5E6', previewHex: '#74B5E6', finish: 'Glossy' },
      { id: 'java-green', label: 'Xanh Individual Java Green', hex: '#4E8C22', previewHex: '#4E8C22', finish: 'Metallic' },
      { id: 'toronto-red', label: 'Đỏ Toronto Red Ánh Kim', hex: '#C8191E', previewHex: '#C8191E', finish: 'Metallic' },
      { id: 'brooklyn-grey', label: 'Xám Brooklyn Grey', hex: '#8C959E', previewHex: '#8C959E', finish: 'Metallic' },
      { id: 'black-sapphire', label: 'Đen Black Sapphire', hex: '#171A20', previewHex: '#171A20', finish: 'Metallic' },
    ],
    initial3DOverviewCamera: { position: [-4.25, 1.5, 4.45], target: [0, 0.52, 0], fov: 36 },
  },

  'bmw-m4-competition': {
    slug: 'bmw-m4-competition',
    catalogSwatches: [
      {
        id: 'portimao-blue',
        label: 'Xanh Portimao Blue',
        hex: '#15428B',
        imageUrl: '/storage/images/bmw/m4-competition/front-three-quarter.webp',
        finish: 'Metallic',
      },
    ],
    highlights: [
      {
        id: 'm4-carbon-roof',
        title: 'Mui sợi carbon M CFRP',
        caption: 'Góc camera từ trên cao quan sát vân carbon trên phần mui giảm trọng tâm xe.',
        badgeLabel: 'Góc 3D · Mui carbon',
        targetMode: '3d',
        galleryImageUrl: '/storage/images/bmw/m4-competition/carbon-roof.webp',
        thumbnailUrl: '/storage/images/bmw/m4-competition/thumbs/carbon-roof.webp',
        camera: { position: [2.25, 2.55, 0.45], target: [0, 1.15, -0.08], fov: 32 },
      },
      {
        id: 'm4-wheels',
        title: 'Mâm hợp kim rèn M & Kẹp phanh đỏ',
        caption: 'Cụm bánh trước kích thước lớn cùng kẹp phanh hiệu năng 6 piston.',
        badgeLabel: 'Góc 3D · Mâm & phanh',
        targetMode: '3d',
        galleryImageUrl: '/storage/images/bmw/m4-competition/wheels-red-brakes.webp',
        thumbnailUrl: '/storage/images/bmw/m4-competition/thumbs/wheels-red-brakes.webp',
        camera: { position: [2.42, 0.64, 2.22], target: [0.82, 0.37, 1.44], fov: 32 },
      },
      {
        id: 'm4-matrix-led',
        title: 'Đèn Adaptive Matrix LED',
        caption: 'Cụm đèn sắc nét đặc trưng bên lưới tản nhiệt M nan ngang kép.',
        badgeLabel: 'Góc 3D · Cụm đèn',
        targetMode: '3d',
        galleryImageUrl: '/storage/images/bmw/m4-competition/matrix-led-headlights.webp',
        thumbnailUrl: '/storage/images/bmw/m4-competition/thumbs/matrix-led-headlights.webp',
        camera: { position: [1.65, 0.92, 3.5], target: [0.42, 0.56, 1.92], fov: 32 },
      },
    ],
    signaturePaints: [
      { id: 'portimao-blue', label: 'Xanh Portimao Blue Metallic', hex: '#15428B', finish: 'Metallic', isPreviewOnly: true },
      { id: 'brooklyn-grey', label: 'Xám Brooklyn Grey Metallic', hex: '#9DA4AE', finish: 'Metallic', isPreviewOnly: true },
      { id: 'isle-of-man-m4', label: 'Xanh Isle of Man Green', hex: '#006847', finish: 'Metallic', isPreviewOnly: true },
    ],
    preferredBackendPaintOrder: [
      'PAINT_COBALT_MET',
      'PAINT_TITANIUM_MET',
      'PAINT_RACING_RED_MET',
      'PAINT_STEALTH_MATTE',
      'PAINT_OBSIDIAN_GLOSS',
      'PAINT_PLATINUM_PEARL',
    ],
    studioSwatches: [
      { id: 'portimao-blue', label: 'Portimao Blue', hex: '#15428B', previewHex: '#15428B', finish: 'Metallic' },
      { id: 'brooklyn-grey', label: 'Brooklyn Grey nguyên bản', hex: null, previewHex: '#9DA4AE', finish: 'Metallic' },
      { id: 'toronto-red', label: 'Đỏ Đua Ánh Kim', hex: '#D71920', previewHex: '#D71920', finish: 'Metallic' },
      { id: 'frozen-carbon', label: 'Xám Carbon Nhám Satin', hex: '#2D3138', previewHex: '#2D3138', finish: 'Matte' },
      { id: 'alpine-pearl', label: 'Trắng Ngọc Trai', hex: '#ECEEF1', previewHex: '#ECEEF1', finish: 'Pearl' },
    ],
    initial3DOverviewCamera: { position: [-4.25, 1.5, 4.45], target: [0, 0.52, 0], fov: 36 },
  },

  'bmw-m5-g90': {
    slug: 'bmw-m5-g90',
    catalogSwatches: [
      {
        id: 'frozen-deep-grey',
        label: 'Xám Frozen Deep Grey',
        hex: '#363A40',
        imageUrl: '/storage/images/bmw/m5-g90/exterior-01.webp',
        finish: 'Matte',
      },
      {
        id: 'speed-yellow',
        label: 'Vàng Speed Yellow',
        hex: '#E6B800',
        imageUrl: '/storage/images/bmw/m5-g90/exterior-03.webp',
        finish: 'Glossy',
      },
    ],
    highlights: [
      {
        id: 'm5-cockpit',
        title: 'Khoang lái M HYBRID',
        caption: 'Góc nhìn vào vô-lăng M đáy phẳng, lẫy M1/M2 đỏ và Interaction Bar.',
        badgeLabel: 'Góc 3D · Khoang lái',
        targetMode: '3d',
        galleryImageUrl: '/storage/images/bmw/m5-g90/interior-01.webp',
        thumbnailUrl: '/storage/images/bmw/m5-g90/thumbs/interior-01.webp',
        camera: { position: [2.1, 1.46, 0.92], target: [0.02, 0.8, 0.18], fov: 34 },
      },
      {
        id: 'm5-wheels',
        title: 'Mâm & Phanh gốm M Carbon',
        caption: 'Cụm phanh gốm carbon M kích thước lớn nằm sau nan mâm thể thao.',
        badgeLabel: 'Góc 3D · Mâm & phanh',
        targetMode: '3d',
        galleryImageUrl: '/storage/images/bmw/m5-g90/exterior-02.webp',
        thumbnailUrl: '/storage/images/bmw/m5-g90/thumbs/exterior-02.webp',
        camera: { position: [2.92, 0.62, 2.2], target: [0.75, 0.33, 1.39], fov: 32 },
      },
      {
        id: 'm5-driver-view',
        title: 'Giao diện M HYBRID người lái',
        caption: 'Màn hình hiển thị chế độ phối hợp động cơ V8 4.4L và mô-tơ điện.',
        badgeLabel: 'Ảnh cận cảnh · Nội thất',
        targetMode: 'gallery',
        galleryImageUrl: '/storage/images/bmw/m5-g90/interior-02.webp',
        thumbnailUrl: '/storage/images/bmw/m5-g90/thumbs/interior-02.webp',
      },
    ],
    signaturePaints: [
      { id: 'isle-of-man-green', label: 'Xanh Isle of Man Green', hex: '#00704F', finish: 'Metallic', isPreviewOnly: true },
      { id: 'frozen-deep-grey', label: 'Xám Frozen Deep Grey Nhám', hex: '#363A40', finish: 'Matte', isPreviewOnly: true },
      { id: 'speed-yellow', label: 'Vàng Speed Yellow Individual', hex: '#E6B800', finish: 'Glossy', isPreviewOnly: true },
    ],
    preferredBackendPaintOrder: [
      'PAINT_STEALTH_MATTE',
      'PAINT_COBALT_MET',
      'PAINT_OBSIDIAN_GLOSS',
      'PAINT_TITANIUM_MET',
      'PAINT_RACING_RED_MET',
      'PAINT_PLATINUM_PEARL',
    ],
    studioSwatches: [
      { id: 'isle-of-man-green-factory', label: 'Xanh Isle of Man Green nguyên bản', hex: null, previewHex: '#00704F', finish: 'Metallic' },
      { id: 'frozen-deep-grey', label: 'Xám Frozen Deep Grey Nhám', hex: '#363A40', previewHex: '#363A40', finish: 'Matte' },
      { id: 'speed-yellow', label: 'Vàng Individual Speed Yellow', hex: '#E6B800', previewHex: '#E6B800', finish: 'Glossy' },
      { id: 'marina-bay-blue', label: 'Xanh Marina Bay Blue', hex: '#10448A', previewHex: '#10448A', finish: 'Metallic' },
      { id: 'black-sapphire', label: 'Đen Black Sapphire', hex: '#16191F', previewHex: '#16191F', finish: 'Metallic' },
    ],
    initial3DOverviewCamera: { position: [-4.25, 1.52, 4.45], target: [0, 0.52, 0], fov: 36 },
  },

  // ===========================================================================
  // MERCEDES-BENZ
  // ===========================================================================
  'mercedes-amg-g63': {
    slug: 'mercedes-amg-g63',
    catalogSwatches: [
      {
        id: 'olive-magno',
        label: 'Xanh Olive Nhám MANUFAKTUR',
        hex: '#4F5448',
        imageUrl: '/storage/images/mercedes-benz/g63/exterior-01.webp',
        finish: 'Matte',
      },
      {
        id: 'hyper-blue-magno',
        label: 'Xanh Hyper Blue Magno',
        hex: '#0095E4',
        imageUrl: '/storage/images/mercedes-benz/g63/exterior-02.webp',
        finish: 'Matte',
      },
    ],
    highlights: [
      {
        id: 'g63-spare-wheel',
        title: 'Bánh dự phòng phía sau W465',
        caption: 'Góc 3D phía sau làm nổi bật cụm bánh dự phòng treo cửa hậu đặc trưng.',
        badgeLabel: 'Góc 3D · Đuôi xe',
        targetMode: '3d',
        galleryImageUrl: '/storage/images/mercedes-benz/g63/exterior-03.webp',
        thumbnailUrl: '/storage/images/mercedes-benz/g63/thumbs/exterior-03.webp',
        camera: { position: [1.75, 1.38, -3.95], target: [0, 0.96, -2.02], fov: 34 },
      },
      {
        id: 'g63-wheels',
        title: 'Mâm 22" AMG nan chữ thập',
        caption: 'Góc cận mâm rèn AMG 22 inch đi cùng ống xả kép bên hông.',
        badgeLabel: 'Góc 3D · Mâm & phanh',
        targetMode: '3d',
        galleryImageUrl: '/storage/images/mercedes-benz/g63/exterior-04.webp',
        thumbnailUrl: '/storage/images/mercedes-benz/g63/thumbs/exterior-04.webp',
        camera: { position: [2.72, 0.72, 2.22], target: [0.79, 0.38, 1.43], fov: 32 },
      },
      {
        id: 'g63-cabin',
        title: 'Khoang cabin MBUX & Tay nắm táp-lô',
        caption: 'Ghế da Nappa đục lỗ AMG và thanh nắm bên phụ biểu tượng G-Class.',
        badgeLabel: 'Ảnh cận cảnh · Nội thất',
        targetMode: 'gallery',
        galleryImageUrl: '/storage/images/mercedes-benz/g63/interior-01.webp',
        thumbnailUrl: '/storage/images/mercedes-benz/g63/thumbs/interior-01.webp',
      },
    ],
    signaturePaints: [
      { id: 'olive-magno', label: 'Xanh Olive Nhám MANUFAKTUR', hex: '#4F5448', finish: 'Matte', isPreviewOnly: true },
      { id: 'hyper-blue-magno', label: 'Xanh Hyper Blue Magno', hex: '#0095E4', finish: 'Matte', isPreviewOnly: true },
      { id: 'opalite-white', label: 'Trắng Opalite Ngọc Trai', hex: '#ECEEF1', finish: 'Pearl', isPreviewOnly: true },
    ],
    preferredBackendPaintOrder: [
      'PAINT_STEALTH_MATTE',
      'PAINT_OBSIDIAN_GLOSS',
      'PAINT_COBALT_MET',
      'PAINT_TITANIUM_MET',
      'PAINT_PLATINUM_PEARL',
      'PAINT_RACING_RED_MET',
    ],
    studioSwatches: [
      { id: 'olive-magno', label: 'Xanh Olive Nhám MANUFAKTUR', hex: '#4F5448', previewHex: '#4F5448', finish: 'Matte' },
      { id: 'hyper-blue-factory', label: 'Xanh Hyper Blue nguyên bản', hex: null, previewHex: '#0095E4', finish: 'Metallic' },
      { id: 'obsidian-black', label: 'Đen Obsidian Ánh Kim', hex: '#15171C', previewHex: '#15171C', finish: 'Metallic' },
      { id: 'selenite-grey-magno', label: 'Xám Selenite Nhám', hex: '#5C636B', previewHex: '#5C636B', finish: 'Matte' },
      { id: 'opalite-white', label: 'Trắng Opalite Ngọc Trai', hex: '#ECEEF1', previewHex: '#ECEEF1', finish: 'Pearl' },
    ],
    initial3DOverviewCamera: { position: [-4.45, 1.72, 4.65], target: [0, 0.72, 0], fov: 36 },
  },

  'mercedes-amg-sl63': {
    slug: 'mercedes-amg-sl63',
    catalogSwatches: [
      {
        id: 'hyper-blue',
        label: 'Xanh Hyper Blue Ánh Kim',
        hex: '#0077C8',
        imageUrl: '/storage/images/mercedes-benz/sl63/exterior-01.webp',
        finish: 'Metallic',
      },
    ],
    highlights: [
      {
        id: 'sl63-cockpit',
        title: 'Khoang lái mui trần Roadster 2+2',
        caption: 'Góc 3D nhìn thẳng xuống buồng lái mở mui và màn hình MBUX đặt dọc.',
        badgeLabel: 'Góc 3D · Khoang lái',
        targetMode: '3d',
        galleryImageUrl: '/storage/images/mercedes-benz/sl63/interior-01.webp',
        thumbnailUrl: '/storage/images/mercedes-benz/sl63/thumbs/interior-01.webp',
        camera: { position: [1.72, 1.55, -0.45], target: [0, 0.72, 0.12], fov: 36 },
      },
      {
        id: 'sl63-rear',
        title: 'Đuôi xe Roadster & 4 ống xả AMG',
        caption: 'Thiết kế đuôi rộng bệ vệ cùng tay nắm cửa ẩn liền thân.',
        badgeLabel: 'Góc 3D · Đuôi xe',
        targetMode: '3d',
        galleryImageUrl: '/storage/images/mercedes-benz/sl63/exterior-02.webp',
        thumbnailUrl: '/storage/images/mercedes-benz/sl63/thumbs/exterior-02.webp',
        camera: { position: [1.65, 1.15, -3.72], target: [0, 0.62, -1.9], fov: 33 },
      },
      {
        id: 'sl63-seats',
        title: 'Ghế AMG Performance dây đai đỏ',
        caption: 'Ảnh nội thất cấu hình 2+2 với tựa lưng sợi carbon và dây đai đỏ.',
        badgeLabel: 'Ảnh cận cảnh · Nội thất',
        targetMode: 'gallery',
        galleryImageUrl: '/storage/images/mercedes-benz/sl63/interior-03.webp',
        thumbnailUrl: '/storage/images/mercedes-benz/sl63/thumbs/interior-03.webp',
      },
    ],
    signaturePaints: [
      { id: 'patagonia-red', label: 'Đỏ Patagonia MANUFAKTUR', hex: '#A61724', finish: 'Metallic', isPreviewOnly: true },
      { id: 'hyper-blue-metallic', label: 'Xanh Hyper Blue Ánh Kim', hex: '#0077C8', finish: 'Metallic', isPreviewOnly: true },
      { id: 'selenite-grey-factory', label: 'Xám Selenite nguyên bản', hex: '#7D7D7D', finish: 'Metallic', isPreviewOnly: true },
    ],
    preferredBackendPaintOrder: [
      'PAINT_RACING_RED_MET',
      'PAINT_COBALT_MET',
      'PAINT_TITANIUM_MET',
      'PAINT_OBSIDIAN_GLOSS',
      'PAINT_STEALTH_MATTE',
      'PAINT_PLATINUM_PEARL',
    ],
    studioSwatches: [
      { id: 'patagonia-red', label: 'Đỏ Patagonia MANUFAKTUR', hex: '#A61724', previewHex: '#A61724', finish: 'Metallic' },
      { id: 'hyper-blue-metallic', label: 'Xanh Hyper Blue Ánh Kim', hex: '#0077C8', previewHex: '#0077C8', finish: 'Metallic' },
      { id: 'selenite-grey-factory', label: 'Xám Selenite nguyên bản', hex: null, previewHex: '#7D7D7D', finish: 'Metallic' },
      { id: 'obsidian-black', label: 'Đen Obsidian Ánh Kim', hex: '#14171D', previewHex: '#14171D', finish: 'Metallic' },
      { id: 'alpine-grey', label: 'Xám Alpine Cổ Điển', hex: '#686E74', previewHex: '#686E74', finish: 'Glossy' },
    ],
    initial3DOverviewCamera: { position: [-4.25, 1.48, 4.45], target: [0, 0.5, 0], fov: 36 },
  },

  'mercedes-maybach-s680': {
    slug: 'mercedes-maybach-s680',
    supportsTwoTonePaint: true,
    catalogSwatches: [
      {
        id: 'rubellite-red',
        label: 'Đỏ Rubellite Ánh Kim',
        hex: '#8E1322',
        imageUrl: '/storage/images/mercedes-benz/maybach-s680/exterior-chrome.webp',
        finish: 'Metallic',
      },
    ],
    highlights: [
      {
        id: 'maybach-two-tone',
        title: 'Sơn hai tông Maybach đặc trưng',
        caption: 'Phân tách riêng thân trên và thân dưới với đường chia thủ công Maybach.',
        badgeLabel: 'Góc 3D · Sơn hai tông',
        targetMode: '3d',
        galleryImageUrl: '/storage/images/mercedes-benz/maybach-s680/side-profile-red.webp',
        thumbnailUrl: '/storage/images/mercedes-benz/maybach-s680/thumbs/side-profile-red.webp',
        camera: { position: [-4.25, 1.52, 4.45], target: [0, 0.56, 0], fov: 36 },
        swatchId: 'maybach-two-tone',
      },
      {
        id: 'maybach-rear-seats',
        title: 'Hàng ghế thương gia First-Class',
        caption: 'Khoang sau độc lập bọc da Nappa chần quả trám kèm tựa bắp chân.',
        badgeLabel: 'Ảnh cận cảnh · Khoang sau',
        targetMode: 'gallery',
        galleryImageUrl: '/storage/images/mercedes-benz/maybach-s680/interior-executive-seats.webp',
        thumbnailUrl: '/storage/images/mercedes-benz/maybach-s680/thumbs/interior-executive-seats.webp',
      },
      {
        id: 'maybach-rear-cabin-3d',
        title: 'Mở 4 cửa quan sát khoang sau',
        caption: 'Mở cửa 3D soi vào khoảng để chân dài trục Z223 và nội thất Maybach.',
        badgeLabel: 'Góc 3D · Mở cửa',
        targetMode: '3d',
        camera: { position: [3.45, 1.55, -2.05], target: [0.15, 0.85, -0.35], fov: 34 },
        openDoors: true,
      },
    ],
    signaturePaints: [
      {
        id: 'maybach-two-tone',
        label: 'Sơn hai tông Maybach (Champagne / Rubellite)',
        hex: '#3B1100',
        finish: 'Metallic',
        secondaryHex: '#E7D6B1',
        secondaryFinish: 'Metallic',
        isPreviewOnly: true,
      },
      {
        id: 'maybach-silver-blue',
        label: 'Sơn hai tông (High-Tech Silver / Nautical Blue)',
        hex: '#162C4A',
        finish: 'Metallic',
        secondaryHex: '#B4BCC6',
        secondaryFinish: 'Metallic',
        isPreviewOnly: true,
      },
      {
        id: 'rubellite-red',
        label: 'Đỏ Rubellite Ánh Kim',
        hex: '#8E1322',
        finish: 'Metallic',
        isPreviewOnly: true,
      },
    ],
    preferredBackendPaintOrder: [
      'PAINT_RACING_RED_MET',
      'PAINT_OBSIDIAN_GLOSS',
      'PAINT_PLATINUM_PEARL',
      'PAINT_TITANIUM_MET',
      'PAINT_COBALT_MET',
      'PAINT_STEALTH_MATTE',
    ],
    studioSwatches: [
      {
        id: 'maybach-two-tone',
        label: 'Two-Tone Maybach nguyên bản',
        hex: '#3B1100',
        previewHex: '#3B1100',
        finish: 'Metallic',
        secondaryHex: '#E7D6B1',
        secondaryPreviewHex: '#E7D6B1',
        secondaryFinish: 'Metallic',
      },
      {
        id: 'maybach-two-tone-nautical',
        label: 'Two-Tone Bạc / Xanh Nautical',
        hex: '#162C4A',
        previewHex: '#162C4A',
        finish: 'Metallic',
        secondaryHex: '#B4BCC6',
        secondaryPreviewHex: '#B4BCC6',
        secondaryFinish: 'Metallic',
      },
      { id: 'rubellite-red', label: 'Đỏ Rubellite Ánh Kim', hex: '#8E1322', previewHex: '#8E1322', finish: 'Metallic' },
      { id: 'obsidian-black', label: 'Đen Obsidian Ánh Kim', hex: '#181A1F', previewHex: '#181A1F', finish: 'Metallic' },
      { id: 'diamond-pearl', label: 'Trắng Ngọc Trai', hex: '#ECEEF1', previewHex: '#ECEEF1', finish: 'Pearl' },
    ],
    initial3DOverviewCamera: { position: [-4.25, 1.52, 4.45], target: [0, 0.56, 0], fov: 36 },
  },

  // ===========================================================================
  // AUDI
  // ===========================================================================
  'audi-rs-etron-gt': {
    slug: 'audi-rs-etron-gt',
    catalogSwatches: [
      {
        id: 'tango-red',
        label: 'Đỏ Tango Ánh Kim',
        hex: '#C4161C',
        imageUrl: '/storage/images/audi/rs-etron-gt/front-profile.webp',
        finish: 'Metallic',
      },
    ],
    highlights: [
      {
        id: 'etron-matrix-lights',
        title: 'Cụm đèn Matrix LED & Laser',
        caption: 'Chữ ký ánh sáng e-tron với đèn định vị sắc lẹm và hốc gió khí động học.',
        badgeLabel: 'Góc 3D · Cụm đèn',
        targetMode: '3d',
        galleryImageUrl: '/storage/images/audi/rs-etron-gt/front-profile.webp',
        thumbnailUrl: '/storage/images/audi/rs-etron-gt/thumbs/front-profile.webp',
        camera: { position: [1.65, 0.9, 3.52], target: [0.42, 0.54, 1.94], fov: 32 },
      },
      {
        id: 'etron-oled',
        title: 'Dải đèn hậu OLED toàn chiều rộng',
        caption: 'Cụm đèn hậu nối liền phía trên bộ khuếch tán sợi carbon.',
        badgeLabel: 'Góc 3D · Đuôi xe',
        targetMode: '3d',
        galleryImageUrl: '/storage/images/audi/rs-etron-gt/rear-profile.webp',
        thumbnailUrl: '/storage/images/audi/rs-etron-gt/thumbs/rear-profile.webp',
        camera: { position: [1.55, 1.08, -3.68], target: [0, 0.68, -1.95], fov: 33 },
      },
      {
        id: 'etron-steering',
        title: 'Vô-lăng Alcantara & Nút BOOST/RS',
        caption: 'Khoang lái hướng người lái tích hợp đồng hồ kỹ thuật số Virtual Cockpit.',
        badgeLabel: 'Ảnh cận cảnh · Nội thất',
        targetMode: 'gallery',
        galleryImageUrl: '/storage/images/audi/rs-etron-gt/interior-steering.webp',
        thumbnailUrl: '/storage/images/audi/rs-etron-gt/thumbs/interior-steering.webp',
      },
    ],
    signaturePaints: [
      { id: 'ascari-blue', label: 'Xanh Ascari Blue nguyên bản', hex: '#122C60', finish: 'Metallic', isPreviewOnly: true },
      { id: 'tango-red', label: 'Đỏ Tango Ánh Kim', hex: '#C4161C', finish: 'Metallic', isPreviewOnly: true },
      { id: 'kemora-grey', label: 'Xám Kemora Ánh Kim', hex: '#7A8491', finish: 'Metallic', isPreviewOnly: true },
    ],
    preferredBackendPaintOrder: [
      'PAINT_COBALT_MET',
      'PAINT_RACING_RED_MET',
      'PAINT_TITANIUM_MET',
      'PAINT_OBSIDIAN_GLOSS',
      'PAINT_STEALTH_MATTE',
      'PAINT_PLATINUM_PEARL',
    ],
    studioSwatches: [
      { id: 'ascari-blue', label: 'Xanh Ascari nguyên bản', hex: null, previewHex: '#122C60', finish: 'Metallic' },
      { id: 'tango-red', label: 'Đỏ Tango Ánh Kim', hex: '#C4161C', previewHex: '#C4161C', finish: 'Metallic' },
      { id: 'kemora-grey', label: 'Xám Kemora Ánh Kim', hex: '#7A8491', previewHex: '#7A8491', finish: 'Metallic' },
      { id: 'mythos-black', label: 'Đen Mythos Ánh Kim', hex: '#191C22', previewHex: '#191C22', finish: 'Metallic' },
      { id: 'suzuka-pearl', label: 'Trắng Ngọc Trai Suzuka', hex: '#ECEEF1', previewHex: '#ECEEF1', finish: 'Pearl' },
    ],
    initial3DOverviewCamera: { position: [-4.25, 1.48, 4.45], target: [0, 0.52, 0], fov: 36 },
  },

  'audi-rs7': {
    slug: 'audi-rs7',
    catalogSwatches: [
      {
        id: 'ascari-blue-matte',
        label: 'Xanh Ascari Nhám',
        hex: '#1B3E78',
        imageUrl: '/storage/images/audi/rs7/front-three-quarter-ascari-bridge.webp',
        finish: 'Matte',
      },
    ],
    highlights: [
      {
        id: 'rs7-wheels',
        title: 'Mâm rèn 22" 5 chấu chữ Y & Kẹp phanh RS',
        caption: 'Góc cận mâm rèn trọng lượng nhẹ và kẹp phanh hiệu năng cao.',
        badgeLabel: 'Góc 3D · Mâm & phanh',
        targetMode: '3d',
        galleryImageUrl: '/storage/images/audi/rs7/front-three-quarter-ascari-bridge.webp',
        thumbnailUrl: '/storage/images/audi/rs7/thumbs/front-three-quarter-ascari-bridge.webp',
        camera: { position: [2.4, 0.58, 2.08], target: [0.74, 0.34, 1.35], fov: 32 },
      },
      {
        id: 'rs7-cockpit',
        title: 'Khoang lái Audi Virtual Cockpit Plus',
        caption: 'Màn hình kép MMI phản hồi xúc giác và vô-lăng đáy phẳng Alcantara.',
        badgeLabel: 'Ảnh cận cảnh · Nội thất',
        targetMode: 'gallery',
        galleryImageUrl: '/storage/images/audi/rs7/interior-cockpit-virtual-display.webp',
        thumbnailUrl: '/storage/images/audi/rs7/thumbs/interior-cockpit-virtual-display.webp',
      },
      {
        id: 'rs7-seats',
        title: 'Ghế thể thao RS da Valcona tổ ong',
        caption: 'Đường chỉ đỏ tương phản và logo RS dập nổi trên tựa lưng.',
        badgeLabel: 'Ảnh cận cảnh · Nội thất',
        targetMode: 'gallery',
        galleryImageUrl: '/storage/images/audi/rs7/interior-rs-sport-seats.webp',
        thumbnailUrl: '/storage/images/audi/rs7/thumbs/interior-rs-sport-seats.webp',
      },
    ],
    signaturePaints: [
      { id: 'nardo-grey', label: 'Xám Nardo Grey', hex: '#6C727A', finish: 'Glossy', isPreviewOnly: true },
      { id: 'ascari-blue-matte', label: 'Xanh Ascari Nhám', hex: '#1B3E78', finish: 'Matte', isPreviewOnly: true },
      { id: 'tango-red-factory', label: 'Đỏ Tango nguyên bản', hex: '#C10000', finish: 'Metallic', isPreviewOnly: true },
    ],
    preferredBackendPaintOrder: [
      'PAINT_TITANIUM_MET',
      'PAINT_STEALTH_MATTE',
      'PAINT_COBALT_MET',
      'PAINT_RACING_RED_MET',
      'PAINT_OBSIDIAN_GLOSS',
      'PAINT_PLATINUM_PEARL',
    ],
    studioSwatches: [
      { id: 'nardo-grey', label: 'Xám Nardo', hex: '#6C727A', previewHex: '#6C727A', finish: 'Glossy' },
      { id: 'ascari-blue-matte', label: 'Xanh Ascari Nhám', hex: '#1B3E78', previewHex: '#1B3E78', finish: 'Matte' },
      { id: 'tango-red-factory', label: 'Đỏ Tango nguyên bản', hex: null, previewHex: '#C10000', finish: 'Metallic' },
      { id: 'dew-silver-matte', label: 'Bạc Dew Nhám', hex: '#A8AEB4', previewHex: '#A8AEB4', finish: 'Matte' },
      { id: 'mythos-black', label: 'Đen Mythos', hex: '#16181D', previewHex: '#16181D', finish: 'Metallic' },
    ],
    initial3DOverviewCamera: { position: [-4.25, 1.5, 4.45], target: [0, 0.52, 0], fov: 36 },
  },

  'audi-r8': {
    slug: 'audi-r8',
    catalogSwatches: [
      {
        id: 'suzuka-grey',
        label: 'Xám Suzuka Mờ',
        hex: '#E2E4E6',
        imageUrl: '/storage/images/audi/r8/front-three-quarter-gt-suzuka-track.webp',
        finish: 'Metallic',
      },
      {
        id: 'tango-red',
        label: 'Đỏ Tango',
        hex: '#B5161B',
        imageUrl: '/storage/images/audi/r8/rear-three-quarter-gt-tango-track.webp',
        finish: 'Metallic',
      },
      {
        id: 'ascari-blue',
        label: 'Xanh Ascari',
        hex: '#1B4188',
        imageUrl: '/storage/images/audi/r8/front-three-quarter-track-ascari.webp',
        finish: 'Metallic',
      },
    ],
    highlights: [
      {
        id: 'r8-sideblades',
        title: 'Ốp hông Sideblade sau cửa',
        caption: 'Góc 3D cận hốc gió bên hông dẫn khí nạp cho khối động cơ V10 đặt giữa.',
        badgeLabel: 'Góc 3D · Ốp hông Sideblade',
        targetMode: '3d',
        galleryImageUrl: '/storage/images/audi/r8/front-three-quarter-track-ascari.webp',
        thumbnailUrl: '/storage/images/audi/r8/thumbs/front-three-quarter-track-ascari.webp',
        camera: { position: [3.65, 1.12, -0.65], target: [0.72, 0.72, -0.58], fov: 32 },
      },
      {
        id: 'r8-headlights',
        title: 'Lưới tản nhiệt Singleframe & Cụm đèn',
        caption: 'Đầu xe thấp rộng với các cánh gió trước Carbon GT Aerokit.',
        badgeLabel: 'Góc 3D · Cụm đèn',
        targetMode: '3d',
        galleryImageUrl: '/storage/images/audi/r8/front-motion-mountain-ascari.webp',
        thumbnailUrl: '/storage/images/audi/r8/thumbs/front-motion-mountain-ascari.webp',
        camera: { position: [1.72, 0.88, 3.45], target: [0.42, 0.54, 1.78], fov: 32 },
      },
      {
        id: 'r8-gt-wing',
        title: 'Cánh gió cổ thiên nga & Đuôi V10 GT',
        caption: 'Bộ khuếch tán lớn và cánh gió cố định bằng sợi carbon trên bản GT RWD.',
        badgeLabel: 'Ảnh cận cảnh',
        targetMode: 'gallery',
        galleryImageUrl: '/storage/images/audi/r8/rear-three-quarter-gt-tango-track.webp',
        thumbnailUrl: '/storage/images/audi/r8/thumbs/rear-three-quarter-gt-tango-track.webp',
      },
    ],
    signaturePaints: [
      { id: 'suzuka-grey-factory', label: 'Xám Suzuka nguyên bản', hex: '#E7E7E7', finish: 'Metallic', isPreviewOnly: true },
      { id: 'tango-red', label: 'Đỏ Tango Ánh Kim', hex: '#B5161B', finish: 'Metallic', isPreviewOnly: true },
      { id: 'ascari-blue', label: 'Xanh Ascari Ánh Kim', hex: '#1B4188', finish: 'Metallic', isPreviewOnly: true },
    ],
    preferredBackendPaintOrder: [
      'PAINT_PLATINUM_PEARL',
      'PAINT_TITANIUM_MET',
      'PAINT_RACING_RED_MET',
      'PAINT_COBALT_MET',
      'PAINT_STEALTH_MATTE',
      'PAINT_OBSIDIAN_GLOSS',
    ],
    studioSwatches: [
      { id: 'suzuka-grey-factory', label: 'Xám Suzuka nguyên bản', hex: null, previewHex: '#E7E7E7', finish: 'Metallic' },
      { id: 'tango-red', label: 'Đỏ Tango Ánh Kim', hex: '#B5161B', previewHex: '#B5161B', finish: 'Metallic' },
      { id: 'ascari-blue', label: 'Xanh Ascari Ánh Kim', hex: '#1B4188', previewHex: '#1B4188', finish: 'Metallic' },
      { id: 'kemora-grey', label: 'Xám Kemora', hex: '#7A8491', previewHex: '#7A8491', finish: 'Metallic' },
      { id: 'mythos-black', label: 'Đen Mythos', hex: '#16181D', previewHex: '#16181D', finish: 'Metallic' },
    ],
    initial3DOverviewCamera: { position: [-4.25, 1.46, 4.45], target: [0, 0.48, 0], fov: 36 },
  },

  // ===========================================================================
  // FERRARI
  // ===========================================================================
  'ferrari-296-gtb': {
    slug: 'ferrari-296-gtb',
    catalogSwatches: [
      {
        id: 'grigio-scuro',
        label: 'Xám Grigio Scuro',
        hex: '#4E535B',
        imageUrl: '/storage/images/ferrari/296-gtb/assetto-fiorano-studio.webp',
        finish: 'Metallic',
      },
      {
        id: 'rosso-imola',
        label: 'Đỏ Rosso Imola',
        hex: '#8E1019',
        imageUrl: '/storage/images/ferrari/296-gtb/front-studio-red.webp',
        finish: 'Metallic',
      },
    ],
    highlights: [
      {
        id: '296-side-intake',
        title: 'Hốc gió bên & Vai sau Berlinetta',
        caption: 'Góc 3D sát thân sau làm rõ hốc hút gió nạp cho hệ truyền động V6 hybrid.',
        badgeLabel: 'Góc 3D · Hốc gió bên',
        targetMode: '3d',
        camera: { position: [3.55, 1.05, -0.75], target: [0.75, 0.68, -0.62], fov: 32 },
      },
      {
        id: '296-front-studio',
        title: 'Đầu xe & Hốc hút gió khí động học',
        caption: 'Góc trực diện làm nổi bật cụm đèn pha LED mảnh và mặt ca-lăng thể thao.',
        badgeLabel: 'Ảnh cận cảnh',
        targetMode: 'gallery',
        galleryImageUrl: '/storage/images/ferrari/296-gtb/front-studio-red.webp',
        thumbnailUrl: '/storage/images/ferrari/296-gtb/thumbs/front-studio-red.webp',
      },
      {
        id: '296-cockpit',
        title: 'Khoang lái Manettino & Vô-lăng Ferrari',
        caption: 'Giao diện kỹ thuật số tập trung vào người lái cùng nút chuyển chế độ eManettino.',
        badgeLabel: 'Ảnh cận cảnh · Nội thất',
        targetMode: 'gallery',
        galleryImageUrl: '/storage/images/ferrari/296-gtb/interior-cockpit.webp',
        thumbnailUrl: '/storage/images/ferrari/296-gtb/thumbs/interior-cockpit.webp',
      },
    ],
    signaturePaints: [
      { id: 'rosso-corsa', label: 'Đỏ Rosso Corsa nguyên bản', hex: '#CE0000', finish: 'Metallic', isPreviewOnly: true },
      { id: 'rosso-imola', label: 'Đỏ Rosso Imola', hex: '#8E1019', finish: 'Metallic', isPreviewOnly: true },
      { id: 'giallo-modena', label: 'Vàng Giallo Modena', hex: '#F2C200', finish: 'Glossy', isPreviewOnly: true },
    ],
    preferredBackendPaintOrder: [
      'PAINT_RACING_RED_MET',
      'PAINT_STEALTH_MATTE',
      'PAINT_TITANIUM_MET',
      'PAINT_COBALT_MET',
      'PAINT_OBSIDIAN_GLOSS',
      'PAINT_PLATINUM_PEARL',
    ],
    studioSwatches: [
      { id: 'rosso-corsa', label: 'Rosso Corsa nguyên bản', hex: null, previewHex: '#CE0000', finish: 'Metallic' },
      { id: 'rosso-imola', label: 'Đỏ Rosso Imola', hex: '#8E1019', previewHex: '#8E1019', finish: 'Metallic' },
      { id: 'giallo-modena', label: 'Vàng Giallo Modena', hex: '#F2C200', previewHex: '#F2C200', finish: 'Glossy' },
      { id: 'grigio-scuro', label: 'Xám Grigio Scuro', hex: '#4E535B', previewHex: '#4E535B', finish: 'Metallic' },
      { id: 'bianco-cervino', label: 'Trắng Bianco Cervino', hex: '#ECEEF1', previewHex: '#ECEEF1', finish: 'Pearl' },
    ],
    initial3DOverviewCamera: { position: [-4.35, 1.48, 4.45], target: [0, 0.48, 0], fov: 36 },
  },

  'ferrari-12cilindri-spider': {
    slug: 'ferrari-12cilindri-spider',
    catalogSwatches: [
      {
        id: 'verde-toscana',
        label: 'Xanh Verde Toscana',
        hex: '#4B5B4E',
        imageUrl: '/storage/images/ferrari/12cilindri-spider/exterior-angle-1.webp',
        finish: 'Metallic',
      },
    ],
    highlights: [
      {
        id: '12cil-cockpit',
        title: 'Khoang lái mui mở đôi trụ Buttress',
        caption: 'Góc 3D nhìn vào hai ghế da Cuoio khi mui cứng đang xếp gọn.',
        badgeLabel: 'Góc 3D · Khoang lái',
        targetMode: '3d',
        galleryImageUrl: '/storage/images/ferrari/12cilindri-spider/detail-angle-2.webp',
        thumbnailUrl: '/storage/images/ferrari/12cilindri-spider/thumbs/detail-angle-2.webp',
        camera: { position: [1.98, 1.44, 0.72], target: [0.12, 0.78, -0.14], fov: 34 },
      },
      {
        id: '12cil-rht',
        title: 'Cơ cấu mui cứng xếp gọn RHT',
        caption: 'Ảnh chi tiết thao tác đóng mở mui cứng phía sau khoang động cơ V12.',
        badgeLabel: 'Ảnh cận cảnh',
        targetMode: 'gallery',
        galleryImageUrl: '/storage/images/ferrari/12cilindri-spider/detail-angle-1.webp',
        thumbnailUrl: '/storage/images/ferrari/12cilindri-spider/thumbs/detail-angle-1.webp',
      },
      {
        id: '12cil-wheels',
        title: 'Mâm 5 chấu & Kẹp phanh thể thao',
        caption: 'Góc cận mâm rèn 21 inch và kẹp phanh cỡ lớn phía trước.',
        badgeLabel: 'Góc 3D · Mâm & phanh',
        targetMode: '3d',
        camera: { position: [2.48, 0.6, 2.12], target: [0.88, 0.34, 1.34], fov: 32 },
      },
    ],
    signaturePaints: [
      { id: 'verde-toscana', label: 'Xanh Verde Toscana', hex: '#4B5B4E', finish: 'Metallic', isPreviewOnly: true },
      { id: 'rosso-imola', label: 'Đỏ Rosso Imola', hex: '#A80F19', finish: 'Metallic', isPreviewOnly: true },
      { id: 'grigio-factory', label: 'Xám Grigio nguyên bản', hex: '#464F5F', finish: 'Metallic', isPreviewOnly: true },
    ],
    preferredBackendPaintOrder: [
      'PAINT_STEALTH_MATTE',
      'PAINT_RACING_RED_MET',
      'PAINT_TITANIUM_MET',
      'PAINT_PLATINUM_PEARL',
      'PAINT_COBALT_MET',
      'PAINT_OBSIDIAN_GLOSS',
    ],
    studioSwatches: [
      { id: 'verde-toscana', label: 'Xanh Verde Toscana', hex: '#4B5B4E', previewHex: '#4B5B4E', finish: 'Metallic' },
      { id: 'grigio-factory', label: 'Grigio nguyên bản', hex: null, previewHex: '#464F5F', finish: 'Metallic' },
      { id: 'rosso-imola', label: 'Đỏ Rosso Imola', hex: '#A80F19', previewHex: '#A80F19', finish: 'Metallic' },
      { id: 'giallo-montecarlo', label: 'Vàng Giallo Montecarlo', hex: '#EAB800', previewHex: '#EAB800', finish: 'Metallic' },
      { id: 'bianco-artico', label: 'Trắng Bianco Artico', hex: '#ECEEF1', previewHex: '#ECEEF1', finish: 'Pearl' },
    ],
    initial3DOverviewCamera: { position: [5.45, 1.32, 0.08], target: [0, 0.52, 0], fov: 35 },
  },

  'ferrari-purosangue': {
    slug: 'ferrari-purosangue',
    catalogSwatches: [
      {
        id: 'rosso-portofino',
        label: 'Đỏ Rosso Portofino',
        hex: '#B90000',
        imageUrl: '/storage/images/ferrari/purosangue/front-driving-red.webp',
        finish: 'Metallic',
      },
      {
        id: 'grigio-titanio',
        label: 'Xám Grigio Titanio',
        hex: '#7E8C99',
        imageUrl: '/storage/images/ferrari/purosangue/side-profile-studio.webp',
        finish: 'Metallic',
      },
    ],
    highlights: [
      {
        id: 'purosangue-coach-doors',
        title: 'Cửa sau mở ngược Welcome Doors',
        caption: 'Mở rộng cả 4 cửa nghênh đón trên 3D để quan sát góc cửa sau bản lề sau.',
        badgeLabel: 'Góc 3D · Mở cửa ngược',
        targetMode: '3d',
        galleryImageUrl: '/storage/images/ferrari/purosangue/studio-coach-doors-open.webp',
        thumbnailUrl: '/storage/images/ferrari/purosangue/thumbs/studio-coach-doors-open.webp',
        camera: { position: [3.85, 1.48, -2.25], target: [0.25, 0.82, -0.35], fov: 35 },
        openDoors: true,
      },
      {
        id: 'purosangue-wheels',
        title: 'Tỷ lệ V12 đặt trước & Mâm 5 chấu',
        caption: 'Góc cận mâm trước 22 inch và cùm phanh thể thao.',
        badgeLabel: 'Góc 3D · Mâm & phanh',
        targetMode: '3d',
        galleryImageUrl: '/storage/images/ferrari/purosangue/side-profile-studio.webp',
        thumbnailUrl: '/storage/images/ferrari/purosangue/thumbs/side-profile-studio.webp',
        camera: { position: [2.48, 0.68, 2.16], target: [0.86, 0.4, 1.37], fov: 32 },
      },
      {
        id: 'purosangue-cluster',
        title: 'Cụm đồng hồ kỹ thuật số Ferrari',
        caption: 'Hiển thị vòng tua động cơ V12 hút khí tự nhiên đặt giữa.',
        badgeLabel: 'Ảnh cận cảnh · Nội thất',
        targetMode: 'gallery',
        galleryImageUrl: '/storage/images/ferrari/purosangue/interior-digital-cluster.webp',
        thumbnailUrl: '/storage/images/ferrari/purosangue/thumbs/interior-digital-cluster.webp',
      },
    ],
    signaturePaints: [
      { id: 'blu-corsa', label: 'Xanh Blu Corsa', hex: '#16458C', finish: 'Metallic', isPreviewOnly: true },
      { id: 'rosso-factory', label: 'Đỏ Rosso nguyên bản', hex: '#B90000', finish: 'Metallic', isPreviewOnly: true },
      { id: 'grigio-titanio', label: 'Xám Grigio Titanio', hex: '#7E8C99', finish: 'Metallic', isPreviewOnly: true },
    ],
    preferredBackendPaintOrder: [
      'PAINT_COBALT_MET',
      'PAINT_RACING_RED_MET',
      'PAINT_TITANIUM_MET',
      'PAINT_OBSIDIAN_GLOSS',
      'PAINT_STEALTH_MATTE',
      'PAINT_PLATINUM_PEARL',
    ],
    studioSwatches: [
      { id: 'blu-corsa', label: 'Xanh Blu Corsa', hex: '#16458C', previewHex: '#16458C', finish: 'Metallic' },
      { id: 'rosso-factory', label: 'Đỏ Rosso nguyên bản', hex: null, previewHex: '#B90000', finish: 'Metallic' },
      { id: 'grigio-titanio', label: 'Xám Grigio Titanio', hex: '#7E8C99', previewHex: '#7E8C99', finish: 'Metallic' },
      { id: 'nero-purosangue', label: 'Đen Nero Purosangue', hex: '#1B1D22', previewHex: '#1B1D22', finish: 'Metallic' },
      { id: 'bianco-cervino', label: 'Trắng Bianco Cervino', hex: '#ECEEF1', previewHex: '#ECEEF1', finish: 'Pearl' },
    ],
    initial3DOverviewCamera: { position: [-4.35, 1.62, 4.55], target: [0, 0.6, 0], fov: 36 },
  },

  // ===========================================================================
  // LAMBORGHINI
  // ===========================================================================
  'lamborghini-revuelto': {
    slug: 'lamborghini-revuelto',
    catalogSwatches: [
      {
        id: 'grigio-acheso',
        label: 'Xám Grigio',
        hex: '#5E646C',
        imageUrl: '/storage/images/lamborghini/revuelto/track-dusk-grigio.webp',
        finish: 'Metallic',
      },
      {
        id: 'arancio-apodis',
        label: 'Cam Arancio Apodis',
        hex: '#E8561A',
        imageUrl: '/storage/images/lamborghini/revuelto/track-apex-arancio.webp',
        finish: 'Metallic',
      },
      {
        id: 'giallo-inti',
        label: 'Vàng Giallo Inti',
        hex: '#E8B500',
        imageUrl: '/storage/images/lamborghini/revuelto/track-top-giallo.webp',
        finish: 'Pearl',
      },
    ],
    highlights: [
      {
        id: 'revuelto-scissor-doors',
        title: 'Cửa cắt kéo biểu tượng V12',
        caption: 'Kích hoạt cơ cấu cửa cắt kéo mở lên trên ngay trong Showroom 3D.',
        badgeLabel: 'Góc 3D · Cửa cắt kéo',
        targetMode: '3d',
        camera: { position: [3.65, 1.68, 2.85], target: [0, 0.72, 0.15], fov: 36 },
        openDoors: true,
      },
      {
        id: 'revuelto-engine-rear',
        title: 'Khoang động cơ V12 lộ thiên & Đèn chữ Y',
        caption: 'Cụm ống xả lục giác kép đặt cao và đèn hậu chữ Y đặc trưng.',
        badgeLabel: 'Góc 3D · Đuôi xe',
        targetMode: '3d',
        galleryImageUrl: '/storage/images/lamborghini/revuelto/track-top-giallo.webp',
        thumbnailUrl: '/storage/images/lamborghini/revuelto/thumbs/track-top-giallo.webp',
        camera: { position: [1.62, 1.12, -3.65], target: [0, 0.68, -1.92], fov: 33 },
      },
      {
        id: 'revuelto-cockpit',
        title: 'Khoang lái 3 màn hình & Nút Start nắp đỏ',
        caption: 'Toàn cảnh Alcantara đen phối cam với nút khởi động kiểu chiến đấu cơ.',
        badgeLabel: 'Ảnh cận cảnh · Nội thất',
        targetMode: 'gallery',
        galleryImageUrl: '/storage/images/lamborghini/revuelto/interior-cockpit-wide.webp',
        thumbnailUrl: '/storage/images/lamborghini/revuelto/thumbs/interior-cockpit-wide.webp',
      },
    ],
    signaturePaints: [
      { id: 'arancio-apodis', label: 'Cam Arancio Apodis', hex: '#E8561A', finish: 'Metallic', isPreviewOnly: true },
      { id: 'giallo-inti', label: 'Vàng Giallo Inti', hex: '#E8B500', finish: 'Pearl', isPreviewOnly: true },
      { id: 'grigio-factory', label: 'Xám Grigio nguyên bản', hex: '#BEBEBE', finish: 'Metallic', isPreviewOnly: true },
    ],
    preferredBackendPaintOrder: [
      'PAINT_RACING_RED_MET',
      'PAINT_TITANIUM_MET',
      'PAINT_STEALTH_MATTE',
      'PAINT_OBSIDIAN_GLOSS',
      'PAINT_COBALT_MET',
      'PAINT_PLATINUM_PEARL',
    ],
    studioSwatches: [
      { id: 'arancio-apodis', label: 'Cam Arancio Apodis', hex: '#E8561A', previewHex: '#E8561A', finish: 'Metallic' },
      { id: 'grigio-factory', label: 'Xám Grigio nguyên bản', hex: null, previewHex: '#BEBEBE', finish: 'Metallic' },
      { id: 'verde-selvans', label: 'Xanh Verde Selvans', hex: '#4B6342', previewHex: '#4B6342', finish: 'Metallic' },
      { id: 'giallo-inti', label: 'Vàng Giallo Inti', hex: '#E8B500', previewHex: '#E8B500', finish: 'Pearl' },
      { id: 'nero-nemesis', label: 'Đen Nero Nemesis', hex: '#1B1E24', previewHex: '#1B1E24', finish: 'Matte' },
    ],
    initial3DOverviewCamera: { position: [4.15, 1.45, -4.45], target: [0, 0.5, 0], fov: 36 },
  },

  'lamborghini-temerario': {
    slug: 'lamborghini-temerario',
    catalogSwatches: [
      {
        id: 'blu-marinus',
        label: 'Xanh Blu Marinus',
        hex: '#007FA3',
        imageUrl: '/storage/images/lamborghini/temerario/front-three-quarter-blu.webp',
        finish: 'Metallic',
      },
      {
        id: 'giallo-inti',
        label: 'Vàng Giallo Inti',
        hex: '#F2C200',
        imageUrl: '/storage/images/lamborghini/temerario/front-headlights-track-giallo.webp',
        finish: 'Pearl',
      },
      {
        id: 'bianco-monocerus',
        label: 'Trắng Bianco Monocerus',
        hex: '#ECEEF1',
        imageUrl: '/storage/images/lamborghini/temerario/rear-exhaust-villa.webp',
        finish: 'Pearl',
      },
    ],
    highlights: [
      {
        id: 'temerario-headlights',
        title: 'Đèn trước & Dải DRL lục giác',
        caption: 'Góc 3D cận đầu xe làm nổi bật cụm đèn pha và dải DRL lục giác đặc trưng.',
        badgeLabel: 'Góc 3D · Đèn trước',
        targetMode: '3d',
        galleryImageUrl: '/storage/images/lamborghini/temerario/front-headlights-track-giallo.webp',
        thumbnailUrl: '/storage/images/lamborghini/temerario/thumbs/front-headlights-track-giallo.webp',
        camera: { position: [1.68, 0.86, 3.45], target: [0.42, 0.5, 1.82], fov: 32 },
      },
      {
        id: 'temerario-exhaust',
        title: 'Ống xả lục giác trung tâm & Đuôi xe',
        caption: 'Cụm khuếch tán khí động học gói Alleggerita.',
        badgeLabel: 'Góc 3D · Đuôi xe',
        targetMode: '3d',
        galleryImageUrl: '/storage/images/lamborghini/temerario/rear-exhaust-villa.webp',
        thumbnailUrl: '/storage/images/lamborghini/temerario/thumbs/rear-exhaust-villa.webp',
        camera: { position: [1.58, 1.1, -3.65], target: [0, 0.64, -1.94], fov: 33 },
      },
      {
        id: 'temerario-cockpit',
        title: 'Khoang lái 3 màn hình & Carbon',
        caption: 'Bảng điều khiển hướng người lái bọc da nâu phối sợi carbon.',
        badgeLabel: 'Ảnh cận cảnh · Nội thất',
        targetMode: 'gallery',
        galleryImageUrl: '/storage/images/lamborghini/temerario/interior-cockpit-wide.webp',
        thumbnailUrl: '/storage/images/lamborghini/temerario/thumbs/interior-cockpit-wide.webp',
      },
    ],
    signaturePaints: [
      { id: 'verde-factory', label: 'Xanh Lá Verde Mantis', hex: '#2FF100', finish: 'Metallic', isPreviewOnly: true },
      { id: 'blu-marinus', label: 'Xanh Blu Marinus', hex: '#007FA3', finish: 'Metallic', isPreviewOnly: true },
      { id: 'giallo-inti', label: 'Vàng Giallo Inti', hex: '#F2C200', finish: 'Pearl', isPreviewOnly: true },
    ],
    preferredBackendPaintOrder: [
      'PAINT_COBALT_MET',
      'PAINT_RACING_RED_MET',
      'PAINT_PLATINUM_PEARL',
      'PAINT_STEALTH_MATTE',
      'PAINT_TITANIUM_MET',
      'PAINT_OBSIDIAN_GLOSS',
    ],
    studioSwatches: [
      { id: 'verde-factory', label: 'Xanh Verde Mantis nguyên bản', hex: null, previewHex: '#2FF100', finish: 'Metallic' },
      { id: 'blu-marinus', label: 'Xanh Blu Marinus', hex: '#007FA3', previewHex: '#007FA3', finish: 'Metallic' },
      { id: 'giallo-inti', label: 'Vàng Giallo Inti', hex: '#F2C200', previewHex: '#F2C200', finish: 'Pearl' },
      { id: 'verde-mercurius', label: 'Xanh Verde Mercurius', hex: '#7C9A2E', previewHex: '#7C9A2E', finish: 'Metallic' },
      { id: 'bianco-monocerus', label: 'Trắng Bianco Monocerus', hex: '#ECEEF1', previewHex: '#ECEEF1', finish: 'Pearl' },
    ],
    initial3DOverviewCamera: { position: [4.25, 1.46, 4.45], target: [0, 0.48, 0], fov: 36 },
  },

  'lamborghini-urus-se': {
    slug: 'lamborghini-urus-se',
    catalogSwatches: [
      {
        id: 'arancio-egon',
        label: 'Cam Arancio Egon',
        hex: '#FF6600',
        imageUrl: '/storage/images/lamborghini/urus-se/front-three-quarter-arancio-dust.webp',
        finish: 'Metallic',
      },
      {
        id: 'giallo-auge',
        label: 'Vàng Giallo Auge',
        hex: '#F2B705',
        imageUrl: '/storage/images/lamborghini/urus-se/front-giallo-splash.webp',
        finish: 'Pearl',
      },
    ],
    highlights: [
      {
        id: 'urus-wheels',
        title: 'Mâm 23" & Kẹp phanh hiệu năng',
        caption: 'Góc 3D cận bánh trước với bộ phanh cỡ lớn cho Super SUV 800 HP.',
        badgeLabel: 'Góc 3D · Mâm & phanh',
        targetMode: '3d',
        galleryImageUrl: '/storage/images/lamborghini/urus-se/side-profile-coast-sunset.webp',
        thumbnailUrl: '/storage/images/lamborghini/urus-se/thumbs/side-profile-coast-sunset.webp',
        camera: { position: [2.46, 0.66, 2.08], target: [0.74, 0.35, 1.32], fov: 32 },
      },
      {
        id: 'urus-headlights',
        title: 'Dải đèn LED ma trận thế hệ SE',
        caption: 'Nắp ca-pô thiết kế nổi mạch kéo dài cùng cụm đèn LED chữ Y mới.',
        badgeLabel: 'Góc 3D · Cụm đèn',
        targetMode: '3d',
        galleryImageUrl: '/storage/images/lamborghini/urus-se/front-three-quarter-arancio-dust.webp',
        thumbnailUrl: '/storage/images/lamborghini/urus-se/thumbs/front-three-quarter-arancio-dust.webp',
        camera: { position: [1.72, 1.08, 3.55], target: [0.42, 0.74, 1.86], fov: 32 },
      },
      {
        id: 'urus-cockpit',
        title: 'Khoang lái Alcantara phối da cam',
        caption: 'Cụm chuyển chế độ lái Tamburo đỏ và hai màn hình trung tâm.',
        badgeLabel: 'Ảnh cận cảnh · Nội thất',
        targetMode: 'gallery',
        galleryImageUrl: '/storage/images/lamborghini/urus-se/interior-cockpit-orange.webp',
        thumbnailUrl: '/storage/images/lamborghini/urus-se/thumbs/interior-cockpit-orange.webp',
      },
    ],
    signaturePaints: [
      { id: 'arancio-egon', label: 'Cam Arancio Egon', hex: '#FF6600', finish: 'Metallic', isPreviewOnly: true },
      { id: 'giallo-auge', label: 'Vàng Giallo Auge', hex: '#F2B705', finish: 'Pearl', isPreviewOnly: true },
      { id: 'blu-eleos', label: 'Xanh Blu Eleos', hex: '#184A8C', finish: 'Metallic', isPreviewOnly: true },
    ],
    preferredBackendPaintOrder: [
      'PAINT_RACING_RED_MET',
      'PAINT_COBALT_MET',
      'PAINT_OBSIDIAN_GLOSS',
      'PAINT_STEALTH_MATTE',
      'PAINT_TITANIUM_MET',
      'PAINT_PLATINUM_PEARL',
    ],
    studioSwatches: [
      { id: 'arancio-egon-factory', label: 'Cam Arancio Egon nguyên bản', hex: null, previewHex: '#FF6600', finish: 'Metallic' },
      { id: 'giallo-auge', label: 'Vàng Giallo Auge', hex: '#F2B705', previewHex: '#F2B705', finish: 'Pearl' },
      { id: 'blu-eleos', label: 'Xanh Blu Eleos', hex: '#184A8C', previewHex: '#184A8C', finish: 'Metallic' },
      { id: 'nero-noctis', label: 'Đen Nero Noctis', hex: '#16181D', previewHex: '#16181D', finish: 'Glossy' },
      { id: 'bianco-sapphirus', label: 'Trắng Bianco Sapphirus', hex: '#ECEEF1', previewHex: '#ECEEF1', finish: 'Pearl' },
    ],
    initial3DOverviewCamera: { position: [-4.4, 1.68, 4.65], target: [0, 0.65, 0], fov: 36 },
  },

  // ===========================================================================
  // TOYOTA
  // ===========================================================================
  'toyota-camry-hev': {
    slug: 'toyota-camry-hev',
    catalogSwatches: [
      {
        id: 'heavy-metal',
        label: 'Bạc Heavy Metal',
        hex: '#949EA2',
        imageUrl: '/storage/images/toyota/camry/front-three-quarter-silver.webp',
        finish: 'Metallic',
      },
      {
        id: 'supersonic-red',
        label: 'Đỏ Supersonic',
        hex: '#B31622',
        imageUrl: '/storage/images/toyota/camry/front-three-quarter-red-night.webp',
        finish: 'Metallic',
      },
      {
        id: 'underground-grey',
        label: 'Xám Underground',
        hex: '#4C5258',
        imageUrl: '/storage/images/toyota/camry/rear-three-quarter-grey.webp',
        finish: 'Metallic',
      },
    ],
    highlights: [
      {
        id: 'camry-cockpit',
        title: 'Khoang lái màn hình kép 12,3 inch',
        caption: 'Góc 3D nhìn vào bảng táp-lô bọc da và giao diện đa thông tin hiện đại.',
        badgeLabel: 'Góc 3D · Khoang lái',
        targetMode: '3d',
        galleryImageUrl: '/storage/images/toyota/camry/interior-cockpit-red.webp',
        thumbnailUrl: '/storage/images/toyota/camry/thumbs/interior-cockpit-red.webp',
        camera: { position: [2.12, 1.58, 1.08], target: [0.05, 0.86, 0.12], fov: 34 },
      },
      {
        id: 'camry-headlights',
        title: 'Đèn định vị Hammerhead LED',
        caption: 'Góc 3D đầu xe với lưới tản nhiệt tổ ong bản rộng.',
        badgeLabel: 'Góc 3D · Cụm đèn',
        targetMode: '3d',
        galleryImageUrl: '/storage/images/toyota/camry/front-three-quarter-silver.webp',
        thumbnailUrl: '/storage/images/toyota/camry/thumbs/front-three-quarter-silver.webp',
        camera: { position: [1.76, 0.96, 3.55], target: [0.42, 0.66, 1.86], fov: 32 },
      },
      {
        id: 'camry-rear',
        title: 'Đuôi xe & Đèn hậu LED chữ C',
        caption: 'Phiên bản HEV với ống xả kép cân đối phía sau.',
        badgeLabel: 'Ảnh cận cảnh',
        targetMode: 'gallery',
        galleryImageUrl: '/storage/images/toyota/camry/rear-three-quarter-grey.webp',
        thumbnailUrl: '/storage/images/toyota/camry/thumbs/rear-three-quarter-grey.webp',
      },
    ],
    signaturePaints: [
      { id: 'ocean-gem', label: 'Xanh Ocean Gem', hex: '#1E6F78', finish: 'Pearl', isPreviewOnly: true },
      { id: 'heavy-metal-factory', label: 'Bạc Heavy Metal nguyên bản', hex: '#949EA2', finish: 'Metallic', isPreviewOnly: true },
      { id: 'supersonic-red', label: 'Đỏ Supersonic', hex: '#B31622', finish: 'Metallic', isPreviewOnly: true },
    ],
    preferredBackendPaintOrder: [
      'PAINT_COBALT_MET',
      'PAINT_TITANIUM_MET',
      'PAINT_RACING_RED_MET',
      'PAINT_PLATINUM_PEARL',
      'PAINT_OBSIDIAN_GLOSS',
      'PAINT_STEALTH_MATTE',
    ],
    studioSwatches: [
      { id: 'ocean-gem', label: 'Xanh Ocean Gem', hex: '#1E6F78', previewHex: '#1E6F78', finish: 'Pearl' },
      { id: 'heavy-metal-factory', label: 'Bạc Heavy Metal nguyên bản', hex: null, previewHex: '#949EA2', finish: 'Metallic' },
      { id: 'supersonic-red', label: 'Đỏ Supersonic', hex: '#B31622', previewHex: '#B31622', finish: 'Metallic' },
      { id: 'underground-grey', label: 'Xám Underground', hex: '#4C5258', previewHex: '#4C5258', finish: 'Metallic' },
      { id: 'wind-chill-pearl', label: 'Trắng Ngọc Trai', hex: '#ECEEF1', previewHex: '#ECEEF1', finish: 'Pearl' },
    ],
    initial3DOverviewCamera: { position: [-4.25, 1.52, 4.45], target: [0, 0.54, 0], fov: 36 },
  },

  'toyota-gr-supra': {
    slug: 'toyota-gr-supra',
    catalogSwatches: [
      {
        id: 'renaissance-red',
        label: 'Đỏ Renaissance',
        hex: '#C31F1F',
        imageUrl: '/storage/images/toyota/gr-supra/hero-track-red-sunset.webp',
        finish: 'Metallic',
      },
      {
        id: 'absolute-zero',
        label: 'Trắng Absolute Zero',
        hex: '#ECEEF1',
        imageUrl: '/storage/images/toyota/gr-supra/side-profile-studio-white.webp',
        finish: 'Pearl',
      },
    ],
    highlights: [
      {
        id: 'supra-wheels',
        title: 'Mâm rèn đa chấu & Phanh GR',
        caption: 'Góc 3D cận bánh trước lộ rõ mâm rèn và kẹp phanh hiệu năng.',
        badgeLabel: 'Góc 3D · Mâm & phanh',
        targetMode: '3d',
        galleryImageUrl: '/storage/images/toyota/gr-supra/side-profile-studio-white.webp',
        thumbnailUrl: '/storage/images/toyota/gr-supra/thumbs/side-profile-studio-white.webp',
        camera: { position: [2.48, 0.62, 2.02], target: [0.81, 0.34, 1.26], fov: 32 },
      },
      {
        id: 'supra-headlights',
        title: 'Cụm đèn LED 6 bi & Hốc gió trước',
        caption: 'Thiết kế mũi xe dài đặc trưng tỉ lệ coupe trục ngắn GR.',
        badgeLabel: 'Góc 3D · Cụm đèn',
        targetMode: '3d',
        galleryImageUrl: '/storage/images/toyota/gr-supra/front-headlights-mountain.webp',
        thumbnailUrl: '/storage/images/toyota/gr-supra/thumbs/front-headlights-mountain.webp',
        camera: { position: [1.74, 0.9, 3.52], target: [0.42, 0.58, 1.88], fov: 32 },
      },
      {
        id: 'supra-rear',
        title: 'Cánh gió Ducktail & Đèn sương mù kiểu F1',
        caption: 'Góc sau thể thao cùng cặp ống xả kép đường kính lớn.',
        badgeLabel: 'Ảnh cận cảnh',
        targetMode: 'gallery',
        galleryImageUrl: '/storage/images/toyota/gr-supra/rear-three-quarter-red.webp',
        thumbnailUrl: '/storage/images/toyota/gr-supra/thumbs/rear-three-quarter-red.webp',
      },
    ],
    signaturePaints: [
      { id: 'nitro-yellow', label: 'Vàng Nitro Yellow', hex: '#E5B80B', finish: 'Pearl', isPreviewOnly: true },
      { id: 'renaissance-red-factory', label: 'Đỏ Renaissance nguyên bản', hex: '#C31F1F', finish: 'Metallic', isPreviewOnly: true },
      { id: 'absolute-zero', label: 'Trắng Absolute Zero', hex: '#ECEEF1', finish: 'Pearl', isPreviewOnly: true },
    ],
    preferredBackendPaintOrder: [
      'PAINT_RACING_RED_MET',
      'PAINT_PLATINUM_PEARL',
      'PAINT_STEALTH_MATTE',
      'PAINT_OBSIDIAN_GLOSS',
      'PAINT_TITANIUM_MET',
      'PAINT_COBALT_MET',
    ],
    studioSwatches: [
      { id: 'nitro-yellow', label: 'Vàng Nitro', hex: '#E5B80B', previewHex: '#E5B80B', finish: 'Pearl' },
      { id: 'renaissance-red-factory', label: 'Đỏ Renaissance nguyên bản', hex: null, previewHex: '#C31F1F', finish: 'Metallic' },
      { id: 'absolute-zero', label: 'Trắng Absolute Zero', hex: '#ECEEF1', previewHex: '#ECEEF1', finish: 'Pearl' },
      { id: 'nocturnal-black', label: 'Đen Nocturnal', hex: '#17191E', previewHex: '#17191E', finish: 'Glossy' },
      { id: 'phantom-matte-grey', label: 'Xám Phantom Nhám', hex: '#484D54', previewHex: '#484D54', finish: 'Matte' },
    ],
    initial3DOverviewCamera: { position: [-4.25, 1.48, 4.45], target: [0, 0.5, 0], fov: 36 },
  },

  'toyota-land-cruiser-300': {
    slug: 'toyota-land-cruiser-300',
    catalogSwatches: [
      {
        id: 'precious-white',
        label: 'Trắng Ngọc Trai',
        hex: '#F1EFE8',
        imageUrl: '/storage/images/toyota/land-cruiser-300/front-three-quarter-pearl-forest.webp',
        finish: 'Pearl',
      },
    ],
    highlights: [
      {
        id: 'lc300-grille',
        title: 'Lưới tản nhiệt nan ngang & Đèn LED 3 bóng',
        caption: 'Góc 3D chính diện làm nổi bật mặt ca-lăng bề thế và cụm đèn thích ứng.',
        badgeLabel: 'Góc 3D · Lưới tản nhiệt',
        targetMode: '3d',
        galleryImageUrl: '/storage/images/toyota/land-cruiser-300/front-grille-headlights.webp',
        thumbnailUrl: '/storage/images/toyota/land-cruiser-300/thumbs/front-grille-headlights.webp',
        camera: { position: [1.8, 1.22, 3.68], target: [0.44, 0.84, 1.94], fov: 32 },
      },
      {
        id: 'lc300-wheels',
        title: 'Mâm đa chấu & Bệ bước thân xe',
        caption: 'Góc 3D cận hông bánh trước trên nền khung gầm GA-F.',
        badgeLabel: 'Góc 3D · Mâm & phanh',
        targetMode: '3d',
        galleryImageUrl: '/storage/images/toyota/land-cruiser-300/side-profile-pearl.webp',
        thumbnailUrl: '/storage/images/toyota/land-cruiser-300/thumbs/side-profile-pearl.webp',
        camera: { position: [2.56, 0.7, 2.18], target: [0.76, 0.38, 1.41], fov: 32 },
      },
      {
        id: 'lc300-cabin',
        title: 'Ghế da đục lỗ thông gió & Cửa sổ trời',
        caption: 'Không gian nội thất VX-R Hybrid chú trọng sự bền bỉ và tiện nghi đường dài.',
        badgeLabel: 'Ảnh cận cảnh · Nội thất',
        targetMode: 'gallery',
        galleryImageUrl: '/storage/images/toyota/land-cruiser-300/interior-leather-sunroof.webp',
        thumbnailUrl: '/storage/images/toyota/land-cruiser-300/thumbs/interior-leather-sunroof.webp',
      },
    ],
    signaturePaints: [
      { id: 'avant-garde-bronze', label: 'Đồng Ánh Kim Avant-Garde Bronze', hex: '#6E6356', finish: 'Metallic', isPreviewOnly: true },
      { id: 'precious-white-factory', label: 'Trắng Ngọc Trai nguyên bản', hex: '#F1EFE8', finish: 'Pearl', isPreviewOnly: true },
      { id: 'dark-blue-mica', label: 'Xanh Đen Dark Blue Mica', hex: '#182F4E', finish: 'Metallic', isPreviewOnly: true },
    ],
    preferredBackendPaintOrder: [
      'PAINT_PLATINUM_PEARL',
      'PAINT_OBSIDIAN_GLOSS',
      'PAINT_TITANIUM_MET',
      'PAINT_STEALTH_MATTE',
      'PAINT_COBALT_MET',
      'PAINT_RACING_RED_MET',
    ],
    studioSwatches: [
      { id: 'avant-garde-bronze', label: 'Đồng Avant-Garde Bronze', hex: '#6E6356', previewHex: '#6E6356', finish: 'Metallic' },
      { id: 'precious-white-factory', label: 'Trắng Ngọc Trai nguyên bản', hex: null, previewHex: '#F1EFE8', finish: 'Pearl' },
      { id: 'attitude-black', label: 'Đen Attitude Black', hex: '#16181D', previewHex: '#16181D', finish: 'Metallic' },
      { id: 'dark-blue-mica', label: 'Xanh Đen Dark Blue Mica', hex: '#182F4E', previewHex: '#182F4E', finish: 'Metallic' },
      { id: 'silver-metallic', label: 'Bạc Silver Metallic', hex: '#A8B0B8', previewHex: '#A8B0B8', finish: 'Metallic' },
    ],
    initial3DOverviewCamera: { position: [-4.45, 1.72, 4.65], target: [0, 0.72, 0], fov: 36 },
  },

  // ===========================================================================
  // VINFAST (Image-Only Verified)
  // ===========================================================================
  'vinfast-vf7': {
    slug: 'vinfast-vf7',
    catalogSwatches: [
      {
        id: 'crimson-red',
        label: 'Đỏ Crimson Red',
        hex: '#A61B23',
        imageUrl: '/storage/images/vinfast/vf7/front-three-quarter-crimson-night.webp',
        finish: 'Metallic',
      },
      {
        id: 'neptune-grey',
        label: 'Xám Neptune Grey',
        hex: '#6C7278',
        imageUrl: '/storage/images/vinfast/vf7/front-three-quarter-grey-highway.webp',
        finish: 'Metallic',
      },
    ],
    highlights: [
      {
        id: 'vf7-glass-roof',
        title: 'Trần kính toàn cảnh từ trên cao',
        caption: 'Tấm kính toàn cảnh liền mạch kéo dài cùng tạo hình nóc xe dốc thể thao.',
        badgeLabel: 'Ảnh cận cảnh · Trần kính',
        targetMode: 'gallery',
        galleryImageUrl: '/storage/images/vinfast/vf7/top-view-crimson-panoramic.webp',
        thumbnailUrl: '/storage/images/vinfast/vf7/thumbs/top-view-crimson-panoramic.webp',
      },
      {
        id: 'vf7-cockpit',
        title: 'Khoang lái hướng người lái D-Cut',
        caption: 'Nội thất hai tông nâu – đen tối ưu tầm quan sát cho người cầm lái.',
        badgeLabel: 'Ảnh cận cảnh · Nội thất',
        targetMode: 'gallery',
        galleryImageUrl: '/storage/images/vinfast/vf7/interior-cockpit-wide.webp',
        thumbnailUrl: '/storage/images/vinfast/vf7/thumbs/interior-cockpit-wide.webp',
      },
      {
        id: 'vf7-console',
        title: 'Màn hình 12,9 inch & Phím piano',
        caption: 'Cụm điều khiển trung tâm xoay nhẹ về phía người lái.',
        badgeLabel: 'Ảnh cận cảnh · Công nghệ',
        targetMode: 'gallery',
        galleryImageUrl: '/storage/images/vinfast/vf7/interior-console-screen.webp',
        thumbnailUrl: '/storage/images/vinfast/vf7/thumbs/interior-console-screen.webp',
      },
    ],
    signaturePaints: [
      {
        id: 'crimson-red',
        label: 'Đỏ Crimson Red',
        hex: '#A61B23',
        finish: 'Metallic',
        isPreviewOnly: true,
        photoUrl: '/storage/images/vinfast/vf7/front-three-quarter-crimson-night.webp',
      },
      {
        id: 'neptune-grey',
        label: 'Xám Neptune Grey',
        hex: '#6C7278',
        finish: 'Metallic',
        isPreviewOnly: true,
        photoUrl: '/storage/images/vinfast/vf7/front-three-quarter-grey-highway.webp',
      },
    ],
    preferredBackendPaintOrder: [
      'PAINT_RACING_RED_MET',
      'PAINT_TITANIUM_MET',
      'PAINT_OBSIDIAN_GLOSS',
      'PAINT_PLATINUM_PEARL',
      'PAINT_STEALTH_MATTE',
      'PAINT_COBALT_MET',
    ],
    studioSwatches: [],
  },

  'vinfast-vf8': {
    slug: 'vinfast-vf8',
    catalogSwatches: [
      {
        id: 'deep-ocean',
        label: 'Xanh Deep Ocean',
        hex: '#1D543D',
        imageUrl: '/storage/images/vinfast/vf8/front-three-quarter-green-sunset.webp',
        finish: 'Metallic',
      },
      {
        id: 'crimson-red',
        label: 'Đỏ Crimson Red',
        hex: '#A61B23',
        imageUrl: '/storage/images/vinfast/vf8/front-three-quarter-crimson-city.webp',
        finish: 'Metallic',
      },
    ],
    highlights: [
      {
        id: 'vf8-interior',
        title: 'Khoang lái Nâu Saddle Brown & Màn hình 15,6 inch',
        caption: 'Thiết kế tối giản bọc da sang trọng với trợ lý ảo và màn hình giải trí cỡ lớn.',
        badgeLabel: 'Ảnh cận cảnh · Nội thất',
        targetMode: 'gallery',
        galleryImageUrl: '/storage/images/vinfast/vf8/interior-cockpit-saddle-brown.webp',
        thumbnailUrl: '/storage/images/vinfast/vf8/thumbs/interior-cockpit-saddle-brown.webp',
      },
      {
        id: 'vf8-sunroof',
        title: 'Không gian gia đình & Cửa sổ trời',
        caption: 'Khoang hành khách rộng rãi với cửa sổ trời toàn cảnh thoáng đãng.',
        badgeLabel: 'Ảnh cận cảnh',
        targetMode: 'gallery',
        galleryImageUrl: '/storage/images/vinfast/vf8/interior-family-sunroof.webp',
        thumbnailUrl: '/storage/images/vinfast/vf8/thumbs/interior-family-sunroof.webp',
      },
      {
        id: 'vf8-highway',
        title: 'Dáng SUV điện hạng D nhìn từ trên cao',
        caption: 'Tỷ lệ thân xe cân đối với màu Xanh Deep Ocean trên cung đường ven biển.',
        badgeLabel: 'Ảnh cận cảnh',
        targetMode: 'gallery',
        galleryImageUrl: '/storage/images/vinfast/vf8/coastal-highway-green.webp',
        thumbnailUrl: '/storage/images/vinfast/vf8/thumbs/coastal-highway-green.webp',
      },
    ],
    signaturePaints: [
      {
        id: 'deep-ocean',
        label: 'Xanh Deep Ocean',
        hex: '#1D543D',
        finish: 'Metallic',
        isPreviewOnly: true,
        photoUrl: '/storage/images/vinfast/vf8/front-three-quarter-green-sunset.webp',
      },
      {
        id: 'crimson-red',
        label: 'Đỏ Crimson Red',
        hex: '#A61B23',
        finish: 'Metallic',
        isPreviewOnly: true,
        photoUrl: '/storage/images/vinfast/vf8/front-three-quarter-crimson-city.webp',
      },
    ],
    preferredBackendPaintOrder: [
      'PAINT_COBALT_MET',
      'PAINT_RACING_RED_MET',
      'PAINT_PLATINUM_PEARL',
      'PAINT_TITANIUM_MET',
      'PAINT_OBSIDIAN_GLOSS',
      'PAINT_STEALTH_MATTE',
    ],
    studioSwatches: [],
  },

  'vinfast-vf9': {
    slug: 'vinfast-vf9',
    catalogSwatches: [
      {
        id: 'neptune-grey',
        label: 'Xám Neptune Grey',
        hex: '#72777E',
        imageUrl: '/storage/images/vinfast/vf9/front-three-quarter-grey-bridge.webp',
        finish: 'Metallic',
      },
      {
        id: 'deep-ocean-studio',
        label: 'Xanh Deep Ocean',
        hex: '#1B4232',
        imageUrl: '/storage/images/vinfast/vf9/duo-front-rear-studio.webp',
        finish: 'Metallic',
      },
    ],
    highlights: [
      {
        id: 'vf9-cabin',
        title: 'Khoang cabin 15,6 inch & Đèn viền nội thất',
        caption: 'Nội thất Nâu Saddle Brown trên dòng SUV điện hạng E đầu bảng.',
        badgeLabel: 'Ảnh cận cảnh · Khoang cabin',
        targetMode: 'gallery',
        galleryImageUrl: '/storage/images/vinfast/vf9/interior-cockpit-saddle-brown.webp',
        thumbnailUrl: '/storage/images/vinfast/vf9/thumbs/interior-cockpit-saddle-brown.webp',
      },
      {
        id: 'vf9-rear',
        title: 'Đuôi xe Xám Neptune & Tay nắm ẩn',
        caption: 'Dải đèn hậu LED trải ngang đi cùng bộ mâm đa chấu 21 inch.',
        badgeLabel: 'Ảnh cận cảnh',
        targetMode: 'gallery',
        galleryImageUrl: '/storage/images/vinfast/vf9/rear-three-quarter-grey-villa.webp',
        thumbnailUrl: '/storage/images/vinfast/vf9/thumbs/rear-three-quarter-grey-villa.webp',
      },
      {
        id: 'vf9-studio-duo',
        title: 'Phối màu Xanh Deep Ocean & Jet Black',
        caption: 'Hình ảnh hai tùy chọn màu thân xe cỡ lớn trong studio kiến trúc.',
        badgeLabel: 'Ảnh cận cảnh',
        targetMode: 'gallery',
        galleryImageUrl: '/storage/images/vinfast/vf9/duo-front-rear-studio.webp',
        thumbnailUrl: '/storage/images/vinfast/vf9/thumbs/duo-front-rear-studio.webp',
      },
    ],
    signaturePaints: [
      {
        id: 'neptune-grey',
        label: 'Xám Neptune Grey',
        hex: '#72777E',
        finish: 'Metallic',
        isPreviewOnly: true,
        photoUrl: '/storage/images/vinfast/vf9/front-three-quarter-grey-bridge.webp',
      },
      {
        id: 'deep-ocean-studio',
        label: 'Xanh Deep Ocean',
        hex: '#1B4232',
        finish: 'Metallic',
        isPreviewOnly: true,
        photoUrl: '/storage/images/vinfast/vf9/duo-front-rear-studio.webp',
      },
    ],
    preferredBackendPaintOrder: [
      'PAINT_TITANIUM_MET',
      'PAINT_STEALTH_MATTE',
      'PAINT_OBSIDIAN_GLOSS',
      'PAINT_COBALT_MET',
      'PAINT_PLATINUM_PEARL',
      'PAINT_RACING_RED_MET',
    ],
    studioSwatches: [],
  },
};

export function getAllVehicleShowroomSlugs(): string[] {
  return Object.keys(PROFILES);
}

export function getVehicleShowroomProfile(slug: string | null | undefined): VehicleShowroomProfile | null {
  if (!slug) return null;
  return PROFILES[slug.toLowerCase()] ?? null;
}

export function getCatalogColorSwatches(slug: string | null | undefined): readonly CatalogColorSwatch[] {
  return getVehicleShowroomProfile(slug)?.catalogSwatches.slice(0, 3) ?? [];
}

export function getVehicleDetailHighlights(slug: string | null | undefined): readonly VehicleDetailHighlight[] {
  return getVehicleShowroomProfile(slug)?.highlights.slice(0, 3) ?? [];
}

export function sortBackendPaintOptions<T extends { code: string; displayOrder: number }>(
  options: readonly T[],
  slug: string | null | undefined,
): T[] {
  const preferred = getVehicleShowroomProfile(slug)?.preferredBackendPaintOrder ?? DEFAULT_BACKEND_PAINT_ORDER;
  const orderMap = new Map(preferred.map((code, index) => [code.toUpperCase(), index]));
  return [...options].sort((a, b) => {
    const rankA = orderMap.get(a.code.toUpperCase()) ?? 999;
    const rankB = orderMap.get(b.code.toUpperCase()) ?? 999;
    if (rankA !== rankB) return rankA - rankB;
    return a.displayOrder - b.displayOrder;
  });
}
