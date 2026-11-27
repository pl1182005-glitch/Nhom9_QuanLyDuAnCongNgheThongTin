using AUTO360.Configurator.API.Domain;

namespace AUTO360.Configurator.API.Services;

public sealed record OptionDefinition(
    Guid Id,
    string Code,
    string GroupCode,
    OptionSelectionMode GroupSelectionMode,
    string SubCategory,
    string Name,
    decimal EffectivePriceDelta,
    bool IsDefault);

public sealed record OptionRuleDefinition(
    Guid SourceOptionId,
    string SourceCode,
    Guid TargetOptionId,
    string TargetCode,
    OptionRuleType RuleType,
    string Message);

public sealed record EvaluatedOptionLineDto(
    Guid OptionId,
    string Code,
    string GroupCode,
    string SubCategory,
    string Name,
    decimal RetailPriceDelta,
    decimal EffectivePriceDelta,
    bool IsIncludedFree,
    string? IncludedByPackageCode,
    Guid? IncludedByPackageOptionId);

public sealed record RuleConflictDto(
    string RuleType,
    string SourceCode,
    string TargetCode,
    string Message,
    string? SuggestedReplacementCode);

public sealed record CompatibilityEvaluationResult(
    bool IsValid,
    decimal BasePrice,
    decimal OptionsTotal,
    decimal PackageSavings,
    decimal GrandTotal,
    decimal DepositAmount,
    IReadOnlyList<string> ResolvedOptionCodes,
    IReadOnlyList<EvaluatedOptionLineDto> Items,
    IReadOnlyList<RuleConflictDto> Conflicts,
    IReadOnlyList<string> AutoAddedCodes,
    IReadOnlyList<string> AutoRemovedCodes,
    IReadOnlyList<string> Notices);

/// <summary>
/// Pure deterministic server-side Option Compatibility & Pricing Engine.
/// Evaluates Single-selection exclusivity, Requires, Includes (0 VND waived items), and Conflicts.
/// Computes net PackageSavings accurately and guarantees final post-loop invariant verification.
/// </summary>
public static class OptionCompatibilityEngine
{
    private static readonly HashSet<string> ExclusiveSubCategories = new(StringComparer.OrdinalIgnoreCase)
    {
        "Paint",
        "BrakeCaliper",
        "RimDesign",
        "SeatColor"
    };

