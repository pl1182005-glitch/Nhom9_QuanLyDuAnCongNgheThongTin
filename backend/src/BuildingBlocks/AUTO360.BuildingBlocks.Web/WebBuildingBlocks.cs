using System.Text.Json;
using AUTO360.BuildingBlocks.Observability;
using FluentValidation;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace AUTO360.BuildingBlocks.Web;

public abstract class ServiceException(string errorCode, string message) : Exception(message)
{
    public string ErrorCode { get; } = errorCode;
}

public sealed class NotFoundException(string entityName, object key)
    : ServiceException("RESOURCE_NOT_FOUND", $"Không tìm thấy {entityName} với mã '{key}'.");

public sealed class ConflictException(string errorCode, string message)
    : ServiceException(errorCode, message);

public sealed class BusinessRuleException(string errorCode, string message)
    : ServiceException(errorCode, message);

public sealed class ForbiddenException(string message = "Bạn không có quyền truy cập tài nguyên này.")
    : ServiceException("FORBIDDEN", message);

public sealed class UnauthorizedException(string errorCode, string message)
    : ServiceException(errorCode, message);

public sealed record PagedResult<T>(
    IReadOnlyList<T> Items,
    int Page,
    int PageSize,
    int TotalCount)
{
    public int TotalPages => PageSize <= 0 ? 0 : (int)Math.Ceiling(TotalCount / (double)PageSize);
    public bool HasPreviousPage => Page > 1;
    public bool HasNextPage => Page < TotalPages;
}

public sealed class GlobalExceptionHandler(
    ILogger<GlobalExceptionHandler> logger,
    IHostEnvironment environment) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext,
        Exception exception,
        CancellationToken cancellationToken)
    {
        var (status, title, errorCode, detail, errors) = exception switch
        {
            ValidationException ve => (
                StatusCodes.Status400BadRequest,
                "Dữ liệu đầu vào không hợp lệ",
                "VALIDATION_ERROR",
                "Một hoặc nhiều trường thông tin không đạt yêu cầu kiểm tra.",
                ve.Errors
                    .GroupBy(e => e.PropertyName)
                    .ToDictionary(g => g.Key, g => g.Select(e => e.ErrorMessage).ToArray())),

            UnauthorizedException ue => (
                StatusCodes.Status401Unauthorized,
                "Xác thực không thành công",
                ue.ErrorCode,
                ue.Message,
                (IDictionary<string, string[]>?)null),

            NotFoundException nfe => (
                StatusCodes.Status404NotFound,
                "Không tìm thấy tài nguyên",
                nfe.ErrorCode,
                nfe.Message,
                null),

            ForbiddenException fe => (
                StatusCodes.Status403Forbidden,
                "Không có quyền truy cập",
                fe.ErrorCode,
                fe.Message,
                null),

            ConflictException ce => (
                StatusCodes.Status409Conflict,
                "Xung đột dữ liệu",
                ce.ErrorCode,
                ce.Message,
                null),

            BusinessRuleException bre => (
                StatusCodes.Status422UnprocessableEntity,
                "Vi phạm quy tắc nghiệp vụ",
                bre.ErrorCode,
                bre.Message,
                null),

            DbUpdateConcurrencyException => (
                StatusCodes.Status409Conflict,
                "Xung đột cập nhật đồng thời",
                "CONCURRENCY_CONFLICT",
                "Dữ liệu vừa được cập nhật bởi thao tác khác. Vui lòng tải lại và thử lại.",
                null),

            _ => (
                StatusCodes.Status500InternalServerError,
                "Lỗi hệ thống nội bộ",
                "INTERNAL_SERVER_ERROR",
                environment.IsDevelopment() ? exception.Message : "Đã xảy ra lỗi ngoài ý muốn.",
                null)
        };

        if (status >= 500)
        {
            logger.LogError(exception, "Unhandled error on {Method} {Path}", httpContext.Request.Method, httpContext.Request.Path);
        }

        var problem = new ProblemDetails
        {
            Status = status,
            Title = title,
            Detail = detail,
            Instance = httpContext.Request.Path,
            Type = $"https://auto360.local/errors/{errorCode.ToLowerInvariant().Replace('_', '-')}"
        };
        problem.Extensions["errorCode"] = errorCode;
        problem.Extensions["correlationId"] = httpContext.Items[CorrelationIdMiddleware.ItemKey] ?? httpContext.TraceIdentifier;
        if (errors is not null)
        {
            problem.Extensions["errors"] = errors;
        }

        httpContext.Response.StatusCode = status;
        httpContext.Response.ContentType = "application/problem+json";
        await httpContext.Response.WriteAsJsonAsync(problem, cancellationToken);
        return true;
    }
}

public static class WebBuildingBlockExtensions
{
    public static IApplicationBuilder UseAuto360SecurityHeaders(this IApplicationBuilder app)
    {
        return app.Use(async (context, next) =>
        {
            context.Response.OnStarting(() =>
            {
                context.Response.Headers["X-Content-Type-Options"] = "nosniff";
                context.Response.Headers["X-Frame-Options"] = "DENY";
                context.Response.Headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
                context.Response.Headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()";

                if (context.Request.Path.StartsWithSegments("/storage", StringComparison.OrdinalIgnoreCase))
                {
                    context.Response.Headers["Content-Security-Policy"] = "default-src 'none'; sandbox";
                }
                else if (!context.Request.Path.StartsWithSegments("/swagger", StringComparison.OrdinalIgnoreCase))
                {
                    context.Response.Headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'";
                }

                return Task.CompletedTask;
            });
            await next();
        });
    }

    public static IHttpClientBuilder AddAuto360ResilientHttpClient<TClient, TImpl>(
        this IServiceCollection services,
        Action<HttpClient> configureClient)
        where TClient : class
        where TImpl : class, TClient
    {
        var builder = services.AddHttpClient<TClient, TImpl>(configureClient)
            .AddHttpMessageHandler<CorrelationIdDelegatingHandler>();

        builder.AddStandardResilienceHandler(opts =>
        {
            opts.AttemptTimeout.Timeout = TimeSpan.FromSeconds(5);
            opts.TotalRequestTimeout.Timeout = TimeSpan.FromSeconds(15);
            opts.Retry.MaxRetryAttempts = 3;
            opts.CircuitBreaker.SamplingDuration = TimeSpan.FromSeconds(30);
        });

        return builder;
    }

    public static void MapAuto360HealthEndpoints(this WebApplication app)
    {
        app.MapHealthChecks("/health/live", new HealthCheckOptions
        {
            Predicate = _ => false,
            ResponseWriter = WriteHealthJson
        });

        app.MapHealthChecks("/health/ready", new HealthCheckOptions
        {
            Predicate = r => r.Tags.Contains("ready"),
            ResponseWriter = WriteHealthJson
        });

        app.MapHealthChecks("/health", new HealthCheckOptions
        {
            Predicate = r => r.Tags.Contains("ready"),
            ResponseWriter = WriteHealthJson
        });
    }

    public static Task WriteHealthJson(HttpContext context, HealthReport report)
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
}
