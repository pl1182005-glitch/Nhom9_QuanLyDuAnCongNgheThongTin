using AUTO360.BuildingBlocks.Messaging;
using AUTO360.BuildingBlocks.Observability;
using AUTO360.BuildingBlocks.Security;
using AUTO360.BuildingBlocks.Web;
using AUTO360.Configurator.API.Persistence;
using AUTO360.Configurator.API.Services;
using FluentValidation;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using Serilog;

namespace AUTO360.Configurator.API;

public class Program
{
    public static async Task Main(string[] args)
    {
        if (Log.Logger.GetType().Name == "SilentLogger")
        {
            Log.Logger = new LoggerConfiguration().WriteTo.Console().CreateLogger();
        }

        try
        {
            var builder = WebApplication.CreateBuilder(args);

            builder.AddAuto360Observability("AUTO360.Configurator.API");

            var connStr = builder.Configuration.GetConnectionString("ConfiguratorDb")
                ?? throw new InvalidOperationException("ConnectionStrings:ConfiguratorDb chưa được cấu hình qua User Secrets hoặc biến môi trường.");

            builder.Services.AddDbContext<ConfiguratorServiceDbContext>(opts =>
                opts.UseSqlServer(connStr, sql =>
                    sql.EnableRetryOnFailure(3, TimeSpan.FromSeconds(5), null)));

            builder.Services.Configure<ForwardedHeadersOptions>(options =>
            {
                options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
                options.ForwardLimit = 2;
            });

            builder.Services.AddAuto360JwtAuthentication(builder.Configuration);
            builder.Services.AddAuto360Messaging<ConfiguratorServiceDbContext>(
                builder.Configuration,
                builder.Environment,
                consumerQueueName: "configurator.catalog-events");

            var catalogBaseUrl = builder.Configuration["Services:CatalogApi"] ?? "http://localhost:5012";
            builder.Services.AddAuto360ResilientHttpClient<ICatalogPricingClient, ResilientCatalogPricingClient>(client =>
            {
                client.BaseAddress = new Uri(catalogBaseUrl);
            });

            builder.Services.AddScoped<IIntegrationEventHandler, CarPriceChangedConsumerHandler>();
            builder.Services.AddValidatorsFromAssemblyContaining<EvaluateConfigurationValidator>();
            builder.Services.AddScoped<IConfiguratorService, ConfiguratorService>();
            builder.Services.AddScoped<ConfiguratorSeeder>();

            builder.Services.AddControllers();
            builder.Services.AddProblemDetails();
            builder.Services.AddExceptionHandler<GlobalExceptionHandler>();
            builder.Services.AddEndpointsApiExplorer();
            builder.Services.AddSwaggerGen();

            builder.Services.AddHealthChecks()
                .AddCheck<ConfiguratorDbHealthCheck>("sqlserver_auto360_configurator_db", tags: ["ready"]);

            var app = builder.Build();

            app.UseForwardedHeaders();
            app.UseAuto360SecurityHeaders();
            app.UseAuto360Observability();
            app.UseExceptionHandler();

            if (app.Environment.IsDevelopment())
            {
                app.UseSwagger();
                app.UseSwaggerUI();
            }

            app.UseAuthentication();
            app.UseAuthorization();

            app.MapControllers();
            app.MapAuto360HealthEndpoints();

            if (app.Environment.IsDevelopment())
            {
                using var scope = app.Services.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<ConfiguratorServiceDbContext>();
                await db.Database.MigrateAsync();
                var seeder = scope.ServiceProvider.GetRequiredService<ConfiguratorSeeder>();
                await seeder.SeedAsync();
            }

            await app.RunAsync();
        }
        finally
        {
            await Log.CloseAndFlushAsync();
        }
    }
}

file sealed class ConfiguratorDbHealthCheck(ConfiguratorServiceDbContext db, IHostEnvironment env) : IHealthCheck
{
    public async Task<HealthCheckResult> CheckHealthAsync(HealthCheckContext context, CancellationToken ct = default)
    {
        if (!await db.Database.CanConnectAsync(ct))
            return HealthCheckResult.Unhealthy("Cannot connect to Configurator SQL Server database.");

        var data = env.IsDevelopment()
            ? new Dictionary<string, object> { ["database"] = db.Database.GetDbConnection().Database }
            : null;
        return HealthCheckResult.Healthy("Configurator DB ready.", data);
    }
}
