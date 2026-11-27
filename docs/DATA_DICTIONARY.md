# Data Dictionary – AUTO360 (SQL Server)

> Quy ước chung trên toàn hệ thống:
> - `Audit columns`: `CreatedAt DATETIME2(7) NOT NULL`, `UpdatedAt DATETIME2(7) NULL`, `CreatedBy UNIQUEIDENTIFIER NULL`, `UpdatedBy UNIQUEIDENTIFIER NULL`.
> - `SoftDelete columns`: `IsDeleted BIT NOT NULL DEFAULT 0`, `DeletedAt DATETIME2(7) NULL`, `DeletedBy UNIQUEIDENTIFIER NULL`.

---

## 1. Core Identity & RBAC Tables

### `Users` (ASP.NET Core Identity `ApplicationUser`)
| Column | SQL Type | Null | Constraints / Notes |
|---|---|---|---|
| `Id` | `UNIQUEIDENTIFIER` | NO | PK (UUID v7) |
| `UserName` / `NormalizedUserName` | `NVARCHAR(256)` | NO | Unique Index |
| `Email` / `NormalizedEmail` | `NVARCHAR(256)` | NO | Unique Index |
| `PasswordHash` | `NVARCHAR(MAX)` | YES | PBKDF2-HMAC-SHA512 by Identity |
| `FullName` | `NVARCHAR(150)` | NO | Tên hiển thị đầy đủ |
| `PhoneNumber` | `NVARCHAR(20)` | YES | Số điện thoại liên hệ |
| `AvatarUrl` | `NVARCHAR(500)` | YES | Đường dẫn ảnh đại diện |
| `IsActive` | `BIT` | NO | Default `1` (khóa tài khoản nghiệp vụ) |
| `LeadTemperature` | `NVARCHAR(20)` | YES | `Cold` / `Warm` / `Hot` (CRM) |
| `AssignedSalesId` | `UNIQUEIDENTIFIER` | YES | FK → `Users(Id)` (Nhân viên phụ trách) |
| `LockoutEnd`, `AccessFailedCount` | Identity standard | YES/NO | Chống brute-force (5 lần sai → khóa 15p) |
| `CreatedAt`, `UpdatedAt`, `IsDeleted` | Standard | — | Audit + Soft Delete |

### `RefreshTokens`
| Column | SQL Type | Null | Constraints / Notes |
|---|---|---|---|
| `Id` | `UNIQUEIDENTIFIER` | NO | PK |
| `UserId` | `UNIQUEIDENTIFIER` | NO | FK → `Users(Id)` |
| `TokenHash` | `NVARCHAR(128)` | NO | UNIQUE — SHA-256 hex (không lưu plaintext) |
| `TokenFamilyId` | `UNIQUEIDENTIFIER` | NO | Index — dùng thu hồi cả chuỗi khi bị reuse |
| `ExpiresAtUtc` | `DATETIME2(7)` | NO | Hạn token (7 ngày) |
| `RevokedAtUtc` | `DATETIME2(7)` | YES | Null nếu còn hiệu lực |
| `ReplacedByTokenHash` | `NVARCHAR(128)` | YES | Chuỗi rotation |
| `CreatedByIp` | `NVARCHAR(45)` | YES | IPv4/IPv6 |

### `Permissions` & `RolePermissions`
- `Permissions`: `Id (PK)`, `Code (NVARCHAR(100) UNIQUE)`, `Module (NVARCHAR(50))`, `DisplayName (NVARCHAR(150))`, `Description (NVARCHAR(500))`.
- `RolePermissions`: `RoleId (PK, FK → Roles)`, `PermissionId (PK, FK → Permissions)`, `GrantedAt (DATETIME2)`, `GrantedBy (UNIQUEIDENTIFIER NULL)`.

---

## 2. Catalog Tables

### `Brands`
| Column | SQL Type | Null | Constraints / Notes |
|---|---|---|---|
| `Id` | `UNIQUEIDENTIFIER` | NO | PK |
| `Name` | `NVARCHAR(100)` | NO | Tên thương hiệu (Porsche, BMW, VinFast, ...) |
| `Slug` | `NVARCHAR(120)` | NO | Filtered UNIQUE (`WHERE IsDeleted = 0`) |
| `Country` | `NVARCHAR(80)` | NO | Quốc gia xuất xứ |
| `Description` | `NVARCHAR(2000)` | YES | Mô tả thương hiệu |
| `LogoUrl` | `NVARCHAR(500)` | YES | Đường dẫn logo hợp lệ trong `storage/images` |
| `BannerUrl` | `NVARCHAR(500)` | YES | Banner trang thương hiệu |
| `DisplayOrder` | `INT` | NO | Default `0` |
| `IsActive` | `BIT` | NO | Default `1` |

