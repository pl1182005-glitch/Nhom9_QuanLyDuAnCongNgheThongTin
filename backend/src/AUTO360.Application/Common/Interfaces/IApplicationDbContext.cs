using AUTO360.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace AUTO360.Application.Common.Interfaces;

public interface IApplicationDbContext
{
    DbSet<Brand> Brands { get; }
    DbSet<Segment> Segments { get; }
    DbSet<BodyType> BodyTypes { get; }
    DbSet<FuelType> FuelTypes { get; }
    DbSet<CarModel> CarModels { get; }
    DbSet<CarVariant> CarVariants { get; }
    DbSet<CarSpecification> CarSpecifications { get; }
    DbSet<CarImage> CarImages { get; }
    DbSet<CarVideo> CarVideos { get; }

    DbSet<Car3DAsset> Car3DAssets { get; }
    DbSet<MaterialMapping> MaterialMappings { get; }
    DbSet<MeshMapping> MeshMappings { get; }
    DbSet<CameraPreset> CameraPresets { get; }
    DbSet<EnvironmentPreset> EnvironmentPresets { get; }

    DbSet<OptionGroup> OptionGroups { get; }
    DbSet<Option> Options { get; }
    DbSet<VariantOption> VariantOptions { get; }
    DbSet<OptionRule> OptionRules { get; }
    DbSet<Configuration> Configurations { get; }
    DbSet<ConfigurationItem> ConfigurationItems { get; }

    DbSet<Showroom> Showrooms { get; }
    DbSet<StaffShowroom> StaffShowrooms { get; }
    DbSet<InventoryVehicle> InventoryVehicles { get; }
    DbSet<InventoryTransaction> InventoryTransactions { get; }
    DbSet<VehicleReservation> VehicleReservations { get; }

    DbSet<Quotation> Quotations { get; }
    DbSet<QuotationItem> QuotationItems { get; }
    DbSet<Order> Orders { get; }
    DbSet<OrderItem> OrderItems { get; }
    DbSet<OrderStatusHistory> OrderStatusHistories { get; }
    DbSet<Payment> Payments { get; }
    DbSet<Refund> Refunds { get; }

    DbSet<AppointmentSlot> AppointmentSlots { get; }
    DbSet<Appointment> Appointments { get; }

    DbSet<Favorite> Favorites { get; }
    DbSet<CustomerNote> CustomerNotes { get; }
    DbSet<Review> Reviews { get; }
    DbSet<Notification> Notifications { get; }

    DbSet<Banner> Banners { get; }
    DbSet<Article> Articles { get; }
    DbSet<Page> Pages { get; }
    DbSet<Promotion> Promotions { get; }
    DbSet<MediaAsset> MediaAssets { get; }
    DbSet<NavigationItem> NavigationItems { get; }

    DbSet<Permission> Permissions { get; }
    DbSet<RolePermission> RolePermissions { get; }
    DbSet<RefreshToken> RefreshTokens { get; }
    DbSet<AuditLog> AuditLogs { get; }
    DbSet<SystemSetting> SystemSettings { get; }

    Task<int> SaveChangesAsync(CancellationToken cancellationToken = default);
}
