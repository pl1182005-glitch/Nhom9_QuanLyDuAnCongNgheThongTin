import { normalizeSemanticRole, type SemanticMaterialRole } from '../engine/paintEngine';
import type { Car3DRuntimeCapabilities } from '../components/three/CarModelRig';
import type {
  Asset3DMaterialMapping,
  Asset3DMeshMapping,
  EvaluatedOptionLineDto,
  OptionGroupDto,
  OptionItemDto,
  OptionRuleDto,
} from '../services/apiClient';

const EXCLUSIVE_SUBCATEGORIES_LOWER = new Set([
  'paint',
  'brakecaliper',
  'rimdesign',
  'seatcolor',
]);

export type OptionSelectionAction = 'locked' | 'noop' | 'selected' | 'deselected';

export interface OptionSelectionOutcome {
  nextCodes: string[];
  action: OptionSelectionAction;
  changed: boolean;
}

export type Option3DCapabilityKind =
  | 'live-material'
  | 'live-mesh'
  | 'live-rim-color'
  | 'live-rim-geometry'
  | 'asset-limited'
  | 'bundle-3d'
  | 'rule-linked'
  | 'business-only';

export interface Option3DImpactDescriptor {
  kind: Option3DCapabilityKind;
  badge: string;
  cleanDescription: string | null;
}

export function getOptionExclusivitySlot(
  opt: Pick<OptionItemDto, 'groupCode' | 'subCategory'>,
  groupSelectionMode: 'Single' | 'Multiple',
): string | null {
  if (groupSelectionMode === 'Single') {
    return `GROUP:${opt.groupCode.toLowerCase()}`;
  }
  const subLower = opt.subCategory.toLowerCase();
  if (EXCLUSIVE_SUBCATEGORIES_LOWER.has(subLower)) {
    return `SUB:${subLower}`;
  }
  return null;
}

function indexGroupOptions(groups: readonly OptionGroupDto[]) {
  const byLowerCode = new Map<
    string,
    { opt: OptionItemDto; selectionMode: 'Single' | 'Multiple'; slot: string | null }
  >();
  for (const grp of groups) {
    for (const opt of grp.options) {
      byLowerCode.set(opt.code.toLowerCase(), {
        opt,
        selectionMode: grp.selectionMode,
        slot: getOptionExclusivitySlot(opt, grp.selectionMode),
      });
    }
  }
  return byLowerCode;
}

/**
 * Computes the next user-owned option codes array synchronously using backend SelectionMode,
 * sub-category exclusivity, package `Includes` cascade on deselect, and lock checks.
 */
export function applyOptionSelection(
  prevCodes: readonly string[],
  opt: OptionItemDto,
  groups: readonly OptionGroupDto[],
  rules: readonly OptionRuleDto[],
  includedFreeCodes: ReadonlySet<string>,
): OptionSelectionOutcome {
  const optLower = opt.code.toLowerCase();
  for (const freeCode of includedFreeCodes) {
    if (freeCode.toLowerCase() === optLower) {
      return { nextCodes: [...prevCodes], action: 'locked', changed: false };
    }
  }

  const byLowerCode = indexGroupOptions(groups);
  const group = groups.find((g) => g.code.toLowerCase() === opt.groupCode.toLowerCase());
  const slot =
    byLowerCode.get(optLower)?.slot ??
    getOptionExclusivitySlot(opt, group?.selectionMode ?? 'Multiple');

  if (slot !== null) {
    let alreadySoleWinner = false;
    let peersInSlot = 0;
    for (const code of prevCodes) {
      const entry = byLowerCode.get(code.toLowerCase());
      if (entry?.slot === slot) {
        peersInSlot++;
        if (code.toLowerCase() === optLower) {
          alreadySoleWinner = true;
        }
      }
    }
    if (alreadySoleWinner && peersInSlot === 1) {
      return { nextCodes: [...prevCodes], action: 'noop', changed: false };
    }

    const filtered = prevCodes.filter((code) => {
      const entry = byLowerCode.get(code.toLowerCase());
      if (!entry) return code.toLowerCase() !== optLower;
      return entry.slot !== slot;
    });
    return {
      nextCodes: [...filtered, opt.code],
      action: 'selected',
      changed: true,
    };
  }

  const currentlySelected = prevCodes.some((c) => c.toLowerCase() === optLower);
  if (currentlySelected) {
    const includedTargets = new Set(
      rules
        .filter((r) => r.ruleType === 'Includes' && r.sourceOptionCode.toLowerCase() === optLower)
        .map((r) => r.targetOptionCode.toLowerCase()),
    );
    const nextCodes = prevCodes.filter((c) => {
      const lower = c.toLowerCase();
      return lower !== optLower && !includedTargets.has(lower);
    });
    return { nextCodes, action: 'deselected', changed: true };
  }

  return {
    nextCodes: [...prevCodes, opt.code],
    action: 'selected',
    changed: true,
  };
}

