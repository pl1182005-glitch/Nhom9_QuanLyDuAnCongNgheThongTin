---
name: auto360-microservices
description: Use when designing, scaffolding, refactoring, or testing AUTO360 Microservices, Bounded Contexts, Database per Service, YARP API Gateway, RabbitMQ Integration Events, Transactional Outbox, Idempotent Consumers, Saga workflows, Resilience, Observability, Docker Compose, or Contract Testing
---

# AUTO360 Microservices Architecture

## Overview
AUTO360 operates as a **true Microservices Architecture** on ASP.NET Core (`.NET 10 LTS`), **YARP Reverse Proxy**, **RabbitMQ** (`RabbitMQ.Client` Apache-2.0), and **Database per Service on Microsoft SQL Server 2022**.

**Core principle:** Every service owns its Bounded Context, private SQL Server database, migrations, deployment unit, and authorization checks — never build a Distributed Monolith with shared databases or shared domain entities.

## Domain-Driven Design & Bounded Contexts (Database per Service)
| Service | Bounded Context & Responsibility | Dedicated SQL Server Database | Phase |
|---|---|---|---|
| **API Gateway** (`AUTO360.Gateway`) | YARP routing, JWT pre-validation, rate limiting, CORS, Correlation ID, health | None (stateless) | Core (B) |
| **Identity Service** | Registration, Login, JWT, Refresh Rotation, Users, Roles, Permissions, Dynamic RBAC, Lockout, Security Audit | `auto360_identity_db` | Core (B) |
| **Catalog Service** | Brands, Segments, BodyTypes, FuelTypes, CarModels, CarVariants, Specs, Media, Car3DAssets, Mesh/Material/Camera/Env presets | `auto360_catalog_db` | Core (B) |
| **Configurator Service** | OptionGroups, Options, VariantOptions, OptionRules, Compatibility Engine, Price Calculation, Configurations, My Garage, ShareCode + Catalog read-model | `auto360_configurator_db` | Core (C) |
| **Inventory Service** | Showrooms, StaffShowrooms, InventoryVehicles (VIN), InventoryTransactions, VehicleReservations (concurrency lock) | `auto360_inventory_db` | Business (D) |
| **Sales Service** | CRM, Quotations, Orders, OrderStatusHistory, CustomerNotes, Order Saga Orchestrator (snapshots) | `auto360_sales_db` | Business (D) |
| **Payment Service** | Sandbox Deposits, Payments, Refunds, Webhook Verification, Idempotency, Reconciliation | `auto360_payment_db` | Business (D) |
| **Appointment Service** | Test Drive & Consultation Slots, Bookings, Conflict Prevention, Staff Scheduling | `auto360_appointment_db` | Business (D) |
| **CMS Service** | Banners, Articles, Pages, Promotions, Media Library, Navigation Menu, SEO | `auto360_cms_db` | Extended (E) |
| **Notification Service** | In-app, SignalR, Email templates, Delivery history & retry | `auto360_notification_db` | Extended (E) |
| **AI Advisor Service** | Ollama local LLM grounded via authorized Service APIs / read models (never direct DB access) | `auto360_ai_db` (optional) | Extended (F) |

## Non-Negotiable Isolation Rules
- **Separate `DbContext`, Connection String, Migrations, and Seed Data per Service.**
- **Zero cross-database SQL JOINs, zero cross-database Foreign Keys, zero direct reads of another service's database.**
- **Zero shared Domain Entities across services** — cross-service data flows strictly through versioned DTOs and Integration Events (`AUTO360.BuildingBlocks.Contracts`).
- **Independent Deployment:** Every service has its own `Program.cs`, `.csproj`, `appsettings.json`, `Dockerfile`, `/health/live`, `/health/ready`, and independent test suite.

## API Gateway Pattern (`YARP`)
- Customer Portal & Admin Portal call **only** `AUTO360.Gateway`.
- Gateway owns routing (`/api/v1/*`), JWT signature validation, IP/User rate limiting, CORS, Correlation ID generation/forwarding, logging, and load balancing.
- Gateway contains **zero** business logic (no pricing, no reservation, no payment logic).
- Every downstream service **still validates JWT and enforces its own `[HasPermission]` / ownership / branch policies** (defense in depth).

