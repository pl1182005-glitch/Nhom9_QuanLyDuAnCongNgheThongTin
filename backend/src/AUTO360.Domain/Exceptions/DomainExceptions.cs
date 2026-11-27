namespace AUTO360.Domain.Exceptions;

public abstract class DomainException(string errorCode, string message) : Exception(message)
{
    public string ErrorCode { get; } = errorCode;
}

public sealed class NotFoundException(string entityName, object key)
    : DomainException("RESOURCE_NOT_FOUND", $"Không tìm thấy {entityName} với mã '{key}'.");

public sealed class ConflictException(string errorCode, string message)
    : DomainException(errorCode, message);

public sealed class BusinessRuleException(string errorCode, string message)
    : DomainException(errorCode, message);

public sealed class ForbiddenException(string message = "Bạn không có quyền truy cập tài nguyên này.")
    : DomainException("FORBIDDEN", message);
