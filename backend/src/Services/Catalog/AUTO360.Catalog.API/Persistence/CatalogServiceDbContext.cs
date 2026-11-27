using AUTO360.BuildingBlocks.Messaging.Entities;
using AUTO360.Catalog.API.Domain;
using Microsoft.EntityFrameworkCore;

namespace AUTO360.Catalog.API.Persistence;

public sealed class CatalogServiceDbContext(DbContextOptions<CatalogServiceDbContext> options)
    : DbContext(options), IOutboxDbContext
{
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
    public DbSet<CatalogIntegrationAudit> IntegrationAudits => Set<CatalogIntegrationAudit>();
    public DbSet<OutboxMessage> OutboxMessages => Set<OutboxMessage>();
    public DbSet<ProcessedMessage> ProcessedMessages => Set<ProcessedMessage>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        builder.Entity<Brand>(b =>
        {
            b.ToTable("Brands");
            b.Property(x => x.Name).HasMaxLength(100).IsRequired();
            b.Property(x => x.Slug).HasMaxLength(120).IsRequired();
            b.Property(x => x.Country).HasMaxLength(80).IsRequired();
            b.Property(x => x.Description).HasMaxLength(2000);
            b.Property(x => x.LogoUrl).HasMaxLength(500);
            b.Property(x => x.BannerUrl).HasMaxLength(500);
            b.HasQueryFilter(x => !x.IsDeleted);
            b.HasIndex(x => x.Slug).IsUnique().HasFilter("[IsDeleted] = 0");
            b.HasIndex(x => new { x.IsActive, x.DisplayOrder });
        });

        builder.Entity<Segment>(b =>
        {
            b.ToTable("Segments");
            b.Property(x => x.Name).HasMaxLength(100).IsRequired();
            b.Property(x => x.Slug).HasMaxLength(120).IsRequired();
            b.Property(x => x.Description).HasMaxLength(500);
            b.HasIndex(x => x.Slug).IsUnique();
        });

        builder.Entity<BodyType>(b =>
        {
            b.ToTable("BodyTypes");
            b.Property(x => x.Name).HasMaxLength(80).IsRequired();
            b.Property(x => x.Slug).HasMaxLength(100).IsRequired();
            b.Property(x => x.IconName).HasMaxLength(80);
            b.HasIndex(x => x.Slug).IsUnique();
        });

        builder.Entity<FuelType>(b =>
        {
            b.ToTable("FuelTypes");
            b.Property(x => x.Name).HasMaxLength(80).IsRequired();
            b.Property(x => x.Slug).HasMaxLength(100).IsRequired();
            b.Property(x => x.BadgeLabel).HasMaxLength(40).IsRequired();
            b.HasIndex(x => x.Slug).IsUnique();
        });

        builder.Entity<CarModel>(b =>
        {
            b.ToTable("CarModels", t =>
                t.HasCheckConstraint("CK_CarModels_LaunchYear", "[LaunchYear] BETWEEN 1990 AND 2100"));
            b.Property(x => x.Name).HasMaxLength(150).IsRequired();
            b.Property(x => x.Slug).HasMaxLength(180).IsRequired();
            b.Property(x => x.Tagline).HasMaxLength(250);
            b.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
            b.Property(x => x.SeoTitle).HasMaxLength(200);
            b.Property(x => x.SeoDescription).HasMaxLength(500);
            b.HasQueryFilter(x => !x.IsDeleted);
            b.HasIndex(x => x.Slug).IsUnique().HasFilter("[IsDeleted] = 0");
            b.HasIndex(x => new { x.Status, x.BrandId, x.SegmentId, x.BodyTypeId, x.LaunchYear })
                .HasDatabaseName("IX_CarModels_Filter")
                .IncludeProperties(x => new { x.Name, x.Slug, x.IsFeatured, x.IsNewRelease })
                .HasFilter("[IsDeleted] = 0");
            b.HasOne(x => x.Brand).WithMany(br => br.CarModels).HasForeignKey(x => x.BrandId).OnDelete(DeleteBehavior.Restrict);
            b.HasOne(x => x.Segment).WithMany().HasForeignKey(x => x.SegmentId).OnDelete(DeleteBehavior.Restrict);
            b.HasOne(x => x.BodyType).WithMany().HasForeignKey(x => x.BodyTypeId).OnDelete(DeleteBehavior.Restrict);
        });

        builder.Entity<CarVariant>(b =>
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
            b.HasQueryFilter(x => !x.IsDeleted);
            b.HasIndex(x => x.Slug).IsUnique().HasFilter("[IsDeleted] = 0");
            b.HasIndex(x => new { x.Status, x.FuelTypeId, x.BasePrice, x.Horsepower, x.Seats })
                .HasDatabaseName("IX_CarVariants_PriceFilter")
                .IncludeProperties(x => new { x.CarModelId, x.Name, x.Slug })
                .HasFilter("[IsDeleted] = 0");
            b.HasOne(x => x.CarModel).WithMany(m => m.Variants).HasForeignKey(x => x.CarModelId).OnDelete(DeleteBehavior.Restrict);
            b.HasOne(x => x.FuelType).WithMany().HasForeignKey(x => x.FuelTypeId).OnDelete(DeleteBehavior.Restrict);
        });

        builder.Entity<CarSpecification>(b =>
        {
            b.ToTable("CarSpecifications");
            b.Property(x => x.Category).HasMaxLength(80).IsRequired();
            b.Property(x => x.SpecKey).HasMaxLength(80).IsRequired();
            b.Property(x => x.SpecLabel).HasMaxLength(150).IsRequired();
            b.Property(x => x.SpecValue).HasMaxLength(250).IsRequired();
            b.Property(x => x.Unit).HasMaxLength(30);
            b.HasQueryFilter(x => !x.CarVariant.IsDeleted);
            b.HasOne(x => x.CarVariant).WithMany(v => v.Specifications).HasForeignKey(x => x.CarVariantId).OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<CarImage>(b =>
        {
            b.ToTable("CarImages");
            b.Property(x => x.Url).HasMaxLength(500).IsRequired();
            b.Property(x => x.AltText).HasMaxLength(250);
            b.Property(x => x.ImageType).HasConversion<string>().HasMaxLength(20);
            b.HasQueryFilter(x => !x.CarModel.IsDeleted);
            b.HasOne(x => x.CarModel).WithMany(m => m.Images).HasForeignKey(x => x.CarModelId).OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<CarVideo>(b =>
        {
            b.ToTable("CarVideos");
            b.Property(x => x.Title).HasMaxLength(200).IsRequired();
            b.Property(x => x.VideoUrl).HasMaxLength(500).IsRequired();
            b.Property(x => x.ThumbnailUrl).HasMaxLength(500);
            b.HasQueryFilter(x => !x.CarModel.IsDeleted);
            b.HasOne(x => x.CarModel).WithMany(m => m.Videos).HasForeignKey(x => x.CarModelId).OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<Car3DAsset>(b =>
        {
            b.ToTable("Car3DAssets", t => t.HasCheckConstraint("CK_Car3DAssets_FileSize", "[FileSizeBytes] > 0"));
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
            b.HasQueryFilter(x => !x.IsDeleted);
            b.HasIndex(x => new { x.CarVariantId, x.Version }).IsUnique().HasFilter("[IsDeleted] = 0");
            b.HasOne(x => x.CarVariant).WithMany(v => v.Assets3D).HasForeignKey(x => x.CarVariantId).OnDelete(DeleteBehavior.Restrict);
        });

        builder.Entity<MaterialMapping>(b =>
        {
            b.ToTable("MaterialMappings");
            b.Property(x => x.SemanticRole).HasConversion<string>().HasMaxLength(30);
            b.Property(x => x.TargetMaterialPattern).HasMaxLength(200).IsRequired();
            b.Property(x => x.DefaultHexColor).HasMaxLength(9);
            b.Property(x => x.DefaultFinishType).HasConversion<string>().HasMaxLength(20);
            b.Property(x => x.DefaultRoughness).HasPrecision(4, 3);
            b.Property(x => x.DefaultMetalness).HasPrecision(4, 3);
            b.Property(x => x.DefaultClearcoat).HasPrecision(4, 3);
            b.HasQueryFilter(x => !x.Car3DAsset.IsDeleted);
            b.HasOne(x => x.Car3DAsset).WithMany(a => a.MaterialMappings).HasForeignKey(x => x.Car3DAssetId).OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<MeshMapping>(b =>
        {
            b.ToTable("MeshMappings");
            b.Property(x => x.OptionCode).HasMaxLength(80).IsRequired();
            b.Property(x => x.TargetMeshPattern).HasMaxLength(200).IsRequired();
            b.Property(x => x.ActionType).HasConversion<string>().HasMaxLength(30);
            b.Property(x => x.GroupKey).HasMaxLength(60);
            b.HasQueryFilter(x => !x.Car3DAsset.IsDeleted);
            b.HasOne(x => x.Car3DAsset).WithMany(a => a.MeshMappings).HasForeignKey(x => x.Car3DAssetId).OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<CameraPreset>(b =>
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
            b.HasQueryFilter(x => !x.Car3DAsset.IsDeleted);
            b.HasOne(x => x.Car3DAsset).WithMany(a => a.CameraPresets).HasForeignKey(x => x.Car3DAssetId).OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<EnvironmentPreset>(b =>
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
        });

        builder.Entity<CatalogIntegrationAudit>(b =>
        {
            b.ToTable("CatalogIntegrationAudits");
            b.HasKey(x => x.Id);
            b.Property(x => x.Id).UseIdentityColumn();
            b.Property(x => x.EventType).HasMaxLength(150).IsRequired();
            b.Property(x => x.CorrelationId).HasMaxLength(100).IsRequired();
            b.Property(x => x.Summary).HasMaxLength(500).IsRequired();
        });

        builder.ConfigureOutboxAndInbox();

        foreach (var entityType in builder.Model.GetEntityTypes())
        {
            foreach (var prop in entityType.GetProperties())
            {
                if ((prop.ClrType == typeof(decimal) || prop.ClrType == typeof(decimal?))
                    && string.IsNullOrEmpty(prop.GetColumnType()) && prop.GetPrecision() is null)
                {
                    prop.SetPrecision(19);
                    prop.SetScale(2);
                }
                else if (prop.ClrType == typeof(DateTime) || prop.ClrType == typeof(DateTime?))
                {
                    prop.SetColumnType("datetime2(7)");
                }
            }
        }
    }
}
