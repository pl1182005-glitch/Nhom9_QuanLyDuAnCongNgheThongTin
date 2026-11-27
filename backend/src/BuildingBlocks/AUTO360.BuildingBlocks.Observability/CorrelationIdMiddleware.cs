using System.Diagnostics;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Http;
using Serilog.Context;

namespace AUTO360.BuildingBlocks.Observability;

public interface ICorrelationIdAccessor
{
    string CorrelationId { get; }
}

public sealed class HttpCorrelationIdAccessor(IHttpContextAccessor accessor) : ICorrelationIdAccessor
{
    public string CorrelationId =>
        accessor.HttpContext?.Items[CorrelationIdMiddleware.ItemKey] as string
        ?? Activity.Current?.TraceId.ToString()
        ?? Guid.NewGuid().ToString("N");
}

public sealed partial class CorrelationIdMiddleware(RequestDelegate next)
{
    public const string HeaderName = "X-Correlation-ID";
    public const string ItemKey = "AUTO360.CorrelationId";

    [GeneratedRegex("^[a-zA-Z0-9._-]{1,100}$", RegexOptions.Compiled)]
    private static partial Regex SafeCorrelationIdRegex();

    public async Task InvokeAsync(HttpContext context)
    {
        var incoming = context.Request.Headers[HeaderName].FirstOrDefault()?.Trim();
        var correlationId = !string.IsNullOrWhiteSpace(incoming) && SafeCorrelationIdRegex().IsMatch(incoming)
            ? incoming
            : Guid.NewGuid().ToString("N");

        // Ensure downstream YARP proxied requests receive the exact validated/generated Correlation ID
        context.Request.Headers[HeaderName] = correlationId;
        context.Items[ItemKey] = correlationId;
        context.TraceIdentifier = correlationId;
        context.Response.OnStarting(() =>
        {
            context.Response.Headers[HeaderName] = correlationId;
            return Task.CompletedTask;
        });

        Activity.Current?.SetTag("auto360.correlation_id", correlationId);

        using (LogContext.PushProperty("CorrelationId", correlationId))
        {
            await next(context);
        }
    }
}

public sealed class CorrelationIdDelegatingHandler(ICorrelationIdAccessor correlationAccessor) : DelegatingHandler
{
    protected override Task<HttpResponseMessage> SendAsync(
        HttpRequestMessage request,
        CancellationToken cancellationToken)
    {
        if (!request.Headers.Contains(CorrelationIdMiddleware.HeaderName))
        {
            request.Headers.TryAddWithoutValidation(
                CorrelationIdMiddleware.HeaderName,
                correlationAccessor.CorrelationId);
        }
        return base.SendAsync(request, cancellationToken);
    }
}
