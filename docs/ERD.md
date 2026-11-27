# Entity Relationship Diagram (ERD) – AUTO360

> Tệp Mermaid độc lập cũng được lưu tại [database/diagrams/erd.mmd](file:///d:/doanauto360/database/diagrams/erd.mmd).

## 1. Core Catalog, 3D Assets & Configurator ERD

```mermaid
erDiagram
    Brands ||--o{ CarModels : "has"
    Segments ||--o{ CarModels : "categorizes"
    BodyTypes ||--o{ CarModels : "classifies"
    CarModels ||--o{ CarVariants : "has trims"
    FuelTypes ||--o{ CarVariants : "powers"
    CarVariants ||--o{ CarSpecifications : "defines"
    CarModels ||--o{ CarImages : "showcases"
    CarVariants ||--o{ CarImages : "variant gallery"
    CarModels ||--o{ CarVideos : "presents"

    CarVariants ||--o{ Car3DAssets : "rendered by"
    Car3DAssets ||--o{ MaterialMappings : "maps materials"
    Car3DAssets ||--o{ MeshMappings : "maps meshes"
    Car3DAssets ||--o{ CameraPresets : "defines views"

    OptionGroups ||--o{ Options : "contains"
    CarVariants ||--o{ VariantOptions : "offers"
    Options ||--o{ VariantOptions : "assigned to"
    Options ||--o{ OptionRules : "source rule"
    Options ||--o{ OptionRules : "target rule"
    Options ||--o{ MeshMappings : "toggles mesh"

    Users ||--o{ Configurations : "saves in My Garage"
    CarVariants ||--o{ Configurations : "configured from"
    Car3DAssets ||--o{ Configurations : "uses version"
    Configurations ||--o{ ConfigurationItems : "selects"
    Options ||--o{ ConfigurationItems : "chosen option"

    Brands {
        uniqueidentifier Id PK
        nvarchar Name
        nvarchar Slug UK
        nvarchar Country
        bit IsActive
    }
    CarModels {
        uniqueidentifier Id PK
        uniqueidentifier BrandId FK
        uniqueidentifier SegmentId FK
        uniqueidentifier BodyTypeId FK
        nvarchar Name
        nvarchar Slug UK
        int LaunchYear
        nvarchar Status
    }
    CarVariants {
        uniqueidentifier Id PK
        uniqueidentifier CarModelId FK
        uniqueidentifier FuelTypeId FK
        nvarchar Name
        nvarchar Slug UK
        decimal BasePrice
        int Horsepower
        rowversion RowVersion
    }
    Car3DAssets {
        uniqueidentifier Id PK
        uniqueidentifier CarVariantId FK
        int Version
        nvarchar GlbPath
        nvarchar Sha256Checksum
        bit IsPlaceholder
        bit IsActive
    }
    Options {
        uniqueidentifier Id PK
        uniqueidentifier OptionGroupId FK
        nvarchar Code UK
        nvarchar Name
        nvarchar HexColor
        nvarchar PaintFinish
        decimal DefaultPriceDelta
    }
    Configurations {
        uniqueidentifier Id PK
        nvarchar ShareCode UK
        uniqueidentifier UserId FK
        uniqueidentifier CarVariantId FK
        decimal GrandTotalSnapshot
        rowversion RowVersion
    }
```

## 2. Showrooms, Inventory, Sales, Appointments & RBAC ERD

```mermaid
erDiagram
    Users ||--o{ UserRoles : "assigned"
    Roles ||--o{ UserRoles : "granted to"
    Roles ||--o{ RolePermissions : "has"
    Permissions ||--o{ RolePermissions : "linked"
    Users ||--o{ RefreshTokens : "authenticates"
    Users ||--o{ StaffShowrooms : "assigned branches"
    Showrooms ||--o{ StaffShowrooms : "staffed by"

    Showrooms ||--o{ InventoryVehicles : "stocks"
    CarVariants ||--o{ InventoryVehicles : "physical unit"
    InventoryVehicles ||--o{ InventoryTransactions : "ledger"
    InventoryVehicles ||--o{ VehicleReservations : "locked by"

    Users ||--o{ Quotations : "requests"
    Showrooms ||--o{ Quotations : "handled at"
    Configurations ||--o{ Quotations : "source config"
    Quotations ||--o{ QuotationItems : "snapshot items"
    Quotations ||--o| Orders : "converts to"

    Users ||--o{ Orders : "places"
    Showrooms ||--o{ Orders : "fulfilled by"
    InventoryVehicles ||--o{ Orders : "allocated VIN"
    Orders ||--o{ OrderItems : "snapshot items"
    Orders ||--o{ OrderStatusHistory : "tracks transitions"
    Orders ||--o{ Payments : "paid via"
    Payments ||--o{ Refunds : "refunded by"

    Showrooms ||--o{ AppointmentSlots : "schedules"
    AppointmentSlots ||--o{ Appointments : "booked into"
    Users ||--o{ Appointments : "books"

    Users ||--o{ Favorites : "bookmarks"
    Users ||--o{ CustomerNotes : "CRM log"
    Users ||--o{ Notifications : "receives"
    Users ||--o{ AuditLogs : "audited actions"

    Showrooms {
        uniqueidentifier Id PK
        nvarchar Code UK
        nvarchar Name
        nvarchar City
    }
    InventoryVehicles {
        uniqueidentifier Id PK
        nvarchar VIN UK
        uniqueidentifier CarVariantId FK
        uniqueidentifier ShowroomId FK
        nvarchar Status
        rowversion RowVersion
    }
    Orders {
        uniqueidentifier Id PK
        nvarchar OrderCode UK
        uniqueidentifier CustomerId FK
        uniqueidentifier ShowroomId FK
        nvarchar Status
        decimal GrandTotalSnapshot
        decimal PaidDepositAmount
        rowversion RowVersion
    }
    Payments {
        uniqueidentifier Id PK
        nvarchar PaymentCode UK
        uniqueidentifier OrderId FK
        nvarchar IdempotencyKey UK
        decimal Amount
        nvarchar Status
        bit IsSandbox
    }
    AppointmentSlots {
        uniqueidentifier Id PK
        uniqueidentifier ShowroomId FK
        date SlotDate
        time StartTime
        int MaxCapacity
        int CurrentBookedCount
        rowversion RowVersion
    }
```
