export type OptionSelectionMode = 'Single' | 'Multiple';
export type OptionRuleType = 'Requires' | 'Conflicts' | 'Includes';

export interface OptionDefinition {
  id: string;
  code: string;
  groupCode: string;
  groupSelectionMode: OptionSelectionMode;
  subCategory: string;
  name: string;
  effectivePriceDelta: number;
  isDefault: boolean;
}

export interface OptionRuleDefinition {
  sourceOptionId: string;
  sourceCode: string;
  targetOptionId: string;
  targetCode: string;
  ruleType: OptionRuleType;
  message: string;
}

export interface EvaluatedOptionLineDto {
  optionId: string;
  code: string;
  groupCode: string;
  subCategory: string;
  name: string;
  retailPriceDelta: number;
  effectivePriceDelta: number;
  isIncludedFree: boolean;
  includedByPackageCode: string | null;
  includedByPackageOptionId: string | null;
}

export interface RuleConflictDto {
  ruleType: string;
  sourceCode: string;
  targetCode: string;
  message: string;
  suggestedReplacementCode: string | null;
}

export interface CompatibilityEvaluationResult {
  isValid: boolean;
  basePrice: number;
  optionsTotal: number;
  packageSavings: number;
  grandTotal: number;
  depositAmount: number;
  resolvedOptionCodes: string[];
  items: EvaluatedOptionLineDto[];
  conflicts: RuleConflictDto[];
  autoAddedCodes: string[];
  autoRemovedCodes: string[];
  notices: string[];
}

const EXCLUSIVE_SUB_CATEGORIES = new Set(['paint', 'brakecaliper', 'rimdesign', 'seatcolor']);

function eqCI(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

function getExclusivityKey(opt: OptionDefinition): string | null {
  if (opt.groupSelectionMode === 'Single') return `GROUP:${opt.groupCode.toLowerCase()}`;
  if (EXCLUSIVE_SUB_CATEGORIES.has(opt.subCategory.toLowerCase())) {
    return `SUB:${opt.subCategory.toLowerCase()}`;
  }
  return null;
}

function removeConflictingExclusivePeer(
  selectedByCode: Map<string, OptionDefinition>,
  incoming: OptionDefinition,
  autoRemoved: string[],
): void {
  const slot = getExclusivityKey(incoming);
  if (!slot) return;
  for (const [key, peer] of Array.from(selectedByCode.entries())) {
    if (!eqCI(peer.code, incoming.code) && getExclusivityKey(peer) === slot) {
      selectedByCode.delete(key);
      autoRemoved.push(peer.code);
    }
  }
}

function findSafeSlotReplacement(
  excludedCode: string,
  slot: string,
  selectedByCode: Map<string, OptionDefinition>,
  catalogByLower: Map<string, OptionDefinition>,
  activeRules: OptionRuleDefinition[],
): OptionDefinition | null {
  const currentSelected = new Set<string>();
  for (const opt of selectedByCode.values()) {
    if (!eqCI(opt.code, excludedCode)) currentSelected.add(opt.code.toLowerCase());
  }

  const candidates = Array.from(catalogByLower.values())
    .filter((c) => {
      if (eqCI(c.code, excludedCode)) return false;
      if (getExclusivityKey(c) !== slot) return false;
      const cLower = c.code.toLowerCase();
      return !activeRules.some(
        (r) =>
          r.ruleType === 'Conflicts' &&
          ((currentSelected.has(r.sourceCode.toLowerCase()) && r.targetCode.toLowerCase() === cLower) ||
            (currentSelected.has(r.targetCode.toLowerCase()) && r.sourceCode.toLowerCase() === cLower)),
      );
    })
    .sort((a, b) => a.effectivePriceDelta - b.effectivePriceDelta);

  return candidates[0] ?? null;
}

function ensureExclusiveDefaults(
  selectedByCode: Map<string, OptionDefinition>,
  catalogByLower: Map<string, OptionDefinition>,
  autoAdded: string[],
): void {
  for (const def of catalogByLower.values()) {
    if (!def.isDefault) continue;
    const slot = getExclusivityKey(def);
    if (!slot) continue;
    let hasSlot = false;
    for (const existing of selectedByCode.values()) {
      if (getExclusivityKey(existing) === slot) {
        hasSlot = true;
        break;
      }
    }
    if (!hasSlot) {
      selectedByCode.set(def.code.toLowerCase(), def);
      autoAdded.push(def.code);
    }
  }
}

function distinctCI(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of values) {
    const key = v.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(v);
    }
  }
  return out;
}

