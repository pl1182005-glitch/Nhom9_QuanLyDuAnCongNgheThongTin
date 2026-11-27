using AUTO360.BuildingBlocks.Messaging.Entities;
using AUTO360.Identity.API.Domain;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace AUTO360.Identity.API.Persistence;

public sealed class IdentityServiceDbContext(DbContextOptions<IdentityServiceDbContext> options)
    : IdentityDbContext<ApplicationUser, ApplicationRole, Guid>(options), IOutboxDbContext
{
    public DbSet<Permission> Permissions => Set<Permission>();
    public DbSet<RolePermission> RolePermissions => Set<RolePermission>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<UserShowroomScope> UserShowroomScopes => Set<UserShowroomScope>();
    public DbSet<SecurityAuditLog> AuditLogs => Set<SecurityAuditLog>();
    public DbSet<OutboxMessage> OutboxMessages => Set<OutboxMessage>();
    public DbSet<ProcessedMessage> ProcessedMessages => Set<ProcessedMessage>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);

        builder.Entity<ApplicationUser>(e =>
        {
            e.ToTable("Users");
            e.Property(u => u.FullName).HasMaxLength(150).IsRequired();
            e.Property(u => u.AvatarUrl).HasMaxLength(500);
            e.HasQueryFilter(u => !u.IsDeleted);

            var oldIdx = e.Metadata.GetIndexes().FirstOrDefault(i => i.GetDatabaseName() == "UserNameIndex");
            if (oldIdx is not null) e.Metadata.RemoveIndex(oldIdx);
            e.HasIndex(u => u.NormalizedUserName)
                .IsUnique()
                .HasDatabaseName("UserNameIndex")
                .HasFilter("[NormalizedUserName] IS NOT NULL AND [IsDeleted] = 0");
        });

        builder.Entity<ApplicationRole>(e =>
        {
            e.ToTable("Roles");
            e.Property(r => r.Description).HasMaxLength(300);
        });
        builder.Entity<IdentityUserRole<Guid>>().ToTable("UserRoles");
        builder.Entity<IdentityUserClaim<Guid>>().ToTable("UserClaims");
        builder.Entity<IdentityUserLogin<Guid>>().ToTable("UserLogins");
        builder.Entity<IdentityRoleClaim<Guid>>().ToTable("RoleClaims");
        builder.Entity<IdentityUserToken<Guid>>().ToTable("UserTokens");

        builder.Entity<Permission>(b =>
        {
            b.ToTable("Permissions");
            b.HasKey(x => x.Id);
            b.Property(x => x.Code).HasMaxLength(100).IsRequired();
            b.Property(x => x.Module).HasMaxLength(50).IsRequired();
            b.Property(x => x.DisplayName).HasMaxLength(150).IsRequired();
            b.Property(x => x.Description).HasMaxLength(400);
            b.HasIndex(x => x.Code).IsUnique();
        });

        builder.Entity<RolePermission>(b =>
        {
            b.ToTable("RolePermissions");
            b.HasKey(x => new { x.RoleId, x.PermissionId });
            b.HasOne<ApplicationRole>().WithMany().HasForeignKey(x => x.RoleId).OnDelete(DeleteBehavior.Cascade);
            b.HasOne(x => x.Permission).WithMany(p => p.RolePermissions).HasForeignKey(x => x.PermissionId).OnDelete(DeleteBehavior.Restrict);
        });

        builder.Entity<RefreshToken>(b =>
        {
            b.ToTable("RefreshTokens");
            b.HasKey(x => x.Id);
            b.Property(x => x.TokenHash).HasMaxLength(128).IsRequired();
            b.Property(x => x.CreatedByIp).HasMaxLength(45);
            b.Property(x => x.ReplacedByTokenHash).HasMaxLength(128);
            b.Property(x => x.RevokeReason).HasMaxLength(200);
            b.HasIndex(x => x.TokenHash).IsUnique().HasDatabaseName("IX_RefreshTokens_Hash");
            b.HasIndex(x => x.TokenFamilyId);
            b.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<UserShowroomScope>(b =>
        {
            b.ToTable("UserShowroomScopes");
            b.HasKey(x => new { x.UserId, x.ShowroomId });
            b.Property(x => x.ShowroomCode).HasMaxLength(30).IsRequired();
            b.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<SecurityAuditLog>(b =>
        {
            b.ToTable("AuditLogs");
            b.HasKey(x => x.Id);
            b.Property(x => x.Id).UseIdentityColumn();
            b.Property(x => x.UserEmailSnapshot).HasMaxLength(256);
            b.Property(x => x.Action).HasMaxLength(100).IsRequired();
            b.Property(x => x.EntityName).HasMaxLength(100).IsRequired();
            b.Property(x => x.EntityId).HasMaxLength(100).IsRequired();
            b.Property(x => x.IpAddress).HasMaxLength(45);
            b.Property(x => x.CorrelationId).HasMaxLength(100);
            b.HasIndex(x => new { x.CreatedAtUtc, x.EntityName, x.UserId })
                .HasDatabaseName("IX_AuditLogs_Created_Entity")
                .IsDescending(true, false, false);
        });

        builder.ConfigureOutboxAndInbox();

        foreach (var entityType in builder.Model.GetEntityTypes())
        {
            foreach (var prop in entityType.GetProperties())
            {
                if (prop.ClrType == typeof(DateTime) || prop.ClrType == typeof(DateTime?))
                {
                    prop.SetColumnType("datetime2(7)");
                }
            }
        }
    }
}
