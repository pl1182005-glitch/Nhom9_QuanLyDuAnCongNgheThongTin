---
name: auto360-sql-server
description: Use when designing per-service entities, EF Core Fluent API configurations, isolated migrations, outbox/inbox tables, indexes, concurrency control, transactions, or seed scripts for AUTO360 Microservices on Microsoft SQL Server 2022
---

# AUTO360 SQL Server – Database per Service

## Overview
AUTO360 follows **Database per Service** on **Microsoft SQL Server 2022** using isolated EF Core 10 `DbContext`s, independent migrations, and per-service idempotent seeders.

**Core principle:** Each microservice owns a dedicated SQL Server database — zero shared business `DbContext`, zero cross-database SQL JOINs, and zero cross-database Foreign Keys.

## Dedicated Service Databases
- Core: `auto360_identity_db`, `auto360_catalog_db`, `auto360_configurator_db`, `auto360_inventory_db`, `auto360_sales_db`, `auto360_payment_db`, `auto360_appointment_db`
- Extended (created when implemented): `auto360_cms_db`, `auto360_notification_db`, `auto360_ai_db`
- Legacy preserved: `AUTO360_DB` (Phase 1 Modular Monolith — **keep untouched** until migration is verified and user approves removal).

## Environment Connection Rule (Zero Secrets in Repo)
- Local development uses Windows SQL Server 2022 (`Server=LAPTOP-89PPR49Q` / `localhost`, Windows Authentication `Trusted_Connection=True;TrustServerCertificate=True;`), always naming the target database explicitly (`Database=auto360_*_db`).
- Store connection strings strictly in each service's `.NET User Secrets` or environment variables — never commit passwords, never use `sa` for long-term operations, and never touch unrelated databases.
- For Linux Docker containers connecting to host SQL Server (`host.docker.internal`), never assume Windows Authentication works; require explicit opt-in SQL login via `.env` (git-ignored).

## Mandatory Schema Standards (Per Service)
| Concern | Required Implementation |
|---|---|
| **Primary Keys** | `Guid.CreateVersion7()` for entities; `bigint IDENTITY(1,1)` for append-only logs (`AuditLogs`, `OrderStatusHistory`, `InventoryTransactions`). |
| **Currency & Time** | `DECIMAL(19, 2)` + `CHECK (>= 0)`; `DATETIME2(7)` strictly in **UTC**. |
| **Soft Delete & Indexes** | `ISoftDeletable` + global query filter + Filtered Unique Index (`WHERE [IsDeleted] = 0`); covering `INCLUDE` and `DESC` timestamp indexes where queried. |
| **Concurrency** | `RowVersion` (`IsRowVersion()`) + local SQL transaction on contested entities (`InventoryVehicles`, `VehicleReservations`, `AppointmentSlots`, `Orders`, `Payments`). |
| **Messaging Tables** | Every event-producing/consuming service includes `OutboxMessages` (indexed on `ProcessedAtUtc`, `NextAttemptAtUtc`) and `ProcessedMessages` (`UNIQUE (MessageId, ConsumerName)`). |
| **Foreign Keys** | Internal FKs only; default `Restrict` to prevent SQL Server multiple cascade paths while preserving Identity & owned-collection `Cascade`. |

## Common Mistakes & Red Flags
- **Adding a Foreign Key or SQL JOIN across two service databases.**
- **Running `DROP DATABASE` on `AUTO360_DB` or unrelated databases without explicit user approval.**
- **Forgetting per-record idempotency checks in service seeders.**
