# Per-Service Entity Relationship Diagrams (ERD) – AUTO360

> **Kiến trúc:** Database per Service trên Microsoft SQL Server 2022 (`LAPTOP-89PPR49Q`).  
> Không có Foreign Key hoặc SQL JOIN xuyên database giữa các ERD bên dưới; các tham chiếu liên dịch vụ chỉ là **opaque `UNIQUEIDENTIFIER` ID** hoặc **local snapshot / read model**.

---

## 1. Identity Service – `auto360_identity_db` (Phase B)

```mermaid
erDiagram
    Users ||--o{ UserRoles : "assigned"
    Roles ||--o{ UserRoles : "granted to"
    Roles ||--o{ RolePermissions : "has"
    Permissions ||--o{ RolePermissions : "defines"
    Users ||--o{ RefreshTokens : "rotates"
    Users ||--o{ UserShowroomScopes : "scoped to branch"
    Users ||--o{ AuditLogs : "audited actions"

    Users {
        uniqueidentifier Id PK
        nvarchar Email UK
        nvarchar FullName
        bit IsActive
        bit IsDeleted
    }
    Roles {
        uniqueidentifier Id PK
        nvarchar Name UK
        bit IsSystemRole
    }
    Permissions {
        uniqueidentifier Id PK
        nvarchar Code UK
        nvarchar Module
    }
    RefreshTokens {
        uniqueidentifier Id PK
        uniqueidentifier UserId FK
        nvarchar TokenHash UK
        uniqueidentifier TokenFamilyId
        datetime2 ExpiresAtUtc
        datetime2 RevokedAtUtc
    }
    OutboxMessages {
        uniqueidentifier Id PK
        uniqueidentifier MessageId UK
        nvarchar EventType
        nvarchar CorrelationId
        datetime2 ProcessedAtUtc
    }
    ProcessedMessages {
        uniqueidentifier MessageId PK
        nvarchar ConsumerName PK
        datetime2 ProcessedAtUtc
    }
```

---

## 2. Catalog Service – `auto360_catalog_db` (Phase B)

```mermaid
erDiagram
    Brands ||--o{ CarModels : "owns"
    Segments ||--o{ CarModels : "categorizes"
    BodyTypes ||--o{ CarModels : "classifies"
    CarModels ||--o{ CarVariants : "has trims"
    FuelTypes ||--o{ CarVariants : "powers"
    CarVariants ||--o{ CarSpecifications : "defines"
    CarModels ||--o{ CarImages : "gallery"
    CarModels ||--o{ CarVideos : "videos"
    CarVariants ||--o{ Car3DAssets : "3D model versions"
    Car3DAssets ||--o{ MaterialMappings : "PBR mappings"
    Car3DAssets ||--o{ MeshMappings : "mesh toggles"
    Car3DAssets ||--o{ CameraPresets : "camera views"

    Brands {
        uniqueidentifier Id PK
        nvarchar Name
        nvarchar Slug UK
        nvarchar Country
    }
    CarModels {
        uniqueidentifier Id PK
        uniqueidentifier BrandId FK
        nvarchar Name
        nvarchar Slug UK
        nvarchar Status
    }
    CarVariants {
        uniqueidentifier Id PK
        uniqueidentifier CarModelId FK
        nvarchar Name
        nvarchar Slug UK
        decimal BasePrice
        rowversion RowVersion
    }
    Car3DAssets {
        uniqueidentifier Id PK
        uniqueidentifier CarVariantId FK
        int Version
        nvarchar GlbPath
        nvarchar Sha256Checksum
        bit IsPlaceholder
    }
    OutboxMessages {
        uniqueidentifier Id PK
        uniqueidentifier MessageId UK
        nvarchar EventType
        datetime2 ProcessedAtUtc
    }
```

---

## 3. Configurator Service – `auto360_configurator_db` (Phase C)

```mermaid
erDiagram
    OptionGroups ||--o{ Options : "contains"
    CatalogVariantSnapshots ||--o{ VariantOptions : "offers"
    Options ||--o{ VariantOptions : "assigned"
    Options ||--o{ OptionRules : "source"
    Options ||--o{ OptionRules : "target"
    CatalogVariantSnapshots ||--o{ Configurations : "configured from"
    Configurations ||--o{ ConfigurationItems : "selects"
    Options ||--o{ ConfigurationItems : "chosen option"

    CatalogVariantSnapshots {
        uniqueidentifier VariantId PK
        nvarchar ModelName
        nvarchar VariantName
        decimal BasePrice
        datetime2 LastSyncedAtUtc
    }
    Configurations {
        uniqueidentifier Id PK
        nvarchar ShareCode UK
        uniqueidentifier UserId
        uniqueidentifier CarVariantId FK
        decimal GrandTotalSnapshot
        rowversion RowVersion
    }
```

---

## 4. Inventory (`auto360_inventory_db`), Sales (`auto360_sales_db`), Payment (`auto360_payment_db`) & Appointment (`auto360_appointment_db`) (Phase D)

```mermaid
erDiagram
    Showrooms ||--o{ InventoryVehicles : "stocks (inventory_db)"
    InventoryVehicles ||--o{ InventoryTransactions : "ledger"
    InventoryVehicles ||--o{ VehicleReservations : "active VIN lock"

    Quotations ||--o{ QuotationItems : "snapshots (sales_db)"
    Quotations ||--o| Orders : "converts to"
    Orders ||--o{ OrderItems : "immutable items"
    Orders ||--o{ OrderStatusHistory : "audit trail"
    Orders ||--|| OrderSagaStates : "saga state"

    Payments ||--o{ Refunds : "reversed by (payment_db)"
    AppointmentSlots ||--o{ Appointments : "booked into (appointment_db)"
```

*(Mỗi database trên đều có cặp bảng `OutboxMessages` và `ProcessedMessages` riêng để đảm bảo Transactional Outbox và Idempotent Consumer.)*
