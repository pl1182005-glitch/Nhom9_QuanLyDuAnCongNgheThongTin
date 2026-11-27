# Service Communication Architecture – AUTO360

> Kết hợp **Resilient Synchronous HTTP** (cho truy vấn tức thời / xác thực ngắn ≤ 1 hop) và **Asynchronous Event-Driven Messaging qua RabbitMQ** (cho đồng bộ read model, Saga đặt xe và thông báo).

---

## 1. Synchronous Communication (HTTP REST + `.NET` Resilience)
- **Typed `HttpClient`** cấu hình `AddStandardResilienceHandler()` (`Microsoft.Extensions.Http.Resilience 10.11.1`, MIT):
  - **Attempt Timeout:** `5s` | **Total Request Timeout:** `15s`.
  - **Retry:** tối đa 3 lần (exponential backoff + jitter) **chỉ** cho lỗi tạm thời (`5xx`, `408`, network timeout) trên thao tác an toàn/idempotent.
  - **Circuit Breaker:** mở mạch trong `30s` khi tỷ lệ lỗi ≥ 50% (tối thiểu 10 request trong cửa sổ `30s`).
- **Header Propagation:** Tự động chuyển tiếp `X-Correlation-ID`, `traceparent` (W3C OpenTelemetry), `Authorization` hoặc Scoped Service Credential (`X-Service-Auth`).
- **CancellationToken:** Luôn truyền xuyên suốt từ Controller → Service → `HttpClient` / EF Core.

---

## 2. Asynchronous Event-Driven Communication (RabbitMQ + Outbox/Inbox)

```mermaid
flowchart LR
    subgraph Producer["Producer Microservice (e.g. Catalog.API)"]
        PApp["Application Service"]
        PDB[("Service SQL DB\nBusiness Tables +\nOutboxMessages")]
        PWorker["OutboxBackgroundWorker\n(Poll -> Publish -> Mark Processed)"]
        PApp -->|Single Local SQL TX| PDB
        PWorker -->|Batch Poll| PDB
    end

    subgraph Broker["RabbitMQ Broker"]
        EX{{"Topic Exchange\nauto360.events (durable)"}}
        Q1[["Durable Queue\nconfigurator.catalog-events"]]
        DLX{{"Dead-Letter Exchange\nauto360.dlx"}}
        DLQ[["Dead-Letter Queue\nconfigurator.catalog-events.dlq"]]
        EX -->|Routing Key: catalog.car-price-changed.v1| Q1
        Q1 -.->|Max Retry Exhausted| DLX --> DLQ
    end

    subgraph Consumer["Consumer Microservice (e.g. Configurator.API)"]
        CCons["RabbitMQ Consumer"]
        CDB[("Service SQL DB\nProcessedMessages (Inbox) +\nCatalogVariantSnapshots")]
        CCons -->|Check/Insert MessageId + Update ReadModel in TX| CDB
    end

    PWorker -->|AMQP Publish + CorrelationId| EX
    Q1 -->|Manual ACK / NACK| CCons
```

---

## 3. Sequence Diagram – Đăng nhập qua API Gateway

```mermaid
sequenceDiagram
    actor User as Khách hàng / Admin
    participant SPA as Customer / Admin SPA
    participant GW as AUTO360.Gateway (YARP)
    participant ID as Identity.API
    participant IDDB as auto360_identity_db

    User->>SPA: Nhập Email & Mật khẩu
    SPA->>GW: POST /api/v1/auth/login
    GW->>GW: Gắn X-Correlation-ID + Check Rate Limit
    GW->>ID: Forward POST /api/v1/auth/login (+ X-Correlation-ID)
    ID->>IDDB: Verify User + PasswordHash + Lockout
    ID->>IDDB: Load Roles, Permissions, Showrooms
    ID->>IDDB: Lưu RefreshToken (SHA-256 hash + TokenFamilyId) + AuditLog
    ID-->>GW: 200 OK (JWT Access Token 15m + Set-Cookie HttpOnly RT + XSRF-TOKEN)
    GW-->>SPA: 200 OK (+ X-Correlation-ID)
    SPA->>SPA: Lưu Access Token trong Zustand RAM (không lưu localStorage)
```

---

