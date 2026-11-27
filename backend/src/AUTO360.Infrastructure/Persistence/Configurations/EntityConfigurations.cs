using AUTO360.Domain.Entities;
using AUTO360.Infrastructure.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace AUTO360.Infrastructure.Persistence.Configurations;

// =========================================================================
// 1. CATALOG CONFIGURATIONS
// =========================================================================
public sealed class BrandConfiguration : IEntityTypeConfiguration<Brand>
{
    public void Configure(EntityTypeBuilder<Brand> b)
    {
        b.ToTable("Brands");
        b.Property(x => x.Name).HasMaxLength(100).IsRequired();
        b.Property(x => x.Slug).HasMaxLength(120).IsRequired();
        b.Property(x => x.Country).HasMaxLength(80).IsRequired();
        b.Property(x => x.Description).HasMaxLength(2000);
        b.Property(x => x.LogoUrl).HasMaxLength(500);
        b.Property(x => x.BannerUrl).HasMaxLength(500);
        b.HasIndex(x => x.Slug).IsUnique().HasFilter("[IsDeleted] = 0");
        b.HasIndex(x => new { x.IsActive, x.DisplayOrder });
    }
}

public sealed class SegmentConfiguration : IEntityTypeConfiguration<Segment>
{
    public void Configure(EntityTypeBuilder<Segment> b)
    {
        b.ToTable("Segments");
        b.Property(x => x.Name).HasMaxLength(100).IsRequired();
        b.Property(x => x.Slug).HasMaxLength(120).IsRequired();
        b.Property(x => x.Description).HasMaxLength(500);
        b.HasIndex(x => x.Slug).IsUnique();
    }
}

public sealed class BodyTypeConfiguration : IEntityTypeConfiguration<BodyType>
{
    public void Configure(EntityTypeBuilder<BodyType> b)
    {
        b.ToTable("BodyTypes");
        b.Property(x => x.Name).HasMaxLength(80).IsRequired();
        b.Property(x => x.Slug).HasMaxLength(100).IsRequired();
        b.Property(x => x.IconName).HasMaxLength(80);
        b.HasIndex(x => x.Slug).IsUnique();
    }
}

public sealed class FuelTypeConfiguration : IEntityTypeConfiguration<FuelType>
{
    public void Configure(EntityTypeBuilder<FuelType> b)
    {
        b.ToTable("FuelTypes");
        b.Property(x => x.Name).HasMaxLength(80).IsRequired();
        b.Property(x => x.Slug).HasMaxLength(100).IsRequired();
        b.Property(x => x.BadgeLabel).HasMaxLength(40).IsRequired();
        b.HasIndex(x => x.Slug).IsUnique();
    }
}

public sealed class CarModelConfiguration : IEntityTypeConfiguration<CarModel>
{
    public void Configure(EntityTypeBuilder<CarModel> b)
    {
        b.ToTable("CarModels", t =>
            t.HasCheckConstraint("CK_CarModels_LaunchYear", "[LaunchYear] BETWEEN 1990 AND 2100"));
        b.Property(x => x.Name).HasMaxLength(150).IsRequired();
        b.Property(x => x.Slug).HasMaxLength(180).IsRequired();
        b.Property(x => x.Tagline).HasMaxLength(250);
        b.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
        b.Property(x => x.SeoTitle).HasMaxLength(200);
        b.Property(x => x.SeoDescription).HasMaxLength(500);
        b.Property(x => x.SeoImageUrl).HasMaxLength(500);
        b.HasIndex(x => x.Slug).IsUnique().HasFilter("[IsDeleted] = 0");
        b.HasIndex(x => new { x.Status, x.BrandId, x.SegmentId, x.BodyTypeId, x.LaunchYear })
            .HasDatabaseName("IX_CarModels_Filter")
            .IncludeProperties(x => new { x.Name, x.Slug, x.IsFeatured, x.IsNewRelease })
            .HasFilter("[IsDeleted] = 0");
    }
}

public sealed class CarVariantConfiguration : IEntityTypeConfiguration<CarVariant>
{
    public void Configure(EntityTypeBuilder<CarVariant> b)
    {
        b.ToTable("CarVariants", t =>
        {
            t.HasCheckConstraint("CK_CarVariants_BasePrice", "[BasePrice] >= 0");
            t.HasCheckConstraint("CK_CarVariants_DepositAmount", "[DepositAmount] >= 0");
            t.HasCheckConstraint("CK_CarVariants_Seats", "[Seats] BETWEEN 1 AND 12");
        });
        b.Property(x => x.Name).HasMaxLength(150).IsRequired();
        b.Property(x => x.Slug).HasMaxLength(200).IsRequired();
        b.Property(x => x.TrimCode).HasMaxLength(40).IsRequired();
        b.Property(x => x.AccelerationZeroToHundred).HasPrecision(5, 2);
        b.Property(x => x.Drivetrain).HasMaxLength(40).IsRequired();
        b.Property(x => x.Transmission).HasMaxLength(80).IsRequired();
        b.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
        b.Property(x => x.RowVersion).IsRowVersion();
        b.HasIndex(x => x.Slug).IsUnique().HasFilter("[IsDeleted] = 0");
        b.HasIndex(x => new { x.Status, x.FuelTypeId, x.BasePrice, x.Horsepower, x.Seats })
            .HasDatabaseName("IX_CarVariants_PriceFilter")
            .IncludeProperties(x => new { x.CarModelId, x.Name, x.Slug })
            .HasFilter("[IsDeleted] = 0");
    }
}

