using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AUTO360.Configurator.API.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class ConfiguratorReviewHardening : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_SavedConfigurationItems_ConfigurationId",
                table: "SavedConfigurationItems");

            migrationBuilder.DropIndex(
                name: "IX_OptionRules_SourceOptionId",
                table: "OptionRules");

            migrationBuilder.AddColumn<DateTime>(
                name: "LastPriceChangedAtUtc",
                table: "VariantPriceSnapshots",
                type: "datetime2(7)",
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "RetailPriceDeltaAtSave",
                table: "SavedConfigurationItems",
                type: "decimal(19,2)",
                precision: 19,
                scale: 2,
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<string>(
                name: "SubCategorySnapshot",
                table: "SavedConfigurationItems",
                type: "nvarchar(60)",
                maxLength: 60,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddCheckConstraint(
                name: "CK_VariantOptionOverrides_PriceDelta",
                table: "VariantOptionOverrides",
                sql: "[PriceDeltaOverride] IS NULL OR [PriceDeltaOverride] >= 0");

            migrationBuilder.AddCheckConstraint(
                name: "CK_SavedConfigurations_DepositAmount",
                table: "SavedConfigurations",
                sql: "[DepositAmountSnapshot] >= 0");

            migrationBuilder.AddCheckConstraint(
                name: "CK_SavedConfigurations_PackageSavings",
                table: "SavedConfigurations",
                sql: "[PackageSavingsSnapshot] >= 0");

            migrationBuilder.CreateIndex(
                name: "IX_SavedConfigurationItems_ConfigurationId_OptionId",
                table: "SavedConfigurationItems",
                columns: new[] { "ConfigurationId", "OptionId" },
                unique: true);

            migrationBuilder.AddCheckConstraint(
                name: "CK_SavedConfigurationItems_PriceDelta",
                table: "SavedConfigurationItems",
                sql: "[PriceDeltaAtSave] >= 0");

            migrationBuilder.AddCheckConstraint(
                name: "CK_SavedConfigurationItems_RetailPrice",
                table: "SavedConfigurationItems",
                sql: "[RetailPriceDeltaAtSave] >= 0");

            migrationBuilder.CreateIndex(
                name: "UX_OptionRules_Global",
                table: "OptionRules",
                columns: new[] { "SourceOptionId", "TargetOptionId", "RuleType" },
                unique: true,
                filter: "[CarVariantId] IS NULL");

            migrationBuilder.AddCheckConstraint(
                name: "CK_OptionRules_NoSelfReference",
                table: "OptionRules",
                sql: "[SourceOptionId] <> [TargetOptionId]");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_VariantOptionOverrides_PriceDelta",
                table: "VariantOptionOverrides");

            migrationBuilder.DropCheckConstraint(
                name: "CK_SavedConfigurations_DepositAmount",
                table: "SavedConfigurations");

            migrationBuilder.DropCheckConstraint(
                name: "CK_SavedConfigurations_PackageSavings",
                table: "SavedConfigurations");

            migrationBuilder.DropIndex(
                name: "IX_SavedConfigurationItems_ConfigurationId_OptionId",
                table: "SavedConfigurationItems");

            migrationBuilder.DropCheckConstraint(
                name: "CK_SavedConfigurationItems_PriceDelta",
                table: "SavedConfigurationItems");

            migrationBuilder.DropCheckConstraint(
                name: "CK_SavedConfigurationItems_RetailPrice",
                table: "SavedConfigurationItems");

            migrationBuilder.DropIndex(
                name: "UX_OptionRules_Global",
                table: "OptionRules");

            migrationBuilder.DropCheckConstraint(
                name: "CK_OptionRules_NoSelfReference",
                table: "OptionRules");

            migrationBuilder.DropColumn(
                name: "LastPriceChangedAtUtc",
                table: "VariantPriceSnapshots");

            migrationBuilder.DropColumn(
                name: "RetailPriceDeltaAtSave",
                table: "SavedConfigurationItems");

            migrationBuilder.DropColumn(
                name: "SubCategorySnapshot",
                table: "SavedConfigurationItems");

            migrationBuilder.CreateIndex(
                name: "IX_SavedConfigurationItems_ConfigurationId",
                table: "SavedConfigurationItems",
                column: "ConfigurationId");

            migrationBuilder.CreateIndex(
                name: "IX_OptionRules_SourceOptionId",
                table: "OptionRules",
                column: "SourceOptionId");
        }
    }
}