### `CarModels`
| Column | SQL Type | Null | Constraints / Notes |
|---|---|---|---|
| `Id` | `UNIQUEIDENTIFIER` | NO | PK |
| `BrandId` | `UNIQUEIDENTIFIER` | NO | FK → `Brands(Id)` |
| `SegmentId` | `UNIQUEIDENTIFIER` | NO | FK → `Segments(Id)` |
| `BodyTypeId` | `UNIQUEIDENTIFIER` | NO | FK → `BodyTypes(Id)` |
| `Name` | `NVARCHAR(150)` | NO | Tên mẫu xe |
| `Slug` | `NVARCHAR(180)` | NO | Filtered UNIQUE (`WHERE IsDeleted = 0`) |
| `Tagline` | `NVARCHAR(250)` | YES | Câu khẩu hiệu ngắn mẫu xe |
| `Description` | `NVARCHAR(MAX)` | YES | Mô tả tổng quan |
| `LaunchYear` | `INT` | NO | `CHECK (LaunchYear BETWEEN 1990 AND 2100)` |
| `Status` | `NVARCHAR(20)` | NO | `Draft`, `Published`, `Archived` |
| `IsFeatured` / `IsNewRelease` | `BIT` | NO | Cờ hiển thị trang chủ |
| `ViewCount` | `INT` | NO | Default `0` |
| `IsIllustrativeData` | `BIT` | NO | Default `1` — ghi rõ trạng thái dữ liệu minh họa nếu chưa xác minh hãng |
| `SeoTitle`, `SeoDescription` | `NVARCHAR(200/500)` | YES | Metadata SEO |

### `CarVariants`
| Column | SQL Type | Null | Constraints / Notes |
|---|---|---|---|
| `Id` | `UNIQUEIDENTIFIER` | NO | PK |
| `CarModelId` | `UNIQUEIDENTIFIER` | NO | FK → `CarModels(Id)` |
| `FuelTypeId` | `UNIQUEIDENTIFIER` | NO | FK → `FuelTypes(Id)` |
| `Name` | `NVARCHAR(150)` | NO | Tên phiên bản (vd: *Carrera GTS*, *Performance AWD*) |
| `Slug` | `NVARCHAR(200)` | NO | Filtered UNIQUE (`WHERE IsDeleted = 0`) |
| `TrimCode` | `NVARCHAR(40)` | NO | Mã phiên bản ngắn |
| `ModelYear` | `INT` | NO | Năm phiên bản |
| `BasePrice` | `DECIMAL(19,2)` | NO | `CHECK (BasePrice >= 0)` — VND |
| `DepositAmount` | `DECIMAL(19,2)` | NO | `CHECK (DepositAmount >= 0)` — Tiền cọc mặc định |
| `Seats` / `Doors` | `TINYINT` | NO | `CHECK (Seats BETWEEN 1 AND 12)` |
| `Horsepower` | `INT` | NO | Công suất (HP) |
| `TorqueNm` | `INT` | NO | Mô-men xoắn cực đại (Nm) |
| `AccelerationZeroToHundred` | `DECIMAL(5,2)` | YES | Thời gian 0–100 km/h (giây) |
| `TopSpeedKmh` | `INT` | YES | Vận tốc tối đa (km/h) |
| `Drivetrain` | `NVARCHAR(40)` | NO | RWD / AWD / FWD |
| `Transmission` | `NVARCHAR(80)` | NO | PDK 8 cấp / Tự động 8 cấp / 1 cấp điện |
| `RowVersion` | `ROWVERSION` | NO | Optimistic Concurrency |

---

## 3. 3D Assets & Configurator Tables

### `Car3DAssets`
| Column | SQL Type | Null | Constraints / Notes |
|---|---|---|---|
| `Id` | `UNIQUEIDENTIFIER` | NO | PK |
| `CarVariantId` | `UNIQUEIDENTIFIER` | NO | FK → `CarVariants(Id)` |
| `Version` | `INT` | NO | Tăng dần 1, 2, 3... theo phiên bản xe |
| `GlbPath` | `NVARCHAR(500)` | NO | Đường dẫn tương đối dưới `storage/models/...` |
| `FileSizeBytes` | `BIGINT` | NO | `CHECK (FileSizeBytes > 0)` |
| `Sha256Checksum` | `NVARCHAR(64)` | NO | Xác minh toàn vẹn tệp |
| `CompressionType` | `NVARCHAR(20)` | NO | `None`, `Draco`, `Meshopt` |
| `FallbackImageUrl` | `NVARCHAR(500)` | NO | Ảnh 2D hiển thị khi thiết bị không có WebGL |
| `ScaleFactor` | `DECIMAL(8,4)` | NO | Default `1.0000` |
| `SupportsDoorAnimation` | `BIT` | NO | Cờ bật nút mở cửa trên Showroom 3D |
| `IsPlaceholder` | `BIT` | NO | Đánh dấu minh bạch nếu là model thử nghiệm |
| `IsActive` | `BIT` | NO | Chỉ 1 bản Active cho mỗi `CarVariantId` |