public sealed class CarSpecificationConfiguration : IEntityTypeConfiguration<CarSpecification>
{
    public void Configure(EntityTypeBuilder<CarSpecification> b)
    {
        b.ToTable("CarSpecifications");
        b.Property(x => x.Category).HasMaxLength(80).IsRequired();
        b.Property(x => x.SpecKey).HasMaxLength(80).IsRequired();
        b.Property(x => x.SpecLabel).HasMaxLength(150).IsRequired();
        b.Property(x => x.SpecValue).HasMaxLength(250).IsRequired();
        b.Property(x => x.Unit).HasMaxLength(30);
        b.HasIndex(x => new { x.CarVariantId, x.Category, x.DisplayOrder });
    }
}

public sealed class CarImageConfiguration : IEntityTypeConfiguration<CarImage>
{
    public void Configure(EntityTypeBuilder<CarImage> b)
    {
        b.ToTable("CarImages");
        b.Property(x => x.Url).HasMaxLength(500).IsRequired();
        b.Property(x => x.AltText).HasMaxLength(250);
        b.Property(x => x.ImageType).HasConversion<string>().HasMaxLength(20);
        b.HasIndex(x => new { x.CarModelId, x.ImageType, x.DisplayOrder });
    }
}

public sealed class CarVideoConfiguration : IEntityTypeConfiguration<CarVideo>
{
    public void Configure(EntityTypeBuilder<CarVideo> b)
    {
        b.ToTable("CarVideos");
        b.Property(x => x.Title).HasMaxLength(200).IsRequired();
        b.Property(x => x.VideoUrl).HasMaxLength(500).IsRequired();
        b.Property(x => x.ThumbnailUrl).HasMaxLength(500);
    }
}

// =========================================================================
// 2. 3D ASSETS CONFIGURATIONS
// =========================================================================
public sealed class Car3DAssetConfiguration : IEntityTypeConfiguration<Car3DAsset>
{
    public void Configure(EntityTypeBuilder<Car3DAsset> b)
    {
        b.ToTable("Car3DAssets", t =>
            t.HasCheckConstraint("CK_Car3DAssets_FileSize", "[FileSizeBytes] > 0"));
        b.Property(x => x.AssetName).HasMaxLength(150).IsRequired();
        b.Property(x => x.GlbPath).HasMaxLength(500).IsRequired();
        b.Property(x => x.Sha256Checksum).HasMaxLength(64).IsRequired();
        b.Property(x => x.CompressionType).HasConversion<string>().HasMaxLength(20);
        b.Property(x => x.FallbackImageUrl).HasMaxLength(500).IsRequired();
        b.Property(x => x.ScaleFactor).HasPrecision(8, 4);
        b.Property(x => x.OffsetX).HasPrecision(9, 4);
        b.Property(x => x.OffsetY).HasPrecision(9, 4);
        b.Property(x => x.OffsetZ).HasPrecision(9, 4);
        b.Property(x => x.RotationY).HasPrecision(9, 4);
        b.HasIndex(x => new { x.CarVariantId, x.Version }).IsUnique().HasFilter("[IsDeleted] = 0");
    }
}

public sealed class MaterialMappingConfiguration : IEntityTypeConfiguration<MaterialMapping>
{
    public void Configure(EntityTypeBuilder<MaterialMapping> b)
    {
        b.ToTable("MaterialMappings");
        b.Property(x => x.SemanticRole).HasConversion<string>().HasMaxLength(30);
        b.Property(x => x.TargetMaterialPattern).HasMaxLength(200).IsRequired();
        b.Property(x => x.DefaultHexColor).HasMaxLength(9);
        b.Property(x => x.DefaultFinishType).HasConversion<string>().HasMaxLength(20);
        b.Property(x => x.DefaultRoughness).HasPrecision(4, 3);
        b.Property(x => x.DefaultMetalness).HasPrecision(4, 3);
        b.Property(x => x.DefaultClearcoat).HasPrecision(4, 3);
    }
}

