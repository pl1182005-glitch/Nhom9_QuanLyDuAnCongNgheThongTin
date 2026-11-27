using AUTO360.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Diagnostics.HealthChecks;

namespace AUTO360.API.Health;

public sealed class SqlServerHealthCheck(
    Auto360DbContext db,
    IHostEnvironment environment) : IHealthCheck
{
    public async Task<HealthCheckResult> CheckHealthAsync(
        HealthCheckContext context,
        CancellationToken cancellationToken = default)
    {
        try
        {
            var canConnect = await db.Database.CanConnectAsync(cancellationToken);
            if (!canConnect)
            {
                return HealthCheckResult.Unhealthy("Không thể kết nối tới cơ sở dữ liệu.");
            }

            if (!environment.IsDevelopment())
            {
                return HealthCheckResult.Healthy("Database connection healthy.");
            }

            var data = new Dictionary<string, object>
            {
                ["database"] = db.Database.GetDbConnection().Database
            };
            return HealthCheckResult.Healthy("SQL Server AUTO360_DB đang hoạt động ổn định.", data);
        }
        catch (Exception ex)
        {
            return HealthCheckResult.Unhealthy("Lỗi kiểm tra kết nối cơ sở dữ liệu.", environment.IsDevelopment() ? ex : null);
        }
    }
}
