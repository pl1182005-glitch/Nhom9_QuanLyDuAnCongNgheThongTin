using System.Linq.Expressions;
using AUTO360.Application.Common.Interfaces;
using AUTO360.Domain.Common;
using AUTO360.Domain.Entities;
using AUTO360.Infrastructure.Identity;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace AUTO360.Infrastructure.Persistence;

public sealed class Auto360DbContext(DbContextOptions<Auto360DbContext> options)
    : IdentityDbContext<ApplicationUser, ApplicationRole, Guid>(options), IApplicationDbContext
{
    private static readonly HashSet<Type> CascadeAllowedDependentTypes =
    [
        typeof(IdentityUserRole<Guid>),
        typeof(IdentityUserClaim<Guid>),
        typeof(IdentityUserLogin<Guid>),
        typeof(IdentityUserToken<Guid>),
        typeof(IdentityRoleClaim<Guid>),
        typeof(RolePermission),
        typeof(CarSpecification),
        typeof(MaterialMapping),
        typeof(MeshMapping),
        typeof(CameraPreset),
        typeof(ConfigurationItem),
        typeof(QuotationItem),
        typeof(OrderItem),
        typeof(OrderStatusHistory)
    ];

    public DbSet<Brand> Brands => Set<Brand>();
    public DbSet<Segment> Segments => Set<Segment>();
    public DbSet<BodyType> BodyTypes => Set<BodyType>();
    public DbSet<FuelType> FuelTypes => Set<FuelType>();
    public DbSet<CarModel> CarModels => Set<CarModel>();
    public DbSet<CarVariant> CarVariants => Set<CarVariant>();
    public DbSet<CarSpecification> CarSpecifications => Set<CarSpecification>();
    public DbSet<CarImage> CarImages => Set<CarImage>();
    public DbSet<CarVideo> CarVideos => Set<CarVideo>();

    public DbSet<Car3DAsset> Car3DAssets => Set<Car3DAsset>();
    public DbSet<MaterialMapping> MaterialMappings => Set<MaterialMapping>();
    public DbSet<MeshMapping> MeshMappings => Set<MeshMapping>();
    public DbSet<CameraPreset> CameraPresets => Set<CameraPreset>();
    public DbSet<EnvironmentPreset> EnvironmentPresets => Set<EnvironmentPreset>();

    public DbSet<OptionGroup> OptionGroups => Set<OptionGroup>();
    public DbSet<Option> Options => Set<Option>();
    public DbSet<VariantOption> VariantOptions => Set<VariantOption>();
    public DbSet<OptionRule> OptionRules => Set<OptionRule>();
    public DbSet<Configuration> Configurations => Set<Configuration>();
    public DbSet<ConfigurationItem> ConfigurationItems => Set<ConfigurationItem>();

    public DbSet<Showroom> Showrooms => Set<Showroom>();
    public DbSet<StaffShowroom> StaffShowrooms => Set<StaffShowroom>();
    public DbSet<InventoryVehicle> InventoryVehicles => Set<InventoryVehicle>();
    public DbSet<InventoryTransaction> InventoryTransactions => Set<InventoryTransaction>();
    public DbSet<VehicleReservation> VehicleReservations => Set<VehicleReservation>();

    public DbSet<Quotation> Quotations => Set<Quotation>();
    public DbSet<QuotationItem> QuotationItems => Set<QuotationItem>();
    public DbSet<Order> Orders => Set<Order>();
    public DbSet<OrderItem> OrderItems => Set<OrderItem>();
    public DbSet<OrderStatusHistory> OrderStatusHistories => Set<OrderStatusHistory>();
    public DbSet<Payment> Payments => Set<Payment>();
    public DbSet<Refund> Refunds => Set<Refund>();

    public DbSet<AppointmentSlot> AppointmentSlots => Set<AppointmentSlot>();
    public DbSet<Appointment> Appointments => Set<Appointment>();

    public DbSet<Favorite> Favorites => Set<Favorite>();
    public DbSet<CustomerNote> CustomerNotes => Set<CustomerNote>();
    public DbSet<Review> Reviews => Set<Review>();
    public DbSet<Notification> Notifications => Set<Notification>();

    public DbSet<Banner> Banners => Set<Banner>();
    public DbSet<Article> Articles => Set<Article>();
    public DbSet<Page> Pages => Set<Page>();
    public DbSet<Promotion> Promotions => Set<Promotion>();
    public DbSet<MediaAsset> MediaAssets => Set<MediaAsset>();
    public DbSet<NavigationItem> NavigationItems => Set<NavigationItem>();

    public DbSet<Permission> Permissions => Set<Permission>();
    public DbSet<RolePermission> RolePermissions => Set<RolePermission>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();
    public DbSet<SystemSetting> SystemSettings => Set<SystemSetting>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);

        // Map ASP.NET Core Identity tables cleanly without duplicate auth systems
        builder.Entity<ApplicationUser>(e =>
        {
            e.ToTable("Users");
            e.Property(u => u.FullName).HasMaxLength(150).IsRequired();
            e.Property(u => u.AvatarUrl).HasMaxLength(500);
            e.Property(u => u.LeadTemperature).HasConversion<string>().HasMaxLength(20);
            e.HasQueryFilter(u => !u.IsDeleted);

            // Replace default Identity UserNameIndex with soft-delete filtered unique index
            var existingUserNameIndex = e.Metadata.GetIndexes()
                .FirstOrDefault(i => i.GetDatabaseName() == "UserNameIndex");
            if (existingUserNameIndex is not null)
            {
                e.Metadata.RemoveIndex(existingUserNameIndex);
            }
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

        builder.ApplyConfigurationsFromAssembly(typeof(Auto360DbContext).Assembly);

        // Global SQL Server conventions: DECIMAL(19,2), DATETIME2 UTC, SoftDelete filter,
        // and Restrict delete on non-owned FKs (preserving Identity & owned-collection cascades!)
        foreach (var entityType in builder.Model.GetEntityTypes())
        {
            if (typeof(ISoftDeletable).IsAssignableFrom(entityType.ClrType))
            {
                var param = Expression.Parameter(entityType.ClrType, "e");
                var prop = Expression.Property(param, nameof(ISoftDeletable.IsDeleted));
                var filter = Expression.Lambda(Expression.Equal(prop, Expression.Constant(false)), param);
                entityType.SetQueryFilter(filter);
            }

            foreach (var property in entityType.GetProperties())
            {
                if (property.ClrType == typeof(decimal) || property.ClrType == typeof(decimal?))
                {
                    if (string.IsNullOrEmpty(property.GetColumnType()) && property.GetPrecision() is null)
                    {
                        property.SetPrecision(19);
                        property.SetScale(2);
                    }
                }
                else if (property.ClrType == typeof(DateTime) || property.ClrType == typeof(DateTime?))
                {
                    property.SetColumnType("datetime2(7)");
                }
            }

            foreach (var fk in entityType.GetForeignKeys())
            {
                if (fk.IsOwnership || fk.DeleteBehavior != DeleteBehavior.Cascade)
                {
                    continue;
                }

                // Only keep Cascade for Identity child tables, RolePermissions, and true owned collections
                // whose principal is NOT Option/Permission (avoiding multiple cascade paths in SQL Server).
                var keepCascade = CascadeAllowedDependentTypes.Contains(entityType.ClrType)
                    && fk.PrincipalEntityType.ClrType != typeof(Option)
                    && fk.PrincipalEntityType.ClrType != typeof(Permission);

                if (!keepCascade)
                {
                    fk.DeleteBehavior = DeleteBehavior.Restrict;
                }
            }
        }
    }

    public override int SaveChanges()
    {
        StampAuditableEntities();
        return base.SaveChanges();
    }

    public override Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
    {
        StampAuditableEntities();
        return base.SaveChangesAsync(cancellationToken);
    }

    private void StampAuditableEntities()
    {
        var now = DateTime.UtcNow;
        foreach (var entry in ChangeTracker.Entries<IAuditable>())
        {
            if (entry.State == EntityState.Added && entry.Entity.CreatedAt == default)
            {
                entry.Entity.CreatedAt = now;
            }
            else if (entry.State == EntityState.Modified)
            {
                entry.Entity.UpdatedAt = now;
            }
        }
    }
}