public sealed class MeshMappingConfiguration : IEntityTypeConfiguration<MeshMapping>
{
    public void Configure(EntityTypeBuilder<MeshMapping> b)
    {
        b.ToTable("MeshMappings");
        b.Property(x => x.OptionCode).HasMaxLength(80).IsRequired();
        b.Property(x => x.TargetMeshPattern).HasMaxLength(200).IsRequired();
        b.Property(x => x.ActionType).HasConversion<string>().HasMaxLength(30);
        b.Property(x => x.GroupKey).HasMaxLength(60);
    }
}

public sealed class CameraPresetConfiguration : IEntityTypeConfiguration<CameraPreset>
{
    public void Configure(EntityTypeBuilder<CameraPreset> b)
    {
        b.ToTable("CameraPresets");
        b.Property(x => x.PresetCode).HasMaxLength(40).IsRequired();
        b.Property(x => x.Label).HasMaxLength(80).IsRequired();
        b.Property(x => x.PosX).HasPrecision(9, 4);
        b.Property(x => x.PosY).HasPrecision(9, 4);
        b.Property(x => x.PosZ).HasPrecision(9, 4);
        b.Property(x => x.TargetX).HasPrecision(9, 4);
        b.Property(x => x.TargetY).HasPrecision(9, 4);
        b.Property(x => x.TargetZ).HasPrecision(9, 4);
        b.Property(x => x.Fov).HasPrecision(5, 2);
        b.Property(x => x.LinkedOptionGroupCode).HasMaxLength(40);
    }
}

public sealed class EnvironmentPresetConfiguration : IEntityTypeConfiguration<EnvironmentPreset>
{
    public void Configure(EntityTypeBuilder<EnvironmentPreset> b)
    {
        b.ToTable("EnvironmentPresets");
        b.Property(x => x.Code).HasMaxLength(40).IsRequired();
        b.Property(x => x.Name).HasMaxLength(100).IsRequired();
        b.Property(x => x.HdriPath).HasMaxLength(500);
        b.Property(x => x.BackgroundColorHex).HasMaxLength(9).IsRequired();
        b.Property(x => x.FloorColorHex).HasMaxLength(9).IsRequired();
        b.Property(x => x.FloorRoughness).HasPrecision(4, 3);
        b.Property(x => x.AmbientIntensity).HasPrecision(5, 2);
        b.Property(x => x.KeyLightIntensity).HasPrecision(5, 2);
        b.HasIndex(x => x.Code).IsUnique();
    }
}

// =========================================================================
// 3. CONFIGURATOR CONFIGURATIONS
// =========================================================================
public sealed class OptionGroupConfiguration : IEntityTypeConfiguration<OptionGroup>
{
    public void Configure(EntityTypeBuilder<OptionGroup> b)
    {
        b.ToTable("OptionGroups");
        b.Property(x => x.Code).HasMaxLength(40).IsRequired();
        b.Property(x => x.Name).HasMaxLength(100).IsRequired();
        b.Property(x => x.Description).HasMaxLength(400);
        b.Property(x => x.LinkedCameraPresetCode).HasMaxLength(40);
        b.Property(x => x.SelectionMode).HasConversion<string>().HasMaxLength(20);
        b.HasIndex(x => x.Code).IsUnique();
    }
}

public sealed class OptionConfiguration : IEntityTypeConfiguration<Option>
{
    public void Configure(EntityTypeBuilder<Option> b)
    {
        b.ToTable("Options", t =>
            t.HasCheckConstraint("CK_Options_DefaultPriceDelta", "[DefaultPriceDelta] >= 0"));
        b.Property(x => x.Code).HasMaxLength(80).IsRequired();
        b.Property(x => x.SubCategory).HasMaxLength(50).IsRequired();
        b.Property(x => x.Name).HasMaxLength(150).IsRequired();
        b.Property(x => x.Description).HasMaxLength(1000);
        b.Property(x => x.HexColor).HasMaxLength(9);
        b.Property(x => x.PaintFinish).HasConversion<string>().HasMaxLength(20);
        b.Property(x => x.Roughness).HasPrecision(4, 3);
        b.Property(x => x.Metalness).HasPrecision(4, 3);
        b.Property(x => x.Clearcoat).HasPrecision(4, 3);
        b.Property(x => x.ClearcoatRoughness).HasPrecision(4, 3);
        b.Property(x => x.ThumbnailUrl).HasMaxLength(500);
        b.HasIndex(x => x.Code).IsUnique().HasFilter("[IsDeleted] = 0");
    }
}

public sealed class VariantOptionConfiguration : IEntityTypeConfiguration<VariantOption>
{
    public void Configure(EntityTypeBuilder<VariantOption> b)
    {
        b.ToTable("VariantOptions");
        b.HasIndex(x => new { x.CarVariantId, x.OptionId }).IsUnique();
    }
}

