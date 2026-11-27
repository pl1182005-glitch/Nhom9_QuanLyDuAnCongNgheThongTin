using AUTO360.Catalog.API.Persistence;
using AUTO360.Configurator.API.Services;
using AUTO360.Identity.API.Persistence;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace AUTO360.Microservices.Tests;

public sealed class IdentityApiFactory : WebApplicationFactory<AUTO360.Identity.API.Program>
{
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Development");
        builder.ConfigureAppConfiguration((_, config) =>
        {
            config.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["RabbitMq:Enabled"] = "false"
            });
        });
    }

    public string GetRequiredDemoPassword()
    {
        using var scope = Services.CreateScope();
        var config = scope.ServiceProvider.GetRequiredService<IConfiguration>();
        return config["Seed:DemoPassword"]
            ?? Environment.GetEnvironmentVariable("AUTO360_DEV_SEED_PASSWORD")
            ?? throw new InvalidOperationException("Seed:DemoPassword chưa được cấu hình trong User Secrets của Identity.API.");
    }
}

public sealed class CatalogApiFactory : WebApplicationFactory<AUTO360.Catalog.API.Program>
{
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Development");
        builder.ConfigureAppConfiguration((_, config) =>
        {
            config.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["RabbitMq:Enabled"] = "false"
            });
        });
    }
}

public sealed class ConfiguratorApiFactory(CatalogApiFactory catalogFactory)
    : WebApplicationFactory<AUTO360.Configurator.API.Program>
{
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Development");
        builder.ConfigureAppConfiguration((_, config) =>
        {
            config.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["RabbitMq:Enabled"] = "false"
            });
        });
        builder.ConfigureServices(services =>
        {
            // Wire Configurator -> Catalog HTTP client directly to Catalog's TestServer for real HTTP contract verification
            services.RemoveAll<ICatalogPricingClient>();
            services.AddScoped<ICatalogPricingClient>(_ =>
                new ResilientCatalogPricingClient(catalogFactory.CreateClient()));
        });
    }
}

public sealed class GatewayApiFactory : WebApplicationFactory<AUTO360.Gateway.Program>
{
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Development");
    }
}

public sealed class MicroservicesTestFixture : IDisposable
{
    public IdentityApiFactory Identity { get; }
    public CatalogApiFactory Catalog { get; }
    public ConfiguratorApiFactory Configurator { get; }
    public GatewayApiFactory Gateway { get; }

    public MicroservicesTestFixture()
    {
        Identity = new IdentityApiFactory();
        Catalog = new CatalogApiFactory();
        Configurator = new ConfiguratorApiFactory(Catalog);
        Gateway = new GatewayApiFactory();
    }

    public void Dispose()
    {
        Gateway.Dispose();
        Configurator.Dispose();
        Catalog.Dispose();
        Identity.Dispose();
    }
}

[CollectionDefinition(Name)]
public sealed class MicroservicesCollection : ICollectionFixture<MicroservicesTestFixture>
{
    public const string Name = "AUTO360.Microservices";
}

public static class HttpTestHelpers
{
    public static string? ExtractCookieValue(HttpResponseMessage response, string cookieName)
    {
        if (!response.Headers.TryGetValues("Set-Cookie", out var setCookies))
            return null;

        var prefix = cookieName + "=";
        foreach (var header in setCookies)
        {
            var firstPart = header.Split(';', 2)[0].Trim();
            if (firstPart.StartsWith(prefix, StringComparison.Ordinal))
            {
                return Uri.UnescapeDataString(firstPart[prefix.Length..]);
            }
        }
        return null;
    }

    public static string? ExtractRawSetCookieHeader(HttpResponseMessage response, string cookieName)
    {
        if (!response.Headers.TryGetValues("Set-Cookie", out var setCookies))
            return null;

        var prefix = cookieName + "=";
        return setCookies.FirstOrDefault(h => h.TrimStart().StartsWith(prefix, StringComparison.Ordinal));
    }
}
