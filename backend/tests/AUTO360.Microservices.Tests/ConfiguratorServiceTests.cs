using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using AUTO360.BuildingBlocks.Contracts.Events;
using AUTO360.BuildingBlocks.Messaging;
using AUTO360.BuildingBlocks.Observability;
using AUTO360.Catalog.API.Services;
using AUTO360.Configurator.API.Domain;
using AUTO360.Configurator.API.Persistence;
using AUTO360.Configurator.API.Services;
using AUTO360.Identity.API.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;

namespace AUTO360.Microservices.Tests;

[Collection(MicroservicesCollection.Name)]
public sealed class ConfiguratorServiceTests(MicroservicesTestFixture fixture)
{
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    private readonly IdentityApiFactory _identityFactory = fixture.Identity;
    private readonly CatalogApiFactory _catalogFactory = fixture.Catalog;
    private readonly ConfiguratorApiFactory _configuratorFactory = fixture.Configurator;
    private readonly GatewayApiFactory _gatewayFactory = fixture.Gateway;

    [Fact]
    public async Task Configurator_Options_CompatibilityEngine_Evaluates_Includes_Requires_Conflicts_And_NetSavings()
    {
        using var catalogClient = _catalogFactory.CreateClient();
        using var configClient = _configuratorFactory.CreateClient();

        // 1. Health check verifies auto360_configurator_db connectivity
        var readyResp = await configClient.GetAsync("/health/ready");
        Assert.Equal(HttpStatusCode.OK, readyResp.StatusCode);
        Assert.Contains("auto360_configurator_db", await readyResp.Content.ReadAsStringAsync());

        // 2. Option catalog returns 6 groups, 23 options, 6 rules
        var catalog = await configClient.GetFromJsonAsync<ConfiguratorCatalogResponse>("/api/v1/options/groups", JsonOpts);
        Assert.NotNull(catalog);
        Assert.Equal(6, catalog.Groups.Count);
        Assert.Equal(23, catalog.Groups.Sum(g => g.Options.Count));
        Assert.Equal(6, catalog.Rules.Count);

        var porsche = await catalogClient.GetFromJsonAsync<CarDetailDto>("/api/v1/cars/porsche-911-carrera", JsonOpts);
        var gts = porsche!.Variants.Single(v => v.IsDefaultVariant);

        // 3. Conflict Detection (autoResolve=false): NO duplicate Requires conflicts!
        var conflictResp = await configClient.PostAsJsonAsync("/api/v1/configurations/evaluate",
            new EvaluateConfigurationRequest(
                gts.Id,
                ["PAINT_STEALTH_MATTE", "WHEEL_20_TITANIUM", "PKG_CARBON_SPORT", "PERF_CERAMIC_BRAKES", "CALIPER_RED"],
                AutoResolve: false));
        Assert.Equal(HttpStatusCode.OK, conflictResp.StatusCode);
        var conflictEval = await conflictResp.Content.ReadFromJsonAsync<CompatibilityEvaluationResult>(JsonOpts);
        Assert.NotNull(conflictEval);
        Assert.False(conflictEval.IsValid);
        Assert.Single(conflictEval.Conflicts, c => c.RuleType == "Conflicts" && c.SourceCode == "PKG_CARBON_SPORT");
        Assert.Single(conflictEval.Conflicts, c => c.RuleType == "Requires" && c.TargetCode == "CALIPER_YELLOW_PCCB");

        // 4. Auto-Resolve (autoResolve=true): upgrades wheel to 21", switches caliper to Yellow PCCB, waives Carbon Wing & Interior Carbon Trim at 0 VND!
        var resolvedResp = await configClient.PostAsJsonAsync("/api/v1/configurations/evaluate",
            new EvaluateConfigurationRequest(
                gts.Id,
                ["PAINT_STEALTH_MATTE", "WHEEL_20_TITANIUM", "PKG_CARBON_SPORT", "PERF_CERAMIC_BRAKES", "CALIPER_RED", "EXT_REAR_WING_CARBON"],
                AutoResolve: true));
        Assert.Equal(HttpStatusCode.OK, resolvedResp.StatusCode);
        var resolved = await resolvedResp.Content.ReadFromJsonAsync<CompatibilityEvaluationResult>(JsonOpts);
        Assert.NotNull(resolved);
        Assert.True(resolved.IsValid);
        Assert.Contains("WHEEL_21_SATIN_BLACK", resolved.ResolvedOptionCodes);
        Assert.DoesNotContain("WHEEL_20_TITANIUM", resolved.ResolvedOptionCodes);
        Assert.Contains("CALIPER_YELLOW_PCCB", resolved.ResolvedOptionCodes);
        Assert.DoesNotContain("CALIPER_RED", resolved.ResolvedOptionCodes);

        // Verify Includes rule waived EXT_REAR_WING_CARBON (135M) + INT_TRIM_CARBON (72M) = 207M retail vs 180M package -> Net savings = 27M!
        var wingItem = resolved.Items.Single(i => i.Code == "EXT_REAR_WING_CARBON");
        Assert.True(wingItem.IsIncludedFree);
        Assert.Equal(0m, wingItem.EffectivePriceDelta);
        Assert.Equal("PKG_CARBON_SPORT", wingItem.IncludedByPackageCode);
        Assert.Equal(27_000_000m, resolved.PackageSavings);

        var expectedOptionsTotal = 145_000_000m + 95_000_000m + 180_000_000m + 420_000_000m + 45_000_000m;
        Assert.Equal(gts.BasePrice, resolved.BasePrice);
        Assert.Equal(expectedOptionsTotal, resolved.OptionsTotal);
        Assert.Equal(gts.BasePrice + expectedOptionsTotal, resolved.GrandTotal);
    }