/**
 * Strips backend-auto-bundled (`isIncludedFree`) items when hydrating from autoResolve or share links,
 * so deselecting the parent package later never orphans bundled children into paid options.
 */
export function extractUserOwnedOptionCodes(
  items: readonly Pick<EvaluatedOptionLineDto, 'code' | 'isIncludedFree'>[],
): string[] {
  return items.filter((item) => !item.isIncludedFree).map((item) => item.code);
}

/**
 * Reconciles selected option codes against a variant's active catalog:
 * removes unavailable options and fills any empty exclusive slot with the catalog's default.
 */
export function reconcileSelectionWithCatalog(
  currentCodes: readonly string[],
  groups: readonly OptionGroupDto[],
): string[] {
  const byLowerCode = indexGroupOptions(groups);
  const nextCodes: string[] = [];
  const seenLower = new Set<string>();
  const occupiedSlots = new Set<string>();

  for (const raw of currentCodes) {
    const lower = raw.toLowerCase();
    const entry = byLowerCode.get(lower);
    if (!entry || seenLower.has(lower)) continue;
    if (entry.slot) {
      if (occupiedSlots.has(entry.slot)) continue;
      occupiedSlots.add(entry.slot);
    }
    seenLower.add(lower);
    nextCodes.push(entry.opt.code);
  }

  for (const grp of groups) {
    for (const opt of grp.options) {
      if (!opt.isDefault) continue;
      const slot = getOptionExclusivitySlot(opt, grp.selectionMode);
      if (slot && !occupiedSlots.has(slot)) {
        occupiedSlots.add(slot);
        seenLower.add(opt.code.toLowerCase());
        nextCodes.push(opt.code);
      }
    }
  }

  return nextCodes;
}

function stripMisleadingSpoiler3DNote(description: string | null): string | null {
  if (!description) return null;
  const cleaned = description.replace(/\s*\(hiển thị trực tiếp 3D\)/gi, '').trim();
  return cleaned || null;
}

/**
 * Returns transparent customer-facing capability status for each option on the currently loaded
 * (or metadata-resolved) 3D asset, without claiming geometry swaps or 3D changes that don't exist.
 */
