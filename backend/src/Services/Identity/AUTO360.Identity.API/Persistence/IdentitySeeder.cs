using AUTO360.BuildingBlocks.Security;
using AUTO360.Identity.API.Domain;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace AUTO360.Identity.API.Persistence;

public sealed class IdentitySeeder(
    IdentityServiceDbContext db,
    UserManager<ApplicationUser> userManager,
    RoleManager<ApplicationRole> roleManager,
    IConfiguration configuration,
    ILogger<IdentitySeeder> logger)
{
    public static readonly Guid DefaultHcmShowroomId = Guid.Parse("11111111-1111-7111-8111-111111111101");

    private static readonly SemaphoreSlim SeedGate = new(1, 1);

    public async Task SeedAsync(bool isDevelopment, CancellationToken ct = default)
    {
        await SeedGate.WaitAsync(ct);
        try
        {
            var strategy = db.Database.CreateExecutionStrategy();
            await strategy.ExecuteAsync(async () =>
            {
                await using var tx = await db.Database.BeginTransactionAsync(ct);
                await db.Database.ExecuteSqlRawAsync(
                    "EXEC sp_getapplock @Resource = 'AUTO360_Identity_Seed', @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 30000;",
                    ct);
                await SeedInternalAsync(isDevelopment, ct);
                await tx.CommitAsync(ct);
            });
        }
        finally
        {
            SeedGate.Release();
        }
    }

    private async Task SeedInternalAsync(bool isDevelopment, CancellationToken ct)
    {
        var existingCodes = await db.Permissions.Select(p => p.Code).ToHashSetAsync(ct);
        foreach (var (code, module, displayName) in PermissionCodes.All)
        {
            if (!existingCodes.Contains(code))
            {
                db.Permissions.Add(new Permission { Code = code, Module = module, DisplayName = displayName });
            }
        }
        await db.SaveChangesAsync(ct);

        var descriptions = new Dictionary<string, string>
        {
            [RoleNames.SuperAdmin] = "Toàn quyền quản trị hệ thống AUTO360 và phân quyền RBAC",
            [RoleNames.ShowroomManager] = "Quản lý toàn diện chi nhánh showroom được phân công",
            [RoleNames.SalesStaff] = "Tư vấn khách hàng, báo giá, lịch lái thử và đơn hàng chi nhánh",
            [RoleNames.InventoryStaff] = "Quản lý kho xe VIN, nhập xuất chuyển kho và giữ xe",
            [RoleNames.MarketingStaff] = "Quản trị CMS, tin tức, banner, khuyến mãi và media",
            [RoleNames.Accountant] = "Đối soát tiền cọc, xác nhận thanh toán, hoàn tiền và báo cáo tài chính",
            [RoleNames.Content3DManager] = "Quản lý mô hình 3D GLB, mapping mesh/material và option cấu hình",
            [RoleNames.Customer] = "Khách hàng sử dụng Customer Portal, My Garage và đặt xe"
        };

        foreach (var roleName in RoleNames.All)
        {
            if (!await roleManager.RoleExistsAsync(roleName))
            {
                var res = await roleManager.CreateAsync(new ApplicationRole
                {
                    Id = Guid.CreateVersion7(),
                    Name = roleName,
                    Description = descriptions[roleName],
                    IsSystemRole = true
                });
                EnsureOk(res, $"create role {roleName}");
            }
        }

        var allPerms = await db.Permissions.ToDictionaryAsync(p => p.Code, p => p.Id, ct);
        var allRoles = await roleManager.Roles.ToDictionaryAsync(r => r.Name!, r => r.Id, ct);

        var matrix = new Dictionary<string, string[]>
        {
            [RoleNames.SuperAdmin] = [.. allPerms.Keys],
            [RoleNames.ShowroomManager] =
            [
                PermissionCodes.BrandView, PermissionCodes.VehicleView, PermissionCodes.VehicleCreate,
                PermissionCodes.VehicleUpdate, PermissionCodes.VehiclePublish, PermissionCodes.Asset3DView,
                PermissionCodes.OptionView, PermissionCodes.InventoryView, PermissionCodes.InventoryManage,
                PermissionCodes.OrderView, PermissionCodes.OrderApprove, PermissionCodes.OrderCancel,
                PermissionCodes.PaymentView, PermissionCodes.AppointmentManage, PermissionCodes.CustomerManage,
                PermissionCodes.ReportView, PermissionCodes.ReportExport
            ],
            [RoleNames.SalesStaff] =
            [
                PermissionCodes.BrandView, PermissionCodes.VehicleView, PermissionCodes.OptionView,
                PermissionCodes.InventoryView, PermissionCodes.OrderView, PermissionCodes.OrderApprove,
                PermissionCodes.PaymentView, PermissionCodes.AppointmentManage, PermissionCodes.CustomerManage
            ],
            [RoleNames.InventoryStaff] =
            [
                PermissionCodes.BrandView, PermissionCodes.VehicleView,
                PermissionCodes.InventoryView, PermissionCodes.InventoryManage, PermissionCodes.OrderView
            ],
            [RoleNames.MarketingStaff] =
            [
                PermissionCodes.BrandView, PermissionCodes.BrandCreate, PermissionCodes.BrandUpdate,
                PermissionCodes.VehicleView, PermissionCodes.VehicleCreate, PermissionCodes.VehicleUpdate,
                PermissionCodes.Asset3DView, PermissionCodes.OptionView, PermissionCodes.CmsManage,
                PermissionCodes.ReportView, PermissionCodes.SystemAllShowrooms
            ],
            [RoleNames.Accountant] =
            [
                PermissionCodes.BrandView, PermissionCodes.VehicleView, PermissionCodes.InventoryView,
                PermissionCodes.OrderView, PermissionCodes.PaymentView, PermissionCodes.PaymentConfirm,
                PermissionCodes.PaymentRefund, PermissionCodes.ReportView, PermissionCodes.ReportExport,
                PermissionCodes.SystemAllShowrooms
            ],
            [RoleNames.Content3DManager] =
            [
                PermissionCodes.BrandView, PermissionCodes.VehicleView, PermissionCodes.VehicleUpdate,
                PermissionCodes.Asset3DView, PermissionCodes.Asset3DUpload, PermissionCodes.Asset3DUpdate,
                PermissionCodes.Asset3DDelete, PermissionCodes.OptionView, PermissionCodes.OptionCreate,
                PermissionCodes.OptionUpdate, PermissionCodes.SystemAllShowrooms
            ],
            [RoleNames.Customer] = []
        };

        var existingPairs = (await db.RolePermissions.Select(rp => new { rp.RoleId, rp.PermissionId }).ToListAsync(ct))
            .Select(x => (x.RoleId, x.PermissionId)).ToHashSet();

        foreach (var (roleName, permCodes) in matrix)
        {
            var roleId = allRoles[roleName];
            foreach (var code in permCodes)
            {
                var permId = allPerms[code];
                if (existingPairs.Add((roleId, permId)))
                {
                    db.RolePermissions.Add(new RolePermission { RoleId = roleId, PermissionId = permId });
                }
            }
        }
        await db.SaveChangesAsync(ct);

        if (!isDevelopment) return;

        var demoPassword = configuration["Seed:DemoPassword"]
            ?? Environment.GetEnvironmentVariable("AUTO360_DEV_SEED_PASSWORD");
        if (string.IsNullOrWhiteSpace(demoPassword))
        {
            logger.LogWarning("Seed:DemoPassword not configured in Identity User Secrets; skipping demo users.");
            return;
        }

        var demoUsers = new (string Email, string FullName, string Phone, string Role, bool AssignHcmBranch)[]
        {
            ("superadmin@auto360.local", "Nguyễn Minh Quân (Super Admin)", "0901000001", RoleNames.SuperAdmin, false),
            ("manager.hcm@auto360.local", "Trần Quốc Bảo (Quản lý Showroom Q1)", "0901000002", RoleNames.ShowroomManager, true),
            ("sales.hcm@auto360.local", "Lê Hoàng Anh (Chuyên viên Kinh doanh)", "0901000003", RoleNames.SalesStaff, true),
            ("inventory.hcm@auto360.local", "Phạm Đức Thịnh (Quản lý Kho VIN)", "0901000004", RoleNames.InventoryStaff, true),
            ("marketing@auto360.local", "Võ Thanh Thảo (Chuyên viên Marketing)", "0901000005", RoleNames.MarketingStaff, false),
            ("accountant@auto360.local", "Đặng Thu Hà (Kế toán trưởng)", "0901000006", RoleNames.Accountant, false),
            ("studio3d@auto360.local", "Hoàng Gia Huy (Quản trị 3D Studio)", "0901000007", RoleNames.Content3DManager, false),
            ("khachhang1@auto360.local", "Nguyễn Tuấn Kiệt", "0908111222", RoleNames.Customer, false),
            ("khachhang2@auto360.local", "Trần Ngọc Mai", "0908333444", RoleNames.Customer, false)
        };

        foreach (var item in demoUsers)
        {
            var user = await userManager.FindByEmailAsync(item.Email);
            if (user is null)
            {
                user = new ApplicationUser
                {
                    Id = Guid.CreateVersion7(),
                    UserName = item.Email,
                    Email = item.Email,
                    EmailConfirmed = true,
                    FullName = item.FullName,
                    PhoneNumber = item.Phone,
                    IsActive = true
                };
                EnsureOk(await userManager.CreateAsync(user, demoPassword), $"seed {item.Email}");
            }

            if (!await userManager.IsInRoleAsync(user, item.Role))
            {
                EnsureOk(await userManager.AddToRoleAsync(user, item.Role), $"assign {item.Role} to {item.Email}");
            }

            if (item.AssignHcmBranch && !await db.UserShowroomScopes.AnyAsync(s => s.UserId == user.Id && s.ShowroomId == DefaultHcmShowroomId, ct))
            {
                db.UserShowroomScopes.Add(new UserShowroomScope
                {
                    UserId = user.Id,
                    ShowroomId = DefaultHcmShowroomId,
                    ShowroomCode = "SR-HCM-Q1",
                    IsPrimary = true
                });
            }
        }
        await db.SaveChangesAsync(ct);
    }

    private static void EnsureOk(IdentityResult result, string op)
    {
        if (!result.Succeeded)
        {
            throw new InvalidOperationException($"Identity failed to {op}: {string.Join("; ", result.Errors.Select(e => e.Description))}");
        }
    }
}
