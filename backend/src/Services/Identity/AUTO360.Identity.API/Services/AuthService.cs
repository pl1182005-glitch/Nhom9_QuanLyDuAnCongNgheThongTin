using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using AUTO360.BuildingBlocks.Contracts.Events;
using AUTO360.BuildingBlocks.Messaging;
using AUTO360.BuildingBlocks.Observability;
using AUTO360.BuildingBlocks.Security;
using AUTO360.BuildingBlocks.Web;
using AUTO360.Identity.API.Domain;
using AUTO360.Identity.API.Persistence;
using FluentValidation;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace AUTO360.Identity.API.Services;

public sealed record RegisterRequest(string Email, string Password, string FullName, string? PhoneNumber);
public sealed record LoginRequest(string Email, string Password);

public sealed record UserProfileDto(
    Guid Id,
    string Email,
    string FullName,
    string? PhoneNumber,
    bool IsActive,
    string[] Roles,
    string[] Permissions,
    Guid[] AssignedShowroomIds);

public sealed record AuthTokenResponse(
    string AccessToken,
    DateTime ExpiresAtUtc,
    UserProfileDto User);

public sealed record IssuedSession(
    AuthTokenResponse Response,
    string RawRefreshToken,
    DateTime RefreshExpiresAtUtc,
    string CsrfToken);

public sealed class RegisterRequestValidator : AbstractValidator<RegisterRequest>
{
    public RegisterRequestValidator()
    {
        RuleFor(x => x.Email).NotEmpty().EmailAddress().MaximumLength(200);
        RuleFor(x => x.Password).NotEmpty().MinimumLength(8).MaximumLength(100);
        RuleFor(x => x.FullName).NotEmpty().MinimumLength(2).MaximumLength(150);
    }
}

public sealed class LoginRequestValidator : AbstractValidator<LoginRequest>
{
    public LoginRequestValidator()
    {
        RuleFor(x => x.Email).NotEmpty().EmailAddress();
        RuleFor(x => x.Password).NotEmpty();
    }
}

public interface IAuthService
{
    Task<UserProfileDto> RegisterAsync(RegisterRequest req, string? ipAddress, CancellationToken ct = default);
    Task<IssuedSession> LoginAsync(LoginRequest req, string? ipAddress, CancellationToken ct = default);
    Task<IssuedSession> RefreshAsync(string rawRefreshToken, string? ipAddress, CancellationToken ct = default);
    Task LogoutAsync(string? rawRefreshToken, string? ipAddress, CancellationToken ct = default);
    Task<UserProfileDto> GetProfileAsync(Guid userId, CancellationToken ct = default);
}

