using System.Text.Json;
using System.Threading.RateLimiting;
using AUTO360.API.Health;
using AUTO360.API.Middleware;
using AUTO360.Application;
using AUTO360.Infrastructure;
using AUTO360.Infrastructure.Persistence;
using AUTO360.Infrastructure.Persistence.Seed;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.StaticFiles;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using Serilog;

Log.Logger = new LoggerConfiguration()
    .WriteTo.Console()
    .CreateBootstrapLogger();

try
{
    var builder = WebApplication.CreateBuilder(args);

    builder.Host.UseSerilog((context, services, loggerConfig) =>
        loggerConfig
            .ReadFrom.Configuration(context.Configuration)
            .ReadFrom.Services(services)
            .Enrich.FromLogContext()
            .WriteTo.Console());

    builder.Services.AddApplication();
    builder.Services.AddInfrastructure(builder.Configuration);

    builder.Services.AddControllers();
    builder.Services.AddProblemDetails();
    builder.Services.AddExceptionHandler<GlobalExceptionHandler>();

    builder.Services.AddEndpointsApiExplorer();
    builder.Services.AddSwaggerGen();

    builder.Services.AddHealthChecks()
        .AddCheck<SqlServerHealthCheck>("sqlserver_auto360_db", tags: ["db", "ready"]);

    // Fail-closed CORS in Production: localhost origins belong ONLY in appsettings.Development.json
    var configuredOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
    var allowedOrigins = configuredOrigins.Length > 0
        ? configuredOrigins
        : builder.Environment.IsDevelopment()
            ? ["http://localhost:5173", "http://localhost:5174", "http://localhost:5175"]
            : [];

    builder.Services.AddCors(options =>
    {
        options.AddPolicy("Auto360Cors", policy =>
        {
            if (allowedOrigins.Length > 0)
            {
                policy.WithOrigins(allowedOrigins)
                      .AllowAnyHeader()
                      .AllowAnyMethod()
                      .AllowCredentials();
            }
        });
    });

    // Partitioned Rate Limiter per authenticated user or remote IP (prevents single-client global DoS)
    builder.Services.AddRateLimiter(options =>
    {
        options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
        options.AddPolicy("default", httpContext =>
        {
            var partitionKey = httpContext.User.Identity?.IsAuthenticated == true
                ? $"user:{httpContext.User.Identity.Name}"
                : $"ip:{httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown"}";

            return RateLimitPartition.GetFixedWindowLimiter(partitionKey, _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 120,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 10,
                AutoReplenishment = true
            });
        });
    });

    builder.Services.AddSignalR();

    var app = builder.Build();

    app.UseExceptionHandler();

    if (!app.Environment.IsDevelopment())
    {
        app.UseHsts();
        app.UseHttpsRedirection();
    }

    // Baseline Security Response Headers
    app.Use(async (context, next) =>
    {
        context.Response.Headers["X-Content-Type-Options"] = "nosniff";
        context.Response.Headers["X-Frame-Options"] = "DENY";
        context.Response.Headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
        context.Response.Headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()";
        await next();
    });

    app.UseSerilogRequestLogging(opts =>
    {
        // Never enrich request logs with Authorization, Cookie, or raw query tokens
        opts.EnrichDiagnosticContext = (diag, ctx) =>
        {
            diag.Set("RequestHost", ctx.Request.Host.Value ?? string.Empty);
            diag.Set("TraceId", ctx.TraceIdentifier);
        };
    });

    if (app.Environment.IsDevelopment())
    {
        app.UseSwagger();
        app.UseSwaggerUI(c =>
        {
            c.SwaggerEndpoint("/swagger/v1/swagger.json", "AUTO360 API v1");
            c.RoutePrefix = "swagger";
        });
    }

    app.UseCors("Auto360Cors");
    app.UseRateLimiter();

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

    app.UseAuthorization();

    app.MapControllers().RequireRateLimiting("default");

    app.MapHealthChecks("/health", new HealthCheckOptions
    {
        Predicate = _ => false,
        ResponseWriter = WriteHealthJson
    });

    app.MapHealthChecks("/health/db", new HealthCheckOptions
    {
        Predicate = r => r.Tags.Contains("db"),
        ResponseWriter = WriteHealthJson
    });

    if (app.Environment.IsDevelopment())
    {
        using var scope = app.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<Auto360DbContext>();
        await db.Database.MigrateAsync();
        var seeder = scope.ServiceProvider.GetRequiredService<DatabaseSeeder>();
        await seeder.SeedAsync(app.Environment.IsDevelopment());
    }

    await app.RunAsync();
}
finally
{
    await Log.CloseAndFlushAsync();
}

static string ResolveStorageDirectory()
{
    var dir = new DirectoryInfo(AppContext.BaseDirectory);
    while (dir is not null)
    {
        var candidate = Path.Combine(dir.FullName, "storage");
        if (Directory.Exists(candidate)) return candidate;
        dir = dir.Parent;
    }
    return Path.GetFullPath(Path.Combine(Directory.GetCurrentDirectory(), "..", "..", "..", "storage"));
}

static Task WriteHealthJson(HttpContext context, Microsoft.Extensions.Diagnostics.HealthChecks.HealthReport report)
{
    context.Response.ContentType = "application/json; charset=utf-8";
    var payload = new
    {
        status = report.Status.ToString(),
        timestampUtc = DateTime.UtcNow,
        checks = report.Entries.ToDictionary(
            e => e.Key,
            e => new
            {
                status = e.Value.Status.ToString(),
                description = e.Value.Description,
                data = e.Value.Data
            })
    };
    return context.Response.WriteAsync(JsonSerializer.Serialize(payload));
}

public partial class Program;
