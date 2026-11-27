# Microservices Architecture – AUTO360

> **Trạng thái:** Kiến trúc chính thức (Phase A – Architecture Migration)  
> **Nguyên tắc vàng:** Độc lập triển khai – Database per Service – Giao tiếp bất đồng bộ tin cậy (Transactional Outbox + Idempotent Consumer) – Zero-Trust per Service – Không xây Distributed Monolith.

---

## 1. Sơ đồ Kiến trúc Microservices Đầy đủ

```mermaid
flowchart TB
    Client["Customer Portal (:5173) & Admin Portal (:5174)"] --> GW

    subgraph Edge["API Gateway Layer"]
        GW["AUTO360.Gateway (YARP :5000)\nRouting · JWT Pre-Check · Partitioned Rate Limit\nCORS · Correlation ID · OTel · Health"]
    end

    subgraph VerticalSlice["Phase B – Core Vertical Slice"]
        ID["Identity Service (:5011)\nAuth · JWT · Refresh Rotation · Dynamic RBAC"]
        CAT["Catalog Service (:5012)\nBrands · Cars · Variants · 3D Asset Metadata"]
        IDDB[("auto360_identity_db\n+ Outbox/Inbox")]
        CATDB[("auto360_catalog_db\n+ Outbox/Inbox")]
        ID --> IDDB
        CAT --> CATDB
    end

    subgraph PhaseC["Phase C – Configurator"]
        CFG["Configurator Service (:5013)\nOptions · Compatibility Engine · Price Calc · Garage"]
        CFGDB[("auto360_configurator_db\n+ Catalog Read Model")]
        CFG --> CFGDB
    end

    subgraph PhaseD["Phase D – Business Services & Order Saga"]
        INV["Inventory Service (:5014)\nShowrooms · VIN · Reservations"]
        SLS["Sales Service (:5015)\nCRM · Quotes · Orders · Saga Orchestrator"]
        PAY["Payment Service (:5016)\nSandbox Deposit · Refunds · Idempotency"]
        APT["Appointment Service (:5017)\nSlots · Test Drive Booking"]
        INV --> INVDB[("auto360_inventory_db")]
        SLS --> SLSDB[("auto360_sales_db")]
        PAY --> PAYDB[("auto360_payment_db")]
        APT --> APTDB[("auto360_appointment_db")]
    end

    subgraph PhaseEF["Phase E/F – Extended Services"]
        CMS["CMS Service (:5018)"] --> CMSDB[("auto360_cms_db")]
        NTF["Notification Service (:5019)"] --> NTFDB[("auto360_notification_db")]
        AI["AI Advisor (:5020)\nOllama RTX 3050"] --> AIDB[("auto360_ai_db")]
    end

    Broker[["RabbitMQ Event Bus\nExchange: auto360.events (topic, durable)\nPer-Service Queues + *.dlx / *.dlq"]]

    GW --> ID & CAT & CFG & INV & SLS & PAY & APT & CMS & NTF & AI
    ID <--> Broker
    CAT <--> Broker
    CFG <--> Broker
    INV <--> Broker
    SLS <--> Broker
    PAY <--> Broker
    APT <--> Broker
    NTF <--> Broker
```

---

## 2. Sơ đồ Triển khai (Deployment Diagram – Dual Mode)

Hỗ trợ song song 2 chế độ vận hành cho laptop RTX 3050 (không dùng Kubernetes ở giai đoạn đầu):