### `MaterialMappings` & `MeshMappings` & `CameraPresets`
- `MaterialMappings`: ánh xạ `SemanticRole` (`BODY_PAINT`, `BRAKE_CALIPER`, `WHEEL_RIM`, `SEAT_LEATHER`, `INTERIOR_TRIM`, `HEADLIGHT`, `TAILLIGHT`) tới `TargetMaterialPattern (NVARCHAR(200))` + PBR defaults (`DefaultRoughness`, `DefaultMetalness`, `DefaultClearcoat`).
- `MeshMappings`: ánh xạ `OptionId` / `OptionCode` tới `TargetMeshPattern` + `ActionType` (`ToggleVisibility` / `SwapGroup`) + `GroupKey`.
- `CameraPresets`: `PresetCode`, `PosX/Y/Z (DECIMAL(9,4))`, `TargetX/Y/Z (DECIMAL(9,4))`, `Fov (DECIMAL(5,2))`, `LinkedOptionGroupCode`.

### `Options`, `VariantOptions`, `OptionRules`, `Configurations`
- `Options`: `Code (UNIQUE)`, `OptionGroupId (FK)`, `SubCategory`, `Name`, `HexColor (NVARCHAR(9))`, `PaintFinish (NVARCHAR(20))`, `Roughness/Metalness/Clearcoat/ClearcoatRoughness (DECIMAL(4,3))`, `DefaultPriceDelta (DECIMAL(19,2))`.
- `VariantOptions`: `CarVariantId (FK)`, `OptionId (FK)`, `PriceDeltaOverride (DECIMAL(19,2) NULL)`, `IsDefault (BIT)`, `IsRequired (BIT)`, `IsAvailable (BIT)`.
- `OptionRules`: `CarVariantId (FK NULL — null = áp dụng toàn hệ thống)`, `SourceOptionId (FK)`, `TargetOptionId (FK)`, `RuleType (Requires | Conflicts | Includes)`, `Message (NVARCHAR(300))`.
- `Configurations`: `ShareCode (NVARCHAR(16) UNIQUE)`, `UserId (FK NULL)`, `CarVariantId (FK)`, `Name`, `BasePriceSnapshot`, `OptionsTotalSnapshot`, `GrandTotalSnapshot`, `RowVersion`.

---

## 4. Inventory, Sales, Appointments, CMS & Audit Tables

### `InventoryVehicles` & `VehicleReservations`
- `InventoryVehicles`: `VIN (NVARCHAR(17) Filtered UNIQUE)`, `CarVariantId (FK)`, `ShowroomId (FK)`, `SellingPrice (DECIMAL(19,2))`, `Status (Available|Reserved|Sold|InTransit|Maintenance)`, `RowVersion`.
- `VehicleReservations`: `InventoryVehicleId (FK)`, `OrderId (FK NULL)`, `CustomerId (FK)`, `ExpiresAtUtc (DATETIME2)`, `Status (Active|Converted|Expired|Released)`, Filtered UNIQUE `(InventoryVehicleId) WHERE Status = 'Active'`, `RowVersion`.

### `Quotations`, `Orders`, `Payments`, `Refunds`
- Mọi cột tiền tệ: `DECIMAL(19,2)`.
- `Quotations` / `Orders`: lưu `ConfigurationJsonSnapshot (NVARCHAR(MAX))` và bảng con `QuotationItems` / `OrderItems` lưu `OptionCodeSnapshot`, `OptionNameSnapshot`, `UnitPriceSnapshot`, `IsIncludedInPackage` — bất biến sau khi tạo!
- `Payments`: `IdempotencyKey (NVARCHAR(100) UNIQUE)` chống giao dịch đặt cọc trùng lặp; `IsSandbox (BIT DEFAULT 1)` ghi rõ chế độ mô phỏng.

### `AppointmentSlots` & `Appointments`
- `AppointmentSlots`: `ShowroomId`, `SlotDate (DATE)`, `StartTime (TIME)`, `EndTime (TIME)`, `MaxCapacity (INT)`, `CurrentBookedCount (INT)`, `CHECK (CurrentBookedCount <= MaxCapacity)`, `RowVersion`.
- `Appointments`: `AppointmentCode (UNIQUE)`, `Status (Pending|Confirmed|Completed|Cancelled|NoShow)`, `RowVersion`.

### `AuditLogs`
- `Id (BIGINT IDENTITY PK)`, `UserId (FK NULL)`, `UserEmailSnapshot (NVARCHAR(256))`, `Action (NVARCHAR(100))`, `EntityName (NVARCHAR(100))`, `EntityId (NVARCHAR(100))`, `OldValuesJson (NVARCHAR(MAX))`, `NewValuesJson (NVARCHAR(MAX))`, `IpAddress (NVARCHAR(45))`, `CreatedAtUtc (DATETIME2)`.
