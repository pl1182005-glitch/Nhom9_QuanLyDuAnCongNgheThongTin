# AUTO360 – Project Progress Tracker

> Tài liệu này được cập nhật sau mỗi phase phát triển.

---

## Trạng thái Tổng thể: **Hoàn tất Phase A & Phase B – Microservices Core Vertical Slice (Sẵn sàng chuyển Phase C – Configurator Service & 3D Showroom UI)**

### 1. Đã hoàn thành (Completed)

#### Phase 0 – Planning & Technical Validation
- Khảo sát môi trường (`.NET 10.0.301 LTS`, `dotnet-ef 10.0.8`, `Node.js v24.14.0`, `SQL Server 2022 Developer`, `RTX 3050 4GB`, `Git 2.54.0`, `Ollama client 0.40.16`).
- Xây dựng & kiểm chứng **3D GLB Color Interpolation POC** (`poc/3d-color-poc/`, `storage/models/poc-coupe.glb` — `7/7` Vitest PASS, build 0 lỗi).

#### Phase 1 – Legacy Modular Monolith Baseline (Bảo toàn tại Checkpoint)
- Đã hoàn tất và lưu checkpoint Git **`v0.2.0-monolith-checkpoint`** (`d47b017`).
- Bảo toàn toàn bộ mã nguồn cũ trong `backend/legacy/` và database `AUTO360_DB` (57 bảng) trên `LAPTOP-89PPR49Q` để tham chiếu nghiệp vụ mà không xóa bỏ.

#### Phase A – Microservices Architecture Migration & Documentation
- Kiểm tra toàn bộ 22 Skills gốc + nâng cấp/bổ sung **8 Custom Skills chuyên biệt** (`auto360-microservices` mới cùng `auto360-architecture`, `auto360-backend`, `auto360-sql-server`, `auto360-security`, `auto360-performance`, `auto360-threejs`, `auto360-animation` — tổng **30 Skills**, đã loại bỏ xung đột Modular Monolith / Single DB).
- Hoàn thiện trọn bộ tài liệu kiến trúc Microservices trong `docs/`: `MICROSERVICES_ARCHITECTURE.md`, `MICROSERVICES_MIGRATION_PLAN.md`, `SERVICE_BOUNDARIES.md`, `SERVICE_CATALOG.md`, `DATABASE_PER_SERVICE.md`, `API_GATEWAY.md`, `SERVICE_COMMUNICATION.md`, `EVENT_CATALOG.md`, `SAGA_WORKFLOW.md`, `SECURITY_ARCHITECTURE.md`, `DOCKER_GUIDE.md`, `OBSERVABILITY.md`, `ARCHITECTURE.md`, `ERD.md`, `TEST_PLAN.md`, `DATA_DICTIONARY.md`, `DEPLOYMENT_GUIDE.md`.
- **ADR-001 (License Governance):** Loại bỏ `MassTransit.RabbitMQ 9.3.0` (commercial license) và chọn **`RabbitMQ.Client 7.3.0` (`Apache-2.0 OR MPL-2.0`)** + **`Yarp.ReverseProxy 2.3.0` (`MIT`)** + **`Microsoft.Extensions.Http.Resilience 10.11.1` (`MIT`)** + **`OpenTelemetry 1.21.0` (`Apache-2.0`)**.

