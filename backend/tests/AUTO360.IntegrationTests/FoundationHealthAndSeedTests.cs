using System.Net;
using System.Text.Json;
using System.Text.RegularExpressions;
using AUTO360.Domain.Enums;
using AUTO360.Infrastructure.Persistence;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace AUTO360.IntegrationTests;

public sealed class FoundationHealthAndSeedTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task HealthDbEndpoint_ConnectsToSqlServerAuto360DbAndReturnsSecurityHeaders()
    {
        using var client = factory.CreateClient();

        var response = await client.GetAsync("/health/db");
        var body = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("nosniff", response.Headers.GetValues("X-Content-Type-Options").Single());
        Assert.Equal("DENY", response.Headers.GetValues("X-Frame-Options").Single());

        using var doc = JsonDocument.Parse(body);
        Assert.Equal("Healthy", doc.RootElement.GetProperty("status").GetString());
        var dbCheck = doc.RootElement.GetProperty("checks").GetProperty("sqlserver_auto360_db");
        Assert.Equal("AUTO360_DB", dbCheck.GetProperty("data").GetProperty("database").GetString());
    }

    [Fact]
    public async Task SystemOverviewAndBrandsPreview_ReturnSeededMultiVariantSqlServerData()
    {
        using var client = factory.CreateClient();

        var overviewRes = await client.GetAsync("/api/v1/system/overview");
        Assert.Equal(HttpStatusCode.OK, overviewRes.StatusCode);
        using var overviewDoc = JsonDocument.Parse(await overviewRes.Content.ReadAsStringAsync());
        var metrics = overviewDoc.RootElement.GetProperty("metrics");

        Assert.True(metrics.GetProperty("brands").GetInt32() >= 8);
        Assert.True(metrics.GetProperty("carModels").GetInt32() >= 24);
        Assert.True(metrics.GetProperty("carVariants").GetInt32() >= 30);
        Assert.True(metrics.GetProperty("assets3D").GetInt32() >= 7);
        Assert.True(metrics.GetProperty("options").GetInt32() >= 23);
        Assert.True(metrics.GetProperty("showrooms").GetInt32() >= 3);

        var brandsRes = await client.GetAsync("/api/v1/system/brands-preview");
        Assert.Equal(HttpStatusCode.OK, brandsRes.StatusCode);
        using var brandsDoc = JsonDocument.Parse(await brandsRes.Content.ReadAsStringAsync());
        Assert.True(brandsDoc.RootElement.GetArrayLength() >= 8);
    }

    [Fact]
    public async Task Auto360Db_SeedDataSatisfiesIntegrityAndReviewInvariants()
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<Auto360DbContext>();

        // 1. RBAC baseline
        Assert.True(await db.Permissions.CountAsync() >= 37);
        Assert.True(await db.Roles.CountAsync() >= 8);
        Assert.True(await db.RolePermissions.CountAsync() >= 100);

        // 2. VINs match their exact brand/model (regression test for sort-mismatch bug)
        var porscheVin = await db.InventoryVehicles
            .Include(i => i.CarVariant).ThenInclude(v => v.CarModel).ThenInclude(m => m.Brand)
            .SingleAsync(i => i.Vin == "WP0ZZZ99ZTS000101");
        Assert.Equal("porsche", porscheVin.CarVariant.CarModel.Brand.Slug);

        var ferrariVin = await db.InventoryVehicles
            .Include(i => i.CarVariant).ThenInclude(v => v.CarModel).ThenInclude(m => m.Brand)
            .SingleAsync(i => i.Vin == "ZFF99SLA0T0000501");
        Assert.Equal("ferrari", ferrariVin.CarVariant.CarModel.Brand.Slug);

        var vinfastVin = await db.InventoryVehicles
            .Include(i => i.CarVariant).ThenInclude(v => v.CarModel).ThenInclude(m => m.Brand)
            .SingleAsync(i => i.Vin == "RLNVF9000TS000801");
        Assert.Equal("vinfast-vf9", vinfastVin.CarVariant.CarModel.Slug);

        // 3. Every CarVariant slug is clean URL-safe ASCII
        var variantSlugs = await db.CarVariants.Select(v => v.Slug).ToListAsync();
        Assert.All(variantSlugs, slug => Assert.Matches(new Regex("^[a-z0-9-]+$"), slug));

        // 4. Single paint color is NEVER locked with IsRequired = true
        var redPaintLockedCount = await db.VariantOptions
            .CountAsync(vo => vo.Option.Code == "PAINT_RACING_RED_MET" && vo.IsRequired);
        Assert.Equal(0, redPaintLockedCount);

        // 5. Reserved VIN has an Active VehicleReservation & DepositPaid order has OrderStatusHistory
        var reservedVin = await db.InventoryVehicles.SingleAsync(i => i.Vin == "W1K7X8KB0TA000301");
        Assert.Equal(InventoryStatus.Reserved, reservedVin.Status);
        Assert.True(await db.VehicleReservations.AnyAsync(r => r.InventoryVehicleId == reservedVin.Id && r.Status == ReservationStatus.Active));

        var seededOrder = await db.Orders.Include(o => o.StatusHistory).SingleAsync(o => o.OrderCode == "ORD-2026-0001");
        Assert.NotEmpty(seededOrder.StatusHistory);
    }
}
