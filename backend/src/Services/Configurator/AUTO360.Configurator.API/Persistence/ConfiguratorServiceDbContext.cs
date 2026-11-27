using AUTO360.BuildingBlocks.Messaging.Entities;
using AUTO360.Configurator.API.Domain;
using Microsoft.EntityFrameworkCore;

namespace AUTO360.Configurator.API.Persistence;

public sealed class ConfiguratorServiceDbContext(DbContextOptions<ConfiguratorServiceDbContext> options)
    : DbContext(options), IOutboxDbContext
{
    public DbSet<OptionGroup> OptionGroups => Set<OptionGroup>();
    public DbSet<Option> Options => Set<Option>();
    public DbSet<VariantOptionOverride> VariantOptionOverrides => Set<VariantOptionOverride>();
    public DbSet<OptionRule> OptionRules => Set<OptionRule>();
    public DbSet<VariantPriceSnapshot> VariantPriceSnapshots => Set<VariantPriceSnapshot>();
    public DbSet<SavedConfiguration> SavedConfigurations => Set<SavedConfiguration>();
    public DbSet<SavedConfigurationItem> SavedConfigurationItems => Set<SavedConfigurationItem>();
    public DbSet<OutboxMessage> OutboxMessages => Set<OutboxMessage>();
    public DbSet<ProcessedMessage> ProcessedMessages => Set<ProcessedMessage>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        builder.Entity<OptionGroup>(b =>
        {
            b.ToTable("OptionGroups");
            b.Property(x => x.Code).HasMaxLength(40).IsRequired();
            b.Property(x => x.Name).HasMaxLength(100).IsRequired();
            b.Property(x => x.Description).HasMaxLength(300);
            b.Property(x => x.LinkedCameraPresetCode).HasMaxLength(40);
            b.Property(x => x.SelectionMode).HasConversion<string>().HasMaxLength(20);
            b.HasIndex(x => x.Code).IsUnique();
            b.HasIndex(x => new { x.IsActive, x.DisplayOrder });
        });

        builder.Entity<Option>(b =>
        {
            b.ToTable("Options", t => t.HasCheckConstraint("CK_Options_DefaultPriceDelta", "[DefaultPriceDelta] >= 0"));
            b.Property(x => x.Code).HasMaxLength(80).IsRequired();
            b.Property(x => x.SubCategory).HasMaxLength(60).IsRequired();
            b.Property(x => x.Name).HasMaxLength(150).IsRequired();
            b.Property(x => x.Description).HasMaxLength(500);
            b.Property(x => x.HexColor).HasMaxLength(9);
            b.Property(x => x.PaintFinish).HasConversion<string>().HasMaxLength(20);
            b.Property(x => x.Roughness).HasPrecision(4, 3);
            b.Property(x => x.Metalness).HasPrecision(4, 3);
            b.Property(x => x.Clearcoat).HasPrecision(4, 3);
            b.Property(x => x.ClearcoatRoughness).HasPrecision(4, 3);
            b.Property(x => x.ThumbnailUrl).HasMaxLength(500);
            b.HasQueryFilter(x => !x.IsDeleted);
            b.HasIndex(x => x.Code).IsUnique().HasFilter("[IsDeleted] = 0");
            b.HasOne(x => x.OptionGroup).WithMany(g => g.Options).HasForeignKey(x => x.OptionGroupId).OnDelete(DeleteBehavior.Restrict);
        });

        builder.Entity<VariantOptionOverride>(b =>
        {
            b.ToTable("VariantOptionOverrides", t =>
                t.HasCheckConstraint("CK_VariantOptionOverrides_PriceDelta", "[PriceDeltaOverride] IS NULL OR [PriceDeltaOverride] >= 0"));
            b.HasQueryFilter(x => !x.Option.IsDeleted);
            b.HasIndex(x => new { x.CarVariantId, x.OptionId }).IsUnique();
            b.HasOne(x => x.Option).WithMany().HasForeignKey(x => x.OptionId).OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<OptionRule>(b =>
        {
            b.ToTable("OptionRules", t =>
                t.HasCheckConstraint("CK_OptionRules_NoSelfReference", "[SourceOptionId] <> [TargetOptionId]"));
            b.Property(x => x.RuleType).HasConversion<string>().HasMaxLength(20);
            b.Property(x => x.Message).HasMaxLength(350).IsRequired();
            b.HasQueryFilter(x => !x.SourceOption.IsDeleted && !x.TargetOption.IsDeleted);
            // Enforce uniqueness for BOTH variant-specific rules AND global rules (CarVariantId IS NULL)
            b.HasIndex(x => new { x.CarVariantId, x.SourceOptionId, x.TargetOptionId, x.RuleType })
                .IsUnique()
                .HasFilter("[CarVariantId] IS NOT NULL");
            b.HasIndex(x => new { x.SourceOptionId, x.TargetOptionId, x.RuleType })
                .HasDatabaseName("UX_OptionRules_Global")
                .IsUnique()
                .HasFilter("[CarVariantId] IS NULL");
            b.HasOne(x => x.SourceOption).WithMany().HasForeignKey(x => x.SourceOptionId).OnDelete(DeleteBehavior.Restrict);
            b.HasOne(x => x.TargetOption).WithMany().HasForeignKey(x => x.TargetOptionId).OnDelete(DeleteBehavior.Restrict);
        });

        builder.Entity<VariantPriceSnapshot>(b =>
        {
            b.ToTable("VariantPriceSnapshots", t =>
            {
                t.HasCheckConstraint("CK_VariantPriceSnapshots_BasePrice", "[BasePrice] >= 0");
                t.HasCheckConstraint("CK_VariantPriceSnapshots_DepositAmount", "[DepositAmount] >= 0");
            });
            b.HasKey(x => x.CarVariantId);
            b.Property(x => x.BrandName).HasMaxLength(100).IsRequired();
            b.Property(x => x.ModelName).HasMaxLength(150).IsRequired();
            b.Property(x => x.ModelSlug).HasMaxLength(180).IsRequired();
            b.Property(x => x.VariantName).HasMaxLength(150).IsRequired();
            b.Property(x => x.VariantSlug).HasMaxLength(200).IsRequired();
            b.Property(x => x.ThumbnailUrl).HasMaxLength(500);
            b.HasIndex(x => x.VariantSlug);
        });

        builder.Entity<SavedConfiguration>(b =>
        {
            b.ToTable("SavedConfigurations", t =>
            {
                t.HasCheckConstraint("CK_SavedConfigurations_BasePrice", "[BasePriceSnapshot] >= 0");
                t.HasCheckConstraint("CK_SavedConfigurations_OptionsTotal", "[OptionsTotalSnapshot] >= 0");
                t.HasCheckConstraint("CK_SavedConfigurations_PackageSavings", "[PackageSavingsSnapshot] >= 0");
                t.HasCheckConstraint("CK_SavedConfigurations_GrandTotal", "[GrandTotalSnapshot] >= 0");
                t.HasCheckConstraint("CK_SavedConfigurations_DepositAmount", "[DepositAmountSnapshot] >= 0");
            });
            b.Property(x => x.ShareCode).HasMaxLength(20).IsRequired();
            b.Property(x => x.BrandNameSnapshot).HasMaxLength(100).IsRequired();
            b.Property(x => x.ModelNameSnapshot).HasMaxLength(150).IsRequired();
            b.Property(x => x.ModelSlugSnapshot).HasMaxLength(180).IsRequired();
            b.Property(x => x.VariantNameSnapshot).HasMaxLength(150).IsRequired();
            b.Property(x => x.Name).HasMaxLength(160).IsRequired();
            b.Property(x => x.ThumbnailUrl).HasMaxLength(500);
            b.Property(x => x.RowVersion).IsRowVersion();
            b.HasQueryFilter(x => !x.IsDeleted);
            b.HasIndex(x => x.ShareCode).IsUnique().HasFilter("[IsDeleted] = 0");
            b.HasIndex(x => new { x.UserId, x.CreatedAt })
                .HasDatabaseName("IX_SavedConfigurations_UserCreated")
                .IsDescending(false, true)
                .HasFilter("[IsDeleted] = 0");
        });

        builder.Entity<SavedConfigurationItem>(b =>
        {
            b.ToTable("SavedConfigurationItems", t =>
            {
                t.HasCheckConstraint("CK_SavedConfigurationItems_PriceDelta", "[PriceDeltaAtSave] >= 0");
                t.HasCheckConstraint("CK_SavedConfigurationItems_RetailPrice", "[RetailPriceDeltaAtSave] >= 0");
            });
            b.Property(x => x.OptionCodeSnapshot).HasMaxLength(80).IsRequired();
            b.Property(x => x.OptionNameSnapshot).HasMaxLength(150).IsRequired();
            b.Property(x => x.OptionGroupCodeSnapshot).HasMaxLength(40).IsRequired();
            b.Property(x => x.SubCategorySnapshot).HasMaxLength(60).IsRequired();
            // Do NOT filter out items when an Option is later soft-deleted — preserve historical snapshot integrity!
            b.HasQueryFilter(x => !x.Configuration.IsDeleted);
            b.HasIndex(x => new { x.ConfigurationId, x.OptionId }).IsUnique();
            b.HasOne(x => x.Configuration).WithMany(c => c.Items).HasForeignKey(x => x.ConfigurationId).OnDelete(DeleteBehavior.Cascade);
            b.HasOne(x => x.Option).WithMany().HasForeignKey(x => x.OptionId).IsRequired(false).OnDelete(DeleteBehavior.Restrict);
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
