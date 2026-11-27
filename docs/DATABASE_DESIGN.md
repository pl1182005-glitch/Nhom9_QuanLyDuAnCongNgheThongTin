# SQL Server Database Design & Relational Schema – AUTO360

> **Hệ quản trị CSDL:** Microsoft SQL Server 2022 (`LAPTOP-89PPR49Q`)  
> **Tên Database:** `AUTO360_DB`  
> **Tiếp cận:** Entity Framework Core 10 Code First + Explicit Migrations + SQL Seed Scripts

---

## 1. Quy chuẩn Thiết kế CSDL (SQL Server Standards)

1. **Khóa chính (Primary Key):** Sử dụng `UNIQUEIDENTIFIER` (`Guid`, sinh tuần tự `Guid.CreateVersion7()` trong .NET 10 để chống phân mảnh Clustered Index!) cho hầu hết thực thể nghiệp vụ; bảng log tần suất cao (`AuditLogs`, `OrderStatusHistory`, `InventoryTransactions`) dùng `BIGINT IDENTITY(1,1)` tối ưu ghi tuần tự.
2. **Tiền tệ (Currency):** Bắt buộc `DECIMAL(19, 2)` kèm `CHECK (Amount >= 0)` (đơn vị mặc định `VND`, lưu cột `CurrencyCode NVARCHAR(3) DEFAULT 'VND'` cho khả năng mở rộng).
3. **Chuỗi đa ngôn ngữ:** Toàn bộ cột văn bản hiển thị dùng `NVARCHAR(n)` (hỗ trợ đầy đủ Unicode Tiếng Việt + Tiếng Anh).
4. **Thời gian:** Toàn bộ dấu thời gian dùng `DATETIME2(7)` và lưu thống nhất theo **UTC** (`SYSUTCDATETIME()`).
5. **Audit & Soft Delete:**
   - Bảng nghiệp vụ chuẩn có: `CreatedAt DATETIME2 NOT NULL`, `UpdatedAt DATETIME2 NULL`, `CreatedBy UNIQUEIDENTIFIER NULL`, `UpdatedBy UNIQUEIDENTIFIER NULL`.
   - Soft Delete: `IsDeleted BIT NOT NULL DEFAULT 0`, `DeletedAt DATETIME2 NULL`, `DeletedBy UNIQUEIDENTIFIER NULL` kết hợp EF Core Global Query Filter (`!e.IsDeleted`) và Filtered Unique Index (`WHERE IsDeleted = 0`) để có thể tạo lại Slug/VIN hợp lệ nếu bản ghi cũ đã xóa mềm.
6. **Kiểm soát đồng thời (Optimistic Concurrency):** Cột `RowVersion ROWVERSION NOT NULL` bắt buộc trên các bảng trọng yếu: `InventoryVehicles`, `VehicleReservations`, `AppointmentSlots`, `Appointments`, `Quotations`, `Orders`, `Payments`, `Configurations`, `CarVariants`.
7. **Lưu trữ File lớn:** Không lưu binary GLB/Video vào `VARBINARY(MAX)`. Lưu tệp trên `storage/` (hoặc Object Storage khi lên production) và chỉ lưu `StoragePath`, `FileSizeBytes`, `MimeType`, `Sha256Checksum` trong SQL Server.
8. **Snapshot Bất biến:** `Quotations`, `QuotationItems`, `Orders`, `OrderItems` lưu trực tiếp `VariantNameSnapshot`, `OptionNameSnapshot`, `OptionCodeSnapshot`, `UnitPriceSnapshot` và `ConfigurationJsonSnapshot` tại thời điểm lập chứng từ.

---

## 2. Relational Schema Tổng hợp (48 Bảng thuộc 10 Nhóm)

### Nhóm 1: Identity & RBAC (Sử dụng ASP.NET Core Identity — KHÔNG tạo 2 hệ thống xác thực song song)
- `Users` (ánh xạ từ `AspNetUsers` — mở rộng `FullName`, `AvatarUrl`, `IsActive`, `LeadTemperature`, `AssignedSalesId`, `CreatedAt`, `UpdatedAt`, `IsDeleted`)
- `Roles` (ánh xạ từ `AspNetRoles` — mở rộng `Description`, `IsSystemRole`, `CreatedAt`)
- `UserRoles` (`AspNetUserRoles`), `UserClaims` (`AspNetUserClaims`), `UserLogins` (`AspNetUserLogins`), `UserTokens` (`AspNetUserTokens`), `RoleClaims` (`AspNetRoleClaims`)
- `RefreshTokens (Id, UserId, TokenHash, TokenFamilyId, ExpiresAtUtc, CreatedAtUtc, CreatedByIp, RevokedAtUtc, ReplacedByTokenHash, RevokeReason)`
- `Permissions (Id, Code UNIQUE, Module, DisplayName, Description)`
- `RolePermissions (RoleId, PermissionId, GrantedAt, GrantedBy)`

