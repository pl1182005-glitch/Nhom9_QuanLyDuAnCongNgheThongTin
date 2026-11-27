---
name: auto360-performance
description: Use when optimizing WebGL/Three.js frame rate, bundle splitting, lazy loading, per-service SQL Server indexing, API Gateway latency, RabbitMQ throughput, or Docker Compose resource usage for AUTO360 on RTX 3050 4GB laptops
---

# AUTO360 Performance Engineering

## Overview
AUTO360 balances cinematic 3D rendering with responsive distributed backend latency on developer laptops (RTX 3050 4GB VRAM) through strict lazy loading, per-service database tuning, asynchronous messaging, and selective Docker Compose profiles.

**Core principle:** Never load heavy 3D assets eagerly, avoid chatty cross-service HTTP chains, and never claim FPS or latency targets without measuring them.

## Frontend & 3D Optimization
- **Code Splitting:** Separate `three`, `@react-three/*`, `gsap`/`motion`, and `antd` chunks via Vite `manualChunks` + route `React.lazy`. Homepage never downloads Three.js.
- **VRAM Protection:** Dispose geometries/materials/textures on vehicle switch (`disposeResources`), keep `Low`/`Medium`/`High` quality tiers, and avoid allocations inside `useFrame`.
- **Client Caching:** Use TanStack Query `staleTime` + `300ms` search debounce for Gateway reads.

## Microservices, SQL Server & Laptop Resource Optimization
- **Avoid Chatty Sync Chains:** Use local read-models synced via RabbitMQ Integration Events (e.g., Configurator caches variant base price updates from `CarPriceChangedV1`) instead of cascading synchronous HTTP fan-outs.
- **Per-Service SQL Indexing:** Maintain covering `INCLUDE` indexes, filtered soft-delete unique indexes, `DESC` timestamp indexes, `AsNoTracking()`, and server-side pagination per database.
- **Outbox Batching:** Poll `OutboxMessages` in bounded batches (e.g., 50 rows) with indexed `WHERE ProcessedAtUtc IS NULL AND NextAttemptAtUtc <= SYSUTCDATETIME()`.
- **Docker Compose Profiles:** Group containers into `infra`, `core`, `business`, and `extended` profiles so developers never exhaust laptop RAM/CPU running unneeded extended services simultaneously.
