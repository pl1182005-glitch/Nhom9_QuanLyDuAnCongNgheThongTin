---
name: auto360-architecture
description: Use when designing, scaffolding, or refactoring modules, layers, boundaries, folder structure, or cross-cutting flows in AUTO360 across ASP.NET Core Microservices, YARP API Gateway, and Dual-SPA React frontends
---

# AUTO360 Architecture

## Overview
AUTO360 uses a **Microservices Architecture** on ASP.NET Core (`.NET 10 LTS`) fronted by **AUTO360.Gateway (YARP)**, communicating via resilient HTTP and **RabbitMQ** Integration Events with **Database per Service** on **Microsoft SQL Server 2022**, paired with two independent React + Vite SPAs (`frontend/customer`, `frontend/admin`).

**Core principle:** Enforce strict Bounded Context isolation per service, keep `BuildingBlocks` strictly technical (zero business logic / zero shared `DbContext`), and keep Clean Architecture inside complex services.

## Repository Structure
```
backend/
├── AUTO360.sln
├── src/
│   ├── ApiGateway/AUTO360.Gateway/
│   ├── BuildingBlocks/            # Contracts, Messaging, Security, Observability, Web ONLY
│   └── Services/
│       ├── Identity/              # auto360_identity_db
│       ├── Catalog/               # auto360_catalog_db
│       ├── Configurator/          # auto360_configurator_db
│       ├── Inventory/             # auto360_inventory_db
│       ├── Sales/                 # auto360_sales_db
│       ├── Payment/               # auto360_payment_db
│       ├── Appointment/           # auto360_appointment_db
│       ├── CMS/                   # auto360_cms_db (extended)
│       ├── Notification/          # auto360_notification_db (extended)
│       └── AIAdvisor/             # auto360_ai_db (optional, extended)
├── legacy/                        # Preserved Phase 1 Modular Monolith reference (non-active)
└── tests/
```

## Layer & Boundary Rules
| Component | Allowed Dependencies | Never Contains |
|---|---|---|
| `BuildingBlocks.*` | Technical abstractions only (Messaging, Contracts, JWT, OTel, ProblemDetails) | Business logic, Domain entities, Shared `DbContext` |
| `AUTO360.Gateway` | YARP, JWT validation, Rate Limiter, OTel | Pricing, reservation, payment, or business DB access |
| `Services/{Name}` | Its own private `DbContext`, `BuildingBlocks.*`, versioned contracts | References to another service's `DbContext`, Entities, or SQL database |
| `frontend/customer` & `frontend/admin` | `AUTO360.Gateway` (`/api/v1/*`) | Direct downstream DB access, hardcoded business catalogs |

## Naming & Language Contract
- **UI copy:** Vietnamese by default (structured for English extensibility).
- **Code, Entities, SQL Tables, DTOs, Events, REST routes:** Consistent English.

## Common Mistakes & Red Flags
- **Re-introducing a single shared `DbContext` or cross-service SQL JOIN.**
- **Bypassing `AUTO360.Gateway` from Customer/Admin portals.**
- **Replacing SQL Server with SQLite/PostgreSQL/MongoDB/Firebase/Supabase.**
- **Over-engineering Kubernetes before local Docker Compose & vertical slices pass.**