### Nhóm 2: Catalog (Danh mục xe đa thương hiệu)
- `Brands (Id, Name, Slug UNIQUE, Country, Description, LogoUrl, BannerUrl, IsActive, DisplayOrder, Audit, SoftDelete)`
- `Segments (Id, Name, Slug UNIQUE, Description, DisplayOrder)`
- `BodyTypes (Id, Name, Slug UNIQUE, IconName, DisplayOrder)`
- `FuelTypes (Id, Name, Slug UNIQUE, BadgeLabel, DisplayOrder)`
- `CarModels (Id, BrandId FK, SegmentId FK, BodyTypeId FK, Name, Slug UNIQUE, Tagline, Description, LaunchYear, Status [Draft|Published|Archived], IsFeatured, IsNewRelease, ViewCount, SeoTitle, SeoDescription, SeoImageUrl, Audit, SoftDelete)`
- `CarVariants (Id, CarModelId FK, FuelTypeId FK, Name, Slug UNIQUE, TrimCode, ModelYear, BasePrice DECIMAL(19,2), DepositAmount DECIMAL(19,2), Seats, Doors, Horsepower, TorqueNm, AccelerationZeroToHundred DECIMAL(5,2), TopSpeedKmh, Drivetrain, Transmission, Status, IsDefaultVariant, RowVersion, Audit, SoftDelete)`
- `CarSpecifications (Id, CarVariantId FK, Category, SpecKey, SpecLabel, SpecValue, Unit, DisplayOrder)`
- `CarImages (Id, CarModelId FK, CarVariantId FK NULL, Url, AltText, ImageType [Hero|Exterior|Interior|Gallery|Thumbnail|Fallback2D], DisplayOrder, IsPrimary)`
- `CarVideos (Id, CarModelId FK, CarVariantId FK NULL, Title, VideoUrl, ThumbnailUrl, DurationSeconds, DisplayOrder)`

### Nhóm 3: 3D Assets (Quản trị & chuẩn hóa mô hình 3D)
- `Car3DAssets (Id, CarVariantId FK, Version INT, AssetName, GlbPath, FileSizeBytes, Sha256Checksum, CompressionType [None|Draco|Meshopt], FallbackImageUrl, ScaleFactor DECIMAL(8,4), OffsetX/Y/Z, RotationY, SupportsDoorAnimation BIT, SupportsHoodAnimation BIT, SupportsTrunkAnimation BIT, AnimationConfigJson, IsPlaceholder BIT, IsActive BIT, Audit, SoftDelete)`
- `MaterialMappings (Id, Car3DAssetId FK, SemanticRole [BODY_PAINT|BRAKE_CALIPER|WHEEL_RIM|SEAT_LEATHER|INTERIOR_TRIM|HEADLIGHT|TAILLIGHT|GLASS], TargetMaterialPattern, UseRegex BIT, DefaultHexColor, DefaultFinishType, DefaultRoughness, DefaultMetalness, DefaultClearcoat)`
- `MeshMappings (Id, Car3DAssetId FK, OptionId FK NULL, OptionCode, TargetMeshPattern, ActionType [ToggleVisibility|SwapGroup], GroupKey, DefaultVisible BIT)`
- `CameraPresets (Id, Car3DAssetId FK, PresetCode [CINEMATIC|FRONT|REAR|LEFT|RIGHT|INTERIOR|WHEELS|EXTERIOR], Label, PosX, PosY, PosZ, TargetX, TargetY, TargetZ, Fov, LinkedOptionGroupCode NULL, DisplayOrder)`
- `EnvironmentPresets (Id, Code UNIQUE, Name, HdriPath, BackgroundColorHex, FloorColorHex, FloorRoughness, AmbientIntensity, KeyLightIntensity, IsNightMode BIT, IsDefault BIT, IsActive BIT)`

