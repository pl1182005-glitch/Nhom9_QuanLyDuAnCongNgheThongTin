using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AUTO360.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Phase1ReviewHardening : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_CameraPresets_Car3DAssets_Car3DAssetId",
                table: "CameraPresets");

            migrationBuilder.DropForeignKey(
                name: "FK_CarSpecifications_CarVariants_CarVariantId",
                table: "CarSpecifications");

            migrationBuilder.DropForeignKey(
                name: "FK_ConfigurationItems_Configurations_ConfigurationId",
                table: "ConfigurationItems");

            migrationBuilder.DropForeignKey(
                name: "FK_MaterialMappings_Car3DAssets_Car3DAssetId",
                table: "MaterialMappings");

            migrationBuilder.DropForeignKey(
                name: "FK_MeshMappings_Car3DAssets_Car3DAssetId",
                table: "MeshMappings");

            migrationBuilder.DropForeignKey(
                name: "FK_OrderItems_Orders_OrderId",
                table: "OrderItems");

            migrationBuilder.DropForeignKey(
                name: "FK_OrderStatusHistory_Orders_OrderId",
                table: "OrderStatusHistory");

            migrationBuilder.DropForeignKey(
                name: "FK_QuotationItems_Quotations_QuotationId",
                table: "QuotationItems");

            migrationBuilder.DropForeignKey(
                name: "FK_RoleClaims_Roles_RoleId",
                table: "RoleClaims");

            migrationBuilder.DropForeignKey(
                name: "FK_RolePermissions_Roles_RoleId",
                table: "RolePermissions");

            migrationBuilder.DropForeignKey(
                name: "FK_UserClaims_Users_UserId",
                table: "UserClaims");

            migrationBuilder.DropForeignKey(
                name: "FK_UserLogins_Users_UserId",
                table: "UserLogins");

            migrationBuilder.DropForeignKey(
                name: "FK_UserRoles_Roles_RoleId",
                table: "UserRoles");

            migrationBuilder.DropForeignKey(
                name: "FK_UserRoles_Users_UserId",
                table: "UserRoles");

            migrationBuilder.DropForeignKey(
                name: "FK_UserTokens_Users_UserId",
                table: "UserTokens");

            migrationBuilder.DropIndex(
                name: "UserNameIndex",
                table: "Users");

            migrationBuilder.DropIndex(
                name: "IX_Orders_Showroom_Status_Created",
                table: "Orders");

            migrationBuilder.DropIndex(
                name: "IX_CarVariants_PriceFilter",
                table: "CarVariants");

            migrationBuilder.DropIndex(
                name: "IX_CarModels_Filter",
                table: "CarModels");

            migrationBuilder.DropIndex(
                name: "IX_AuditLogs_Created_Entity",
                table: "AuditLogs");

            migrationBuilder.AlterColumn<Guid>(
                name: "UploadedBy",
                table: "MediaAssets",
                type: "uniqueidentifier",
                nullable: true,
                oldClrType: typeof(Guid),
                oldType: "uniqueidentifier");

            migrationBuilder.AddColumn<DateTime>(
                name: "DeletedAt",
                table: "MediaAssets",
                type: "datetime2(7)",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "DeletedBy",
                table: "MediaAssets",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AlterColumn<Guid>(
                name: "AuthorId",
                table: "Articles",
                type: "uniqueidentifier",
                nullable: true,
                oldClrType: typeof(Guid),
                oldType: "uniqueidentifier");

            migrationBuilder.CreateIndex(
                name: "IX_VehicleReservations_OrderId",
                table: "VehicleReservations",
                column: "OrderId");

            migrationBuilder.CreateIndex(
                name: "IX_VehicleReservations_ReservedBy",
                table: "VehicleReservations",
                column: "ReservedBy");

            migrationBuilder.CreateIndex(
                name: "UserNameIndex",
                table: "Users",
                column: "NormalizedUserName",
                unique: true,
                filter: "[NormalizedUserName] IS NOT NULL AND [IsDeleted] = 0");

            migrationBuilder.CreateIndex(
                name: "IX_Refunds_ApprovedBy",
                table: "Refunds",
                column: "ApprovedBy");

            migrationBuilder.CreateIndex(
                name: "IX_Refunds_RequestedBy",
                table: "Refunds",
                column: "RequestedBy");

            migrationBuilder.CreateIndex(
                name: "IX_Promotions_ApplicableBrandId",
                table: "Promotions",
                column: "ApplicableBrandId");

            migrationBuilder.CreateIndex(
                name: "IX_Promotions_ApplicableModelId",
                table: "Promotions",
                column: "ApplicableModelId");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Promotions_DateRange",
                table: "Promotions",
                sql: "[EndAtUtc] > [StartAtUtc]");

            migrationBuilder.CreateIndex(
                name: "IX_Payments_ConfirmedBy",
                table: "Payments",
                column: "ConfirmedBy");

            migrationBuilder.CreateIndex(
                name: "IX_OrderStatusHistory_ChangedBy",
                table: "OrderStatusHistory",
                column: "ChangedBy");

            migrationBuilder.CreateIndex(
                name: "IX_Orders_AssignedSalesId",
                table: "Orders",
                column: "AssignedSalesId");

            migrationBuilder.CreateIndex(
                name: "IX_Orders_Showroom_Status_Created",
                table: "Orders",
                columns: new[] { "ShowroomId", "Status", "CreatedAt" },
                descending: new[] { false, false, true });

            migrationBuilder.AddCheckConstraint(
                name: "CK_OptionRules_DifferentOptions",
                table: "OptionRules",
                sql: "[SourceOptionId] <> [TargetOptionId]");

            migrationBuilder.CreateIndex(
                name: "IX_MediaAssets_UploadedBy",
                table: "MediaAssets",
                column: "UploadedBy");

            migrationBuilder.CreateIndex(
                name: "IX_InventoryVehicles_ExteriorColorOptionId",
                table: "InventoryVehicles",
                column: "ExteriorColorOptionId");

            migrationBuilder.CreateIndex(
                name: "IX_InventoryVehicles_InteriorColorOptionId",
                table: "InventoryVehicles",
                column: "InteriorColorOptionId");

            migrationBuilder.CreateIndex(
                name: "IX_InventoryTransactions_FromShowroomId",
                table: "InventoryTransactions",
                column: "FromShowroomId");

            migrationBuilder.CreateIndex(
                name: "IX_InventoryTransactions_ReferenceOrderId",
                table: "InventoryTransactions",
                column: "ReferenceOrderId");

            migrationBuilder.CreateIndex(
                name: "IX_InventoryTransactions_ToShowroomId",
                table: "InventoryTransactions",
                column: "ToShowroomId");

            migrationBuilder.CreateIndex(
                name: "IX_CustomerNotes_AuthorId",
                table: "CustomerNotes",
                column: "AuthorId");

            migrationBuilder.CreateIndex(
                name: "IX_ConfigurationItems_IncludedByPackageOptionId",
                table: "ConfigurationItems",
                column: "IncludedByPackageOptionId");

            migrationBuilder.CreateIndex(
                name: "IX_CarVariants_PriceFilter",
                table: "CarVariants",
                columns: new[] { "Status", "FuelTypeId", "BasePrice", "Horsepower", "Seats" },
                filter: "[IsDeleted] = 0")
                .Annotation("SqlServer:Include", new[] { "CarModelId", "Name", "Slug" });

            migrationBuilder.CreateIndex(
                name: "IX_CarModels_Filter",
                table: "CarModels",
                columns: new[] { "Status", "BrandId", "SegmentId", "BodyTypeId", "LaunchYear" },
                filter: "[IsDeleted] = 0")
                .Annotation("SqlServer:Include", new[] { "Name", "Slug", "IsFeatured", "IsNewRelease" });

            migrationBuilder.CreateIndex(
                name: "IX_AuditLogs_Created_Entity",
                table: "AuditLogs",
                columns: new[] { "CreatedAtUtc", "EntityName", "UserId" },
                descending: new[] { true, false, false });

            migrationBuilder.CreateIndex(
                name: "IX_Articles_AuthorId",
                table: "Articles",
                column: "AuthorId");

            migrationBuilder.AddCheckConstraint(
                name: "CK_AppointmentSlots_TimeRange",
                table: "AppointmentSlots",
                sql: "[EndTime] > [StartTime]");

            migrationBuilder.AddForeignKey(
                name: "FK_Articles_Users_AuthorId",
                table: "Articles",
                column: "AuthorId",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_CameraPresets_Car3DAssets_Car3DAssetId",
                table: "CameraPresets",
                column: "Car3DAssetId",
                principalTable: "Car3DAssets",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_CarSpecifications_CarVariants_CarVariantId",
                table: "CarSpecifications",
                column: "CarVariantId",
                principalTable: "CarVariants",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_ConfigurationItems_Configurations_ConfigurationId",
                table: "ConfigurationItems",
                column: "ConfigurationId",
                principalTable: "Configurations",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_ConfigurationItems_Options_IncludedByPackageOptionId",
                table: "ConfigurationItems",
                column: "IncludedByPackageOptionId",
                principalTable: "Options",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_CustomerNotes_Users_AuthorId",
                table: "CustomerNotes",
                column: "AuthorId",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_InventoryTransactions_Orders_ReferenceOrderId",
                table: "InventoryTransactions",
                column: "ReferenceOrderId",
                principalTable: "Orders",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_InventoryTransactions_Showrooms_FromShowroomId",
                table: "InventoryTransactions",
                column: "FromShowroomId",
                principalTable: "Showrooms",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_InventoryTransactions_Showrooms_ToShowroomId",
                table: "InventoryTransactions",
                column: "ToShowroomId",
                principalTable: "Showrooms",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_InventoryVehicles_Options_ExteriorColorOptionId",
                table: "InventoryVehicles",
                column: "ExteriorColorOptionId",
                principalTable: "Options",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_InventoryVehicles_Options_InteriorColorOptionId",
                table: "InventoryVehicles",
                column: "InteriorColorOptionId",
                principalTable: "Options",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_MaterialMappings_Car3DAssets_Car3DAssetId",
                table: "MaterialMappings",
                column: "Car3DAssetId",
                principalTable: "Car3DAssets",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_MediaAssets_Users_UploadedBy",
                table: "MediaAssets",
                column: "UploadedBy",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_MeshMappings_Car3DAssets_Car3DAssetId",
                table: "MeshMappings",
                column: "Car3DAssetId",
                principalTable: "Car3DAssets",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_OrderItems_Orders_OrderId",
                table: "OrderItems",
                column: "OrderId",
                principalTable: "Orders",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_Orders_Users_AssignedSalesId",
                table: "Orders",
                column: "AssignedSalesId",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_OrderStatusHistory_Orders_OrderId",
                table: "OrderStatusHistory",
                column: "OrderId",
                principalTable: "Orders",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_OrderStatusHistory_Users_ChangedBy",
                table: "OrderStatusHistory",
                column: "ChangedBy",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Payments_Users_ConfirmedBy",
                table: "Payments",
                column: "ConfirmedBy",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Promotions_Brands_ApplicableBrandId",
                table: "Promotions",
                column: "ApplicableBrandId",
                principalTable: "Brands",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Promotions_CarModels_ApplicableModelId",
                table: "Promotions",
                column: "ApplicableModelId",
                principalTable: "CarModels",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_QuotationItems_Quotations_QuotationId",
                table: "QuotationItems",
                column: "QuotationId",
                principalTable: "Quotations",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_Refunds_Users_ApprovedBy",
                table: "Refunds",
                column: "ApprovedBy",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Refunds_Users_RequestedBy",
                table: "Refunds",
                column: "RequestedBy",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_RoleClaims_Roles_RoleId",
                table: "RoleClaims",
                column: "RoleId",
                principalTable: "Roles",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_RolePermissions_Roles_RoleId",
                table: "RolePermissions",
                column: "RoleId",
                principalTable: "Roles",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_UserClaims_Users_UserId",
                table: "UserClaims",
                column: "UserId",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_UserLogins_Users_UserId",
                table: "UserLogins",
                column: "UserId",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_UserRoles_Roles_RoleId",
                table: "UserRoles",
                column: "RoleId",
                principalTable: "Roles",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_UserRoles_Users_UserId",
                table: "UserRoles",
                column: "UserId",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_UserTokens_Users_UserId",
                table: "UserTokens",
                column: "UserId",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_VehicleReservations_Orders_OrderId",
                table: "VehicleReservations",
                column: "OrderId",
                principalTable: "Orders",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_VehicleReservations_Users_ReservedBy",
                table: "VehicleReservations",
                column: "ReservedBy",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Articles_Users_AuthorId",
                table: "Articles");

            migrationBuilder.DropForeignKey(
                name: "FK_CameraPresets_Car3DAssets_Car3DAssetId",
                table: "CameraPresets");

            migrationBuilder.DropForeignKey(
                name: "FK_CarSpecifications_CarVariants_CarVariantId",
                table: "CarSpecifications");

            migrationBuilder.DropForeignKey(
                name: "FK_ConfigurationItems_Configurations_ConfigurationId",
                table: "ConfigurationItems");

            migrationBuilder.DropForeignKey(
                name: "FK_ConfigurationItems_Options_IncludedByPackageOptionId",
                table: "ConfigurationItems");

            migrationBuilder.DropForeignKey(
                name: "FK_CustomerNotes_Users_AuthorId",
                table: "CustomerNotes");

            migrationBuilder.DropForeignKey(
                name: "FK_InventoryTransactions_Orders_ReferenceOrderId",
                table: "InventoryTransactions");

            migrationBuilder.DropForeignKey(
                name: "FK_InventoryTransactions_Showrooms_FromShowroomId",
                table: "InventoryTransactions");

            migrationBuilder.DropForeignKey(
                name: "FK_InventoryTransactions_Showrooms_ToShowroomId",
                table: "InventoryTransactions");

            migrationBuilder.DropForeignKey(
                name: "FK_InventoryVehicles_Options_ExteriorColorOptionId",
                table: "InventoryVehicles");

            migrationBuilder.DropForeignKey(
                name: "FK_InventoryVehicles_Options_InteriorColorOptionId",
                table: "InventoryVehicles");

            migrationBuilder.DropForeignKey(
                name: "FK_MaterialMappings_Car3DAssets_Car3DAssetId",
                table: "MaterialMappings");

            migrationBuilder.DropForeignKey(
                name: "FK_MediaAssets_Users_UploadedBy",
                table: "MediaAssets");

            migrationBuilder.DropForeignKey(
                name: "FK_MeshMappings_Car3DAssets_Car3DAssetId",
                table: "MeshMappings");

            migrationBuilder.DropForeignKey(
                name: "FK_OrderItems_Orders_OrderId",
                table: "OrderItems");

            migrationBuilder.DropForeignKey(
                name: "FK_Orders_Users_AssignedSalesId",
                table: "Orders");

            migrationBuilder.DropForeignKey(
                name: "FK_OrderStatusHistory_Orders_OrderId",
                table: "OrderStatusHistory");

            migrationBuilder.DropForeignKey(
                name: "FK_OrderStatusHistory_Users_ChangedBy",
                table: "OrderStatusHistory");

            migrationBuilder.DropForeignKey(
                name: "FK_Payments_Users_ConfirmedBy",
                table: "Payments");

            migrationBuilder.DropForeignKey(
                name: "FK_Promotions_Brands_ApplicableBrandId",
                table: "Promotions");

            migrationBuilder.DropForeignKey(
                name: "FK_Promotions_CarModels_ApplicableModelId",
                table: "Promotions");

            migrationBuilder.DropForeignKey(
                name: "FK_QuotationItems_Quotations_QuotationId",
                table: "QuotationItems");

            migrationBuilder.DropForeignKey(
                name: "FK_Refunds_Users_ApprovedBy",
                table: "Refunds");

            migrationBuilder.DropForeignKey(
                name: "FK_Refunds_Users_RequestedBy",
                table: "Refunds");

            migrationBuilder.DropForeignKey(
                name: "FK_RoleClaims_Roles_RoleId",
                table: "RoleClaims");

            migrationBuilder.DropForeignKey(
                name: "FK_RolePermissions_Roles_RoleId",
                table: "RolePermissions");

            migrationBuilder.DropForeignKey(
                name: "FK_UserClaims_Users_UserId",
                table: "UserClaims");

            migrationBuilder.DropForeignKey(
                name: "FK_UserLogins_Users_UserId",
                table: "UserLogins");

            migrationBuilder.DropForeignKey(
                name: "FK_UserRoles_Roles_RoleId",
                table: "UserRoles");

            migrationBuilder.DropForeignKey(
                name: "FK_UserRoles_Users_UserId",
                table: "UserRoles");

            migrationBuilder.DropForeignKey(
                name: "FK_UserTokens_Users_UserId",
                table: "UserTokens");

            migrationBuilder.DropForeignKey(
                name: "FK_VehicleReservations_Orders_OrderId",
                table: "VehicleReservations");

            migrationBuilder.DropForeignKey(
                name: "FK_VehicleReservations_Users_ReservedBy",
                table: "VehicleReservations");

            migrationBuilder.DropIndex(
                name: "IX_VehicleReservations_OrderId",
                table: "VehicleReservations");

            migrationBuilder.DropIndex(
                name: "IX_VehicleReservations_ReservedBy",
                table: "VehicleReservations");

            migrationBuilder.DropIndex(
                name: "UserNameIndex",
                table: "Users");

            migrationBuilder.DropIndex(
                name: "IX_Refunds_ApprovedBy",
                table: "Refunds");

            migrationBuilder.DropIndex(
                name: "IX_Refunds_RequestedBy",
                table: "Refunds");

            migrationBuilder.DropIndex(
                name: "IX_Promotions_ApplicableBrandId",
                table: "Promotions");

            migrationBuilder.DropIndex(
                name: "IX_Promotions_ApplicableModelId",
                table: "Promotions");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Promotions_DateRange",
                table: "Promotions");

            migrationBuilder.DropIndex(
                name: "IX_Payments_ConfirmedBy",
                table: "Payments");

            migrationBuilder.DropIndex(
                name: "IX_OrderStatusHistory_ChangedBy",
                table: "OrderStatusHistory");

            migrationBuilder.DropIndex(
                name: "IX_Orders_AssignedSalesId",
                table: "Orders");

            migrationBuilder.DropIndex(
                name: "IX_Orders_Showroom_Status_Created",
                table: "Orders");

            migrationBuilder.DropCheckConstraint(
                name: "CK_OptionRules_DifferentOptions",
                table: "OptionRules");

            migrationBuilder.DropIndex(
                name: "IX_MediaAssets_UploadedBy",
                table: "MediaAssets");

            migrationBuilder.DropIndex(
                name: "IX_InventoryVehicles_ExteriorColorOptionId",
                table: "InventoryVehicles");

            migrationBuilder.DropIndex(
                name: "IX_InventoryVehicles_InteriorColorOptionId",
                table: "InventoryVehicles");

            migrationBuilder.DropIndex(
                name: "IX_InventoryTransactions_FromShowroomId",
                table: "InventoryTransactions");

            migrationBuilder.DropIndex(
                name: "IX_InventoryTransactions_ReferenceOrderId",
                table: "InventoryTransactions");

            migrationBuilder.DropIndex(
                name: "IX_InventoryTransactions_ToShowroomId",
                table: "InventoryTransactions");

            migrationBuilder.DropIndex(
                name: "IX_CustomerNotes_AuthorId",
                table: "CustomerNotes");

            migrationBuilder.DropIndex(
                name: "IX_ConfigurationItems_IncludedByPackageOptionId",
                table: "ConfigurationItems");

            migrationBuilder.DropIndex(
                name: "IX_CarVariants_PriceFilter",
                table: "CarVariants");

            migrationBuilder.DropIndex(
                name: "IX_CarModels_Filter",
                table: "CarModels");

            migrationBuilder.DropIndex(
                name: "IX_AuditLogs_Created_Entity",
                table: "AuditLogs");

            migrationBuilder.DropIndex(
                name: "IX_Articles_AuthorId",
                table: "Articles");

            migrationBuilder.DropCheckConstraint(
                name: "CK_AppointmentSlots_TimeRange",
                table: "AppointmentSlots");

            migrationBuilder.DropColumn(
                name: "DeletedAt",
                table: "MediaAssets");

            migrationBuilder.DropColumn(
                name: "DeletedBy",
                table: "MediaAssets");

            migrationBuilder.AlterColumn<Guid>(
                name: "UploadedBy",
                table: "MediaAssets",
                type: "uniqueidentifier",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"),
                oldClrType: typeof(Guid),
                oldType: "uniqueidentifier",
                oldNullable: true);

            migrationBuilder.AlterColumn<Guid>(
                name: "AuthorId",
                table: "Articles",
                type: "uniqueidentifier",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"),
                oldClrType: typeof(Guid),
                oldType: "uniqueidentifier",
                oldNullable: true);

            migrationBuilder.CreateIndex(
                name: "UserNameIndex",
                table: "Users",
                column: "NormalizedUserName",
                unique: true,
                filter: "[NormalizedUserName] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_Orders_Showroom_Status_Created",
                table: "Orders",
                columns: new[] { "ShowroomId", "Status", "CreatedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_CarVariants_PriceFilter",
                table: "CarVariants",
                columns: new[] { "Status", "FuelTypeId", "BasePrice", "Horsepower", "Seats" },
                filter: "[IsDeleted] = 0");

            migrationBuilder.CreateIndex(
                name: "IX_CarModels_Filter",
                table: "CarModels",
                columns: new[] { "Status", "BrandId", "SegmentId", "BodyTypeId", "LaunchYear" },
                filter: "[IsDeleted] = 0");

            migrationBuilder.CreateIndex(
                name: "IX_AuditLogs_Created_Entity",
                table: "AuditLogs",
                columns: new[] { "CreatedAtUtc", "EntityName", "UserId" });

            migrationBuilder.AddForeignKey(
                name: "FK_CameraPresets_Car3DAssets_Car3DAssetId",
                table: "CameraPresets",
                column: "Car3DAssetId",
                principalTable: "Car3DAssets",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_CarSpecifications_CarVariants_CarVariantId",
                table: "CarSpecifications",
                column: "CarVariantId",
                principalTable: "CarVariants",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_ConfigurationItems_Configurations_ConfigurationId",
                table: "ConfigurationItems",
                column: "ConfigurationId",
                principalTable: "Configurations",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_MaterialMappings_Car3DAssets_Car3DAssetId",
                table: "MaterialMappings",
                column: "Car3DAssetId",
                principalTable: "Car3DAssets",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_MeshMappings_Car3DAssets_Car3DAssetId",
                table: "MeshMappings",
                column: "Car3DAssetId",
                principalTable: "Car3DAssets",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_OrderItems_Orders_OrderId",
                table: "OrderItems",
                column: "OrderId",
                principalTable: "Orders",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_OrderStatusHistory_Orders_OrderId",
                table: "OrderStatusHistory",
                column: "OrderId",
                principalTable: "Orders",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_QuotationItems_Quotations_QuotationId",
                table: "QuotationItems",
                column: "QuotationId",
                principalTable: "Quotations",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_RoleClaims_Roles_RoleId",
                table: "RoleClaims",
                column: "RoleId",
                principalTable: "Roles",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_RolePermissions_Roles_RoleId",
                table: "RolePermissions",
                column: "RoleId",
                principalTable: "Roles",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_UserClaims_Users_UserId",
                table: "UserClaims",
                column: "UserId",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_UserLogins_Users_UserId",
                table: "UserLogins",
                column: "UserId",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_UserRoles_Roles_RoleId",
                table: "UserRoles",
                column: "RoleId",
                principalTable: "Roles",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_UserRoles_Users_UserId",
                table: "UserRoles",
                column: "UserId",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_UserTokens_Users_UserId",
                table: "UserTokens",
                column: "UserId",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }
    }
}