## Event-Driven Architecture, Transactional Outbox & Idempotent Consumer
- **Library license rule:** Prefer `RabbitMQ.Client` (Apache-2.0/MPL-2.0) or MIT/Apache-2.0 OSS libraries; avoid MassTransit v9 commercial licensing unless explicitly licensed.
- **Versioned Integration Events:** Every event carries `MessageId` (Guid), `CorrelationId` (string), `OccurredAtUtc` (DateTime), `EventType`, and `Version` (`v1`). Never publish EF Core entities directly.
- **Transactional Outbox:** Persist business state changes AND `OutboxMessages` row inside the **same local SQL Server transaction**. A background worker polls pending rows with retry/backoff, publishes to RabbitMQ durable topic exchange (`auto360.events`), and marks `ProcessedAtUtc`.
- **Idempotent Consumer (Inbox):** Before handling any RabbitMQ delivery, insert `(MessageId, ConsumerName)` into the service's `ProcessedMessages` table (unique constraint). Duplicate deliveries acknowledge cleanly without repeating side effects.
- **Reliability Topology:** Durable queues, publisher confirms, bounded retry with exponential backoff, and Dead Letter Exchange/Queue (`*.dlx` / `*.dlq`) for poison messages.

## Saga Pattern & Eventual Consistency (No Distributed DB Transactions)
- **Order Saga (Sales Service orchestrator):**
  1. Configurator validates options & server-side price.
  2. Sales creates `Order (Pending)` + emits `VehicleReservationRequested`.
  3. Inventory locks VIN (`RowVersion` + Filtered Unique Index) → emits `VehicleReserved` or `VehicleReservationFailed`.
  4. On `VehicleReserved`, Sales emits `PaymentRequested` → Payment processes sandbox deposit (`Idempotency-Key`) → emits `PaymentSucceeded` or `PaymentFailed`.
  5. Sales transitions order (`Confirmed` / `Cancelled`); Inventory marks `Sold` or releases VIN (`VehicleReleased`).
- **Compensating Actions:** `PaymentFailed` or timeout → `VehicleReleased` + `OrderCancelled`; `VehicleReservationFailed` → `OrderCancelled` / prompt alternate VIN; late/duplicate payment → reconcile without duplicate orders.
- **Made-to-Order Flow:** Custom-built vehicles without stock VIN follow a pre-order path without requiring immediate VIN allocation.

## Synchronous Resilience, Service Discovery & Distributed Security
- **Synchronous HTTP:** Use `Typed HttpClient` + `Microsoft.Extensions.Http.Resilience` (Request Timeout, Exponential Retry for transient safe calls, Circuit Breaker), always propagate `X-Correlation-ID` and `CancellationToken`, and avoid deep synchronous call chains (>2 hops).
- **Service Discovery:** Configuration-driven service URLs via `appsettings` / Docker Compose DNS (`http://identity-api:8080`, `http://catalog-api:8080`) without Kubernetes overhead in initial phases.
- **Distributed Security:** Central Identity Service signs JWTs; each service verifies issuer/audience/signature/expiry independently; use scoped service credentials/headers for internal calls; never use one shared super-admin credential across services.

## Observability, Docker Compose & Contract Testing
- **Observability:** Serilog structured logging + `X-Correlation-ID` across Gateway → HTTP → RabbitMQ → Consumer + OpenTelemetry tracing/metrics (OTLP exporter → Jaeger/Collector) + `/health/live` & `/health/ready`.
- **Docker Compose:** Provide per-service `Dockerfile`s and `docker-compose.yml` with profiles (`infra`, `core`, `business`, `extended`) to protect laptop resources. SQL Server stays on the Windows host (never assume Windows Auth works from Linux containers; document `host.docker.internal` & explicit SQL auth opt-in).
- **Contract & Failure Testing:** Verify API contracts, Outbox recovery when RabbitMQ restarts, duplicate message idempotency, concurrent VIN reservation, Saga compensation, and zero cross-database queries.

## Common Mistakes & Red Flags
- **Sharing `Auto360DbContext` or pointing two services at the same SQL database:** Distributed Monolith violation.
- **Publishing to RabbitMQ directly inside a controller without an Outbox:** Causes dual-write data inconsistency on crash.
- **Checking JWT/RBAC only at API Gateway:** Breaks zero-trust internal security.
- **Using `sa` or committing SQL/RabbitMQ passwords into `docker-compose.yml` or source code.**