### Nhóm 4: Configurator (Tùy biến & Luật tương thích)
- `OptionGroups (Id, Code UNIQUE [EXTERIOR|WHEELS|INTERIOR|PERFORMANCE|TECHNOLOGY|PACKAGES], Name, Description, LinkedCameraPresetCode, SelectionMode [Single|Multiple], DisplayOrder, IsActive)`
- `Options (Id, OptionGroupId FK, Code UNIQUE, SubCategory [Paint|BodyKit|Spoiler|BrakeCaliper|RimDesign|RimSize|SeatColor|SeatMaterial|Stitching|SteeringWheel|Trim|Engine|Brakes|Suspension|Tech|Package], Name, Description, HexColor NULL, PaintFinish [Solid|Glossy|Metallic|Matte|Pearl] NULL, Roughness DECIMAL(4,3) NULL, Metalness DECIMAL(4,3) NULL, Clearcoat DECIMAL(4,3) NULL, ClearcoatRoughness DECIMAL(4,3) NULL, ThumbnailUrl NULL, DefaultPriceDelta DECIMAL(19,2), IsActive BIT, Audit, SoftDelete)`
- `VariantOptions (Id, CarVariantId FK, OptionId FK, PriceDeltaOverride DECIMAL(19,2) NULL, IsDefault BIT, IsRequired BIT, IsAvailable BIT, DisplayOrder)` — UNIQUE `(CarVariantId, OptionId)`
- `OptionRules (Id, CarVariantId FK NULL, SourceOptionId FK, TargetOptionId FK, RuleType [Requires|Conflicts|Includes], Message, IsActive BIT)`
- `Configurations (Id, ShareCode UNIQUE NVARCHAR(16), UserId FK NULL, CarVariantId FK, Car3DAssetId FK NULL, Name NVARCHAR(200), BasePriceSnapshot DECIMAL(19,2), OptionsTotalSnapshot DECIMAL(19,2), GrandTotalSnapshot DECIMAL(19,2), ThumbnailUrl NULL, IsPublic BIT, RowVersion, Audit, SoftDelete)`
- `ConfigurationItems (Id, ConfigurationId FK, OptionId FK, PriceDeltaAtSave DECIMAL(19,2), IncludedByPackageOptionId FK NULL)` — UNIQUE `(ConfigurationId, OptionId)`

### Nhóm 5: Showrooms & Inventory (Chi nhánh & Kho xe VIN)
- `Showrooms (Id, Code UNIQUE, Name, Address, City, Phone, Email, OpeningHours, Latitude DECIMAL(9,6) NULL, Longitude DECIMAL(9,6) NULL, ImageUrl, IsActive BIT, Audit, SoftDelete)`
- `StaffShowrooms (UserId FK, ShowroomId FK, IsPrimary BIT, AssignedAt)` — PK `(UserId, ShowroomId)`
- `InventoryVehicles (Id, VIN UNIQUE NVARCHAR(17), LicensePlate NVARCHAR(20) NULL, CarVariantId FK, ShowroomId FK, ExteriorColorOptionId FK NULL, InteriorColorOptionId FK NULL, ExteriorColorName, SellingPrice DECIMAL(19,2), StockInDate DATETIME2, Status [Available|Reserved|Sold|InTransit|Maintenance], Notes, RowVersion, Audit, SoftDelete)`
- `InventoryTransactions (Id BIGINT IDENTITY, InventoryVehicleId FK, TransactionType [StockIn|TransferOut|TransferIn|Reserve|Release|Sell|MaintenanceStart|MaintenanceEnd], FromShowroomId FK NULL, ToShowroomId FK NULL, ReferenceOrderId FK NULL, Note, PerformedBy FK, PerformedAt DATETIME2)`
- `VehicleReservations (Id, InventoryVehicleId FK, OrderId FK NULL, CustomerId FK, ReservedBy FK, ReservedAtUtc, ExpiresAtUtc, Status [Active|Converted|Expired|Released], RowVersion)` — Filtered Unique Index: `UNIQUE (InventoryVehicleId) WHERE Status = 'Active'` (bảo đảm ở mức SQL Server Engine không bao giờ 2 đơn giữ cùng 1 VIN!).

