using AUTO360.BuildingBlocks.Security;
using AUTO360.BuildingBlocks.Web;
using AUTO360.Identity.API.Services;
using Microsoft.AspNetCore.Mvc;

namespace AUTO360.Identity.API.Controllers.v1;

[ApiController]
[Route("api/v1/users")]
public sealed class UsersController(IIdentityAdminService adminService, ICurrentUserContext currentUser) : ControllerBase
{
    [HttpGet]
    [HasPermission(PermissionCodes.UserManage)]
    public async Task<ActionResult<PagedResult<UserProfileDto>>> GetUsers(
        [FromQuery] int page = 1, [FromQuery] int pageSize = 20, CancellationToken ct = default) =>
        Ok(await adminService.GetUsersAsync(page, pageSize, ct));

    [HttpPatch("{id:guid}/status")]
    [HasPermission(PermissionCodes.UserManage)]
    public async Task<IActionResult> UpdateStatus(Guid id, [FromBody] UpdateUserStatusRequest req, CancellationToken ct)
    {
        var actorId = currentUser.UserId
            ?? throw new UnauthorizedException("INVALID_TOKEN", "Không xác định được người dùng thực hiện.");
        await adminService.UpdateUserStatusAsync(
            id, req.IsActive, actorId, currentUser.Email,
            HttpContext.Connection.RemoteIpAddress?.ToString(), ct);
        return NoContent();
    }
}

[ApiController]
[Route("api/v1/roles")]
public sealed class RolesController(IIdentityAdminService adminService, ICurrentUserContext currentUser) : ControllerBase
{
    [HttpGet]
    [HasPermission(PermissionCodes.RoleManage)]
    public async Task<ActionResult<IReadOnlyList<RoleDto>>> GetRoles(CancellationToken ct) =>
        Ok(await adminService.GetRolesAsync(ct));

    [HttpPost]
    [HasPermission(PermissionCodes.RoleManage)]
    public async Task<ActionResult<RoleDto>> CreateRole([FromBody] CreateRoleRequest req, CancellationToken ct)
    {
        var role = await adminService.CreateRoleAsync(
            req, currentUser, HttpContext.Connection.RemoteIpAddress?.ToString(), ct);
        return CreatedAtAction(nameof(GetRoles), new { id = role.Id }, role);
    }

    [HttpPut("{id:guid}/permissions")]
    [HasPermission(PermissionCodes.PermissionManage)]
    public async Task<ActionResult<RoleDto>> UpdatePermissions(
        Guid id, [FromBody] UpdateRolePermissionsRequest req, CancellationToken ct) =>
        Ok(await adminService.UpdateRolePermissionsAsync(
            id, req, currentUser, HttpContext.Connection.RemoteIpAddress?.ToString(), ct));
}

[ApiController]
[Route("api/v1/permissions")]
public sealed class PermissionsController(IIdentityAdminService adminService) : ControllerBase
{
    [HttpGet]
    [HasPermission(PermissionCodes.RoleManage)]
    public async Task<ActionResult<IReadOnlyList<PermissionDto>>> GetPermissions(CancellationToken ct) =>
        Ok(await adminService.GetPermissionsAsync(ct));
}

[ApiController]
[Route("api/v1/audit-logs")]
public sealed class AuditLogsController(IIdentityAdminService adminService) : ControllerBase
{
    [HttpGet]
    [HasPermission(PermissionCodes.AuditView)]
    public async Task<ActionResult<PagedResult<AuditLogDto>>> GetAuditLogs(
        [FromQuery] int page = 1, [FromQuery] int pageSize = 25, CancellationToken ct = default) =>
        Ok(await adminService.GetAuditLogsAsync(page, pageSize, ct));
}