    public static CompatibilityEvaluationResult Evaluate(
        decimal basePrice,
        decimal depositAmount,
        IReadOnlyCollection<string> requestedOptionCodes,
        IReadOnlyDictionary<string, OptionDefinition> catalogByCode,
        IReadOnlyList<OptionRuleDefinition> activeRules,
        bool autoResolve = false)
    {
        var orderedInput = requestedOptionCodes
            .Where(c => !string.IsNullOrWhiteSpace(c))
            .Select(c => c.Trim())
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();

        var conflicts = new List<RuleConflictDto>();
        var autoAdded = new List<string>();
        var autoRemoved = new List<string>();
        var notices = new List<string>();

        // 1. Validate unknown option codes
        var selected = new List<OptionDefinition>();
        foreach (var code in orderedInput)
        {
            if (!catalogByCode.TryGetValue(code, out var def))
            {
                conflicts.Add(new RuleConflictDto(
                    "UnknownOption", code, code,
                    $"Mã tùy chọn '{code}' không tồn tại hoặc không khả dụng cho phiên bản xe này.", null));
                continue;
            }
            selected.Add(def);
        }

        // 2. Build initial selected map (enforcing latest winner in exclusive slots when autoResolve=true)
        var selectedByCode = new Dictionary<string, OptionDefinition>(StringComparer.OrdinalIgnoreCase);
        var exclusivityWinners = new Dictionary<string, OptionDefinition>(StringComparer.OrdinalIgnoreCase);

        foreach (var opt in selected)
        {
            var slotKey = GetExclusivityKey(opt);
            if (slotKey is not null && exclusivityWinners.TryGetValue(slotKey, out var previous))
            {
                if (autoResolve)
                {
                    selectedByCode.Remove(previous.Code);
                    autoRemoved.Add(previous.Code);
                    exclusivityWinners[slotKey] = opt;
                    selectedByCode[opt.Code] = opt;
                }
                else
                {
                    selectedByCode[opt.Code] = opt;
                }
            }
            else
            {
                if (slotKey is not null) exclusivityWinners[slotKey] = opt;
                selectedByCode[opt.Code] = opt;
            }
        }

        // Ensure default paint/wheel/caliper/interior if none picked in exclusive defaults
        EnsureExclusiveDefaults(selectedByCode, catalogByCode, autoAdded);

        // 3. Iterative fixed-point resolution (bounded max 10 passes + cycle/oscillation detection)
        var seenStates = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var oscillationDetected = false;

        for (int pass = 0; pass < 10; pass++)
        {
            var stateKey = string.Join("|", selectedByCode.Keys.OrderBy(k => k, StringComparer.OrdinalIgnoreCase));
            if (!seenStates.Add(stateKey))
            {
                oscillationDetected = true;
                break;
            }

            bool changed = false;

            // 3a. Includes rules: packages automatically include target options (replacing exclusive peer if autoResolve=true)
            foreach (var rule in activeRules.Where(r => r.RuleType == OptionRuleType.Includes))
            {
                if (!selectedByCode.ContainsKey(rule.SourceCode)) continue;
                if (!catalogByCode.TryGetValue(rule.TargetCode, out var target)) continue;
                if (selectedByCode.ContainsKey(target.Code)) continue;

                if (autoResolve)
                {
                    RemoveConflictingExclusivePeer(selectedByCode, target, autoRemoved);
                }

                selectedByCode[target.Code] = target;
                autoAdded.Add(target.Code);
                notices.Add(rule.Message);
                changed = true;
            }

            // 3b. Requires rules (mutate only when autoResolve=true; final check in Step 4 catches all violations!)
            if (autoResolve)
            {
                foreach (var rule in activeRules.Where(r => r.RuleType == OptionRuleType.Requires))
                {
                    if (!selectedByCode.ContainsKey(rule.SourceCode)) continue;
                    if (selectedByCode.ContainsKey(rule.TargetCode)) continue;
                    if (!catalogByCode.TryGetValue(rule.TargetCode, out var target)) continue;

                    RemoveConflictingExclusivePeer(selectedByCode, target, autoRemoved);
                    selectedByCode[target.Code] = target;
                    autoAdded.Add(target.Code);
                    notices.Add(rule.Message);
                    changed = true;
                }

                // 3c. Auto-resolve Conflicts (choose replacement that does NOT conflict with ANY currently selected option)
                foreach (var rule in activeRules.Where(r => r.RuleType == OptionRuleType.Conflicts))
                {
                    if (!selectedByCode.ContainsKey(rule.SourceCode) || !selectedByCode.ContainsKey(rule.TargetCode))
                        continue;

                    var conflictingTarget = selectedByCode[rule.TargetCode];
                    var slot = GetExclusivityKey(conflictingTarget);
                    selectedByCode.Remove(conflictingTarget.Code);
                    autoRemoved.Add(conflictingTarget.Code);

                    if (slot is not null)
                    {
                        var replacement = FindSafeSlotReplacement(
                            conflictingTarget.Code, slot, selectedByCode, catalogByCode, activeRules);

                        if (replacement is not null)
                        {
                            selectedByCode[replacement.Code] = replacement;
                            autoAdded.Add(replacement.Code);
                            notices.Add($"{rule.Message} Hệ thống đã tự động chuyển sang '{replacement.Name}'.");
                        }
                    }
                    changed = true;
                }
            }

            if (!changed) break;
        }

        // 4. AUTHORITATIVE FINAL VERIFICATION (Single-pass, zero duplicates, verifies ALL invariants!)
        if (oscillationDetected)
        {
            conflicts.Add(new RuleConflictDto(
                "RuleCycle", "CONFIG", "CONFIG",
                "Các quy tắc trang bị hiện tại không thể tự động dung hòa đồng thời. Vui lòng chọn lại tổ hợp tùy chọn.",
                null));
        }

        // 4a. Verify Exclusive slots (Single groups & exclusive SubCategories)
        var bySlot = selectedByCode.Values
            .Select(o => (Slot: GetExclusivityKey(o), Opt: o))
            .Where(x => x.Slot is not null)
            .GroupBy(x => x.Slot!, StringComparer.OrdinalIgnoreCase);

        foreach (var group in bySlot)
        {
            var itemsInSlot = group.Select(x => x.Opt).ToList();
            if (itemsInSlot.Count > 1)
            {
                var first = itemsInSlot[0];
                for (int i = 1; i < itemsInSlot.Count; i++)
                {
                    conflicts.Add(new RuleConflictDto(
                        "ExclusiveCategory",
                        first.Code,
                        itemsInSlot[i].Code,
                        $"Không thể chọn đồng thời '{first.Name}' và '{itemsInSlot[i].Name}' trong cùng hạng mục.",
                        itemsInSlot[i].Code));
                }
            }
        }

        // 4b. Verify Requires rules
        foreach (var rule in activeRules.Where(r => r.RuleType == OptionRuleType.Requires))
        {
            if (selectedByCode.ContainsKey(rule.SourceCode) && !selectedByCode.ContainsKey(rule.TargetCode))
            {
                conflicts.Add(new RuleConflictDto(
                    OptionRuleType.Requires.ToString(),
                    rule.SourceCode,
                    rule.TargetCode,
                    rule.Message,
                    rule.TargetCode));
            }
        }

        // 4c. Verify Conflicts rules
        foreach (var rule in activeRules.Where(r => r.RuleType == OptionRuleType.Conflicts))
        {
            if (selectedByCode.ContainsKey(rule.SourceCode) && selectedByCode.ContainsKey(rule.TargetCode))
            {
                var target = selectedByCode[rule.TargetCode];
                var slot = GetExclusivityKey(target);
                string? suggested = slot is not null
                    ? FindSafeSlotReplacement(target.Code, slot, selectedByCode, catalogByCode, activeRules)?.Code
                    : null;

                conflicts.Add(new RuleConflictDto(
                    OptionRuleType.Conflicts.ToString(),
                    rule.SourceCode,
                    rule.TargetCode,
                    rule.Message,
                    suggested));
            }
        }

        // 5. Recompute includedByPackage STRICTLY from packages STILL present in selectedByCode!
        var includedByPackage = new Dictionary<string, OptionDefinition>(StringComparer.OrdinalIgnoreCase);
        foreach (var rule in activeRules.Where(r => r.RuleType == OptionRuleType.Includes))
        {
            if (selectedByCode.TryGetValue(rule.SourceCode, out var activePkg)
                && selectedByCode.ContainsKey(rule.TargetCode))
            {
                includedByPackage[rule.TargetCode] = activePkg;
            }
        }

        // 6. Build deterministic itemized pricing & accurate NET package savings!
        var items = new List<EvaluatedOptionLineDto>(selectedByCode.Count);
        decimal optionsTotal = 0m;
        var includedRetailByPackageId = new Dictionary<Guid, decimal>();

        foreach (var opt in selectedByCode.Values.OrderBy(o => o.GroupCode).ThenBy(o => o.Code))
        {
            var isFree = includedByPackage.TryGetValue(opt.Code, out var pkg);
            var effective = isFree ? 0m : opt.EffectivePriceDelta;
            if (isFree && pkg is not null)
            {
                includedRetailByPackageId[pkg.Id] =
                    includedRetailByPackageId.GetValueOrDefault(pkg.Id) + opt.EffectivePriceDelta;
            }
            else
            {
                optionsTotal += effective;
            }

            items.Add(new EvaluatedOptionLineDto(
                OptionId: opt.Id,
                Code: opt.Code,
                GroupCode: opt.GroupCode,
                SubCategory: opt.SubCategory,
                Name: opt.Name,
                RetailPriceDelta: opt.EffectivePriceDelta,
                EffectivePriceDelta: effective,
                IsIncludedFree: isFree,
                IncludedByPackageCode: pkg?.Code,
                IncludedByPackageOptionId: pkg?.Id));
        }

        // Net PackageSavings = sum of (IncludedItemsRetail - PackagePrice) for each active package!
        decimal packageSavings = 0m;
        foreach (var (pkgId, includedRetailSum) in includedRetailByPackageId)
        {
            var pkgOpt = selectedByCode.Values.FirstOrDefault(o => o.Id == pkgId);
            if (pkgOpt is not null)
            {
                packageSavings += Math.Max(0m, includedRetailSum - pkgOpt.EffectivePriceDelta);
            }
        }

        var grandTotal = basePrice + optionsTotal;
        var resolvedCodes = items.Select(i => i.Code).ToList();

        return new CompatibilityEvaluationResult(
            IsValid: conflicts.Count == 0,
            BasePrice: basePrice,
            OptionsTotal: optionsTotal,
            PackageSavings: packageSavings,
            GrandTotal: grandTotal,
            DepositAmount: depositAmount,
            ResolvedOptionCodes: resolvedCodes,
            Items: items,
            Conflicts: conflicts,
            AutoAddedCodes: autoAdded.Distinct(StringComparer.OrdinalIgnoreCase).ToList(),
            AutoRemovedCodes: autoRemoved.Distinct(StringComparer.OrdinalIgnoreCase).ToList(),
            Notices: notices.Distinct().ToList());
    }