### Nhóm 6: Sales (Báo giá, Đơn hàng, Thanh toán & Hoàn tiền)
- `Quotations (Id, QuoteCode UNIQUE, CustomerId FK, ShowroomId FK, CarVariantId FK, ConfigurationId FK NULL, AssignedSalesId FK NULL, Status [Draft|Submitted|Confirmed|ConvertedToOrder|Expired|Cancelled], BasePriceSnapshot DECIMAL(19,2), OptionsTotalSnapshot DECIMAL(19,2), DiscountAmount DECIMAL(19,2), TaxAndFeesEstimate DECIMAL(19,2), GrandTotalSnapshot DECIMAL(19,2), ConfigurationJsonSnapshot NVARCHAR(MAX), CustomerNote, StaffNote, ExpiresAtUtc, RowVersion, Audit)`
- `QuotationItems (Id, QuotationId FK, OptionId FK NULL, OptionCodeSnapshot, OptionNameSnapshot, OptionGroupNameSnapshot, UnitPriceSnapshot DECIMAL(19,2), IsIncludedInPackage BIT)`
- `Orders (Id, OrderCode UNIQUE, QuotationId FK NULL, CustomerId FK, ShowroomId FK, CarVariantId FK, InventoryVehicleId FK NULL, AssignedSalesId FK NULL, Status [PendingDeposit|DepositPaid|Processing|Preparing|ReadyForDelivery|Delivered|Cancelled|Refunded], BasePriceSnapshot DECIMAL(19,2), OptionsTotalSnapshot DECIMAL(19,2), DiscountAmount DECIMAL(19,2), GrandTotalSnapshot DECIMAL(19,2), RequiredDepositAmount DECIMAL(19,2), PaidDepositAmount DECIMAL(19,2), ConfigurationJsonSnapshot NVARCHAR(MAX), CustomerFullNameSnapshot, CustomerPhoneSnapshot, CustomerEmailSnapshot, InternalNote, RowVersion, Audit)`
- `OrderItems (Id, OrderId FK, OptionId FK NULL, OptionCodeSnapshot, OptionNameSnapshot, OptionGroupNameSnapshot, UnitPriceSnapshot DECIMAL(19,2), IsIncludedInPackage BIT)`
- `OrderStatusHistory (Id BIGINT IDENTITY, OrderId FK, FromStatus, ToStatus, ChangedBy FK, Reason, ChangedAtUtc)`
- `Payments (Id, PaymentCode UNIQUE, OrderId FK, CustomerId FK, IdempotencyKey UNIQUE NVARCHAR(100), PaymentType [Deposit|Installment|FinalPayment], Provider [MockSandboxGateway|BankTransferManual], Amount DECIMAL(19,2), Status [Pending|Succeeded|Failed|Cancelled|Refunded], IsSandbox BIT DEFAULT 1, ExternalTransactionRef NULL, PaidAtUtc NULL, ConfirmedBy FK NULL, ConfirmedAtUtc NULL, MetadataJson NULL, RowVersion, Audit)`
- `Refunds (Id, RefundCode UNIQUE, PaymentId FK, OrderId FK, Amount DECIMAL(19,2), Reason, Status [Requested|Approved|Processed|Rejected], RequestedBy FK, ApprovedBy FK NULL, ProcessedAtUtc NULL, Audit)`

### Nhóm 7: Appointments (Lịch lái thử & Tư vấn)
- `AppointmentSlots (Id, ShowroomId FK, SlotDate DATE, StartTime TIME(0), EndTime TIME(0), MaxCapacity INT, CurrentBookedCount INT, IsBlocked BIT, RowVersion)` — UNIQUE `(ShowroomId, SlotDate, StartTime)` + `CHECK (CurrentBookedCount <= MaxCapacity)`!
- `Appointments (Id, AppointmentCode UNIQUE, CustomerId FK NULL, ShowroomId FK, AppointmentSlotId FK, CarModelId FK, CarVariantId FK NULL, AssignedSalesId FK NULL, AppointmentType [TestDrive|Consultation], CustomerName, CustomerPhone, CustomerEmail, Notes, Status [Pending|Confirmed|Completed|Cancelled|NoShow], CancelReason NULL, RowVersion, Audit)`

### Nhóm 8: Customers & Engagement (CRM)
- `Favorites (UserId FK, CarModelId FK, CreatedAt)` — PK `(UserId, CarModelId)`
- `CustomerNotes (Id, CustomerId FK, AuthorId FK, ShowroomId FK NULL, NoteType [Call|Visit|Email|General], Content, NextFollowUpUtc NULL, CreatedAt)`
- `Reviews (Id, UserId FK, CarModelId FK, Rating TINYINT CHECK(1..5), Title, Comment, IsApproved BIT, CreatedAt, UpdatedAt)`
- `Notifications (Id, UserId FK, Type, Title, Message, ActionUrl NULL, IsRead BIT, ReadAtUtc NULL, CreatedAt)`

