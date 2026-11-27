using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using AUTO360.BuildingBlocks.Contracts.Events;
using AUTO360.BuildingBlocks.Observability;
using AUTO360.BuildingBlocks.Web;
using AUTO360.Catalog.API.Persistence;
using AUTO360.Catalog.API.Services;
using AUTO360.Identity.API.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace AUTO360.Microservices.Tests;

[Collection(MicroservicesCollection.Name)]
public sealed class CatalogServiceTests(MicroservicesTestFixture fixture)
{
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    private readonly IdentityApiFactory _identityFactory = fixture.Identity;
    private readonly CatalogApiFactory _catalogFactory = fixture.Catalog;

    [Fact]
    public async Task Catalog_Public_Endpoints_Serve_Real_SqlServer_Data_And_3D_Metadata()
    {
        using var client = _catalogFactory.CreateClient();

        // 1. Readiness check verifies SQL Server connectivity to auto360_catalog_db
        var readyResp = await client.GetAsync("/health/ready");
        Assert.Equal(HttpStatusCode.OK, readyResp.StatusCode);
        var readyBody = await readyResp.Content.ReadAsStringAsync();
        Assert.Contains("auto360_catalog_db", readyBody);

        // 2. Summary matches seeded counts
        var summary = await client.GetFromJsonAsync<CatalogSummaryDto>("/api/v1/cars/summary", JsonOpts);
        Assert.NotNull(summary);
        Assert.Equal(8, summary.Brands);
        Assert.Equal(24, summary.CarModels);
        Assert.Equal(30, summary.CarVariants);
        Assert.Equal(7, summary.Assets3D);

        // 3. Brands ordered by DisplayOrder
        var brands = await client.GetFromJsonAsync<List<BrandDto>>("/api/v1/brands", JsonOpts);
        Assert.NotNull(brands);
        Assert.Equal(8, brands.Count);
        Assert.Equal("porsche", brands[0].Slug);

        // 4. Filtered + sorted car catalog query
        var porschePage = await client.GetFromJsonAsync<PagedResult<CarCardDto>>(
            "/api/v1/cars?brand=porsche&sort=price_desc&page=1&pageSize=10", JsonOpts);
        Assert.NotNull(porschePage);
        Assert.Equal(3, porschePage.TotalCount);
        Assert.Contains(porschePage.Items, c => c.Slug == "porsche-911-carrera" && c.Has3DModel);

        // 5. Car detail + multi-variant + active 3D placeholder metadata
        var detail = await client.GetFromJsonAsync<CarDetailDto>("/api/v1/cars/porsche-911-carrera", JsonOpts);
        Assert.NotNull(detail);
        Assert.Equal(2, detail.Variants.Count);
        var defaultVariant = detail.Variants.Single(v => v.IsDefaultVariant);
        Assert.True(defaultVariant.Has3DAsset);

        var asset3d = await client.GetFromJsonAsync<Asset3DDetailDto>(
            $"/api/v1/assets3d/variant/{defaultVariant.Id}", JsonOpts);
        Assert.NotNull(asset3d);
        Assert.Equal("/storage/models/poc-coupe.glb", asset3d.GlbPath);
        Assert.True(asset3d.IsPlaceholder);
        Assert.Equal(6, asset3d.MaterialMappings.Count);
        Assert.Equal(5, asset3d.CameraPresets.Count);
    }

    [Fact]
    public async Task Catalog_DefenseInDepth_Validates_IdentityJwt_And_Writes_CarPriceChangedV1_Outbox()
    {
        using var identityClient = _identityFactory.CreateClient();
        using var catalogClient = _catalogFactory.CreateClient();
        var demoPassword = _identityFactory.GetRequiredDemoPassword();

        var detail = await catalogClient.GetFromJsonAsync<CarDetailDto>("/api/v1/cars/porsche-911-carrera", JsonOpts);
        var variant = detail!.Variants.Single(v => v.IsDefaultVariant);
        var originalPrice = variant.BasePrice;
        var originalDeposit = variant.DepositAmount;
        var testCorrId = $"corr-price-{Guid.NewGuid():N}";

        // 1. Unauthenticated -> 401
        var unauthResp = await catalogClient.PatchAsJsonAsync(
            $"/api/v1/variants/{variant.Id}/price",
            new UpdateVariantPriceRequest(originalPrice + 10_000_000m, null));
        Assert.Equal(HttpStatusCode.Unauthorized, unauthResp.StatusCode);

        // 2. Customer JWT issued by Identity.API -> 403 Forbidden (Defense-in-Depth!)
        var custLogin = await identityClient.PostAsJsonAsync("/api/v1/auth/login",
            new LoginRequest("khachhang1@auto360.local", demoPassword));
        Assert.Equal(HttpStatusCode.OK, custLogin.StatusCode);
        var custAuth = await custLogin.Content.ReadFromJsonAsync<AuthTokenResponse>(JsonOpts);

        using var custPatch = new HttpRequestMessage(HttpMethod.Patch, $"/api/v1/variants/{variant.Id}/price")
        {
            Content = JsonContent.Create(new UpdateVariantPriceRequest(originalPrice + 10_000_000m, null))
        };
        custPatch.Headers.Authorization = new AuthenticationHeaderValue("Bearer", custAuth!.AccessToken);
        var custResp = await catalogClient.SendAsync(custPatch);
        Assert.Equal(HttpStatusCode.Forbidden, custResp.StatusCode);

        // 3. SuperAdmin JWT issued by Identity.API -> 200 OK + Outbox CarPriceChangedV1
        var adminLogin = await identityClient.PostAsJsonAsync("/api/v1/auth/login",
            new LoginRequest("superadmin@auto360.local", demoPassword));
        Assert.Equal(HttpStatusCode.OK, adminLogin.StatusCode);
        var adminAuth = await adminLogin.Content.ReadFromJsonAsync<AuthTokenResponse>(JsonOpts);

        try
        {
            var bumpedPrice = originalPrice + 50_000_000m;
            using var adminPatch = new HttpRequestMessage(HttpMethod.Patch, $"/api/v1/variants/{variant.Id}/price")
            {
                Content = JsonContent.Create(new UpdateVariantPriceRequest(bumpedPrice, null))
            };
            adminPatch.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminAuth!.AccessToken);
            adminPatch.Headers.Add(CorrelationIdMiddleware.HeaderName, testCorrId);

            var adminResp = await catalogClient.SendAsync(adminPatch);
            Assert.Equal(HttpStatusCode.OK, adminResp.StatusCode);

            var updated = await adminResp.Content.ReadFromJsonAsync<CarVariantDetailDto>(JsonOpts);
            Assert.NotNull(updated);
            Assert.Equal(bumpedPrice, updated.BasePrice);

            using var scope = _catalogFactory.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<CatalogServiceDbContext>();
            var outboxRow = await db.OutboxMessages.AsNoTracking()
                .SingleOrDefaultAsync(m =>
                    m.EventType == EventRoutingKeys.CarPriceChangedV1 &&
                    m.CorrelationId == testCorrId);
            Assert.NotNull(outboxRow);
            Assert.Contains(variant.Slug, outboxRow.PayloadJson);
        }
        finally
        {
            using var scope = _catalogFactory.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<CatalogServiceDbContext>();
            var entity = await db.CarVariants.SingleAsync(v => v.Id == variant.Id);
            entity.BasePrice = originalPrice;
            entity.DepositAmount = originalDeposit;
            await db.SaveChangesAsync();
            await db.OutboxMessages.Where(m => m.CorrelationId == testCorrId).ExecuteDeleteAsync();
        }
    }
}