    private static string? GetExclusivityKey(OptionDefinition opt)
    {
        if (opt.GroupSelectionMode == OptionSelectionMode.Single)
            return $"GROUP:{opt.GroupCode}";
        if (ExclusiveSubCategories.Contains(opt.SubCategory))
            return $"SUB:{opt.SubCategory}";
        return null;
    }

    private static void RemoveConflictingExclusivePeer(
        Dictionary<string, OptionDefinition> selectedByCode,
        OptionDefinition incoming,
        List<string> autoRemoved)
    {
        var slot = GetExclusivityKey(incoming);
        if (slot is null) return;

        var peers = selectedByCode.Values
            .Where(x => !string.Equals(x.Code, incoming.Code, StringComparison.OrdinalIgnoreCase)
                && string.Equals(GetExclusivityKey(x), slot, StringComparison.OrdinalIgnoreCase))
            .ToList();

        foreach (var peer in peers)
        {
            selectedByCode.Remove(peer.Code);
            autoRemoved.Add(peer.Code);
        }
    }

    private static OptionDefinition? FindSafeSlotReplacement(
        string excludedCode,
        string slot,
        Dictionary<string, OptionDefinition> selectedByCode,
        IReadOnlyDictionary<string, OptionDefinition> catalogByCode,
        IReadOnlyList<OptionRuleDefinition> activeRules)
    {
        var currentSelectedCodes = selectedByCode.Keys
            .Where(k => !string.Equals(k, excludedCode, StringComparison.OrdinalIgnoreCase))
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

        return catalogByCode.Values
            .Where(c => !string.Equals(c.Code, excludedCode, StringComparison.OrdinalIgnoreCase)
                && string.Equals(GetExclusivityKey(c), slot, StringComparison.OrdinalIgnoreCase)
                && !activeRules.Any(r =>
                    r.RuleType == OptionRuleType.Conflicts &&
                    ((currentSelectedCodes.Contains(r.SourceCode) && string.Equals(r.TargetCode, c.Code, StringComparison.OrdinalIgnoreCase))
                    || (currentSelectedCodes.Contains(r.TargetCode) && string.Equals(r.SourceCode, c.Code, StringComparison.OrdinalIgnoreCase)))))
            .OrderBy(c => c.EffectivePriceDelta)
            .FirstOrDefault();
    }

    private static void EnsureExclusiveDefaults(
        Dictionary<string, OptionDefinition> selectedByCode,
        IReadOnlyDictionary<string, OptionDefinition> catalogByCode,
        List<string> autoAdded)
    {
        var defaults = catalogByCode.Values.Where(o => o.IsDefault).ToList();
        foreach (var def in defaults)
        {
            var slot = GetExclusivityKey(def);
            if (slot is null) continue;
            var hasSlot = selectedByCode.Values.Any(x =>
                string.Equals(GetExclusivityKey(x), slot, StringComparison.OrdinalIgnoreCase));
            if (!hasSlot)
            {
                selectedByCode[def.Code] = def;
                autoAdded.Add(def.Code);
            }
        }
    }
}