#### Phase B – Core Microservices Vertical Slice (Gateway + Identity + Catalog + Frontends)
- **5 Technical BuildingBlocks (`backend/src/BuildingBlocks/`):**
  - `AUTO360.BuildingBlocks.Contracts`: Envelope & 22 versioned v1 Integration Events.
  - `AUTO360.BuildingBlocks.Security`: JWT Bearer validation (kiểm tra >= 32 bytes UTF-8 & chặn `CHANGE_ME`), `[HasPermission]`, `PermissionPolicyProvider`, `PermissionAuthorizationHandler`, `ICurrentUserContext`.
  - `AUTO360.BuildingBlocks.Observability`: Serilog (multi-host safe `preserveStaticLogger: true`), OpenTelemetry Tracing/Metrics OTLP, `CorrelationIdMiddleware` (regex allowlist + ghi header cho YARP forwarding).
  - `AUTO360.BuildingBlocks.Web`: RFC 7807 `GlobalExceptionHandler`, `UseAuto360SecurityHeaders` (`OnStarting` + CSP `frame-ancestors 'none'` / `/storage` `sandbox`), resilient HTTP client, `/health/live` & `/health/ready`.
  - `AUTO360.BuildingBlocks.Messaging`: `OutboxMessage` / `ProcessedMessage`, `OutboxWriter`, `RabbitMqEventBusPublisher` (Publisher Confirms + W3C `traceparent`), `OutboxDispatchService` (SQL Server `UPDLOCK, READPAST` multi-replica safe + per-message save + exponential backoff), `IdempotentMessageProcessor` (bắt trùng khóa `2627`/`2601` không đẩy nhầm vào DLQ), `RabbitMqConsumerBackgroundService` (DLQ + shutdown reconnect listener + fail-closed credentials).
- **`AUTO360.Gateway` (`:5000`):** YARP Reverse Proxy, JWT validation ở biên + Edge invalid-Bearer rejection (`401`), `AuthorizationPolicy: default` cho mọi route bảo vệ, Rate Limiter phân vùng theo `sub`/IP đặt sau `UseAuthentication()`, Fail-closed Production CORS, `UseForwardedHeaders()`, `/gateway/info` chỉ mở trong Development.
- **`AUTO360.Identity.API` (`:5011` → `auto360_identity_db`):**
  - Database độc lập **15 bảng** trên SQL Server 2022 (`database/scripts/identity_001_Initial.sql`).
  - Seed Data đồng bộ bằng `SemaphoreSlim` + `sp_getapplock`: **37 Permissions**, **8 Roles**, **100 RolePermissions**, **9 Demo Users (Dev)**, **3 UserShowroomScopes**.
  - Auth & RBAC: Register (gán duy nhất `Customer` + Outbox `UserRegisteredV1`), Login (Lockout 5 lần/15p, JWT 15p, `auto360_rt` HttpOnly/SameSite=Strict + `XSRF-TOKEN`), Refresh Rotation atomic (`ExecuteUpdateAsync` chống concurrency race + Reuse Detection thu hồi cả `TokenFamilyId` + Timing-safe CSRF `FixedTimeEquals`), Users/Roles/Permissions/AuditLogs (chống tự nâng quyền ở cả `CreateRole` lẫn `UpdateRolePermissions`, bảo vệ quyền cốt lõi `SuperAdmin`, khóa `sp_getapplock` chống vô hiệu hóa Last SuperAdmin, loại bỏ N+1).
- **`AUTO360.Catalog.API` (`:5012` → `auto360_catalog_db`):**
  - Database độc lập **18 bảng** trên SQL Server 2022 (`database/scripts/catalog_001_Initial.sql`).
  - Seed Data: **8 Brands**, **5 Segments**, **6 BodyTypes**, **4 FuelTypes**, **24 CarModels**, **30 CarVariants**, **180 CarSpecifications**, **24 CarImages**, **7 Car3DAssets** (`poc-coupe.glb`), **42 MaterialMappings**, **7 MeshMappings**, **35 CameraPresets**, **3 EnvironmentPresets**.
  - Public API chỉ trả dữ liệu `PublishStatus.Published` & gộp bộ lọc biến thể (`MinPrice`/`MaxPrice`); `PATCH /api/v1/variants/{id}/price` bảo vệ Defense-in-Depth (`[HasPermission("vehicle.update")]`) + ghi Outbox `CarPriceChangedV1` nguyên tử; `UserRegisteredAuditHandler` xử lý idempotent.
- **Container & Frontends:**
  - 3 multi-stage Dockerfiles chạy non-root (`USER $APP_UID`) kèm `curl` healthcheck + `.dockerignore` + `docker-compose.yml` (profiles `infra`, `core`, `business`, `extended`) + `.env.example`.
  - `frontend/customer` & `frontend/admin` kết nối hoàn toàn qua `AUTO360.Gateway` (`:5000`), cấu hình tường minh `XSRF-TOKEN` / `X-XSRF-TOKEN`.