export function evaluateOptionCompatibility(
  basePrice: number,
  depositAmount: number,
  requestedOptionCodes: string[],
  catalogList: OptionDefinition[],
  activeRules: OptionRuleDefinition[],
  autoResolve = false,
): CompatibilityEvaluationResult {
  const catalogByLower = new Map<string, OptionDefinition>();
  for (const opt of catalogList) {
    catalogByLower.set(opt.code.toLowerCase(), opt);
  }

  const orderedInput = distinctCI(
    requestedOptionCodes.map((c) => c.trim()).filter((c) => c.length > 0),
  );

  const conflicts: RuleConflictDto[] = [];
  const autoAdded: string[] = [];
  const autoRemoved: string[] = [];
  const notices: string[] = [];

  const selected: OptionDefinition[] = [];
  for (const code of orderedInput) {
    const def = catalogByLower.get(code.toLowerCase());
    if (!def) {
      conflicts.push({
        ruleType: 'UnknownOption',
        sourceCode: code,
        targetCode: code,
        message: `Mã tùy chọn '${code}' không tồn tại hoặc không khả dụng cho phiên bản xe này.`,
        suggestedReplacementCode: null,
      });
      continue;
    }
    selected.push(def);
  }

  const selectedByCode = new Map<string, OptionDefinition>();
  const exclusivityWinners = new Map<string, OptionDefinition>();

  for (const opt of selected) {
    const slotKey = getExclusivityKey(opt);
    const previous = slotKey ? exclusivityWinners.get(slotKey) : undefined;
    if (slotKey && previous) {
      if (autoResolve) {
        selectedByCode.delete(previous.code.toLowerCase());
        autoRemoved.push(previous.code);
        exclusivityWinners.set(slotKey, opt);
        selectedByCode.set(opt.code.toLowerCase(), opt);
      } else {
        selectedByCode.set(opt.code.toLowerCase(), opt);
      }
    } else {
      if (slotKey) exclusivityWinners.set(slotKey, opt);
      selectedByCode.set(opt.code.toLowerCase(), opt);
    }
  }

  ensureExclusiveDefaults(selectedByCode, catalogByLower, autoAdded);

  const seenStates = new Set<string>();
  let oscillationDetected = false;

  for (let pass = 0; pass < 10; pass++) {
    const stateKey = Array.from(selectedByCode.keys()).sort().join('|');
    if (seenStates.has(stateKey)) {
      oscillationDetected = true;
      break;
    }
    seenStates.add(stateKey);

    let changed = false;

    for (const rule of activeRules) {
      if (rule.ruleType !== 'Includes') continue;
      if (!selectedByCode.has(rule.sourceCode.toLowerCase())) continue;
      const target = catalogByLower.get(rule.targetCode.toLowerCase());
      if (!target || selectedByCode.has(target.code.toLowerCase())) continue;

      if (autoResolve) {
        removeConflictingExclusivePeer(selectedByCode, target, autoRemoved);
      }
      selectedByCode.set(target.code.toLowerCase(), target);
      autoAdded.push(target.code);
      notices.push(rule.message);
      changed = true;
    }

    if (autoResolve) {
      for (const rule of activeRules) {
        if (rule.ruleType !== 'Requires') continue;
        if (!selectedByCode.has(rule.sourceCode.toLowerCase())) continue;
        if (selectedByCode.has(rule.targetCode.toLowerCase())) continue;
        const target = catalogByLower.get(rule.targetCode.toLowerCase());
        if (!target) continue;

        removeConflictingExclusivePeer(selectedByCode, target, autoRemoved);
        selectedByCode.set(target.code.toLowerCase(), target);
        autoAdded.push(target.code);
        notices.push(rule.message);
        changed = true;
      }

      for (const rule of activeRules) {
        if (rule.ruleType !== 'Conflicts') continue;
        if (
          !selectedByCode.has(rule.sourceCode.toLowerCase()) ||
          !selectedByCode.has(rule.targetCode.toLowerCase())
        ) {
          continue;
        }
        const conflictingTarget = selectedByCode.get(rule.targetCode.toLowerCase())!;
        const slot = getExclusivityKey(conflictingTarget);
        selectedByCode.delete(conflictingTarget.code.toLowerCase());
        autoRemoved.push(conflictingTarget.code);

        if (slot) {
          const replacement = findSafeSlotReplacement(
            conflictingTarget.code,
            slot,
            selectedByCode,
            catalogByLower,
            activeRules,
          );
          if (replacement) {
            selectedByCode.set(replacement.code.toLowerCase(), replacement);
            autoAdded.push(replacement.code);
            notices.push(`${rule.message} Hệ thống đã tự động chuyển sang '${replacement.name}'.`);
          }
        }
        changed = true;
      }
    }

    if (!changed) break;
  }

  if (oscillationDetected) {
    conflicts.push({
      ruleType: 'RuleCycle',
      sourceCode: 'CONFIG',
      targetCode: 'CONFIG',
      message:
        'Các quy tắc trang bị hiện tại không thể tự động dung hòa đồng thời. Vui lòng chọn lại tổ hợp tùy chọn.',
      suggestedReplacementCode: null,
    });
  }

  // Verify exclusive slots
  const bySlot = new Map<string, OptionDefinition[]>();
  for (const opt of selectedByCode.values()) {
    const slot = getExclusivityKey(opt);
    if (!slot) continue;
    const arr = bySlot.get(slot) || [];
    arr.push(opt);
    bySlot.set(slot, arr);
  }
  for (const itemsInSlot of bySlot.values()) {
    if (itemsInSlot.length > 1) {
      const first = itemsInSlot[0];
      for (let i = 1; i < itemsInSlot.length; i++) {
        conflicts.push({
          ruleType: 'ExclusiveCategory',
          sourceCode: first.code,
          targetCode: itemsInSlot[i].code,
          message: `Không thể chọn đồng thời '${first.name}' và '${itemsInSlot[i].name}' trong cùng hạng mục.`,
          suggestedReplacementCode: itemsInSlot[i].code,
        });
      }
    }
  }

  // Verify Requires
  for (const rule of activeRules) {
    if (rule.ruleType !== 'Requires') continue;
    if (
      selectedByCode.has(rule.sourceCode.toLowerCase()) &&
      !selectedByCode.has(rule.targetCode.toLowerCase())
    ) {
      conflicts.push({
        ruleType: 'Requires',
        sourceCode: rule.sourceCode,
        targetCode: rule.targetCode,
        message: rule.message,
        suggestedReplacementCode: rule.targetCode,
      });
    }
  }

  // Verify Conflicts
  for (const rule of activeRules) {
    if (rule.ruleType !== 'Conflicts') continue;
    if (
      selectedByCode.has(rule.sourceCode.toLowerCase()) &&
      selectedByCode.has(rule.targetCode.toLowerCase())
    ) {
      const target = selectedByCode.get(rule.targetCode.toLowerCase())!;
      const slot = getExclusivityKey(target);
      const suggested = slot
        ? findSafeSlotReplacement(target.code, slot, selectedByCode, catalogByLower, activeRules)?.code ?? null
        : null;
      conflicts.push({
        ruleType: 'Conflicts',
        sourceCode: rule.sourceCode,
        targetCode: rule.targetCode,
        message: rule.message,
        suggestedReplacementCode: suggested,
      });
    }
  }

  // Recompute includedByPackage strictly from packages still selected
  const includedByPackage = new Map<string, OptionDefinition>();
  for (const rule of activeRules) {
    if (rule.ruleType !== 'Includes') continue;
    const activePkg = selectedByCode.get(rule.sourceCode.toLowerCase());
    if (activePkg && selectedByCode.has(rule.targetCode.toLowerCase())) {
      includedByPackage.set(rule.targetCode.toLowerCase(), activePkg);
    }
  }

  const sortedOpts = Array.from(selectedByCode.values()).sort(
    (a, b) => a.groupCode.localeCompare(b.groupCode) || a.code.localeCompare(b.code),
  );

  const items: EvaluatedOptionLineDto[] = [];
  let optionsTotal = 0;
  const includedRetailByPackageId = new Map<string, number>();

  for (const opt of sortedOpts) {
    const pkg = includedByPackage.get(opt.code.toLowerCase()) ?? null;
    const isFree = pkg !== null;
    const effective = isFree ? 0 : opt.effectivePriceDelta;
    if (isFree && pkg) {
      includedRetailByPackageId.set(
        pkg.id,
        (includedRetailByPackageId.get(pkg.id) ?? 0) + opt.effectivePriceDelta,
      );
    } else {
      optionsTotal += effective;
    }

    items.push({
      optionId: opt.id,
      code: opt.code,
      groupCode: opt.groupCode,
      subCategory: opt.subCategory,
      name: opt.name,
      retailPriceDelta: opt.effectivePriceDelta,
      effectivePriceDelta: effective,
      isIncludedFree: isFree,
      includedByPackageCode: pkg?.code ?? null,
      includedByPackageOptionId: pkg?.id ?? null,
    });
  }

  let packageSavings = 0;
  for (const [pkgId, includedRetailSum] of includedRetailByPackageId.entries()) {
    const pkgOpt = sortedOpts.find((o) => o.id === pkgId);
    if (pkgOpt) {
      packageSavings += Math.max(0, includedRetailSum - pkgOpt.effectivePriceDelta);
    }
  }

  return {
    isValid: conflicts.length === 0,
    basePrice,
    optionsTotal,
    packageSavings,
    grandTotal: basePrice + optionsTotal,
    depositAmount,
    resolvedOptionCodes: items.map((i) => i.code),
    items,
    conflicts,
    autoAddedCodes: distinctCI(autoAdded),
    autoRemovedCodes: distinctCI(autoRemoved),
    notices: Array.from(new Set(notices)),
  };
}
