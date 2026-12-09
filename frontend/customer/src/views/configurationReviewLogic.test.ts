import { describe, expect, it } from 'vitest';
import type {
  CompatibilityEvaluationResult,
  OptionGroupDto,
  SavedConfigurationDto,
} from '../services/apiClient';
import {
  getReviewConfirmationState,
  groupSelectedOptionsForReview,
  resolveShareCodeStatus,
} from './configurationReviewLogic';

const sampleGroups: OptionGroupDto[] = [
  {
    id: 'g-ext',
    code: 'EXTERIOR',
    name: 'Ngoại thất',
    description: null,
    selectionMode: 'Multiple',
    displayOrder: 1,
    linkedCameraPresetCode: null,
    options: [
      {
        id: 'o-paint',
        code: 'PAINT_RED',
        groupCode: 'EXTERIOR',
        subCategory: 'Paint',
        name: 'Racing Red Metallic',
        description: null,
        hexColor: '#D71920',
        paintFinish: 'Metallic',
        roughness: null,
        metalness: null,
        clearcoat: null,
        clearcoatRoughness: null,
        priceDelta: 90_000_000,
        isDefault: true,
        displayOrder: 1,
      },
      {
        id: 'o-cal',
        code: 'CAL_YELLOW',
        groupCode: 'EXTERIOR',
        subCategory: 'BrakeCaliper',
        name: 'Cùm phanh Vàng PCCB',
        description: null,
        hexColor: '#D9A721',
        paintFinish: null,
        roughness: null,
        metalness: null,
        clearcoat: null,
        clearcoatRoughness: null,
        priceDelta: 45_000_000,
        isDefault: false,
        displayOrder: 2,
      },
    ],
  },
  {
    id: 'g-pkg',
    code: 'PACKAGES',
    name: 'Gói trang bị',
    description: null,
    selectionMode: 'Multiple',
    displayOrder: 2,
    linkedCameraPresetCode: null,
    options: [
      {
        id: 'o-pack',
        code: 'PKG_TRACK',
        groupCode: 'PACKAGES',
        subCategory: 'Package',
        name: 'Gói Track Carbon',
        description: null,
        hexColor: null,
        paintFinish: null,
        roughness: null,
        metalness: null,
        clearcoat: null,
        clearcoatRoughness: null,
        priceDelta: 120_000_000,
        isDefault: false,
        displayOrder: 1,
      },
    ],
  },
];

const validEval: CompatibilityEvaluationResult = {
  basePrice: 5_000_000_000,
  optionsTotal: 255_000_000,
  packageSavings: 45_000_000,
  grandTotal: 5_210_000_000,
  depositAmount: 260_000_000,
  isValid: true,
  resolvedOptionCodes: ['PAINT_RED', 'CAL_YELLOW', 'PKG_TRACK'],
  items: [
    {
      optionId: 'o-paint',
      code: 'PAINT_RED',
      groupCode: 'EXTERIOR',
      subCategory: 'Paint',
      name: 'Racing Red Metallic',
      retailPriceDelta: 90_000_000,
      effectivePriceDelta: 90_000_000,
      isIncludedFree: false,
      includedByPackageCode: null,
      includedByPackageOptionId: null,
    },
    {
      optionId: 'o-cal',
      code: 'CAL_YELLOW',
      groupCode: 'EXTERIOR',
      subCategory: 'BrakeCaliper',
      name: 'Cùm phanh Vàng PCCB',
      retailPriceDelta: 45_000_000,
      effectivePriceDelta: 0,
      isIncludedFree: true,
      includedByPackageCode: 'PKG_TRACK',
      includedByPackageOptionId: 'o-pack',
    },
    {
      optionId: 'o-pack',
      code: 'PKG_TRACK',
      groupCode: 'PACKAGES',
      subCategory: 'Package',
      name: 'Gói Track Carbon',
      retailPriceDelta: 120_000_000,
      effectivePriceDelta: 120_000_000,
      isIncludedFree: false,
      includedByPackageCode: null,
      includedByPackageOptionId: null,
    },
  ],
  conflicts: [],
  autoAddedCodes: [],
  autoRemovedCodes: [],
  notices: [],
};

describe('configurationReviewLogic', () => {
  it('groups evaluated options with free-by-package pricing metadata', () => {
    const grouped = groupSelectedOptionsForReview(
      sampleGroups,
      validEval,
      ['PAINT_RED', 'CAL_YELLOW', 'PKG_TRACK'],
    );
    expect(grouped).toHaveLength(2);
    expect(grouped[0].groupName).toBe('Ngoại thất');
    expect(grouped[0].items[1].isIncludedFree).toBe(true);
    expect(grouped[0].items[1].includedByPackageCode).toBe('PKG_TRACK');
    expect(grouped[0].items[1].effectivePriceDelta).toBe(0);
  });

  it('prevents confirmation on stale/updating/error/conflict states and allows only when ready', () => {
    expect(
      getReviewConfirmationState({
        isEvaluating: true,
        evalError: null,
        currentEvaluation: validEval,
      }).status,
    ).toBe('updating');

    expect(
      getReviewConfirmationState({
        isEvaluating: false,
        evalError: null,
        currentEvaluation: null,
      }).canConfirm,
    ).toBe(false);

    expect(
      getReviewConfirmationState({
        isEvaluating: false,
        evalError: 'Network error',
        currentEvaluation: validEval,
      }),
    ).toEqual({ status: 'error', canConfirm: false, conflicts: [] });

    expect(
      getReviewConfirmationState({
        isEvaluating: false,
        evalError: null,
        currentEvaluation: {
          ...validEval,
          isValid: false,
          conflicts: [{ ruleType: 'Requires', sourceCode: 'A', targetCode: 'B', message: 'Thiếu gói đi kèm', suggestedReplacementCode: null }],
        },
      }),
    ).toMatchObject({ status: 'conflict', canConfirm: false });

    expect(
      getReviewConfirmationState({
        isEvaluating: false,
        evalError: null,
        currentEvaluation: validEval,
      }),
    ).toEqual({ status: 'ready', canConfirm: true, conflicts: [] });
  });

  it('invalidates initial shareCode once configuration becomes dirty and clears stale state when re-saved', () => {
    expect(
      resolveShareCodeStatus({
        savedResult: null,
        initialShareCode: 'A360-OLD1',
        isDirtySinceShare: false,
      }),
    ).toEqual({ activeShareCode: 'A360-OLD1', staleShareCode: null });

    expect(
      resolveShareCodeStatus({
        savedResult: null,
        initialShareCode: 'A360-OLD1',
        isDirtySinceShare: true,
      }),
    ).toEqual({ activeShareCode: null, staleShareCode: 'A360-OLD1' });

    const newSaved = { shareCode: 'A360-NEW2' } as SavedConfigurationDto;
    expect(
      resolveShareCodeStatus({
        savedResult: newSaved,
        initialShareCode: 'A360-OLD1',
        isDirtySinceShare: true,
      }),
    ).toEqual({ activeShareCode: 'A360-NEW2', staleShareCode: null });
  });
});