    [Fact]
    public void OptionCompatibilityEngine_Detects_RuleCycle_And_Never_Grants_Free_Item_Without_Active_Package()
    {
        var pkg = new OptionDefinition(Guid.CreateVersion7(), "PKG_A", "PACKAGES", OptionSelectionMode.Multiple, "Package", "Gói A", 100m, false);
        var bonus = new OptionDefinition(Guid.CreateVersion7(), "OPT_BONUS", "EXTERIOR", OptionSelectionMode.Multiple, "Spoiler", "Bonus", 150m, false);
        var blocker = new OptionDefinition(Guid.CreateVersion7(), "OPT_BLOCK", "EXTERIOR", OptionSelectionMode.Multiple, "Aero", "Blocker", 50m, false);

        var catalog = new Dictionary<string, OptionDefinition>
        {
            [pkg.Code] = pkg,
            [bonus.Code] = bonus,
            [blocker.Code] = blocker
        };

        // Blocker conflicts with PKG_A (target=PKG_A -> autoResolve removes PKG_A!)
        var rules = new List<OptionRuleDefinition>
        {
            new(pkg.Id, pkg.Code, bonus.Id, bonus.Code, OptionRuleType.Includes, "PKG_A includes bonus"),
            new(blocker.Id, blocker.Code, pkg.Id, pkg.Code, OptionRuleType.Conflicts, "Blocker removes PKG_A")
        };

        var result = OptionCompatibilityEngine.Evaluate(1000m, 100m, [pkg.Code, blocker.Code], catalog, rules, autoResolve: true);
        Assert.DoesNotContain(pkg.Code, result.ResolvedOptionCodes);
        // Because PKG_A was removed, OPT_BONUS MUST NOT be marked IsIncludedFree=true!
        var bonusLine = result.Items.SingleOrDefault(i => i.Code == bonus.Code);
        if (bonusLine is not null)
        {
            Assert.False(bonusLine.IsIncludedFree);
            Assert.Equal(150m, bonusLine.EffectivePriceDelta);
        }

        // Cycle/Oscillation test: A Requires B, C Conflicts B (no alternate slot) -> cannot silently return IsValid=true!
        var optA = new OptionDefinition(Guid.CreateVersion7(), "OPT_A", "PERFORMANCE", OptionSelectionMode.Multiple, "A", "A", 10m, false);
        var optB = new OptionDefinition(Guid.CreateVersion7(), "OPT_B", "PERFORMANCE", OptionSelectionMode.Multiple, "B", "B", 20m, false);
        var optC = new OptionDefinition(Guid.CreateVersion7(), "OPT_C", "PERFORMANCE", OptionSelectionMode.Multiple, "C", "C", 30m, false);
        var cycleCatalog = new Dictionary<string, OptionDefinition> { [optA.Code] = optA, [optB.Code] = optB, [optC.Code] = optC };
        var cycleRules = new List<OptionRuleDefinition>
        {
            new(optA.Id, optA.Code, optB.Id, optB.Code, OptionRuleType.Requires, "A requires B"),
            new(optC.Id, optC.Code, optB.Id, optB.Code, OptionRuleType.Conflicts, "C conflicts with B")
        };

        var cycleResult = OptionCompatibilityEngine.Evaluate(1000m, 100m, [optA.Code, optC.Code], cycleCatalog, cycleRules, autoResolve: true);
        Assert.False(cycleResult.IsValid);
        Assert.NotEmpty(cycleResult.Conflicts);
    }

