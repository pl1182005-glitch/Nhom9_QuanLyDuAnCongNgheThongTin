using AUTO360.BuildingBlocks.Messaging;
using AUTO360.BuildingBlocks.Observability;
using AUTO360.BuildingBlocks.Security;
using AUTO360.BuildingBlocks.Web;
using AUTO360.Identity.API.Domain;
using AUTO360.Identity.API.Persistence;
using AUTO360.Identity.API.Services;
using FluentValidation;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using Serilog;

namespace AUTO360.Identity.API;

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

            builder.AddAuto360Observability("AUTO360.Identity.API");

            var connStr = builder.Configuration.GetConnectionString("IdentityDb")
                ?? throw new InvalidOperationException("ConnectionStrings:IdentityDb chưa được cấu hình qua User Secrets hoặc biến môi trường.");

            builder.Services.AddDbContext<IdentityServiceDbContext>(opts =>
                opts.UseSqlServer(connStr, sql =>
                    sql.EnableRetryOnFailure(3, TimeSpan.FromSeconds(5), null)));

            builder.Services.Configure<ForwardedHeadersOptions>(options =>
            {
                options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
                options.ForwardLimit = 2;
            });

            builder.Services.AddDataProtection();
            builder.Services.AddIdentityCore<ApplicationUser>(options =>
            {
                options.Password.RequireDigit = true;
                options.Password.RequireLowercase = true;
                options.Password.RequireUppercase = true;
                options.Password.RequireNonAlphanumeric = true;
                options.Password.RequiredLength = 8;
                options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(15);
                options.Lockout.MaxFailedAccessAttempts = 5;
                options.Lockout.AllowedForNewUsers = true;
                options.User.RequireUniqueEmail = true;
            })
            .AddRoles<ApplicationRole>()
            .AddSignInManager()
            .AddEntityFrameworkStores<IdentityServiceDbContext>()
            .AddDefaultTokenProviders();

            builder.Services.AddAuto360JwtAuthentication(builder.Configuration);
            builder.Services.AddAuto360Messaging<IdentityServiceDbContext>(builder.Configuration, builder.Environment);

            builder.Services.AddValidatorsFromAssemblyContaining<RegisterRequestValidator>();
            builder.Services.AddScoped<IAuthService, AuthService>();
            builder.Services.AddScoped<IIdentityAdminService, IdentityAdminService>();
            builder.Services.AddScoped<IdentitySeeder>();

            builder.Services.AddControllers();
            builder.Services.AddProblemDetails();
            builder.Services.AddExceptionHandler<GlobalExceptionHandler>();
            builder.Services.AddEndpointsApiExplorer();
            builder.Services.AddSwaggerGen();

            builder.Services.AddHealthChecks()
                .AddCheck<IdentityDbHealthCheck>("sqlserver_auto360_identity_db", tags: ["ready"]);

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

            app.UseAuthentication();
            app.UseAuthorization();

            app.MapControllers();
            app.MapAuto360HealthEndpoints();

            if (app.Environment.IsDevelopment())
            {
                using var scope = app.Services.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<IdentityServiceDbContext>();
                await db.Database.MigrateAsync();
                var seeder = scope.ServiceProvider.GetRequiredService<IdentitySeeder>();
                await seeder.SeedAsync(app.Environment.IsDevelopment());
            }

            await app.RunAsync();
        }
        finally
        {
            await Log.CloseAndFlushAsync();
        }
    }
}

file sealed class IdentityDbHealthCheck(IdentityServiceDbContext db, IHostEnvironment env) : IHealthCheck
{
    public async Task<HealthCheckResult> CheckHealthAsync(HealthCheckContext context, CancellationToken ct = default)
    {
        if (!await db.Database.CanConnectAsync(ct))
            return HealthCheckResult.Unhealthy("Cannot connect to Identity SQL Server database.");

        var data = env.IsDevelopment()
            ? new Dictionary<string, object> { ["database"] = db.Database.GetDbConnection().Database }
            : null;
        return HealthCheckResult.Healthy("Identity DB ready.", data);
    }
}