public sealed class OptionRuleConfiguration : IEntityTypeConfiguration<OptionRule>
{
    public void Configure(EntityTypeBuilder<OptionRule> b)
    {
        b.ToTable("OptionRules", t =>
            t.HasCheckConstraint("CK_OptionRules_DifferentOptions", "[SourceOptionId] <> [TargetOptionId]"));
        b.Property(x => x.RuleType).HasConversion<string>().HasMaxLength(20);
        b.Property(x => x.Message).HasMaxLength(300).IsRequired();
        b.HasOne(x => x.SourceOption).WithMany().HasForeignKey(x => x.SourceOptionId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne(x => x.TargetOption).WithMany().HasForeignKey(x => x.TargetOptionId).OnDelete(DeleteBehavior.Restrict);
    }
}

public sealed class ConfigurationEntityConfig : IEntityTypeConfiguration<Configuration>
{
    public void Configure(EntityTypeBuilder<Configuration> b)
    {
        b.ToTable("Configurations");
        b.Property(x => x.ShareCode).HasMaxLength(16).IsRequired();
        b.Property(x => x.Name).HasMaxLength(200).IsRequired();
        b.Property(x => x.ThumbnailUrl).HasMaxLength(500);
        b.Property(x => x.RowVersion).IsRowVersion();
        b.HasIndex(x => x.ShareCode).IsUnique();
        b.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
    }
}

public sealed class ConfigurationItemConfig : IEntityTypeConfiguration<ConfigurationItem>
{
    public void Configure(EntityTypeBuilder<ConfigurationItem> b)
    {
        b.ToTable("ConfigurationItems");
        b.HasIndex(x => new { x.ConfigurationId, x.OptionId }).IsUnique();
        b.HasOne<Option>().WithMany().HasForeignKey(x => x.IncludedByPackageOptionId).OnDelete(DeleteBehavior.Restrict);
    }
}

// =========================================================================
// 4. SHOWROOMS, INVENTORY & APPOINTMENTS CONFIGURATIONS
// =========================================================================
public sealed class ShowroomConfiguration : IEntityTypeConfiguration<Showroom>
{
    public void Configure(EntityTypeBuilder<Showroom> b)
    {
        b.ToTable("Showrooms");
        b.Property(x => x.Code).HasMaxLength(30).IsRequired();
        b.Property(x => x.Name).HasMaxLength(150).IsRequired();
        b.Property(x => x.Address).HasMaxLength(300).IsRequired();
        b.Property(x => x.City).HasMaxLength(80).IsRequired();
        b.Property(x => x.Phone).HasMaxLength(30).IsRequired();
        b.Property(x => x.Email).HasMaxLength(150).IsRequired();
        b.Property(x => x.OpeningHours).HasMaxLength(150).IsRequired();
        b.Property(x => x.Latitude).HasPrecision(9, 6);
        b.Property(x => x.Longitude).HasPrecision(9, 6);
        b.Property(x => x.ImageUrl).HasMaxLength(500);
        b.HasIndex(x => x.Code).IsUnique().HasFilter("[IsDeleted] = 0");
    }
}

public sealed class StaffShowroomConfiguration : IEntityTypeConfiguration<StaffShowroom>
{
    public void Configure(EntityTypeBuilder<StaffShowroom> b)
    {
        b.ToTable("StaffShowrooms");
        b.HasKey(x => new { x.UserId, x.ShowroomId });
        b.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
    }
}

public sealed class InventoryVehicleConfiguration : IEntityTypeConfiguration<InventoryVehicle>
{
    public void Configure(EntityTypeBuilder<InventoryVehicle> b)
    {
        b.ToTable("InventoryVehicles", t =>
            t.HasCheckConstraint("CK_InventoryVehicles_SellingPrice", "[SellingPrice] >= 0"));
        b.Property(x => x.Vin).HasMaxLength(17).IsRequired();
        b.Property(x => x.LicensePlate).HasMaxLength(20);
        b.Property(x => x.ExteriorColorName).HasMaxLength(100).IsRequired();
        b.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
        b.Property(x => x.Notes).HasMaxLength(500);
        b.Property(x => x.RowVersion).IsRowVersion();
        b.HasIndex(x => x.Vin).IsUnique().HasDatabaseName("UX_InventoryVehicles_VIN").HasFilter("[IsDeleted] = 0");
        b.HasIndex(x => new { x.ShowroomId, x.Status, x.CarVariantId });
        b.HasOne<Option>().WithMany().HasForeignKey(x => x.ExteriorColorOptionId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<Option>().WithMany().HasForeignKey(x => x.InteriorColorOptionId).OnDelete(DeleteBehavior.Restrict);
    }
}

public sealed class InventoryTransactionConfiguration : IEntityTypeConfiguration<InventoryTransaction>
{
    public void Configure(EntityTypeBuilder<InventoryTransaction> b)
    {
        b.ToTable("InventoryTransactions");
        b.HasKey(x => x.Id);
        b.Property(x => x.Id).UseIdentityColumn();
        b.Property(x => x.TransactionType).HasConversion<string>().HasMaxLength(30);
        b.Property(x => x.Note).HasMaxLength(500);
        b.HasOne<Showroom>().WithMany().HasForeignKey(x => x.FromShowroomId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<Showroom>().WithMany().HasForeignKey(x => x.ToShowroomId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<Order>().WithMany().HasForeignKey(x => x.ReferenceOrderId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.PerformedBy).OnDelete(DeleteBehavior.Restrict);
    }
}

public sealed class VehicleReservationConfiguration : IEntityTypeConfiguration<VehicleReservation>
{
    public void Configure(EntityTypeBuilder<VehicleReservation> b)
    {
        b.ToTable("VehicleReservations");
        b.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
        b.Property(x => x.RowVersion).IsRowVersion();
        // Database-enforced guarantee: at most ONE Active reservation per VIN at any moment
        b.HasIndex(x => x.InventoryVehicleId)
            .IsUnique()
            .HasDatabaseName("UX_VehicleReservations_ActiveVIN")
            .HasFilter("[Status] = 'Active'");
        b.HasOne<Order>().WithMany().HasForeignKey(x => x.OrderId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.CustomerId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.ReservedBy).OnDelete(DeleteBehavior.Restrict);
    }
}

public sealed class AppointmentSlotConfiguration : IEntityTypeConfiguration<AppointmentSlot>
{
    public void Configure(EntityTypeBuilder<AppointmentSlot> b)
    {
        b.ToTable("AppointmentSlots", t =>
        {
            t.HasCheckConstraint("CK_AppointmentSlots_Capacity", "[MaxCapacity] > 0 AND [CurrentBookedCount] >= 0 AND [CurrentBookedCount] <= [MaxCapacity]");
            t.HasCheckConstraint("CK_AppointmentSlots_TimeRange", "[EndTime] > [StartTime]");
        });
        b.Property(x => x.RowVersion).IsRowVersion();
        b.HasIndex(x => new { x.ShowroomId, x.SlotDate, x.StartTime }).IsUnique();
    }
}

public sealed class AppointmentConfiguration : IEntityTypeConfiguration<Appointment>
{
    public void Configure(EntityTypeBuilder<Appointment> b)
    {
        b.ToTable("Appointments");
        b.Property(x => x.AppointmentCode).HasMaxLength(30).IsRequired();
        b.Property(x => x.AppointmentType).HasConversion<string>().HasMaxLength(20);
        b.Property(x => x.CustomerName).HasMaxLength(150).IsRequired();
        b.Property(x => x.CustomerPhone).HasMaxLength(25).IsRequired();
        b.Property(x => x.CustomerEmail).HasMaxLength(150).IsRequired();
        b.Property(x => x.Notes).HasMaxLength(1000);
        b.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
        b.Property(x => x.CancelReason).HasMaxLength(500);
        b.Property(x => x.RowVersion).IsRowVersion();
        b.HasIndex(x => x.AppointmentCode).IsUnique();
        b.HasIndex(x => new { x.ShowroomId, x.AppointmentSlotId, x.Status }).HasDatabaseName("IX_Appointments_Showroom_Slot_Status");
        b.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.CustomerId).OnDelete(DeleteBehavior.Restrict);
    }
}

// =========================================================================
// 5. SALES, PAYMENTS & REFUNDS CONFIGURATIONS
// =========================================================================
public sealed class QuotationConfiguration : IEntityTypeConfiguration<Quotation>
{
    public void Configure(EntityTypeBuilder<Quotation> b)
    {
        b.ToTable("Quotations", t =>
            t.HasCheckConstraint("CK_Quotations_GrandTotal", "[GrandTotalSnapshot] >= 0"));
        b.Property(x => x.QuoteCode).HasMaxLength(30).IsRequired();
        b.Property(x => x.Status).HasConversion<string>().HasMaxLength(25);
        b.Property(x => x.CustomerNote).HasMaxLength(1000);
        b.Property(x => x.StaffNote).HasMaxLength(1000);
        b.Property(x => x.RowVersion).IsRowVersion();
        b.HasIndex(x => x.QuoteCode).IsUnique();
        b.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.CustomerId).OnDelete(DeleteBehavior.Restrict);
    }
}

public sealed class QuotationItemConfiguration : IEntityTypeConfiguration<QuotationItem>
{
    public void Configure(EntityTypeBuilder<QuotationItem> b)
    {
        b.ToTable("QuotationItems");
        b.Property(x => x.OptionCodeSnapshot).HasMaxLength(80).IsRequired();
        b.Property(x => x.OptionNameSnapshot).HasMaxLength(150).IsRequired();
        b.Property(x => x.OptionGroupNameSnapshot).HasMaxLength(100).IsRequired();
    }
}

public sealed class OrderConfiguration : IEntityTypeConfiguration<Order>
{
    public void Configure(EntityTypeBuilder<Order> b)
    {
        b.ToTable("Orders", t =>
        {
            t.HasCheckConstraint("CK_Orders_GrandTotal", "[GrandTotalSnapshot] >= 0");
            t.HasCheckConstraint("CK_Orders_PaidDeposit", "[PaidDepositAmount] >= 0");
        });
        b.Property(x => x.OrderCode).HasMaxLength(30).IsRequired();
        b.Property(x => x.Status).HasConversion<string>().HasMaxLength(30);
        b.Property(x => x.CustomerFullNameSnapshot).HasMaxLength(150).IsRequired();
        b.Property(x => x.CustomerPhoneSnapshot).HasMaxLength(25).IsRequired();
        b.Property(x => x.CustomerEmailSnapshot).HasMaxLength(150).IsRequired();
        b.Property(x => x.InternalNote).HasMaxLength(1000);
        b.Property(x => x.RowVersion).IsRowVersion();
        b.HasIndex(x => x.OrderCode).IsUnique();
        b.HasIndex(x => new { x.ShowroomId, x.Status, x.CreatedAt })
            .HasDatabaseName("IX_Orders_Showroom_Status_Created")
            .IsDescending(false, false, true);
        b.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.CustomerId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.AssignedSalesId).OnDelete(DeleteBehavior.Restrict);
    }
}

public sealed class OrderItemConfiguration : IEntityTypeConfiguration<OrderItem>
{
    public void Configure(EntityTypeBuilder<OrderItem> b)
    {
        b.ToTable("OrderItems");
        b.Property(x => x.OptionCodeSnapshot).HasMaxLength(80).IsRequired();
        b.Property(x => x.OptionNameSnapshot).HasMaxLength(150).IsRequired();
        b.Property(x => x.OptionGroupNameSnapshot).HasMaxLength(100).IsRequired();
    }
}

public sealed class OrderStatusHistoryConfiguration : IEntityTypeConfiguration<OrderStatusHistory>
{
    public void Configure(EntityTypeBuilder<OrderStatusHistory> b)
    {
        b.ToTable("OrderStatusHistory");
        b.HasKey(x => x.Id);
        b.Property(x => x.Id).UseIdentityColumn();
        b.Property(x => x.FromStatus).HasConversion<string>().HasMaxLength(30);
        b.Property(x => x.ToStatus).HasConversion<string>().HasMaxLength(30);
        b.Property(x => x.Reason).HasMaxLength(500);
        b.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.ChangedBy).OnDelete(DeleteBehavior.Restrict);
    }
}

