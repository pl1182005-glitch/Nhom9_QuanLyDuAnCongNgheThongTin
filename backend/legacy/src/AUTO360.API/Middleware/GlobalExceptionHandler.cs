using AUTO360.Domain.Exceptions;
using FluentValidation;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AUTO360.API.Middleware;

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

            NotFoundException nfe => (
                StatusCodes.Status404NotFound,
                "Không tìm thấy tài nguyên",
                nfe.ErrorCode,
                nfe.Message,
                (IDictionary<string, string[]>?)null),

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
                environment.IsDevelopment() ? exception.Message : "Đã xảy ra lỗi ngoài ý muốn. Vui lòng thử lại sau.",
                null)
        };

        if (status >= 500)
        {
            logger.LogError(exception, "Unhandled exception on {Method} {Path}", httpContext.Request.Method, httpContext.Request.Path);
        }
        else
        {
            logger.LogWarning("Handled business/client error {ErrorCode} ({Status}) on {Method} {Path}: {Message}",
                errorCode, status, httpContext.Request.Method, httpContext.Request.Path, exception.Message);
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
        problem.Extensions["traceId"] = httpContext.TraceIdentifier;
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