```mermaid
flowchart TB
    subgraph HostWindows["Windows Developer Host (LAPTOP-89PPR49Q)"]
        SQLHost[("Microsoft SQL Server 2022 (Native)\nPort 1433\nauto360_identity_db\nauto360_catalog_db\nauto360_configurator_db\nauto360_inventory_db\nauto360_sales_db\nauto360_payment_db\nauto360_appointment_db\n(Legacy AUTO360_DB preserved)")]
        StorageHost[("Local Storage / Volume\nstorage/models, textures, hdri, images")]
        OllamaHost["Ollama Local Runtime (GPU RTX 3050)"]

        subgraph LocalMode["Mode 1: Local Development (dotnet run + npm run dev)"]
            DotnetServices["Gateway :5000 · Identity :5011 · Catalog :5012 ..."]
            ViteApps["Customer :5173 · Admin :5174"]
        end

        subgraph DockerMode["Mode 2: Docker Compose (Profiles: infra / core / business / extended)"]
            RMQContainer["RabbitMQ + Management (:5672, :15672)"]
            JaegerContainer["Jaeger All-in-One (:16686, OTLP :4317)"]
            RedisContainer["Redis (:6379, optional)"]
            AppContainers["Containerized Microservices\n(SQL via host.docker.internal)"]
        end
    end

    DotnetServices -->|Windows Auth| SQLHost
    DotnetServices --> StorageHost
    DotnetServices -.->|AMQP :5672| RMQContainer
    AppContainers -.->|Explicit SQL Auth via .env| SQLHost
    AppContainers --> RMQContainer
    AppContainers --> JaegerContainer
```

---

## 3. Quyết định Kiến trúc Trọng yếu (Architecture Decision Records – ADR)

### ADR-001: Chọn `RabbitMQ.Client 7.3.0` (Apache-2.0/MPL-2.0) thay vì MassTransit v9
- **Bối cảnh:** Yêu cầu Section 4 bắt buộc kiểm tra giấy phép trước khi chọn thư viện messaging.
- **Kết quả kiểm tra NuGet ngày `2026-11-27`:**
  - `MassTransit.RabbitMQ 9.3.0` chuyển sang giấy phép thương mại (`https://massient.com/license`).
  - `RabbitMQ.Client 7.3.0` dùng giấy phép mã nguồn mở chuẩn OSI (**`Apache-2.0 OR MPL-2.0`**).
  - `Yarp.ReverseProxy 2.3.0` (**MIT**), `OpenTelemetry.* 1.21.0` (**Apache-2.0**), `Microsoft.Extensions.Http.Resilience` (**MIT**).
- **Quyết định:** Xây dựng `AUTO360.BuildingBlocks.Messaging` trực tiếp trên **`RabbitMQ.Client 7.3.0` (Apache-2.0)** kèm Transactional Outbox, Inbox `ProcessedMessages`, Retry exponential backoff và Dead-Letter Queue (`*.dlx`/`*.dlq`). Đảm bảo 100% giấy phép mở, kiểm soát hoàn toàn hành vi lỗi và tối ưu cho kiểm thử tự động & bảo vệ đồ án.

### ADR-002: `BuildingBlocks` thuần kỹ thuật, Zero Shared Domain/DbContext
- `BuildingBlocks.Contracts`: Chỉ chứa bản ghi Integration Events bất biến có version (`v1`) — tuyệt đối không chứa EF Core Entity.
- `BuildingBlocks.Messaging`: Chỉ chứa Outbox/Inbox entity + RabbitMQ publisher/consumer abstractions.
- `BuildingBlocks.Security`: Chỉ chứa cấu hình JWT Bearer + `[HasPermission]` attribute/handler + `PermissionCodes`/`RoleNames`.
- `BuildingBlocks.Observability`: Chỉ chứa Serilog + Correlation ID middleware + OpenTelemetry setup.
- `BuildingBlocks.Web`: Chỉ chứa `GlobalExceptionHandler` (RFC 7807), Security Headers, `PagedResult<T>` và HTTP Resilience helper.

### ADR-003: Bảo toàn `AUTO360_DB` & Legacy Phase 1
- Giữ nguyên toàn bộ database `AUTO360_DB` trên `LAPTOP-89PPR49Q` và mã nguồn Modular Monolith cũ trong Git tag `v0.2.0-monolith-checkpoint` + thư mục `backend/legacy/` cho đến khi chuyển đổi Microservices được kiểm chứng hoàn tất và người dùng chấp thuận dọn bỏ.