public sealed class PaymentConfiguration : IEntityTypeConfiguration<Payment>
{
    public void Configure(EntityTypeBuilder<Payment> b)
    {
        b.ToTable("Payments", t =>
            t.HasCheckConstraint("CK_Payments_Amount", "[Amount] > 0"));
        b.Property(x => x.PaymentCode).HasMaxLength(30).IsRequired();
        b.Property(x => x.IdempotencyKey).HasMaxLength(100).IsRequired();
        b.Property(x => x.PaymentType).HasConversion<string>().HasMaxLength(20);
        b.Property(x => x.Provider).HasMaxLength(60).IsRequired();
        b.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
        b.Property(x => x.ExternalTransactionRef).HasMaxLength(120);
        b.Property(x => x.RowVersion).IsRowVersion();
        b.HasIndex(x => x.PaymentCode).IsUnique();
        b.HasIndex(x => x.IdempotencyKey).IsUnique();
        b.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.CustomerId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.ConfirmedBy).OnDelete(DeleteBehavior.Restrict);
    }
}

public sealed class RefundConfiguration : IEntityTypeConfiguration<Refund>
{
    public void Configure(EntityTypeBuilder<Refund> b)
    {
        b.ToTable("Refunds", t =>
            t.HasCheckConstraint("CK_Refunds_Amount", "[Amount] > 0"));
        b.Property(x => x.RefundCode).HasMaxLength(30).IsRequired();
        b.Property(x => x.Reason).HasMaxLength(500).IsRequired();
        b.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
        b.HasIndex(x => x.RefundCode).IsUnique();
        b.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.RequestedBy).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.ApprovedBy).OnDelete(DeleteBehavior.Restrict);
    }
}