    [Fact]
    public async Task Configurator_Save_Enforces_Privacy_Ownership_Outbox_And_Gateway_FailClosed_Routes()
    {
        using var identityClient = _identityFactory.CreateClient();
        using var catalogClient = _catalogFactory.CreateClient();
        using var configClient = _configuratorFactory.CreateClient();
        using var gatewayClient = _gatewayFactory.CreateClient();
        var demoPassword = _identityFactory.GetRequiredDemoPassword();

        // Gateway fail-closed verification on protected Configurator paths
        Assert.Equal(HttpStatusCode.Unauthorized, (await gatewayClient.GetAsync("/api/v1/configurations/my")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await gatewayClient.GetAsync("/api/v1/configurations/future-private-route")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await gatewayClient.DeleteAsync($"/api/v1/configurations/{Guid.NewGuid()}")).StatusCode);

        var porsche = await catalogClient.GetFromJsonAsync<CarDetailDto>("/api/v1/cars/porsche-911-carrera", JsonOpts);
        var gts = porsche!.Variants.Single(v => v.IsDefaultVariant);

        // Saving conflicting config with AutoResolve=false -> 422 CONFIGURATION_CONFLICT
        var badSaveResp = await configClient.PostAsJsonAsync("/api/v1/configurations",
            new SaveConfigurationRequest(
                gts.Id, null, "Cấu hình xung đột",
                ["WHEEL_20_TITANIUM", "PKG_CARBON_SPORT"],
                AutoResolve: false));
        Assert.Equal(HttpStatusCode.UnprocessableEntity, badSaveResp.StatusCode);

        var c1Auth = await (await identityClient.PostAsJsonAsync("/api/v1/auth/login",
            new LoginRequest("khachhang1@auto360.local", demoPassword))).Content.ReadFromJsonAsync<AuthTokenResponse>(JsonOpts);
        var c2Auth = await (await identityClient.PostAsJsonAsync("/api/v1/auth/login",
            new LoginRequest("khachhang2@auto360.local", demoPassword))).Content.ReadFromJsonAsync<AuthTokenResponse>(JsonOpts);

        var corrId = $"corr-cfg-save-{Guid.NewGuid():N}";
        Guid? publicId = null;
        Guid? privateId = null;

        try
        {
            // 1. Public save by Customer 1 -> anonymous /share/{code} hides UserId!
            using var saveReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/configurations")
            {
                Content = JsonContent.Create(new SaveConfigurationRequest(
                    gts.Id, null, "911 Carrera GTS Stealth Signature",
                    ["PAINT_STEALTH_MATTE", "WHEEL_21_FORGED_AURUM", "INT_BORDEAUX_LEATHER", "PKG_CARBON_SPORT"],
                    AutoResolve: true, IsPublic: true))
            };
            saveReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", c1Auth!.AccessToken);
            saveReq.Headers.Add(CorrelationIdMiddleware.HeaderName, corrId);

            var saveResp = await configClient.SendAsync(saveReq);
            Assert.Equal(HttpStatusCode.Created, saveResp.StatusCode);
            var saved = await saveResp.Content.ReadFromJsonAsync<SavedConfigurationDto>(JsonOpts);
            publicId = saved!.Id;
            Assert.StartsWith("A360-", saved.ShareCode);

            var anonShared = await configClient.GetFromJsonAsync<SavedConfigurationDto>($"/api/v1/configurations/share/{saved.ShareCode}", JsonOpts);
            Assert.NotNull(anonShared);
            Assert.Null(anonShared.UserId); // Privacy: internal UserId NEVER exposed anonymously!

            // 2. Private save (IsPublic=false) -> anonymous gets 404, owner gets 200!
            using var privReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/configurations")
            {
                Content = JsonContent.Create(new SaveConfigurationRequest(
                    gts.Id, null, "911 Private Build",
                    ["PAINT_OBSIDIAN_GLOSS", "WHEEL_21_SATIN_BLACK"],
                    AutoResolve: true, IsPublic: false))
            };
            privReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", c1Auth.AccessToken);
            var privSaved = await (await configClient.SendAsync(privReq)).Content.ReadFromJsonAsync<SavedConfigurationDto>(JsonOpts);
            privateId = privSaved!.Id;

            Assert.Equal(HttpStatusCode.NotFound, (await configClient.GetAsync($"/api/v1/configurations/share/{privSaved.ShareCode}")).StatusCode);

            using var ownerReadReq = new HttpRequestMessage(HttpMethod.Get, $"/api/v1/configurations/share/{privSaved.ShareCode}");
            ownerReadReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", c1Auth.AccessToken);
            Assert.Equal(HttpStatusCode.OK, (await configClient.SendAsync(ownerReadReq)).StatusCode);

            // 3. Customer 2 CANNOT delete Customer 1's config (403)
            using var otherDelReq = new HttpRequestMessage(HttpMethod.Delete, $"/api/v1/configurations/{saved.Id}");
            otherDelReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", c2Auth!.AccessToken);
            Assert.Equal(HttpStatusCode.Forbidden, (await configClient.SendAsync(otherDelReq)).StatusCode);

            // 4. Atomic Outbox ConfigurationSavedV1 verified
            using var scope = _configuratorFactory.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<ConfiguratorServiceDbContext>();
            Assert.NotNull(await db.OutboxMessages.AsNoTracking()
                .SingleOrDefaultAsync(m => m.EventType == EventRoutingKeys.ConfigurationSavedV1 && m.CorrelationId == corrId));

            // 5. Owner delete -> 204
            using var ownerDelReq = new HttpRequestMessage(HttpMethod.Delete, $"/api/v1/configurations/{saved.Id}");
            ownerDelReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", c1Auth.AccessToken);
            Assert.Equal(HttpStatusCode.NoContent, (await configClient.SendAsync(ownerDelReq)).StatusCode);
        }
        finally
        {
            using var scope = _configuratorFactory.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<ConfiguratorServiceDbContext>();
            var ids = new[] { publicId, privateId }.Where(x => x.HasValue).Select(x => x!.Value).ToArray();
            if (ids.Length > 0)
            {
                await db.SavedConfigurationItems.IgnoreQueryFilters().Where(i => ids.Contains(i.ConfigurationId)).ExecuteDeleteAsync();
                await db.SavedConfigurations.IgnoreQueryFilters().Where(c => ids.Contains(c.Id)).ExecuteDeleteAsync();
            }
            await db.OutboxMessages.Where(m => m.CorrelationId == corrId || ids.Select(id => id.ToString()).Any(s => m.PayloadJson.Contains(s))).ExecuteDeleteAsync();
        }
    }