## 4. Sequence Diagram – Cấu hình Xe 3D & Cập nhật Giá

```mermaid
sequenceDiagram
    actor Customer as Khách hàng
    participant SPA as Customer Portal (3D Studio)
    participant GW as AUTO360.Gateway
    participant CAT as Catalog.API
    participant CFG as Configurator.API
    participant RMQ as RabbitMQ (auto360.events)

    Note over CAT,RMQ: Đồng bộ nền khi Admin đổi giá phiên bản xe
    CAT->>RMQ: Outbox publish CarPriceChangedV1 (VariantId, NewBasePrice)
    RMQ->>CFG: Deliver CarPriceChangedV1
    CFG->>CFG: Kiểm tra ProcessedMessages (Idempotent) & cập nhật CatalogVariantSnapshots

    Note over Customer,CFG: Khách hàng cấu hình xe 3D
    Customer->>SPA: Mở /configure/:variantId
    SPA->>GW: GET /api/v1/assets3d/variant/{id} & /api/v1/options/variant/{id}
    GW->>CAT: Forward Asset 3D metadata + GLB
    GW->>CFG: Forward OptionGroups, Options, OptionRules
    Customer->>SPA: Chọn màu sơn / mâm / gói trang bị
    SPA->>SPA: Nội suy màu mượt 3D (useFrame, không tải lại GLB)
    SPA->>GW: POST /api/v1/configurations/validate
    GW->>CFG: Forward Validate & Calculate (server-side)
    CFG-->>SPA: 200 OK (Valid, Conflicts, GrandTotal VND)
```

---

## 5. Sequence Diagram – Giữ xe VIN & Đặt cọc (Order Saga)

```mermaid
sequenceDiagram
    actor Customer as Khách hàng
    participant GW as AUTO360.Gateway
    participant SLS as Sales.API (Order Saga)
    participant CFG as Configurator.API
    participant RMQ as RabbitMQ
    participant INV as Inventory.API
    participant PAY as Payment.API
    participant NTF as Notification.API

    Customer->>GW: POST /api/v1/orders (VariantId, SelectedOptionIds, ShowroomId, VIN?)
    GW->>SLS: Forward (+ JWT + X-Correlation-ID)
    SLS->>CFG: Resilient HTTP POST /api/v1/configurations/validate
    CFG-->>SLS: Verified Options & Server-Calculated GrandTotal
    SLS->>SLS: TX: Lưu Order (Pending) + Snapshot + Outbox(VehicleReservationRequestedV1)
    SLS-->>Customer: 201 Created (OrderCode, Status=Pending)

    SLS->>RMQ: Publish VehicleReservationRequestedV1
    RMQ->>INV: Deliver VehicleReservationRequestedV1
    INV->>INV: TX + RowVersion + UX_ActiveVIN: Lock InventoryVehicle
    alt Giữ xe thành công
        INV->>RMQ: Outbox publish VehicleReservedV1
        RMQ->>SLS: Deliver VehicleReservedV1
        SLS->>RMQ: Outbox publish PaymentRequestedV1
        Customer->>GW: POST /api/v1/payments/deposit (Header: Idempotency-Key)
        GW->>PAY: Forward Sandbox Deposit
        PAY->>PAY: TX: Check Idempotency-Key + Process Mock Sandbox
        alt Thanh toán thành công
            PAY->>RMQ: Outbox publish PaymentSucceededV1
            RMQ->>SLS: Order -> Confirmed / DepositPaid + Outbox(OrderConfirmedV1)
            RMQ->>INV: VehicleReservation -> Converted, VIN -> Sold/Allocated
            RMQ->>NTF: SignalR Push thông báo cho Khách hàng
        else Thanh toán thất bại / Hết hạn
            PAY->>RMQ: Outbox publish PaymentFailedV1
            RMQ->>SLS: Compensate: Order -> Cancelled + Outbox(OrderCancelledV1)
            RMQ->>INV: Compensate: Release VIN -> Available + Outbox(VehicleReleasedV1)
        end
    else Xe đã bị khách khác giữ (Concurrency / Out of Stock)
        INV->>RMQ: Outbox publish VehicleReservationFailedV1
        RMQ->>SLS: Compensate: Order -> Cancelled / Yêu cầu chọn xe khác
    end
```