### Nhóm 9: CMS & Marketing
- `Banners (Id, Placement [HomeHero|HomePromo|CatalogTop], Title, Subtitle, CtaText, CtaUrl, MediaUrl, MobileMediaUrl NULL, Status [Draft|Published|Scheduled|Archived], PublishAtUtc NULL, UnpublishAtUtc NULL, DisplayOrder, Audit, SoftDelete)`
- `Articles (Id, Title, Slug UNIQUE, Category [News|Review|Event|Guide], Summary, SanitizedHtmlContent NVARCHAR(MAX), CoverImageUrl, AuthorId FK, Status, PublishAtUtc NULL, ViewCount, SeoTitle, SeoDescription, Audit, SoftDelete)`
- `Pages (Id, Title, Slug UNIQUE, PageType [FAQ|Privacy|Terms|About|Contact], SanitizedHtmlContent NVARCHAR(MAX), StructuredDataJson NULL, Status, PublishAtUtc NULL, SeoTitle, SeoDescription, Audit, SoftDelete)`
- `Promotions (Id, Code UNIQUE, Title, Description, DiscountType [FixedAmount|Percentage|GiftPackage], DiscountValue DECIMAL(19,2), MinOrderAmount DECIMAL(19,2) NULL, ApplicableBrandId FK NULL, ApplicableModelId FK NULL, StartAtUtc, EndAtUtc, BannerImageUrl, Status, Audit, SoftDelete)`
- `MediaAssets (Id, FileName, StoragePath, PublicUrl, MimeType, FileSizeBytes, Width INT NULL, Height INT NULL, Sha256Checksum, AltText, Folder, UploadedBy FK, CreatedAt, IsDeleted)`
- `NavigationItems (Id, MenuLocation [HeaderMain|FooterCol1|FooterCol2|FooterLegal], ParentId FK NULL, Label, Url, OpenInNewTab BIT, DisplayOrder, IsActive BIT)`

### Nhóm 10: Administration
- `AuditLogs (Id BIGINT IDENTITY, UserId FK NULL, UserEmailSnapshot, Action, EntityName, EntityId, OldValuesJson NVARCHAR(MAX) NULL, NewValuesJson NVARCHAR(MAX) NULL, IpAddress NVARCHAR(45), UserAgent NVARCHAR(500), CreatedAtUtc DATETIME2)`
- `SystemSettings (Id, SettingKey UNIQUE, SettingGroup [Finance|Booking|Sales|General], ValueJson NVARCHAR(MAX), Description, IsPublic BIT, UpdatedAt, UpdatedBy)`

---

## 3. Chiến lược Index trọng yếu (Composite & Filtered Indexes)

1. `IX_CarModels_Filter` trên `CarModels (Status, BrandId, SegmentId, BodyTypeId, LaunchYear) INCLUDE (Name, Slug, IsFeatured, IsNewRelease)` WHERE `IsDeleted = 0`.
2. `IX_CarVariants_PriceFilter` trên `CarVariants (Status, FuelTypeId, BasePrice, Horsepower, Seats) INCLUDE (CarModelId, Name, Slug)` WHERE `IsDeleted = 0`.
3. `UX_VehicleReservations_ActiveVIN` Filtered Unique Index trên `VehicleReservations (InventoryVehicleId) WHERE Status = 'Active'`.
4. `UX_InventoryVehicles_VIN` Filtered Unique Index trên `InventoryVehicles (VIN) WHERE IsDeleted = 0`.
5. `IX_Orders_Showroom_Status_Created` trên `Orders (ShowroomId, Status, CreatedAt DESC)` hỗ trợ Dashboard KPI và lọc chi nhánh.
6. `IX_Appointments_Showroom_Slot_Status` trên `Appointments (ShowroomId, AppointmentSlotId, Status)`.
7. `IX_AuditLogs_Created_Entity` trên `AuditLogs (CreatedAtUtc DESC, EntityName, UserId)`.
8. `IX_RefreshTokens_Hash` Unique Index trên `RefreshTokens (TokenHash)` và Index `(TokenFamilyId)`.

---

## 4. State Machines Nghiệp vụ

### 4.1 Order State Machine
```
PendingDeposit ──▶ DepositPaid ──▶ Processing ──▶ Preparing ──▶ ReadyForDelivery ──▶ Delivered
       │                │               │             │
       └──▶ Cancelled   └──▶ Cancelled ─┴─────────────┴──▶ (chỉ hủy có quy trình hoàn cọc -> Refunded)
```

### 4.2 Inventory Vehicle Status Machine
```
InTransit ──▶ Available ──▶ Reserved ──▶ Sold
                 │ ▲           │
                 ▼ │           └──▶ Available (hết hạn giữ / hủy đơn)
             Maintenance
```
