# System Architecture – AUTO360 (Microservices Edition)

> **Kiến trúc chính thức:** True Microservices Architecture (thay thế hoàn toàn kiến trúc Modular Monolith / Single Database trước đó)  
> **API Gateway:** `AUTO360.Gateway` (YARP Reverse Proxy)  
> **Backend:** ASP.NET Core Web API (`.NET 10 LTS`)  
> **Persistence:** Database per Service trên Microsoft SQL Server 2022 (`auto360_*_db`)  
> **Messaging:** RabbitMQ (`RabbitMQ.Client` 7.x – Apache-2.0) + Transactional Outbox + Idempotent Consumer  
> **Frontend:** Dual SPA (`frontend/customer` + `frontend/admin`) giao tiếp 100% qua API Gateway

---

## 1. Sơ đồ Ngữ cảnh Hệ thống (C4 – System Context Diagram)

```mermaid
flowchart TB
    Guest["Khách vãng lai (Guest)\nKhám phá xe & 3D Studio"]
    Customer["Khách hàng (Customer)\nCấu hình 3D, My Garage, Lái thử, Đặt cọc"]
    Staff["Đội ngũ Showroom & Quản trị\nSuperAdmin, Manager, Sales, Inventory,\nAccountant, Marketing, 3D Manager"]

    AUTO360[["Hệ thống AUTO360\nPremium Automotive Digital Showroom\n& 3D Car Configurator (Microservices)"]]

    SQL[("Microsoft SQL Server 2022\nDatabase per Service\n(auto360_*_db)")]
    RMQ[("RabbitMQ\nEvent Broker\n(Topic Exchange + DLQ)")]
    Sandbox["Mock Sandbox Payment Gateway\n(Mô phỏng thanh toán đồ án)"]
    Ollama["Ollama Local LLM\n(Phase F – Optional RTX 3050)"]
    OTel["OpenTelemetry / Jaeger\n(Distributed Tracing)"]

    Guest -->|HTTPS| AUTO360
    Customer -->|HTTPS + WebSocket| AUTO360
    Staff -->|HTTPS /admin| AUTO360
    AUTO360 --> SQL
    AUTO360 --> RMQ
    AUTO360 --> Sandbox
    AUTO360 -.->|Read-only Grounded API| Ollama
    AUTO360 -.->|OTLP Traces & Metrics| OTel
```

---

## 2. Sơ đồ Container (C4 – Container Diagram)

```mermaid
flowchart LR
    subgraph Clients["Frontend SPAs"]
        CP["Customer Portal\nReact 19 + Vite + R3F/Three.js\nGSAP + Tailwind 4 (:5173)"]
        AP["Admin Portal (/admin)\nReact 19 + Vite + Ant Design 6\nRecharts (:5174)"]
    end

    GW["AUTO360.Gateway\nYARP Reverse Proxy (:5000)\nJWT · Rate Limit · CORS · Correlation ID"]

    subgraph CoreServices["Core Microservices"]
        ID["Identity Service (:5011)\nauto360_identity_db"]
        CAT["Catalog Service (:5012)\nauto360_catalog_db\n+ /storage 3D Assets"]
        CFG["Configurator Service (:5013)\nauto360_configurator_db"]
    end

    subgraph BusinessServices["Business Microservices"]
        INV["Inventory Service (:5014)\nauto360_inventory_db"]
        SLS["Sales Service (:5015)\nOrder Saga\nauto360_sales_db"]
        PAY["Payment Service (:5016)\nauto360_payment_db"]
        APT["Appointment Service (:5017)\nauto360_appointment_db"]
    end

    subgraph ExtendedServices["Extended Microservices"]
        CMS["CMS Service (:5018)\nauto360_cms_db"]
        NTF["Notification Service (:5019)\nSignalR + auto360_notification_db"]
        AI["AI Advisor Service (:5020)\nOllama + auto360_ai_db"]
    end

    RMQ[("RabbitMQ Broker\nauto360.events + DLQ")]

    CP --> GW
    AP --> GW
    GW --> ID & CAT & CFG & INV & SLS & PAY & APT & CMS & NTF & AI

    ID <--> RMQ
    CAT <--> RMQ
    CFG <--> RMQ
    INV <--> RMQ
    SLS <--> RMQ
    PAY <--> RMQ
    APT <--> RMQ
    NTF <--> RMQ
    AI -.->|Authorized HTTP API| CAT
    AI -.->|Authorized HTTP API| CFG
```

---

## 3. Tài liệu Kiến trúc Chi tiết Liên kết

Toàn bộ chi tiết kiến trúc Microservices được phân tách rõ ràng tại:
- Kiến trúc & Triển khai: [MICROSERVICES_ARCHITECTURE.md](MICROSERVICES_ARCHITECTURE.md) · [DOCKER_GUIDE.md](DOCKER_GUIDE.md) · [OBSERVABILITY.md](OBSERVABILITY.md)
- Chuyển đổi từ Monolith: [MICROSERVICES_MIGRATION_PLAN.md](MICROSERVICES_MIGRATION_PLAN.md)
- Ranh giới & Danh mục Service: [SERVICE_BOUNDARIES.md](SERVICE_BOUNDARIES.md) · [SERVICE_CATALOG.md](SERVICE_CATALOG.md)
- CSDL từng Service: [DATABASE_PER_SERVICE.md](DATABASE_PER_SERVICE.md) · [ERD.md](ERD.md) · [DATA_DICTIONARY.md](DATA_DICTIONARY.md)
- Cổng API, Giao tiếp, Sự kiện & Saga: [API_GATEWAY.md](API_GATEWAY.md) · [SERVICE_COMMUNICATION.md](SERVICE_COMMUNICATION.md) · [EVENT_CATALOG.md](EVENT_CATALOG.md) · [SAGA_WORKFLOW.md](SAGA_WORKFLOW.md)
- Bảo mật phân tán: [SECURITY_ARCHITECTURE.md](SECURITY_ARCHITECTURE.md)
