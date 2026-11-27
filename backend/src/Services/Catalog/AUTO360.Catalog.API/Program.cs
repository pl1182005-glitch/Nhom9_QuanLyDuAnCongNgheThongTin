using AUTO360.BuildingBlocks.Messaging;
using AUTO360.BuildingBlocks.Observability;
using AUTO360.BuildingBlocks.Security;
using AUTO360.BuildingBlocks.Web;
using AUTO360.Catalog.API.Persistence;
using AUTO360.Catalog.API.Services;
using FluentValidation;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.StaticFiles;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using Microsoft.Extensions.FileProviders;
using Serilog;

namespace AUTO360.Catalog.API;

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

            builder.AddAuto360Observability("AUTO360.Catalog.API");

            var connStr = builder.Configuration.GetConnectionString("CatalogDb")
                ?? throw new InvalidOperationException("ConnectionStrings:CatalogDb chưa được cấu hình qua User Secrets hoặc biến môi trường.");

            builder.Services.AddDbContext<CatalogServiceDbContext>(opts =>
                opts.UseSqlServer(connStr, sql =>
                    sql.EnableRetryOnFailure(3, TimeSpan.FromSeconds(5), null)));

            builder.Services.Configure<ForwardedHeadersOptions>(options =>
            {
                options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
                options.ForwardLimit = 2;
            });

            builder.Services.AddAuto360JwtAuthentication(builder.Configuration);
            builder.Services.AddAuto360Messaging<CatalogServiceDbContext>(
                builder.Configuration,
                builder.Environment,
                consumerQueueName: "catalog.identity-events");

            builder.Services.AddScoped<IIntegrationEventHandler, UserRegisteredAuditHandler>();
            builder.Services.AddValidatorsFromAssemblyContaining<CreateBrandValidator>();
            builder.Services.AddScoped<ICatalogService, CatalogService>();
            builder.Services.AddScoped<CatalogSeeder>();

            builder.Services.AddControllers();
            builder.Services.AddProblemDetails();
            builder.Services.AddExceptionHandler<GlobalExceptionHandler>();
            builder.Services.AddEndpointsApiExplorer();
            builder.Services.AddSwaggerGen();

            builder.Services.AddHealthChecks()
                .AddCheck<CatalogDbHealthCheck>("sqlserver_auto360_catalog_db", tags: ["ready"]);

            var app = builder.Build();

            // Internal microservice behind YARP Gateway: TLS terminates at Gateway/Ingress
            app.UseForwardedHeaders();
            app.UseAuto360SecurityHeaders();
            app.UseAuto360Observability();
            app.UseExceptionHandler();

            if (app.Environment.IsDevelopment())
            {
                app.UseSwagger();
                app.UseSwaggerUI();
            }

            var storageRoot = ResolveStorageDirectory();
            if (Directory.Exists(storageRoot))
            {
                var contentTypeProvider = new FileExtensionContentTypeProvider();
                contentTypeProvider.Mappings[".glb"] = "model/gltf-binary";
                contentTypeProvider.Mappings[".gltf"] = "model/gltf+json";
                contentTypeProvider.Mappings[".hdr"] = "application/octet-stream";
                contentTypeProvider.Mappings[".ktx2"] = "image/ktx2";

                app.UseStaticFiles(new StaticFileOptions
                {
                    FileProvider = new PhysicalFileProvider(storageRoot),
                    RequestPath = "/storage",
                    ContentTypeProvider = contentTypeProvider
                });
            }

            app.UseAuthentication();
            app.UseAuthorization();

            app.MapControllers();
            app.MapAuto360HealthEndpoints();

            if (app.Environment.IsDevelopment())
            {
                using var scope = app.Services.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<CatalogServiceDbContext>();
                await db.Database.MigrateAsync();
                var seeder = scope.ServiceProvider.GetRequiredService<CatalogSeeder>();
                await seeder.SeedAsync();
            }

            await app.RunAsync();
        }
        finally
        {
            await Log.CloseAndFlushAsync();
        }
    }

    private static string ResolveStorageDirectory()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null)
        {
            var candidate = Path.Combine(dir.FullName, "storage");
            if (Directory.Exists(candidate)) return candidate;
            dir = dir.Parent;
        }
        return Path.GetFullPath(Path.Combine(Directory.GetCurrentDirectory(), "..", "..", "..", "..", "storage"));
    }
}

file sealed class CatalogDbHealthCheck(CatalogServiceDbContext db, IHostEnvironment env) : IHealthCheck
{
    public async Task<HealthCheckResult> CheckHealthAsync(HealthCheckContext context, CancellationToken ct = default)
    {
        if (!await db.Database.CanConnectAsync(ct))
            return HealthCheckResult.Unhealthy("Cannot connect to Catalog SQL Server database.");

        var data = env.IsDevelopment()
            ? new Dictionary<string, object> { ["database"] = db.Database.GetDbConnection().Database }
            : null;
        return HealthCheckResult.Healthy("Catalog DB ready.", data);
    }
}
