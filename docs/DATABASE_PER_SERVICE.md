# Database per Service – AUTO360 (Microsoft SQL Server 2022)

> **SQL Server Instance:** `LAPTOP-89PPR49Q` (SQL Server 2022 Developer Edition)  
> **Authentication (Local Dev):** Windows Authentication (`Trusted_Connection=True;TrustServerCertificate=True;`), lưu qua `.NET User Secrets` riêng từng Service.  
> **Legacy DB (`AUTO360_DB`):** Bảo toàn nguyên trạng, không xóa hay sửa đổi.

---

## 1. Sơ đồ Database per Service

```mermaid
flowchart TB
    subgraph SQLServer["Microsoft SQL Server 2022 (LAPTOP-89PPR49Q)"]
        DB1[("auto360_identity_db\nUsers, Roles, Permissions,\nRolePermissions, RefreshTokens,\nAuditLogs, Outbox, Inbox")]
        DB2[("auto360_catalog_db\nBrands, Segments, BodyTypes,\nFuelTypes, CarModels, CarVariants,\nSpecs, Media, Car3DAssets,\nMappings, Presets, Outbox, Inbox")]
        DB3[("auto360_configurator_db\nOptionGroups, Options, VariantOptions,\nOptionRules, Configurations,\nCatalogVariantSnapshots, Outbox, Inbox")]
        DB4[("auto360_inventory_db\nShowrooms, StaffShowrooms,\nInventoryVehicles, Transactions,\nVehicleReservations, Outbox, Inbox")]
        DB5[("auto360_sales_db\nQuotations, Orders, OrderItems,\nOrderStatusHistory, CustomerNotes,\nOrderSagaStates, Outbox, Inbox")]
        DB6[("auto360_payment_db\nPayments, Refunds,\nPaymentTransactions, Outbox, Inbox")]
        DB7[("auto360_appointment_db\nAppointmentSlots, Appointments,\nOutbox, Inbox")]
        DB8[("auto360_cms_db\n(Phase E)")]
        DB9[("auto360_notification_db\n(Phase E)")]
        DB10[("auto360_ai_db\n(Phase F optional)")]
        LEGACY[("AUTO360_DB\n[LEGACY PRESERVED]")]
    end

    S1["Identity.API"] --> DB1
    S2["Catalog.API"] --> DB2
    S3["Configurator.API"] --> DB3
    S4["Inventory.API"] --> DB4
    S5["Sales.API"] --> DB5
    S6["Payment.API"] --> DB6
    S7["Appointment.API"] --> DB7
    S8["Cms.API"] -.-> DB8
    S9["Notification.API"] -.-> DB9
    S10["AIAdvisor.API"] -.-> DB10
```

---

## 2. Quy chuẩn Bắt buộc Cho Mọi Service Database

1. **Cô lập tuyệt đối:** Mỗi Service sở hữu `DbContext` riêng, thư mục `Persistence/Migrations/` riêng, `UserSecretsId` riêng và Seeder idempotent riêng.
2. **Cấm truy cập chéo:** Không SQL JOIN giữa 2 database, không Foreign Key sang database khác, không dùng chung tài khoản `sa` trong vận hành lâu dài.
3. **Bắt buộc bảng Outbox & Inbox chuẩn trên từng Service:**
   - `OutboxMessages (Id UNIQUEIDENTIFIER PK, MessageId UNIQUEIDENTIFIER UNIQUE, EventType NVARCHAR(150), EventVersion NVARCHAR(16), CorrelationId NVARCHAR(100), PayloadJson NVARCHAR(MAX), OccurredAtUtc DATETIME2(7), ProcessedAtUtc DATETIME2(7) NULL, RetryCount INT, NextAttemptAtUtc DATETIME2(7), LastError NVARCHAR(1000) NULL)` — Index `(ProcessedAtUtc, NextAttemptAtUtc)`.
   - `ProcessedMessages (MessageId UNIQUEIDENTIFIER, ConsumerName NVARCHAR(150), ProcessedAtUtc DATETIME2(7))` — Composite PK `(MessageId, ConsumerName)`.
4. **Kiểu dữ liệu thống nhất:** `UNIQUEIDENTIFIER` (`Guid.CreateVersion7()`), `DECIMAL(19,2)` kèm `CHECK (>= 0)`, `NVARCHAR(n)`, `DATETIME2(7)` UTC, `ROWVERSION` cho bảng tranh chấp đồng thời, Filtered Unique Indexes (`WHERE [IsDeleted] = 0`).