- **Phase B Independent Code Review & Fix Pass:** Đã chạy subagent review độc lập và khắc phục triệt để **7/7 Critical** và **9/9 Important**.

### 2. Đang thực hiện (In Progress)
- Chờ xác nhận từ người dùng để chuyển sang **Phase C – Configurator Service (`auto360_configurator_db`) & Interactive 3D Showroom / Car Configurator UI**.

### 3. Chưa thực hiện (Not Started)
- **Phase C:** `AUTO360.Configurator.API` (`:5013`, `auto360_configurator_db`), Option Compatibility Engine, Server-side Pricing, đồng bộ `CarPriceChangedV1`, trang Chủ Luxury + Danh mục + Chi tiết xe + Showroom 3D & Configurator 3D đầy đủ trên Customer Portal.
- **Phase D:** `AUTO360.Inventory.API` (`:5014`, `auto360_inventory_db`), `AUTO360.Sales.API` (`:5015`, `auto360_sales_db`), `AUTO360.Payment.API` (`:5016`, `auto360_payment_db`), Order & Deposit Saga hoàn chỉnh.
- **Phase E:** `AUTO360.Appointment.API` (`:5017`), `AUTO360.Cms.API` (`:5018`), `AUTO360.Notification.API` (`:5019`, SignalR), Admin Portal quản trị đầy đủ (Dynamic Permission Sidebar).
- **Phase F:** `AUTO360.AiAdvisor.API` (`:5020`, Ollama local), tải/đo FPS 3D trên RTX 3050, Full Playwright E2E, tài liệu Demo bảo vệ đồ án.

### 4. Giới hạn Môi trường & Ghi nhận Trung thực
- **Docker Desktop & RabbitMQ Server chưa được cài đặt trên máy host Windows hiện tại:**
  - Do đó, chưa thể chạy live AMQP broker transmission qua cổng `5672` hay build Docker image trực tiếp trên máy này.
  - Toàn bộ cơ chế **Transactional Outbox** (ghi nguyên tử cùng SQL transaction, retry backoff khi broker offline, phục hồi phát hành khi broker online lại) và **Idempotent Consumer** (kể cả concurrent duplicate redelivery) đã được kiểm chứng thực tế trên SQL Server qua `AUTO360.Microservices.Tests`.
  - Khi máy được cài **Docker Desktop**, chỉ cần tạo `.env` từ `.env.example` và chạy `docker compose --profile infra up -d` (kèm `RabbitMq:Enabled=true` trong User Secrets) để kích hoạt RabbitMQ Management (`:15672`) và Jaeger UI (`:16686`) ngay lập tức.
- **`AUTO360_DB` và toàn bộ các database khác trên `LAPTOP-89PPR49Q`:** Đã kiểm chứng nguyên vẹn, không bị xóa hoặc sửa đổi.

### 5. Kết quả Kiểm thử (Đã thực thi thực tế sau Review Fix Pass)
- **Backend `.NET 10` Build:** `Build succeeded. 0 Warning(s), 0 Error(s)` (9 projects).
- **`AUTO360.Microservices.Tests` (xUnit trên `auto360_identity_db` & `auto360_catalog_db` thật):** **`13/13` PASSED** (`8.72s`).
- **Live YARP Gateway Proxy Smoke Test (`:5000` → `:5011` & `:5012`):** **PASSED** (Summary, Auto Correlation ID + CSP, Edge Invalid JWT `401`, Gateway `AuthorizationPolicy` `401` & `200` SuperAdmin, Static GLB `590,280 bytes` với CSP `sandbox`).
- **Customer Portal (`frontend/customer`):** `2/2` Vitest PASSED + `tsc -b && vite build` PASSED (`300ms`).
- **Admin Portal (`frontend/admin`):** `tsc -b && vite build` PASSED (`1.88s`).
- **Secret Hygiene Scan:** **`SECRET_HYGIENE_CLEAN`** (0 mật khẩu / secret hardcode).