// =========================================================================
// 6. CUSTOMERS, CMS, RBAC & ADMINISTRATION CONFIGURATIONS
// =========================================================================
public sealed class FavoriteConfiguration : IEntityTypeConfiguration<Favorite>
{
    public void Configure(EntityTypeBuilder<Favorite> b)
    {
        b.ToTable("Favorites");
        b.HasKey(x => new { x.UserId, x.CarModelId });
        b.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
    }
}

public sealed class CustomerNoteConfiguration : IEntityTypeConfiguration<CustomerNote>
{
    public void Configure(EntityTypeBuilder<CustomerNote> b)
    {
        b.ToTable("CustomerNotes");
        b.Property(x => x.NoteType).HasMaxLength(30).IsRequired();
        b.Property(x => x.Content).HasMaxLength(2000).IsRequired();
        b.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.CustomerId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.AuthorId).OnDelete(DeleteBehavior.Restrict);
    }
}

public sealed class ReviewConfiguration : IEntityTypeConfiguration<Review>
{
    public void Configure(EntityTypeBuilder<Review> b)
    {
        b.ToTable("Reviews", t =>
            t.HasCheckConstraint("CK_Reviews_Rating", "[Rating] BETWEEN 1 AND 5"));
        b.Property(x => x.Title).HasMaxLength(200).IsRequired();
        b.Property(x => x.Comment).HasMaxLength(2000).IsRequired();
        b.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
    }
}