public sealed class AuthService(
    IdentityServiceDbContext db,
    UserManager<ApplicationUser> userManager,
    IOutboxWriter outbox,
    ICorrelationIdAccessor correlation,
    IOptions<JwtOptions> jwtOptions,
    IValidator<RegisterRequest> registerValidator,
    IValidator<LoginRequest> loginValidator) : IAuthService
{
    private readonly JwtOptions _jwt = jwtOptions.Value;

    public async Task<UserProfileDto> RegisterAsync(RegisterRequest req, string? ipAddress, CancellationToken ct = default)
    {
        await registerValidator.ValidateAndThrowAsync(req, ct);

        var normalizedEmail = req.Email.Trim().ToLowerInvariant();
        if (await userManager.FindByEmailAsync(normalizedEmail) is not null)
        {
            throw new ConflictException("EMAIL_EXISTS", "Email này đã được đăng ký tài khoản.");
        }

        Guid createdUserId = Guid.Empty;
        var strategy = db.Database.CreateExecutionStrategy();
        await strategy.ExecuteAsync(async () =>
        {
            db.ChangeTracker.Clear();
            await using var tx = await db.Database.BeginTransactionAsync(ct);

            var user = new ApplicationUser
            {
                Id = Guid.CreateVersion7(),
                UserName = normalizedEmail,
                Email = normalizedEmail,
                FullName = req.FullName.Trim(),
                PhoneNumber = req.PhoneNumber?.Trim(),
                IsActive = true
            };

            var createResult = await userManager.CreateAsync(user, req.Password);
            if (!createResult.Succeeded)
            {
                if (createResult.Errors.Any(e => e.Code is "DuplicateEmail" or "DuplicateUserName"))
                {
                    throw new ConflictException("EMAIL_EXISTS", "Email này đã được đăng ký tài khoản.");
                }
                throw new BusinessRuleException("REGISTRATION_FAILED",
                    string.Join(" ", createResult.Errors.Select(e => e.Description)));
            }

            // Always assign Customer role only — NEVER accept elevated role from self-registration!
            var roleResult = await userManager.AddToRoleAsync(user, RoleNames.Customer);
            if (!roleResult.Succeeded)
            {
                throw new BusinessRuleException("ROLE_ASSIGN_FAILED",
                    string.Join(" ", roleResult.Errors.Select(e => e.Description)));
            }

            db.AuditLogs.Add(new SecurityAuditLog
            {
                UserId = user.Id,
                UserEmailSnapshot = user.Email,
                Action = "USER_REGISTERED",
                EntityName = "Users",
                EntityId = user.Id.ToString(),
                IpAddress = ipAddress,
                CorrelationId = correlation.CorrelationId
            });

            // Transactional Outbox in the SAME SQL Server transaction
            outbox.Enqueue(new UserRegisteredV1(
                UserId: user.Id,
                Email: user.Email!,
                FullName: user.FullName,
                CorrelationId: correlation.CorrelationId));

            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
            createdUserId = user.Id;
        });

        return await GetProfileAsync(createdUserId, ct);
    }

    public async Task<IssuedSession> LoginAsync(LoginRequest req, string? ipAddress, CancellationToken ct = default)
    {
        await loginValidator.ValidateAndThrowAsync(req, ct);

        var user = await userManager.FindByEmailAsync(req.Email.Trim());
        if (user is null || !user.IsActive)
        {
            throw new UnauthorizedException("INVALID_CREDENTIALS", "Email hoặc mật khẩu không chính xác.");
        }

        if (await userManager.IsLockedOutAsync(user))
        {
            throw new UnauthorizedException("ACCOUNT_LOCKED", "Tài khoản tạm bị khóa do đăng nhập sai nhiều lần. Vui lòng thử lại sau 15 phút.");
        }

        if (!await userManager.CheckPasswordAsync(user, req.Password))
        {
            await userManager.AccessFailedAsync(user);
            throw new UnauthorizedException("INVALID_CREDENTIALS", "Email hoặc mật khẩu không chính xác.");
        }

        await userManager.ResetAccessFailedCountAsync(user);

        var familyId = Guid.CreateVersion7();
        return await IssueSessionTokensAsync(user, familyId, ipAddress, saveChanges: true, ct);
    }

    public async Task<IssuedSession> RefreshAsync(string rawRefreshToken, string? ipAddress, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(rawRefreshToken))
        {
            throw new UnauthorizedException("REFRESH_TOKEN_MISSING", "Thiếu refresh token.");
        }

        var tokenHash = HashToken(rawRefreshToken);
        var reuseDetected = false;
        Guid reuseUserId = Guid.Empty;
        Guid reuseFamilyId = Guid.Empty;

        var strategy = db.Database.CreateExecutionStrategy();
        IssuedSession? rotatedSession = await strategy.ExecuteAsync(async () =>
        {
            db.ChangeTracker.Clear();
            await using var tx = await db.Database.BeginTransactionAsync(ct);

            var existing = await db.RefreshTokens.AsNoTracking()
                .SingleOrDefaultAsync(t => t.TokenHash == tokenHash, ct);
            if (existing is null)
            {
                throw new UnauthorizedException("INVALID_REFRESH_TOKEN", "Refresh token không hợp lệ.");
            }

            if (existing.RevokedAtUtc is not null)
            {
                reuseDetected = true;
                reuseUserId = existing.UserId;
                reuseFamilyId = existing.TokenFamilyId;
                await tx.RollbackAsync(ct);
                return null;
            }

            if (existing.ExpiresAtUtc <= DateTime.UtcNow)
            {
                throw new UnauthorizedException("REFRESH_TOKEN_EXPIRED", "Phiên đăng nhập đã hết hạn.");
            }

            var user = await userManager.FindByIdAsync(existing.UserId.ToString());
            if (user is null || !user.IsActive)
            {
                throw new UnauthorizedException("USER_INACTIVE", "Tài khoản không còn hoạt động.");
            }

            // Prepare replacement token BEFORE claiming old token atomically via conditional SQL UPDATE
            var session = await IssueSessionTokensAsync(user, existing.TokenFamilyId, ipAddress, saveChanges: false, ct);
            var replacementHash = HashToken(session.RawRefreshToken);
            var now = DateTime.UtcNow;

            // Atomic single-use claim: only ONE concurrent request can transition RevokedAtUtc from NULL -> timestamp!
            var affected = await db.RefreshTokens
                .Where(t => t.Id == existing.Id && t.RevokedAtUtc == null)
                .ExecuteUpdateAsync(setters => setters
                    .SetProperty(t => t.RevokedAtUtc, now)
                    .SetProperty(t => t.RevokeReason, "ROTATED")
                    .SetProperty(t => t.ReplacedByTokenHash, replacementHash), ct);

            if (affected == 0)
            {
                reuseDetected = true;
                reuseUserId = existing.UserId;
                reuseFamilyId = existing.TokenFamilyId;
                await tx.RollbackAsync(ct);
                return null;
            }

            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
            return session;
        });

        if (reuseDetected || rotatedSession is null)
        {
            await RevokeTokenFamilyOnReuseAsync(reuseUserId, reuseFamilyId, ipAddress, ct);
            throw new UnauthorizedException("TOKEN_REUSE_DETECTED",
                "Phát hiện sử dụng lại refresh token đã thu hồi. Toàn bộ phiên đã bị đăng xuất.");
        }

        return rotatedSession;
    }

    public async Task LogoutAsync(string? rawRefreshToken, string? ipAddress, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(rawRefreshToken)) return;

        var hash = HashToken(rawRefreshToken);
        var token = await db.RefreshTokens.SingleOrDefaultAsync(t => t.TokenHash == hash, ct);
        if (token is not null && token.RevokedAtUtc is null)
        {
            token.RevokedAtUtc = DateTime.UtcNow;
            token.RevokeReason = "USER_LOGOUT";
            db.AuditLogs.Add(new SecurityAuditLog
            {
                UserId = token.UserId,
                Action = "USER_LOGOUT",
                EntityName = "RefreshTokens",
                EntityId = token.Id.ToString(),
                IpAddress = ipAddress,
                CorrelationId = correlation.CorrelationId
            });
            await db.SaveChangesAsync(ct);
        }
    }

    public async Task<UserProfileDto> GetProfileAsync(Guid userId, CancellationToken ct = default)
    {
        var user = await userManager.FindByIdAsync(userId.ToString())
            ?? throw new NotFoundException("User", userId);

        var (roles, permissions, showrooms) = await LoadEffectiveClaimsDataAsync(user, ct);
        return new UserProfileDto(
            user.Id,
            user.Email!,
            user.FullName,
            user.PhoneNumber,
            user.IsActive,
            roles,
            permissions,
            showrooms);
    }

    private async Task RevokeTokenFamilyOnReuseAsync(Guid userId, Guid familyId, string? ipAddress, CancellationToken ct)
    {
        var strategy = db.Database.CreateExecutionStrategy();
        await strategy.ExecuteAsync(async () =>
        {
            db.ChangeTracker.Clear();
            await using var tx = await db.Database.BeginTransactionAsync(ct);
            var now = DateTime.UtcNow;

            await db.RefreshTokens
                .Where(t => t.TokenFamilyId == familyId && t.RevokedAtUtc == null)
                .ExecuteUpdateAsync(setters => setters
                    .SetProperty(t => t.RevokedAtUtc, now)
                    .SetProperty(t => t.RevokeReason, "TOKEN_REUSE_DETECTED"), ct);

            db.AuditLogs.Add(new SecurityAuditLog
            {
                UserId = userId,
                Action = "REFRESH_TOKEN_REUSE_DETECTED",
                EntityName = "RefreshTokens",
                EntityId = familyId.ToString(),
                IpAddress = ipAddress,
                CorrelationId = correlation.CorrelationId
            });

            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
        });
    }

    private async Task<IssuedSession> IssueSessionTokensAsync(
        ApplicationUser user,
        Guid tokenFamilyId,
        string? ipAddress,
        bool saveChanges,
        CancellationToken ct)
    {
        var (roles, permissions, showrooms) = await LoadEffectiveClaimsDataAsync(user, ct);

        var now = DateTime.UtcNow;
        var accessExpires = now.AddMinutes(_jwt.AccessTokenMinutes);

        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new(JwtRegisteredClaimNames.Email, user.Email!),
            new(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString("N")),
            new(CustomClaimTypes.FullName, user.FullName)
        };
        foreach (var r in roles) claims.Add(new Claim(ClaimTypes.Role, r));
        foreach (var p in permissions) claims.Add(new Claim(CustomClaimTypes.Permission, p));
        foreach (var sr in showrooms) claims.Add(new Claim(CustomClaimTypes.ShowroomId, sr.ToString()));

        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_jwt.SecretKey));
        var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);
        var tokenDescriptor = new JwtSecurityToken(
            issuer: _jwt.Issuer,
            audience: _jwt.Audience,
            claims: claims,
            notBefore: now,
            expires: accessExpires,
            signingCredentials: creds);

        var accessToken = new JwtSecurityTokenHandler().WriteToken(tokenDescriptor);

        var rawRefreshToken = GenerateSecureToken(64);
        var refreshExpires = now.AddDays(_jwt.RefreshTokenDays);
        db.RefreshTokens.Add(new RefreshToken
        {
            UserId = user.Id,
            TokenHash = HashToken(rawRefreshToken),
            TokenFamilyId = tokenFamilyId,
            ExpiresAtUtc = refreshExpires,
            CreatedByIp = ipAddress
        });
        if (saveChanges)
        {
            await db.SaveChangesAsync(ct);
        }

        var profile = new UserProfileDto(
            user.Id, user.Email!, user.FullName, user.PhoneNumber, user.IsActive,
            roles, permissions, showrooms);

        return new IssuedSession(
            Response: new AuthTokenResponse(accessToken, accessExpires, profile),
            RawRefreshToken: rawRefreshToken,
            RefreshExpiresAtUtc: refreshExpires,
            CsrfToken: GenerateSecureToken(32));
    }

    private async Task<(string[] Roles, string[] Permissions, Guid[] Showrooms)> LoadEffectiveClaimsDataAsync(
        ApplicationUser user,
        CancellationToken ct)
    {
        var roles = (await userManager.GetRolesAsync(user)).ToArray();

        var roleIds = await db.Roles
            .AsNoTracking()
            .Where(r => r.Name != null && roles.Contains(r.Name))
            .Select(r => r.Id)
            .ToListAsync(ct);

        var permissions = await db.RolePermissions
            .AsNoTracking()
            .Where(rp => roleIds.Contains(rp.RoleId))
            .Select(rp => rp.Permission.Code)
            .Distinct()
            .OrderBy(c => c)
            .ToArrayAsync(ct);

        var showrooms = await db.UserShowroomScopes
            .AsNoTracking()
            .Where(s => s.UserId == user.Id)
            .Select(s => s.ShowroomId)
            .Distinct()
            .ToArrayAsync(ct);

        return (roles, permissions, showrooms);
    }

    private static string GenerateSecureToken(int byteCount)
    {
        var bytes = RandomNumberGenerator.GetBytes(byteCount);
        return Convert.ToBase64String(bytes);
    }

    private static string HashToken(string raw)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(raw));
        return Convert.ToHexStringLower(bytes);
    }
}
