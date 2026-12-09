import type {
  CompatibilityEvaluationResult,
  OptionGroupDto,
  OptionItemDto,
  SavedConfigurationDto,
} from '../services/apiClient';

export interface ReviewedOptionItem {
  code: string;
  name: string;
  hexColor: string | null;
  paintFinish: string | null;
  retailPriceDelta: number;
  effectivePriceDelta: number;
  isIncludedFree: boolean;
  includedByPackageCode: string | null;
}

export interface ReviewedOptionGroup {
  groupCode: string;
  groupName: string;
  items: ReviewedOptionItem[];
}

export function groupSelectedOptionsForReview(
  groups: readonly OptionGroupDto[],
  evaluation: CompatibilityEvaluationResult | null,
  selectedCodes: readonly string[],
): ReviewedOptionGroup[] {
  const optionByCode = new Map<string, OptionItemDto>();
  for (const g of groups) {
    for (const opt of g.options) {
      optionByCode.set(opt.code, opt);
    }
  }

  const lineByCode = new Map(evaluation?.items.map((item) => [item.code, item]) ?? []);
  const targetCodes = evaluation ? evaluation.resolvedOptionCodes : selectedCodes;
  const activeSet = new Set(targetCodes);

  const grouped: ReviewedOptionGroup[] = [];
  for (const group of groups) {
    const groupItems: ReviewedOptionItem[] = [];
    for (const opt of group.options) {
      if (!activeSet.has(opt.code)) continue;
      const evalLine = lineByCode.get(opt.code);
      groupItems.push({
        code: opt.code,
        name: evalLine?.name ?? opt.name,
        hexColor: opt.hexColor ?? null,
        paintFinish: opt.paintFinish ?? null,
        retailPriceDelta: evalLine?.retailPriceDelta ?? opt.priceDelta,
        effectivePriceDelta: evalLine?.effectivePriceDelta ?? opt.priceDelta,
        isIncludedFree: evalLine?.isIncludedFree ?? false,
        includedByPackageCode: evalLine?.includedByPackageCode ?? null,
      });
    }
    if (groupItems.length > 0) {
      grouped.push({
        groupCode: group.code,
        groupName: group.name,
        items: groupItems,
      });
    }
  }

  // Append any server-resolved lines whose group might not exist in the UI group list
  const knownCodes = new Set(grouped.flatMap((g) => g.items.map((i) => i.code)));
  const extraItems: ReviewedOptionItem[] = [];
  for (const code of targetCodes) {
    if (knownCodes.has(code)) continue;
    const evalLine = lineByCode.get(code);
    const catalogOpt = optionByCode.get(code);
    extraItems.push({
      code,
      name: evalLine?.name ?? catalogOpt?.name ?? code,
      hexColor: catalogOpt?.hexColor ?? null,
      paintFinish: catalogOpt?.paintFinish ?? null,
      retailPriceDelta: evalLine?.retailPriceDelta ?? catalogOpt?.priceDelta ?? 0,
      effectivePriceDelta: evalLine?.effectivePriceDelta ?? catalogOpt?.priceDelta ?? 0,
      isIncludedFree: evalLine?.isIncludedFree ?? false,
      includedByPackageCode: evalLine?.includedByPackageCode ?? null,
    });
  }
  if (extraItems.length > 0) {
    grouped.push({
      groupCode: 'OTHER',
      groupName: 'Trang bị bổ sung',
      items: extraItems,
    });
  }

  return grouped;
}

export type ReviewConfirmationStatus = 'updating' | 'error' | 'conflict' | 'ready';

export interface ReviewConfirmationState {
  status: ReviewConfirmationStatus;
  canConfirm: boolean;
  conflicts: CompatibilityEvaluationResult['conflicts'];
}

export function getReviewConfirmationState({
  isEvaluating,
  evalError,
  currentEvaluation,
}: {
  isEvaluating: boolean;
  evalError: string | null;
  currentEvaluation: CompatibilityEvaluationResult | null;
}): ReviewConfirmationState {
  if (isEvaluating) {
    return { status: 'updating', canConfirm: false, conflicts: [] };
  }
  if (evalError) {
    return { status: 'error', canConfirm: false, conflicts: [] };
  }
  if (!currentEvaluation) {
    return { status: 'updating', canConfirm: false, conflicts: [] };
  }
  if (!currentEvaluation.isValid) {
    return {
      status: 'conflict',
      canConfirm: false,
      conflicts: currentEvaluation.conflicts,
    };
  }
  return { status: 'ready', canConfirm: true, conflicts: [] };
}

export function resolveShareCodeStatus({
  savedResult,
  initialShareCode,
  isDirtySinceShare,
}: {
  savedResult: SavedConfigurationDto | null;
  initialShareCode?: string | null;
  isDirtySinceShare: boolean;
}): {
  activeShareCode: string | null;
  staleShareCode: string | null;
} {
  if (savedResult?.shareCode) {
    return { activeShareCode: savedResult.shareCode, staleShareCode: null };
  }
  if (initialShareCode) {
    return isDirtySinceShare
      ? { activeShareCode: null, staleShareCode: initialShareCode }
      : { activeShareCode: initialShareCode, staleShareCode: null };
  }
  return { activeShareCode: null, staleShareCode: null };
}