public sealed class NotificationConfiguration : IEntityTypeConfiguration<Notification>
{
    public void Configure(EntityTypeBuilder<Notification> b)
    {
        b.ToTable("Notifications");
        b.Property(x => x.Type).HasMaxLength(50).IsRequired();
        b.Property(x => x.Title).HasMaxLength(200).IsRequired();
        b.Property(x => x.Message).HasMaxLength(1000).IsRequired();
        b.Property(x => x.ActionUrl).HasMaxLength(300);
        b.HasIndex(x => new { x.UserId, x.IsRead, x.CreatedAt });
        b.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
    }
}

public sealed class BannerConfiguration : IEntityTypeConfiguration<Banner>
{
    public void Configure(EntityTypeBuilder<Banner> b)
    {
        b.ToTable("Banners");
        b.Property(x => x.Placement).HasMaxLength(40).IsRequired();
        b.Property(x => x.Title).HasMaxLength(200).IsRequired();
        b.Property(x => x.Subtitle).HasMaxLength(400);
        b.Property(x => x.CtaText).HasMaxLength(80);
        b.Property(x => x.CtaUrl).HasMaxLength(300);
        b.Property(x => x.MediaUrl).HasMaxLength(500).IsRequired();
        b.Property(x => x.MobileMediaUrl).HasMaxLength(500);
        b.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
    }
}

public sealed class ArticleConfiguration : IEntityTypeConfiguration<Article>
{
    public void Configure(EntityTypeBuilder<Article> b)
    {
        b.ToTable("Articles");
        b.Property(x => x.Title).HasMaxLength(250).IsRequired();
        b.Property(x => x.Slug).HasMaxLength(260).IsRequired();
        b.Property(x => x.Category).HasMaxLength(50).IsRequired();
        b.Property(x => x.Summary).HasMaxLength(600).IsRequired();
        b.Property(x => x.CoverImageUrl).HasMaxLength(500);
        b.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
        b.Property(x => x.SeoTitle).HasMaxLength(200);
        b.Property(x => x.SeoDescription).HasMaxLength(500);
        b.HasIndex(x => x.Slug).IsUnique().HasFilter("[IsDeleted] = 0");
        b.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.AuthorId).OnDelete(DeleteBehavior.Restrict);
    }
}

public sealed class PageConfiguration : IEntityTypeConfiguration<Page>
{
    public void Configure(EntityTypeBuilder<Page> b)
    {
        b.ToTable("Pages");
        b.Property(x => x.Title).HasMaxLength(200).IsRequired();
        b.Property(x => x.Slug).HasMaxLength(200).IsRequired();
        b.Property(x => x.PageType).HasMaxLength(40).IsRequired();
        b.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
        b.Property(x => x.SeoTitle).HasMaxLength(200);
        b.Property(x => x.SeoDescription).HasMaxLength(500);
        b.HasIndex(x => x.Slug).IsUnique().HasFilter("[IsDeleted] = 0");
    }
}

public sealed class PromotionConfiguration : IEntityTypeConfiguration<Promotion>
{
    public void Configure(EntityTypeBuilder<Promotion> b)
    {
        b.ToTable("Promotions", t =>
        {
            t.HasCheckConstraint("CK_Promotions_DiscountValue", "[DiscountValue] >= 0");
            t.HasCheckConstraint("CK_Promotions_DateRange", "[EndAtUtc] > [StartAtUtc]");
        });
        b.Property(x => x.Code).HasMaxLength(40).IsRequired();
        b.Property(x => x.Title).HasMaxLength(200).IsRequired();
        b.Property(x => x.Description).HasMaxLength(1000).IsRequired();
        b.Property(x => x.DiscountType).HasConversion<string>().HasMaxLength(20);
        b.Property(x => x.BannerImageUrl).HasMaxLength(500);
        b.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
        b.HasIndex(x => x.Code).IsUnique().HasFilter("[IsDeleted] = 0");
        b.HasOne<Brand>().WithMany().HasForeignKey(x => x.ApplicableBrandId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<CarModel>().WithMany().HasForeignKey(x => x.ApplicableModelId).OnDelete(DeleteBehavior.Restrict);
    }
}

public sealed class MediaAssetConfiguration : IEntityTypeConfiguration<MediaAsset>
{
    public void Configure(EntityTypeBuilder<MediaAsset> b)
    {
        b.ToTable("MediaAssets");
        b.Property(x => x.FileName).HasMaxLength(255).IsRequired();
        b.Property(x => x.StoragePath).HasMaxLength(500).IsRequired();
        b.Property(x => x.PublicUrl).HasMaxLength(500).IsRequired();
        b.Property(x => x.MimeType).HasMaxLength(100).IsRequired();
        b.Property(x => x.Sha256Checksum).HasMaxLength(64).IsRequired();
        b.Property(x => x.AltText).HasMaxLength(250);
        b.Property(x => x.Folder).HasMaxLength(80).IsRequired();
        b.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.UploadedBy).OnDelete(DeleteBehavior.Restrict);
    }
}

