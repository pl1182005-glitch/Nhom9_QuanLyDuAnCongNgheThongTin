# Data Dictionary – AUTO360 (Database-per-Service trên Microsoft SQL Server 2022)

> **Nguyên tắc Microservices:** Mỗi Microservice sở hữu **1 database SQL Server độc lập** — không dùng Foreign Key xuyên database, không truy vấn SQL JOIN xuyên database. Liên kết liên dịch vụ chỉ dùng định danh (`Guid` / `Code`) kèm dữ liệu snapshot bất biến tại thời điểm nghiệp vụ và đồng bộ bất đồng bộ qua RabbitMQ Integration Events.
>
> **Quy ước chung:**
> - Tiền tệ: `DECIMAL(19,2)` (VND).
> - Thời gian: `DATETIME2(7)` chuẩn UTC.
> - Khóa chính nghiệp vụ: `UNIQUEIDENTIFIER` (UUID v7), bảng audit/outbox có `BIGINT IDENTITY` khi cần thứ tự chèn tuần tự.
> - Soft delete: `IsDeleted BIT NOT NULL DEFAULT 0`, `DeletedAt DATETIME2(7) NULL` kèm filtered unique index `WHERE [IsDeleted] = 0`.

---

## 1. `auto360_identity_db` (Sở hữu bởi `AUTO360.Identity.API` — ĐÃ TRIỂN KHAI, 15 bảng)

### `Users` (ASP.NET Core Identity `ApplicationUser`)
| Column | SQL Type | Null | Constraints / Notes |
|---|---|---|---|
| `Id` | `UNIQUEIDENTIFIER` | NO | PK (UUID v7) |
| `UserName` / `NormalizedUserName` | `NVARCHAR(256)` | YES | Filtered Unique Index (`WHERE IsDeleted = 0`) |
| `Email` / `NormalizedEmail` | `NVARCHAR(256)` | YES | Filtered Unique Index (`WHERE IsDeleted = 0`) |
| `PasswordHash` | `NVARCHAR(MAX)` | YES | PBKDF2-HMAC-SHA512 by ASP.NET Core Identity |
| `FullName` | `NVARCHAR(150)` | NO | Họ tên hiển thị |
| `PhoneNumber` | `NVARCHAR(MAX)` | YES | Số điện thoại |
| `AvatarUrl` | `NVARCHAR(500)` | YES | Ảnh đại diện |
| `IsActive` | `BIT` | NO | Trạng thái hoạt động (vô hiệu hóa sẽ thu hồi toàn bộ RefreshTokens) |
| `LockoutEnd`, `AccessFailedCount`, `LockoutEnabled` | Identity standard | YES/NO | Khóa 15 phút sau 5 lần đăng nhập sai |
| `CreatedAt`, `UpdatedAt`, `IsDeleted`, `DeletedAt` | Standard | — | Audit + Soft Delete |

### `Roles`, `Permissions`, `RolePermissions`, `UserShowroomScopes`
- `Roles` (`ApplicationRole`): `Id (PK)`, `Name`, `NormalizedName`, `Description (NVARCHAR(300))`, `IsSystemRole (BIT)`.
- `Permissions`: `Id (PK)`, `Code (NVARCHAR(100) UNIQUE)`, `Module (NVARCHAR(50))`, `DisplayName (NVARCHAR(150))`, `Description (NVARCHAR(400))`.
- `RolePermissions`: Composite PK `(RoleId, PermissionId)`, FK Cascade → `Roles`, `Permissions`, `GrantedAt`, `GrantedBy`.
- `UserShowroomScopes`: `Id (PK)`, `UserId (FK Cascade → Users)`, `ShowroomId (UNIQUEIDENTIFIER — tham chiếu logic sang Inventory Service, không có FK xuyên DB)`, `ShowroomCode (NVARCHAR(40))`, `IsPrimary (BIT)`. Unique `(UserId, ShowroomId)`.

