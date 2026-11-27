using System.Threading.RateLimiting;
using AUTO360.BuildingBlocks.Observability;
using AUTO360.BuildingBlocks.Security;
using AUTO360.BuildingBlocks.Web;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Mvc;
using Serilog;

namespace AUTO360.Gateway;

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

            builder.AddAuto360Observability("AUTO360.Gateway");
            builder.Services.AddAuto360JwtAuthentication(builder.Configuration);
            builder.Services.AddProblemDetails();
            builder.Services.AddExceptionHandler<GlobalExceptionHandler>();

            builder.Services.Configure<ForwardedHeadersOptions>(options =>
            {
                options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
                options.ForwardLimit = 2;
            });

            var configuredOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
            var allowedOrigins = configuredOrigins.Length > 0
                ? configuredOrigins
                : builder.Environment.IsDevelopment()
                    ? ["http://localhost:5173", "http://localhost:5174", "http://localhost:5175"]
                    : [];

            builder.Services.AddCors(options =>
            {
                options.AddPolicy("GatewayCors", policy =>
                {
                    if (allowedOrigins.Length > 0)
                    {
                        policy.WithOrigins(allowedOrigins)
                              .AllowAnyHeader()
                              .AllowAnyMethod()
                              .AllowCredentials()
                              .WithExposedHeaders(CorrelationIdMiddleware.HeaderName);
                    }
                });
            });

            builder.Services.AddRateLimiter(options =>
            {
                options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;

                options.AddPolicy("gateway-default", ctx =>
                {
                    var key = ctx.User.Identity?.IsAuthenticated == true
                        ? $"user:{ctx.User.FindFirst("sub")?.Value}"
                        : $"ip:{ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown"}";
                    return RateLimitPartition.GetFixedWindowLimiter(key, _ => new FixedWindowRateLimiterOptions
                    {
                        PermitLimit = 120,
                        Window = TimeSpan.FromMinutes(1),
                        QueueLimit = 10,
                        AutoReplenishment = true
                    });
                });

                options.AddPolicy("gateway-auth", ctx =>
                {
                    var key = $"auth-ip:{ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown"}";
                    return RateLimitPartition.GetFixedWindowLimiter(key, _ => new FixedWindowRateLimiterOptions
                    {
                        PermitLimit = 25,
                        Window = TimeSpan.FromMinutes(1),
                        QueueLimit = 2,
                        AutoReplenishment = true
                    });
                });
            });

            builder.Services.AddHealthChecks();
            builder.Services.AddReverseProxy()
                .LoadFromConfig(builder.Configuration.GetSection("ReverseProxy"));

            var app = builder.Build();

            app.UseForwardedHeaders();
            if (!app.Environment.IsDevelopment())
            {
                app.UseHsts();
                app.UseHttpsRedirection();
            }

            // Correct middleware order: Security headers (OnStarting) + CorrelationId/Serilog + CORS BEFORE ExceptionHandler
            app.UseAuto360SecurityHeaders();
            app.UseAuto360Observability();
            app.UseCors("GatewayCors");
            app.UseExceptionHandler();

            // Authenticate BEFORE RateLimiter so per-user partitioning resolves `sub` claim!
            app.UseAuthentication();

            // Edge JWT Defense: Reject invalid/expired Bearer tokens immediately at Gateway edge
            app.Use(async (context, next) =>
            {
                var authHeader = context.Request.Headers.Authorization.FirstOrDefault();
                if (!string.IsNullOrWhiteSpace(authHeader)
                    && authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase)
                    && context.User.Identity?.IsAuthenticated != true)
                {
                    context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                    context.Response.ContentType = "application/problem+json";
                    var problem = new ProblemDetails
                    {
                        Status = StatusCodes.Status401Unauthorized,
                        Title = "Token không hợp lệ hoặc đã hết hạn",
                        Detail = "JWT Bearer token không vượt qua bước xác thực tại API Gateway.",
                        Instance = context.Request.Path,
                        Type = "https://auto360.local/errors/invalid-token"
                    };
                    problem.Extensions["errorCode"] = "INVALID_TOKEN";
                    problem.Extensions["correlationId"] = context.Items[CorrelationIdMiddleware.ItemKey] ?? context.TraceIdentifier;
                    await context.Response.WriteAsJsonAsync(problem);
                    return;
                }

                await next();
            });

            app.UseRateLimiter();
            app.UseAuthorization();

            app.MapAuto360HealthEndpoints();

            // Expose internal routing topology ONLY in Development
            if (app.Environment.IsDevelopment())
            {
                app.MapGet("/gateway/info", () => Results.Ok(new
                {
                    service = "AUTO360.Gateway",
                    proxy = "YARP Reverse Proxy",
                    architecture = "Microservices",
                    routes = new[]
                    {
                        "/api/v1/auth -> Identity.API",
                        "/api/v1/users -> Identity.API",
                        "/api/v1/roles -> Identity.API",
                        "/api/v1/permissions -> Identity.API",
                        "/api/v1/audit-logs -> Identity.API",
                        "/api/v1/brands -> Catalog.API",
                        "/api/v1/segments -> Catalog.API",
                        "/api/v1/cars -> Catalog.API",
                        "/api/v1/variants -> Catalog.API",
                        "/api/v1/assets3d -> Catalog.API",
                        "/api/v1/options -> Configurator.API",
                        "/api/v1/configurations -> Configurator.API",
                        "/storage -> Catalog.API"
                    }
                }));
            }

            app.MapReverseProxy();

            await app.RunAsync();
        }
        finally
        {
            await Log.CloseAndFlushAsync();
        }
    }
}