public sealed class NavigationItemConfiguration : IEntityTypeConfiguration<NavigationItem>
{
    public void Configure(EntityTypeBuilder<NavigationItem> b)
    {
        b.ToTable("NavigationItems");
        b.Property(x => x.MenuLocation).HasMaxLength(40).IsRequired();
        b.Property(x => x.Label).HasMaxLength(100).IsRequired();
        b.Property(x => x.Url).HasMaxLength(300).IsRequired();
        b.HasOne(x => x.Parent).WithMany(x => x.Children).HasForeignKey(x => x.ParentId).OnDelete(DeleteBehavior.Restrict);
    }
}

public sealed class PermissionConfiguration : IEntityTypeConfiguration<Permission>
{
    public void Configure(EntityTypeBuilder<Permission> b)
    {
        b.ToTable("Permissions");
        b.Property(x => x.Code).HasMaxLength(100).IsRequired();
        b.Property(x => x.Module).HasMaxLength(50).IsRequired();
        b.Property(x => x.DisplayName).HasMaxLength(150).IsRequired();
        b.Property(x => x.Description).HasMaxLength(400);
        b.HasIndex(x => x.Code).IsUnique();
    }
}

public sealed class RolePermissionConfiguration : IEntityTypeConfiguration<RolePermission>
{
    public void Configure(EntityTypeBuilder<RolePermission> b)
    {
        b.ToTable("RolePermissions");
        b.HasKey(x => new { x.RoleId, x.PermissionId });
        b.HasOne<ApplicationRole>().WithMany().HasForeignKey(x => x.RoleId).OnDelete(DeleteBehavior.Cascade);
    }
}

public sealed class RefreshTokenConfiguration : IEntityTypeConfiguration<RefreshToken>
{
    public void Configure(EntityTypeBuilder<RefreshToken> b)
    {
        b.ToTable("RefreshTokens");
        b.Property(x => x.TokenHash).HasMaxLength(128).IsRequired();
        b.Property(x => x.CreatedByIp).HasMaxLength(45);
        b.Property(x => x.ReplacedByTokenHash).HasMaxLength(128);
        b.Property(x => x.RevokeReason).HasMaxLength(200);
        b.HasIndex(x => x.TokenHash).IsUnique().HasDatabaseName("IX_RefreshTokens_Hash");
        b.HasIndex(x => x.TokenFamilyId);
        b.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
    }
}

public sealed class AuditLogConfiguration : IEntityTypeConfiguration<AuditLog>
{
    public void Configure(EntityTypeBuilder<AuditLog> b)
    {
        b.ToTable("AuditLogs");
        b.HasKey(x => x.Id);
        b.Property(x => x.Id).UseIdentityColumn();
        b.Property(x => x.UserEmailSnapshot).HasMaxLength(256);
        b.Property(x => x.Action).HasMaxLength(100).IsRequired();
        b.Property(x => x.EntityName).HasMaxLength(100).IsRequired();
        b.Property(x => x.EntityId).HasMaxLength(100).IsRequired();
        b.Property(x => x.IpAddress).HasMaxLength(45);
        b.Property(x => x.UserAgent).HasMaxLength(500);
        b.HasIndex(x => new { x.CreatedAtUtc, x.EntityName, x.UserId })
            .HasDatabaseName("IX_AuditLogs_Created_Entity")
            .IsDescending(true, false, false);
    }
}

public sealed class SystemSettingConfiguration : IEntityTypeConfiguration<SystemSetting>
{
    public void Configure(EntityTypeBuilder<SystemSetting> b)
    {
        b.ToTable("SystemSettings");
        b.Property(x => x.SettingKey).HasMaxLength(100).IsRequired();
        b.Property(x => x.SettingGroup).HasMaxLength(50).IsRequired();
        b.Property(x => x.Description).HasMaxLength(400);
        b.HasIndex(x => x.SettingKey).IsUnique();
    }
}