export function describeOption3DImpact(params: {
  option: OptionItemDto;
  capabilities: Car3DRuntimeCapabilities | null;
  materialMappings: readonly Asset3DMaterialMapping[];
  meshMappings: readonly Asset3DMeshMapping[];
  rules: readonly OptionRuleDto[];
  hasReal3DAsset: boolean;
}): Option3DImpactDescriptor {
  const { option, capabilities, materialMappings, meshMappings, rules, hasReal3DAsset } = params;
  const codeUpper = option.code.toUpperCase();

  const roles = new Set<SemanticMaterialRole>();
  const matchedMeshCodes = new Set<string>();
  const matchedSwapCodes = new Set<string>();

  if (hasReal3DAsset) {
    if (capabilities) {
      for (const role of capabilities.matchedRoles) roles.add(role);
      for (const code of capabilities.matchedMeshOptionCodes) matchedMeshCodes.add(code.toUpperCase());
      for (const code of capabilities.matchedSwapOptionCodes) matchedSwapCodes.add(code.toUpperCase());
    } else {
      for (const mm of materialMappings) {
        const normalized = normalizeSemanticRole(mm.semanticRole);
        if (normalized) roles.add(normalized);
      }
      for (const ms of meshMappings) {
        matchedMeshCodes.add(ms.optionCode.toUpperCase());
        if (ms.actionType === 'SwapGroup') {
          matchedSwapCodes.add(ms.optionCode.toUpperCase());
        }
      }
    }
  }

  switch (option.subCategory) {
    case 'Paint':
      if (roles.has('BODY_PAINT')) {
        return { kind: 'live-material', badge: 'Đổi sơn 3D', cleanDescription: option.description };
      }
      return {
        kind: 'asset-limited',
        badge: hasReal3DAsset
          ? 'Mẫu 3D chưa hỗ trợ đổi sơn · vẫn tính giá & lưu'
          : 'Chưa có mô hình 3D · vẫn tính giá & lưu',
        cleanDescription: option.description,
      };

    case 'BrakeCaliper':
      if (roles.has('BRAKE_CALIPER')) {
        return {
          kind: 'live-material',
          badge: 'Đổi màu kẹp phanh 3D',
          cleanDescription: option.description,
        };
      }
      return {
        kind: 'asset-limited',
        badge: hasReal3DAsset
          ? 'Mẫu 3D chưa có cùm phanh rời · vẫn tính giá & lưu'
          : 'Chưa có mô hình 3D · vẫn tính giá & lưu',
        cleanDescription: option.description,
      };

    case 'RimDesign':
      if (matchedSwapCodes.has(codeUpper)) {
        return {
          kind: 'live-rim-geometry',
          badge: 'Đổi kiểu mâm 3D',
          cleanDescription: option.description,
        };
      }
      if (roles.has('WHEEL_RIM')) {
        return {
          kind: 'live-rim-color',
          badge: 'Đổi màu mâm 3D · giữ kiểu nan gốc',
          cleanDescription: option.description,
        };
      }
      return {
        kind: 'asset-limited',
        badge: hasReal3DAsset
          ? 'Mẫu 3D chưa hỗ trợ đổi mâm · vẫn tính giá & lưu'
          : 'Chưa có mô hình 3D · vẫn tính giá & lưu',
        cleanDescription: option.description,
      };

    case 'SeatColor':
      if (roles.has('SEAT_LEATHER')) {
        return {
          kind: 'live-material',
          badge: 'Đổi màu ghế 3D',
          cleanDescription: option.description,
        };
      }
      return {
        kind: 'asset-limited',
        badge: hasReal3DAsset
          ? 'Nội thất 3D cố định trên mẫu này · vẫn tính giá & lưu'
          : 'Chưa có mô hình 3D · vẫn tính giá & lưu',
        cleanDescription: option.description,
      };

    case 'Spoiler':
      if (matchedMeshCodes.has(codeUpper)) {
        return {
          kind: 'live-mesh',
          badge: 'Ẩn/hiện cánh gió 3D',
          cleanDescription: option.description,
        };
      }
      return {
        kind: 'asset-limited',
        badge: hasReal3DAsset
          ? 'Mẫu 3D không có cánh gió rời · vẫn tính giá & lưu'
          : 'Chưa có mô hình 3D · vẫn tính giá & lưu',
        cleanDescription: stripMisleadingSpoiler3DNote(option.description),
      };

    case 'Package': {
      const includes3DMesh = rules.some(
        (r) =>
          r.ruleType === 'Includes' &&
          r.sourceOptionCode.toUpperCase() === codeUpper &&
          matchedMeshCodes.has(r.targetOptionCode.toUpperCase()),
      );
      if (includes3DMesh) {
        return {
          kind: 'bundle-3d',
          badge: 'Gói ưu đãi · bật chi tiết 3D đi kèm',
          cleanDescription: option.description,
        };
      }
      return {
        kind: 'business-only',
        badge: 'Gói trang bị & tính giá · không đổi hình 3D',
        cleanDescription: option.description,
      };
    }

    default: {
      const requiresVisualCaliper = rules.some(
        (r) =>
          r.ruleType === 'Requires' &&
          r.sourceOptionCode.toUpperCase() === codeUpper &&
          r.targetOptionCode.toUpperCase().startsWith('CALIPER_'),
      );
      if (requiresVisualCaliper) {
        return {
          kind: 'rule-linked',
          badge: 'Trang bị kỹ thuật · kèm quy tắc kẹp phanh',
          cleanDescription: option.description,
        };
      }
      return {
        kind: 'business-only',
        badge: 'Trang bị kỹ thuật · tính giá & lưu',
        cleanDescription: option.description,
      };
    }
  }
}