    [Fact]
    public async Task Configurator_Handles_Concurrent_CacheMiss_And_OutOfOrder_CarPriceChangedV1()
    {
        using var catalogClient = _catalogFactory.CreateClient();
        using var configClient = _configuratorFactory.CreateClient();

        var bmw = await catalogClient.GetFromJsonAsync<CarDetailDto>("/api/v1/cars/bmw-m4-competition", JsonOpts);
        var variant = bmw!.Variants.Single(v => v.IsDefaultVariant);

        // Evict snapshot to force cold concurrent cache miss!
        using (var clearScope = _configuratorFactory.Services.CreateScope())
        {
            var clearDb = clearScope.ServiceProvider.GetRequiredService<ConfiguratorServiceDbContext>();
            await clearDb.VariantPriceSnapshots.Where(s => s.CarVariantId == variant.Id).ExecuteDeleteAsync();
        }

        // Fire 3 simultaneous cold-cache Evaluate requests -> ALL 3 must succeed (200 OK), zero PK 2627 500s!
        var reqBody = new EvaluateConfigurationRequest(variant.Id, ["PAINT_OBSIDIAN_GLOSS"], AutoResolve: true);
        var responses = await Task.WhenAll(
            configClient.PostAsJsonAsync("/api/v1/configurations/evaluate", reqBody),
            configClient.PostAsJsonAsync("/api/v1/configurations/evaluate", reqBody),
            configClient.PostAsJsonAsync("/api/v1/configurations/evaluate", reqBody));
        Assert.All(responses, r => Assert.Equal(HttpStatusCode.OK, r.StatusCode));

        // Out-of-order CarPriceChangedV1 guard
        var newerEvt = new CarPriceChangedV1(variant.Id, bmw.Id, variant.Slug, variant.BasePrice, variant.BasePrice + 200_000_000m, variant.DepositAmount + 10_000_000m, "corr-newer")
        {
            OccurredAtUtc = DateTime.UtcNow
        };
        var staleEvt = new CarPriceChangedV1(variant.Id, bmw.Id, variant.Slug, variant.BasePrice, variant.BasePrice + 50_000_000m, variant.DepositAmount + 2_000_000m, "corr-older")
        {
            OccurredAtUtc = DateTime.UtcNow.AddMinutes(-10)
        };

        try
        {
            using var scope = _configuratorFactory.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<ConfiguratorServiceDbContext>();
            var handler = new CarPriceChangedConsumerHandler(db, NullLogger<CarPriceChangedConsumerHandler>.Instance);
            var processor = new IdempotentMessageProcessor<ConfiguratorServiceDbContext>(
                db, NullLogger<IdempotentMessageProcessor<ConfiguratorServiceDbContext>>.Instance);

            Assert.True(await processor.ProcessOnceAsync(handler, newerEvt.MessageId, JsonSerializer.Serialize(newerEvt, JsonOpts), newerEvt.CorrelationId));
            Assert.False(await processor.ProcessOnceAsync(handler, newerEvt.MessageId, JsonSerializer.Serialize(newerEvt, JsonOpts), newerEvt.CorrelationId));
            // Stale older event arrives late -> must NOT regress price back down!
            Assert.True(await processor.ProcessOnceAsync(handler, staleEvt.MessageId, JsonSerializer.Serialize(staleEvt, JsonOpts), staleEvt.CorrelationId));

            var snap = await db.VariantPriceSnapshots.AsNoTracking().SingleAsync(s => s.CarVariantId == variant.Id);
            Assert.Equal(newerEvt.NewBasePrice, snap.BasePrice);
        }
        finally
        {
            using var scope = _configuratorFactory.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<ConfiguratorServiceDbContext>();
            var snap = await db.VariantPriceSnapshots.FirstOrDefaultAsync(s => s.CarVariantId == variant.Id);
            if (snap is not null)
            {
                snap.BasePrice = variant.BasePrice;
                snap.DepositAmount = variant.DepositAmount;
                snap.LastPriceChangedAtUtc = null;
                await db.SaveChangesAsync();
            }
            await db.ProcessedMessages.Where(p => p.MessageId == newerEvt.MessageId || p.MessageId == staleEvt.MessageId).ExecuteDeleteAsync();
        }
    }
}
