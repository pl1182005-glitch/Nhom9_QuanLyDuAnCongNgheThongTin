using System.Text.Json;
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

namespace AUTO360.Identity.API.Services;

public sealed record RoleDto(Guid Id, string Name, string? Description, bool IsSystemRole, string[] Permissions);
public sealed record PermissionDto(Guid Id, string Code, string Module, string DisplayName);
public sealed record CreateRoleRequest(string Name, string? Description, string[] PermissionCodes);
public sealed record UpdateRolePermissionsRequest(string[] PermissionCodes);
public sealed record UpdateUserStatusRequest(bool IsActive);
public sealed record AuditLogDto(long Id, Guid? UserId, string? UserEmail, string Action, string EntityName, string EntityId, string? CorrelationId, DateTime CreatedAtUtc);

public sealed class CreateRoleRequestValidator : AbstractValidator<CreateRoleRequest>
{
    public CreateRoleRequestValidator()
    {
        RuleFor(x => x.Name).NotEmpty().MinimumLength(2).MaximumLength(100);
        RuleFor(x => x.Description).MaximumLength(300);
        RuleFor(x => x.PermissionCodes).NotNull();
    }
}

public sealed class UpdateRolePermissionsRequestValidator : AbstractValidator<UpdateRolePermissionsRequest>
{
    public UpdateRolePermissionsRequestValidator()
    {
        RuleFor(x => x.PermissionCodes).NotNull();
    }
}

public interface IIdentityAdminService
{
    Task<PagedResult<UserProfileDto>> GetUsersAsync(int page, int pageSize, CancellationToken ct = default);
    Task UpdateUserStatusAsync(Guid targetUserId, bool isActive, Guid actorUserId, string? actorEmail, string? ip, CancellationToken ct = default);
    Task<IReadOnlyList<RoleDto>> GetRolesAsync(CancellationToken ct = default);
    Task<RoleDto> CreateRoleAsync(CreateRoleRequest req, ICurrentUserContext actor, string? ip, CancellationToken ct = default);
    Task<RoleDto> UpdateRolePermissionsAsync(Guid roleId, UpdateRolePermissionsRequest req, ICurrentUserContext actor, string? ip, CancellationToken ct = default);
    Task<IReadOnlyList<PermissionDto>> GetPermissionsAsync(CancellationToken ct = default);
    Task<PagedResult<AuditLogDto>> GetAuditLogsAsync(int page, int pageSize, CancellationToken ct = default);
}