### `RefreshTokens`
| Column | SQL Type | Null | Constraints / Notes |
|---|---|---|---|
| `Id` | `UNIQUEIDENTIFIER` | NO | PK |
| `UserId` | `UNIQUEIDENTIFIER` | NO | FK Cascade → `Users(Id)` |
| `TokenHash` | `NVARCHAR(128)` | NO | UNIQUE — SHA-256 hex (không lưu token gốc) |
| `TokenFamilyId` | `UNIQUEIDENTIFIER` | NO | Index — thu hồi toàn bộ chuỗi khi phát hiện reuse |
| `ExpiresAtUtc` | `DATETIME2(7)` | NO | Mặc định 7 ngày |
| `RevokedAtUtc` | `DATETIME2(7)` | YES | Atomic `ExecuteUpdateAsync` từ `NULL` → timestamp khi rotate |
| `RevokeReason` | `NVARCHAR(120)` | YES | `ROTATED` / `USER_LOGOUT` / `TOKEN_REUSE_DETECTED` / `USER_DEACTIVATED` |
| `ReplacedByTokenHash` | `NVARCHAR(128)` | YES | Liên kết sang token mới trong family |
| `CreatedByIp` | `NVARCHAR(45)` | YES | IPv4/IPv6 (qua `ForwardedHeaders`) |

### `AuditLogs`, `OutboxMessages`, `ProcessedMessages`
- `AuditLogs`: `Id (BIGINT IDENTITY PK)`, `UserId`, `UserEmailSnapshot (NVARCHAR(256))`, `Action (NVARCHAR(100))`, `EntityName`, `EntityId`, `OldValuesJson`, `NewValuesJson`, `IpAddress`, `CorrelationId`, `CreatedAtUtc` (Index `DESC`).
- `OutboxMessages`: `Id (BIGINT IDENTITY PK)`, `MessageId (UNIQUE)`, `EventType (NVARCHAR(150))`, `EventVersion`, `CorrelationId`, `Producer`, `PayloadJson`, `OccurredAtUtc`, `ProcessedAtUtc`, `RetryCount`, `NextAttemptAtUtc`, `LastError` — Index `IX_OutboxMessages_Pending (ProcessedAtUtc, NextAttemptAtUtc)`.
- `ProcessedMessages`: Composite PK `(MessageId, ConsumerName)` — đảm bảo Idempotent Consumer tuyệt đối kể cả khi redelivery đồng thời.

---

## 2. `auto360_catalog_db` (Sở hữu bởi `AUTO360.Catalog.API` — ĐÃ TRIỂN KHAI, 18 bảng)

### `Brands`, `Segments`, `BodyTypes`, `FuelTypes`
- `Brands`: `Id (PK)`, `Name (NVARCHAR(100))`, `Slug (Filtered UNIQUE WHERE IsDeleted = 0)`, `Country`, `Description (NVARCHAR(2000))`, `LogoUrl`, `BannerUrl`, `DisplayOrder`, `IsActive`.
- `Segments`, `BodyTypes`, `FuelTypes`: Bảng danh mục chuẩn hóa với `Slug UNIQUE` và `DisplayOrder`.

### `CarModels` & `CarVariants`
- `CarModels`: `Id`, `BrandId`, `SegmentId`, `BodyTypeId`, `Name`, `Slug (Filtered UNIQUE)`, `Tagline`, `Description`, `LaunchYear (CHECK 1990..2100)`, `Status (Draft|Published|Archived)`, `IsFeatured`, `IsNewRelease`, `IsIllustrativeData`, `SeoTitle`, `SeoDescription` — kèm covering index `IX_CarModels_Filter`.
- `CarVariants`: `Id`, `CarModelId`, `FuelTypeId`, `Name`, `Slug (Filtered UNIQUE ASCII)`, `TrimCode`, `ModelYear`, `BasePrice (DECIMAL(19,2) CHECK >= 0)`, `DepositAmount (DECIMAL(19,2) CHECK >= 0)`, `Seats (CHECK 1..12)`, `Doors`, `Horsepower`, `TorqueNm`, `AccelerationZeroToHundred (DECIMAL(5,2))`, `TopSpeedKmh`, `Drivetrain`, `Transmission`, `Status`, `IsDefaultVariant`, `RowVersion` — kèm covering index `IX_CarVariants_PriceFilter`.

