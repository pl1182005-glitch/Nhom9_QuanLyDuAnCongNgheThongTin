using AUTO360.BuildingBlocks.Contracts.Events;
using AUTO360.BuildingBlocks.Messaging;
using AUTO360.BuildingBlocks.Observability;
using AUTO360.BuildingBlocks.Security;
using AUTO360.BuildingBlocks.Web;
using AUTO360.Catalog.API.Persistence;
using AUTO360.Identity.API.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace AUTO360.Microservices.Tests;

[Collection(MicroservicesCollection.Name)]
public sealed class ArchitectureIsolationTests(MicroservicesTestFixture fixture)
{
    private readonly IdentityApiFactory _identityFactory = fixture.Identity;
    private readonly CatalogApiFactory _catalogFactory = fixture.Catalog;

    [Fact]
    public void Services_And_Gateway_Have_Zero_Direct_Assembly_References_Between_Each_Other()
    {
        var identityRefs = typeof(AUTO360.Identity.API.Program).Assembly
            .GetReferencedAssemblies().Select(a => a.Name).ToHashSet(StringComparer.OrdinalIgnoreCase);

        var catalogRefs = typeof(AUTO360.Catalog.API.Program).Assembly
            .GetReferencedAssemblies().Select(a => a.Name).ToHashSet(StringComparer.OrdinalIgnoreCase);

        var gatewayRefs = typeof(AUTO360.Gateway.Program).Assembly
            .GetReferencedAssemblies().Select(a => a.Name).ToHashSet(StringComparer.OrdinalIgnoreCase);

        Assert.DoesNotContain("AUTO360.Catalog.API", identityRefs);
        Assert.DoesNotContain("AUTO360.Identity.API", catalogRefs);
        Assert.DoesNotContain("AUTO360.Gateway", identityRefs);
        Assert.DoesNotContain("AUTO360.Gateway", catalogRefs);
        Assert.DoesNotContain("AUTO360.Identity.API", gatewayRefs);
        Assert.DoesNotContain("AUTO360.Catalog.API", gatewayRefs);
    }

    [Fact]
    public void All_Five_BuildingBlocks_Contain_No_Concrete_Business_DbContext()
    {
        var assemblies = new[]
        {
            typeof(IIntegrationEvent).Assembly,
            typeof(IOutboxWriter).Assembly,
            typeof(CorrelationIdMiddleware).Assembly,
            typeof(JwtOptions).Assembly,
            typeof(GlobalExceptionHandler).Assembly
        };

        var dbContexts = assemblies
            .SelectMany(a => a.GetTypes())
            .Where(t => !t.IsAbstract && typeof(DbContext).IsAssignableFrom(t))
            .ToList();

        Assert.Empty(dbContexts);
    }

    [Fact]
    public void Identity_And_Catalog_Use_Strict_Database_Per_Service_Isolation()
    {
        // Trigger app startup so DI scopes are ready
        using var _ = _identityFactory.CreateClient();
        using var __ = _catalogFactory.CreateClient();

        using var identityScope = _identityFactory.Services.CreateScope();
        using var catalogScope = _catalogFactory.Services.CreateScope();

        var identityDb = identityScope.ServiceProvider.GetRequiredService<IdentityServiceDbContext>();
        var catalogDb = catalogScope.ServiceProvider.GetRequiredService<CatalogServiceDbContext>();

        var identityDbName = identityDb.Database.GetDbConnection().Database;
        var catalogDbName = catalogDb.Database.GetDbConnection().Database;

        Assert.Equal("auto360_identity_db", identityDbName, ignoreCase: true);
        Assert.Equal("auto360_catalog_db", catalogDbName, ignoreCase: true);
        Assert.NotEqual(identityDbName, catalogDbName, StringComparer.OrdinalIgnoreCase);
        Assert.NotEqual("AUTO360_DB", identityDbName, StringComparer.OrdinalIgnoreCase);
        Assert.NotEqual("AUTO360_DB", catalogDbName, StringComparer.OrdinalIgnoreCase);
    }
}