public sealed class IdentityAdminService(
    IdentityServiceDbContext db,
    UserManager<ApplicationUser> userManager,
    RoleManager<ApplicationRole> roleManager,
    IOutboxWriter outbox,
    ICorrelationIdAccessor correlation,
    IValidator<CreateRoleRequest> createRoleValidator,
    IValidator<UpdateRolePermissionsRequest> updateRolePermsValidator) : IIdentityAdminService
{
    private static readonly string[] ProtectedSuperAdminPermissions =
    [
        PermissionCodes.UserManage,
        PermissionCodes.RoleManage,
        PermissionCodes.PermissionManage,
        PermissionCodes.SystemManage
    ];

    public async Task<PagedResult<UserProfileDto>> GetUsersAsync(int page, int pageSize, CancellationToken ct = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var total = await db.Users.AsNoTracking().CountAsync(ct);
        var users = await db.Users.AsNoTracking()
            .OrderByDescending(u => u.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        if (users.Count == 0)
        {
            return new PagedResult<UserProfileDto>([], page, pageSize, total);
        }

        // Batch-load roles & showroom scopes in 2 queries (eliminating N+1)
        var userIds = users.Select(u => u.Id).ToArray();
        var rolesMap = (await db.UserRoles.AsNoTracking()
                .Where(ur => userIds.Contains(ur.UserId))
                .Join(db.Roles.AsNoTracking(), ur => ur.RoleId, r => r.Id, (ur, r) => new { ur.UserId, RoleName = r.Name! })
                .ToListAsync(ct))
            .GroupBy(x => x.UserId)
            .ToDictionary(g => g.Key, g => g.Select(x => x.RoleName).OrderBy(n => n).ToArray());

        var showroomsMap = (await db.UserShowroomScopes.AsNoTracking()
                .Where(s => userIds.Contains(s.UserId))
                .Select(s => new { s.UserId, s.ShowroomId })
                .ToListAsync(ct))
            .GroupBy(x => x.UserId)
            .ToDictionary(g => g.Key, g => g.Select(x => x.ShowroomId).Distinct().ToArray());

        var items = users.Select(u => new UserProfileDto(
            u.Id,
            u.Email!,
            u.FullName,
            u.PhoneNumber,
            u.IsActive,
            rolesMap.TryGetValue(u.Id, out var r) ? r : [],
            [],
            showroomsMap.TryGetValue(u.Id, out var sr) ? sr : [])).ToList();

        return new PagedResult<UserProfileDto>(items, page, pageSize, total);
    }

    public async Task UpdateUserStatusAsync(
        Guid targetUserId, bool isActive, Guid actorUserId, string? actorEmail, string? ip, CancellationToken ct = default)
    {
        var strategy = db.Database.CreateExecutionStrategy();
        await strategy.ExecuteAsync(async () =>
        {
            db.ChangeTracker.Clear();
            await using var tx = await db.Database.BeginTransactionAsync(ct);

            // Serialize concurrent SuperAdmin deactivation checks via SQL Server application lock
            await db.Database.ExecuteSqlRawAsync(
                "EXEC sp_getapplock @Resource = 'AUTO360_SuperAdmin_Guard', @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 10000;",
                ct);

            var user = await userManager.FindByIdAsync(targetUserId.ToString())
                ?? throw new NotFoundException("User", targetUserId);

            if (!isActive && await userManager.IsInRoleAsync(user, RoleNames.SuperAdmin))
            {
                var activeSuperAdmins = await CountActiveSuperAdminsAsync(ct);
                if (activeSuperAdmins <= 1)
                {
                    throw new BusinessRuleException("LAST_SUPER_ADMIN_PROTECTED",
                        "Không được phép vô hiệu hóa tài khoản SuperAdmin hoạt động cuối cùng.");
                }
            }

            var oldState = user.IsActive;
            user.IsActive = isActive;
            user.UpdatedAt = DateTime.UtcNow;

            var updateResult = await userManager.UpdateAsync(user);
            if (!updateResult.Succeeded)
            {
                throw new BusinessRuleException("USER_UPDATE_FAILED",
                    string.Join(" ", updateResult.Errors.Select(e => e.Description)));
            }

            // Revoke all active refresh tokens immediately upon deactivation
            if (!isActive)
            {
                var now = DateTime.UtcNow;
                await db.RefreshTokens
                    .Where(t => t.UserId == targetUserId && t.RevokedAtUtc == null)
                    .ExecuteUpdateAsync(setters => setters
                        .SetProperty(t => t.RevokedAtUtc, now)
                        .SetProperty(t => t.RevokeReason, "USER_DEACTIVATED"), ct);
            }

            db.AuditLogs.Add(new SecurityAuditLog
            {
                UserId = actorUserId,
                UserEmailSnapshot = actorEmail,
                Action = isActive ? "USER_ACTIVATED" : "USER_DEACTIVATED",
                EntityName = "Users",
                EntityId = targetUserId.ToString(),
                OldValuesJson = JsonSerializer.Serialize(new { IsActive = oldState }),
                NewValuesJson = JsonSerializer.Serialize(new { IsActive = isActive }),
                IpAddress = ip,
                CorrelationId = correlation.CorrelationId
            });

            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
        });
    }

    public async Task<IReadOnlyList<RoleDto>> GetRolesAsync(CancellationToken ct = default)
    {
        var roles = await db.Roles.AsNoTracking().OrderBy(r => r.Name).ToListAsync(ct);
        var rpList = await db.RolePermissions.AsNoTracking()
            .Select(rp => new { rp.RoleId, rp.Permission.Code })
            .ToListAsync(ct);

        var permLookup = rpList.GroupBy(x => x.RoleId)
            .ToDictionary(g => g.Key, g => g.Select(x => x.Code).OrderBy(c => c).ToArray());

        return roles.Select(r => new RoleDto(
            r.Id, r.Name!, r.Description, r.IsSystemRole,
            permLookup.TryGetValue(r.Id, out var p) ? p : [])).ToList();
    }

    public async Task<RoleDto> CreateRoleAsync(
        CreateRoleRequest req, ICurrentUserContext actor, string? ip, CancellationToken ct = default)
    {
        await createRoleValidator.ValidateAndThrowAsync(req, ct);

        var actorId = actor.UserId
            ?? throw new UnauthorizedException("INVALID_TOKEN", "Không xác định được người dùng thực hiện.");

        var requestedCodes = req.PermissionCodes
            .Where(c => !string.IsNullOrWhiteSpace(c))
            .Select(c => c.Trim())
            .Distinct(StringComparer.Ordinal)
            .ToArray();

        // Guard: No self-privilege escalation (caller cannot create a role with permissions they do not possess)
        EnsureNoSelfEscalation(requestedCodes, actor);

        var name = req.Name.Trim();
        if (await roleManager.RoleExistsAsync(name))
        {
            throw new ConflictException("ROLE_EXISTS", $"Vai trò '{name}' đã tồn tại.");
        }

        var validPerms = await ResolveAndValidatePermissionsAsync(requestedCodes, ct);

        RoleDto? createdDto = null;
        var strategy = db.Database.CreateExecutionStrategy();
        await strategy.ExecuteAsync(async () =>
        {
            db.ChangeTracker.Clear();
            await using var tx = await db.Database.BeginTransactionAsync(ct);

            var role = new ApplicationRole
            {
                Id = Guid.CreateVersion7(),
                Name = name,
                Description = req.Description?.Trim(),
                IsSystemRole = false
            };
            var res = await roleManager.CreateAsync(role);
            if (!res.Succeeded)
            {
                if (res.Errors.Any(e => e.Code == "DuplicateRoleName"))
                {
                    throw new ConflictException("ROLE_EXISTS", $"Vai trò '{name}' đã tồn tại.");
                }
                throw new BusinessRuleException("ROLE_CREATE_FAILED", string.Join(" ", res.Errors.Select(e => e.Description)));
            }

            foreach (var p in validPerms)
            {
                db.RolePermissions.Add(new RolePermission { RoleId = role.Id, PermissionId = p.Id, GrantedBy = actorId });
            }

            var assignedCodes = validPerms.Select(p => p.Code).OrderBy(c => c).ToArray();
            db.AuditLogs.Add(new SecurityAuditLog
            {
                UserId = actorId,
                UserEmailSnapshot = actor.Email,
                Action = "ROLE_CREATED",
                EntityName = "Roles",
                EntityId = role.Id.ToString(),
                NewValuesJson = JsonSerializer.Serialize(new { role.Name, Permissions = assignedCodes }),
                IpAddress = ip,
                CorrelationId = correlation.CorrelationId
            });

            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);

            createdDto = new RoleDto(role.Id, role.Name, role.Description, role.IsSystemRole, assignedCodes);
        });

        return createdDto!;
    }

    public async Task<RoleDto> UpdateRolePermissionsAsync(
        Guid roleId, UpdateRolePermissionsRequest req, ICurrentUserContext actor, string? ip, CancellationToken ct = default)
    {
        await updateRolePermsValidator.ValidateAndThrowAsync(req, ct);

        var requestedCodes = req.PermissionCodes
            .Where(c => !string.IsNullOrWhiteSpace(c))
            .Select(c => c.Trim())
            .Distinct(StringComparer.Ordinal)
            .ToArray();

        // Guard: No self-privilege escalation (caller cannot grant permissions they do not possess)
        EnsureNoSelfEscalation(requestedCodes, actor);

        var validPerms = await ResolveAndValidatePermissionsAsync(requestedCodes, ct);

        RoleDto? updatedDto = null;
        var strategy = db.Database.CreateExecutionStrategy();
        await strategy.ExecuteAsync(async () =>
        {
            db.ChangeTracker.Clear();
            await using var tx = await db.Database.BeginTransactionAsync(ct);

            var role = await roleManager.FindByIdAsync(roleId.ToString())
                ?? throw new NotFoundException("Role", roleId);

            // Prevent locking out platform governance by stripping core RBAC permissions from SuperAdmin
            if (string.Equals(role.Name, RoleNames.SuperAdmin, StringComparison.Ordinal))
            {
                var missingCritical = ProtectedSuperAdminPermissions
                    .FirstOrDefault(code => !requestedCodes.Contains(code, StringComparer.Ordinal));
                if (missingCritical is not null)
                {
                    throw new BusinessRuleException("SUPER_ADMIN_CORE_PERMISSIONS_REQUIRED",
                        $"Không được gỡ bỏ quyền cốt lõi '{missingCritical}' khỏi vai trò hệ thống SuperAdmin.");
                }
            }

            var existing = await db.RolePermissions.Include(rp => rp.Permission).Where(rp => rp.RoleId == roleId).ToListAsync(ct);
            var oldCodes = existing.Select(e => e.Permission.Code).OrderBy(c => c).ToArray();
            var newCodes = validPerms.Select(p => p.Code).OrderBy(c => c).ToArray();

            db.RolePermissions.RemoveRange(existing);
            foreach (var p in validPerms)
            {
                db.RolePermissions.Add(new RolePermission { RoleId = roleId, PermissionId = p.Id, GrantedBy = actor.UserId });
            }

            db.AuditLogs.Add(new SecurityAuditLog
            {
                UserId = actor.UserId,
                UserEmailSnapshot = actor.Email,
                Action = "ROLE_PERMISSIONS_UPDATED",
                EntityName = "Roles",
                EntityId = roleId.ToString(),
                OldValuesJson = JsonSerializer.Serialize(oldCodes),
                NewValuesJson = JsonSerializer.Serialize(newCodes),
                IpAddress = ip,
                CorrelationId = correlation.CorrelationId
            });

            outbox.Enqueue(new UserPermissionsChangedV1(
                UserId: null,
                RoleId: roleId,
                RoleName: role.Name!,
                EffectivePermissions: newCodes,
                CorrelationId: correlation.CorrelationId));

            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);

            updatedDto = new RoleDto(role.Id, role.Name!, role.Description, role.IsSystemRole, newCodes);
        });

        return updatedDto!;
    }

    public async Task<IReadOnlyList<PermissionDto>> GetPermissionsAsync(CancellationToken ct = default) =>
        await db.Permissions.AsNoTracking()
            .OrderBy(p => p.Module).ThenBy(p => p.Code)
            .Select(p => new PermissionDto(p.Id, p.Code, p.Module, p.DisplayName))
            .ToListAsync(ct);

    public async Task<PagedResult<AuditLogDto>> GetAuditLogsAsync(int page, int pageSize, CancellationToken ct = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);
        var total = await db.AuditLogs.AsNoTracking().CountAsync(ct);
        var items = await db.AuditLogs.AsNoTracking()
            .OrderByDescending(a => a.CreatedAtUtc)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(a => new AuditLogDto(a.Id, a.UserId, a.UserEmailSnapshot, a.Action, a.EntityName, a.EntityId, a.CorrelationId, a.CreatedAtUtc))
            .ToListAsync(ct);
        return new PagedResult<AuditLogDto>(items, page, pageSize, total);
    }

    private static void EnsureNoSelfEscalation(string[] requestedCodes, ICurrentUserContext actor)
    {
        var actorPerms = actor.Permissions.ToHashSet(StringComparer.Ordinal);
        var unauthorizedGrant = requestedCodes.FirstOrDefault(code => !actorPerms.Contains(code));
        if (unauthorizedGrant is not null)
        {
            throw new ForbiddenException(
                $"Không thể tự nâng quyền hoặc cấp quyền '{unauthorizedGrant}' mà tài khoản của bạn không sở hữu.");
        }
    }

    private async Task<List<Permission>> ResolveAndValidatePermissionsAsync(string[] requestedCodes, CancellationToken ct)
    {
        if (requestedCodes.Length == 0) return [];

        var validPerms = await db.Permissions.AsNoTracking()
            .Where(p => requestedCodes.Contains(p.Code))
            .ToListAsync(ct);

        var foundSet = validPerms.Select(p => p.Code).ToHashSet(StringComparer.Ordinal);
        var unknown = requestedCodes.FirstOrDefault(code => !foundSet.Contains(code));
        if (unknown is not null)
        {
            throw new BusinessRuleException("UNKNOWN_PERMISSION_CODE", $"Mã quyền '{unknown}' không tồn tại trong hệ thống.");
        }

        return validPerms;
    }

    private async Task<int> CountActiveSuperAdminsAsync(CancellationToken ct)
    {
        var superRole = await db.Roles.AsNoTracking().FirstOrDefaultAsync(r => r.Name == RoleNames.SuperAdmin, ct);
        if (superRole is null) return 0;

        return await db.UserRoles.AsNoTracking()
            .Where(ur => ur.RoleId == superRole.Id)
            .Join(db.Users.AsNoTracking().Where(u => u.IsActive), ur => ur.UserId, u => u.Id, (ur, u) => u.Id)
            .CountAsync(ct);
    }
}
