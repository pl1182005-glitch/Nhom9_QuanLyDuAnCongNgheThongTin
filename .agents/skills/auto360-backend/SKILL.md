---
name: auto360-backend
description: Use when building ASP.NET Core .NET 10 Microservices endpoints, Application services, FluentValidation rules, Option Compatibility Engine, Order Saga, RabbitMQ Outbox/Consumers, YARP Gateway, or xUnit tests in AUTO360
---

# AUTO360 Backend (.NET 10 Microservices)

## Overview
AUTO360 Backend consists of independent **ASP.NET Core `.NET 10 LTS`** microservices behind **YARP API Gateway**, using EF Core `10.0.15`, ASP.NET Core Identity (in Identity Service), FluentValidation, Serilog, OpenTelemetry, `Microsoft.Extensions.Http.Resilience`, and `RabbitMQ.Client` (Apache-2.0).

**Core principle:** Each microservice is the single source of truth for its own Bounded Context, enforces its own validation and authorization, and integrates asynchronously via Transactional Outbox + versioned Integration Events.

## Mandatory Service Standards
1. **Route Versioning:** Expose `/api/v1/{resource}` cleanly routed through `AUTO360.Gateway`.
2. **DTO & Validation Boundary:** Never bind EF Core entities directly in controllers or publish EF entities as Integration Events. Validate commands with `FluentValidation`.
3. **Consistent Error Responses:** Map Domain/Application/Concurrency errors to RFC 7807 `ProblemDetails` via shared `BuildingBlocks.Web` `GlobalExceptionHandler`.
4. **Pagination & Query Hygiene:** Paginate lists (`page`, `pageSize <= 100`), use `AsNoTracking()` + DTO `.Select()` projections, and pass `CancellationToken` everywhere.
5. **Transactional Outbox & Idempotent Consumer:** Any state change emitting an Integration Event writes to `OutboxMessages` in the same SQL transaction; every consumer deduplicates `MessageId` via `ProcessedMessages`.
6. **Resilient Sync Calls:** Use `Typed HttpClient` + `AddStandardResilienceHandler()` (timeout, retry on transient safe failures, circuit breaker) and forward `X-Correlation-ID`.
7. **Health Probes:** Every service exposes `/health/live` (liveness) and `/health/ready` (DB/dependency readiness).

## Verified OSS NuGet Pinning (.NET 10 LTS)
- EF Core / Identity / JwtBearer / OpenApi / Mvc.Testing: **`10.0.15`** (do not install `11.0.0` targeting .NET 11)
- `Yarp.ReverseProxy`: **`2.3.0`** (MIT)
- `RabbitMQ.Client`: **`7.3.0`** (Apache-2.0 OR MPL-2.0 — **avoid MassTransit v9 commercial license**)
- `FluentValidation.DependencyInjectionExtensions`: `12.2.0` | `Serilog.AspNetCore`: `10.0.0` | `Swashbuckle.AspNetCore`: `10.3.1`
- `Microsoft.Extensions.Http.Resilience` + `OpenTelemetry.*` (MIT / Apache-2.0)

## Common Mistakes & Red Flags
- **Calling `DbContext` directly from API controllers** instead of service/query handlers.
- **Publishing RabbitMQ messages outside a Transactional Outbox.**
- **Trusting frontend prices, roles, or unverified gateway-only auth.**
- **Mutating historical order/quotation snapshots when Catalog prices change.**