### `CarSpecifications`, `CarImages`, `CarVideos`
- Gắn FK Cascade tới `CarVariants` / `CarModels`, có global query filter khớp soft-delete của bảng cha.

### `Car3DAssets`, `MaterialMappings`, `MeshMappings`, `CameraPresets`, `EnvironmentPresets`
- `Car3DAssets`: `Id`, `CarVariantId`, `Version`, `AssetName`, `GlbPath`, `FileSizeBytes (CHECK > 0)`, `Sha256Checksum (NVARCHAR(64))`, `CompressionType (None|Draco|Meshopt)`, `FallbackImageUrl`, `ScaleFactor`, `OffsetX/Y/Z`, `RotationY`, `IsPlaceholder`, `IsActive`. Unique `(CarVariantId, Version) WHERE IsDeleted = 0`.
- `MaterialMappings`: ánh xạ `SemanticRole` (`BodyPaint`, `BrakeCaliper`, `WheelRim`, `SeatLeather`, `Headlight`, `Taillight`, ...) tới `TargetMaterialPattern` + thông số PBR (`DefaultRoughness`, `DefaultMetalness`, `DefaultClearcoat`).
- `MeshMappings`: ánh xạ `OptionCode` (tham chiếu logic, không FK xuyên DB sang Configurator) tới `TargetMeshPattern`, `ActionType`, `DefaultVisible`.
- `CameraPresets`: `PresetCode`, `Label`, `PosX/Y/Z`, `TargetX/Y/Z`, `Fov`, `LinkedOptionGroupCode`, `DisplayOrder`.
- `EnvironmentPresets`: `Code (UNIQUE)`, `Name`, `BackgroundColorHex`, `FloorColorHex`, `FloorRoughness`, `AmbientIntensity`, `KeyLightIntensity`, `IsNightMode`, `IsDefault`.

### `CatalogIntegrationAudits`, `OutboxMessages`, `ProcessedMessages`
- `CatalogIntegrationAudits`: Nhật ký tiêu thụ Integration Events từ Identity Service (`UserRegisteredV1`).
- `OutboxMessages` & `ProcessedMessages`: Chuẩn cấu trúc Outbox/Inbox đồng nhất từ `AUTO360.BuildingBlocks.Messaging`.

---

## 3. Các Service Databases Giai đoạn Kế tiếp (Phase C → Phase F)

Xem lược đồ chi tiết từng Bounded Context trong [DATABASE_PER_SERVICE.md](DATABASE_PER_SERVICE.md) và [ERD.md](ERD.md):
- **`auto360_configurator_db` (Phase C):** `OptionGroups`, `Options`, `VariantOptions`, `OptionRules`, `Configurations`, `ConfigurationItems`, `VariantPriceCache`, `OutboxMessages`, `ProcessedMessages`.
- **`auto360_inventory_db` (Phase D):** `Showrooms`, `InventoryVehicles` (Filtered UNIQUE VIN, `RowVersion`), `VehicleReservations` (Filtered UNIQUE active VIN lock), `InventoryTransactions`, `OutboxMessages`, `ProcessedMessages`.
- **`auto360_sales_db` (Phase D):** `CustomerProfiles`, `CustomerNotes`, `Quotations`, `QuotationItems`, `Orders`, `OrderItems`, `OrderStatusHistories`, `OrderSagaStates`, `OutboxMessages`, `ProcessedMessages`.
- **`auto360_payment_db` (Phase D):** `Payments` (`IdempotencyKey UNIQUE`, `IsSandbox`), `Refunds`, `OutboxMessages`, `ProcessedMessages`.
- **`auto360_appointment_db` (Phase E):** `AppointmentSlots` (`CHECK CurrentBookedCount <= MaxCapacity`, `RowVersion`), `Appointments`, `OutboxMessages`, `ProcessedMessages`.
- **`auto360_cms_db` (Phase E):** `Banners`, `Pages`, `NewsArticles`, `Promotions`, `MediaAssets`, `SystemSettings`.
- **`auto360_notification_db` (Phase E):** `Notifications`, `EmailLogs`, `ProcessedMessages`.
