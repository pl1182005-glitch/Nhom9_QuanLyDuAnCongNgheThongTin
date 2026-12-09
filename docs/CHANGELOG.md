# Changelog – AUTO360

Tất cả các thay đổi đáng chú ý của dự án được ghi nhận tại tệp này theo chuẩn [Keep a Changelog](https://keepachangelog.com/vi/1.1.0/).

---

## [0.5.0-microservices-phaseD] – 2026-11-27

### Added
- **3 Business Core Microservices độc lập** kèm Database-per-Service trên SQL Server 2022 và non-root Dockerfiles:
  - **`AUTO360.Inventory.API`** (`:5014` → `auto360_inventory_db`, 7 bảng, 2 migrations `InitialInventoryCreate` + `InventoryReviewHardening`, DDL `database/scripts/inventory_002_FullSchema_Idempotent.sql`): 3 Showroom (`SR-HCM-Q1` khớp `IdentitySeeder`, `SR-HN-TH`, `SR-DN-HC`), 12 xe VIN, giữ xe concurrency an toàn (`UPDLOCK, READPAST`, `RowVersion`, `UX_VehicleReservations_ActiveVehicle`, `UX_VehicleReservations_ActiveOrder`), `InventoryReservationExpirationBackgroundService`, consumer `OrderConfirmedInventoryHandler` & `OrderCancelledInventoryCompensationHandler`.
  - **`AUTO360.Payment.API`** (`:5016` → `auto360_payment_db`, 5 bảng, 2 migrations `InitialPaymentCreate` + `PaymentReviewHardening`, DDL `database/scripts/payment_002_FullSchema_Idempotent.sql`): Sandbox Deposit có bảo vệ `Idempotency-Key` theo `(CustomerId, IdempotencyKey)` + `RequestHash` SHA-256, `UX_Payments_SucceededOrder` chống thu cọc 2 lần, hoàn tiền RBAC (`payment.refund`) + Branch Scoping theo `ShowroomId`, Outbox `PaymentSucceededV1` / `PaymentFailedV1` / `PaymentRefundedV1`.
  - **`AUTO360.Sales.API`** (`:5015` → `auto360_sales_db`, 9 bảng, 2 migrations `InitialSalesCreate` + `SalesReviewHardening`, DDL `database/scripts/sales_002_FullSchema_Idempotent.sql`): Báo giá khóa giá 7 ngày (`Quotations`), Đơn hàng (`Orders`, `OrderStateMachine`, `OrderStatusHistories`), **Order & Deposit Saga Orchestrator** (`OrderSagaStates`, tự động bù trừ hủy đơn & giải phóng VIN khi thanh toán thất bại/hết hạn), Branch Scoping và 4 Idempotent Saga Consumers (`PaymentSucceededV1`, `PaymentFailedV1`, `PaymentRefundedV1`, `VehicleReservationExpiredV1`).
- **S2S HMAC Internal Service Auth** trong `AUTO360.BuildingBlocks.Security` (`InternalServiceTokenProvider`, `InternalServiceAuthDelegatingHandler`, `[RequireInternalService]`) bảo vệ các endpoint nội bộ giữa `Sales.API` ↔ `Inventory.API` / `Payment.API`.
- Cập nhật **`AUTO360.Gateway`** (bổ sung route Showroom/Availability công khai, ẩn hoàn toàn route nội bộ `/payments/deposit` và `/inventory/reservations*`, thêm rate limiter `gateway-checkout`), **`docker-compose.yml`** (profile `business`/`extended`), **`.env.example`** và **Startup Manager** (`scripts/startup/*`) cho đủ 7 backend services & 6 DBs.
- Giao diện **Customer Portal Checkout & Orders** (`frontend/customer/`): `CheckoutDrawerModal.tsx` tích hợp vào `ConfiguratorPage.tsx` và trang `OrdersPage.tsx` (`/orders`) kèm Order Timeline, Saga Telemetry, thanh toán Sandbox có `Idempotency-Key` bền vững theo `sessionStorage` và nút demo Saga Compensation.
- Mở rộng `AUTO360.Microservices.Tests` từ 17 lên **29/29 tests PASSED**.

### Fixed (Phase D Independent Code Review Hardening — 9/9 Critical & 8/8 Important)
- Chặn hoàn toàn việc gọi trực tiếp từ khách hàng vào `/api/v1/payments/deposit` và `/api/v1/inventory/reservations*` ở cả Gateway (`404`) lẫn service (`403 INTERNAL_SERVICE_ONLY`), bổ sung kiểm tra `CustomerId` & `DepositAmount` trong Saga consumers.
- Kiểm tra chặt `ModelSlug`/`CarVariantId` khi đặt `PreferredInventoryVehicleId` và bỏ ghi đè `CarVariantId` lên dữ liệu kho; giới hạn TTL giữ xe tối đa 60 phút.
- Khắc phục race concurrency Saga: thêm `UX_Payments_SucceededOrder`, `UX_VehicleReservations_ActiveOrder`, đảo thứ tự commit `Cancelled` + Outbox trước khi gọi giải phóng VIN, lưu `DepositIdempotencyKey` cho idempotent retry trên `POST /orders/{id}/deposit`.
- Bổ sung `InventoryReservationExpirationBackgroundService`, kiểm tra hết hạn giữ VIN trước khi thu cọc/confirm, và đăng ký đầy đủ `OrderConfirmedInventoryHandler` & `PaymentRefundedSagaHandler`.
- Bổ sung `ShowroomId` & Branch Scoping cho `Payment.API`, phân quyền RBAC riêng theo từng transition trong `SalesService.UpdateOrderStatusAsync`, và khóa `AllowSandboxSimulation` tắt mặc định ngoài Development.
- Re-evaluate giá live từ `Configurator.API` khi tạo báo giá/đơn từ `ShareCode`, đồng bộ độ dài `ShowroomCodeSnapshot(40)` + `decimal(19,2)` + `.AsSplitQuery()` + các index truy vấn còn thiếu.
- Khắc phục stale `shareCode` trên `ConfiguratorPage.tsx`, cô lập & dọn cache React Query theo `userId` khi đăng xuất/đổi tài khoản, lưu bền `Idempotency-Key` trong `sessionStorage` và hoàn thiện error/retry/ARIA trên `CheckoutDrawerModal` & `OrdersPage`.

---

## [0.4.0-microservices-phaseC] – 2026-11-27

### Added
- Microservice độc lập **`AUTO360.Configurator.API`** (`:5013` → `auto360_configurator_db`, 10 bảng SQL Server, 2 EF Core Migrations `InitialConfiguratorCreate` + `ConfiguratorReviewHardening`, DDL idempotent `database/scripts/configurator_002_FullSchema_Idempotent.sql`).
- Động cơ **`OptionCompatibilityEngine`** tính toán server-side: Single/SubCategory exclusivity, `Includes` (`0 ₫` miễn phí + tính `PackageSavings` ròng chính xác), `Requires`, `Conflicts`, chống vòng lặp `RuleCycle`, xác thực toàn diện sau vòng lặp.
- Tích hợp liên dịch vụ chuẩn Microservices: `GET /api/v1/variants/{id}` trên `Catalog.API`, `ResilientCatalogPricingClient` trên `Configurator.API` với local read-model `VariantPriceSnapshots` (atomic cache-miss upsert + xóa cache khi `404`), đồng bộ bất đồng bộ qua Idempotent Consumer `CarPriceChangedConsumerHandler` (có guard timestamp chống out-of-order) và Outbox nguyên tử `ConfigurationSavedV1`.
- Cấu hình định tuyến YARP fail-closed trên `AUTO360.Gateway` (`Order: 1` cho route public tường minh, `Order: 2` `AuthorizationPolicy: default` cho catch-all `/api/v1/configurations/{**catch-all}`) và tích hợp `configurator-api` vào `docker-compose.yml` + `.env.example`.
- Hoàn thiện giao diện **Customer Portal Luxury** (`frontend/customer/`): `SiteHeader` (Mega-Menu 8 thương hiệu & kiểu dáng), `AuthModal` + single-flight silent 401 refresh interceptor, `HomePage` (GSAP reduced-motion), `CatalogPage` (URL-sync filters + debounced search), `CarDetailPage`, flagship **`ConfiguratorPage`** (Three.js/R3F/Drei lazy-loaded, PBR paint interpolation mượt từng frame, 5 góc camera, server-side conflict resolution & 1-click Auto-Resolve, lưu cấu hình & `ShareCode`), `ComparePage` (so sánh 2–4 xe) và `MyGaragePage`.
- Mở rộng `AUTO360.Microservices.Tests` lên **17/17 tests** và Customer Portal Vitest lên **4/4 tests**.

### Fixed (Phase C Independent Code Review Hardening — 7/7 Critical & 13/13 Important)
- Thêm single-flight silent 401 refresh interceptor + loại trừ `Bearer` trên các endpoint `/api/v1/auth/*` ở `apiClient.ts` để phiên không bị khóa sau 15 phút.
- Sửa race condition PK `2627` trong `EnsureVariantSnapshotAsync`, xóa cache khi Catalog trả `404`, không nuốt `OperationCanceledException`.
- Sửa 4 lỗi logic trong `OptionCompatibilityEngine` (tính lại `includedByPackage` từ gói còn tồn tại, kiểm tra lại toàn bộ `Exclusive`/`Requires`/`Conflicts` sau vòng lặp, tránh nhân đôi conflict `Requires`, tính `PackageSavings` ròng).
- Sửa `paintEngine.disposeResources` chỉ hủy material clone (không dispose shared textures của `useGLTF`), thêm `ModelErrorBoundary`, giữ `<Canvas>` khi `webglcontextlost` + dọn listener, re-bake `<Environment>` & `toneMappingExposure` khi đổi Ngày/Đêm, chuyển `ContactShadows` về `frames={1}` tối ưu RTX 3050.
- Thêm `AbortController` + sequence guard cho `POST /evaluate` trong `ConfiguratorPage`, khóa toggle các mục đã bao gồm miễn phí trong gói, gate truy vấn khi mở `ShareCode`, và thêm `isRestoringSession` + xử lý lỗi rõ ràng cho `MyGaragePage`.
- Bảo toàn dữ liệu snapshot `SavedConfigurationItems` không lọc theo `!Option.IsDeleted`, bổ sung filtered unique index `UX_OptionRules_Global`, giới hạn `SelectedOptionCodes <= 64`, ẩn `UserId` trên share ẩn danh và cho phép chủ sở hữu xem cấu hình riêng tư.

---

## [0.3.0-microservices-phaseB] – 2026-11-27

### Changed (Official Architectural Migration)
- Chuyển đổi kiến trúc Backend chính thức từ Modular Monolith (Single DB `AUTO360_DB`) sang **Microservices Architecture** với Database-per-Service trên Microsoft SQL Server 2022, YARP API Gateway (`:5000`), RabbitMQ Event-Driven Architecture (`RabbitMQ.Client 7.3.0` Apache-2.0), Transactional Outbox, Idempotent Consumer, OpenTelemetry và Serilog.
- Bảo toàn toàn bộ Phase 1 Modular Monolith tại Git checkpoint tag `v0.2.0-monolith-checkpoint` (`d47b017`), di dời dự án cũ sang `backend/legacy/` và giữ nguyên database `AUTO360_DB`.

### Added
- Custom Skill **`auto360-microservices`** trong `.agents/skills/auto360-microservices/SKILL.md` và cập nhật toàn bộ 7 Custom Skills còn lại cho đồng nhất kiến trúc Microservices (**30 Skills**).
- Bộ tài liệu Microservices đầy đủ trong `docs/` (`MICROSERVICES_ARCHITECTURE.md`, `MICROSERVICES_MIGRATION_PLAN.md`, `SERVICE_BOUNDARIES.md`, `SERVICE_CATALOG.md`, `DATABASE_PER_SERVICE.md`, `API_GATEWAY.md`, `SERVICE_COMMUNICATION.md`, `EVENT_CATALOG.md`, `SAGA_WORKFLOW.md`, `SECURITY_ARCHITECTURE.md`, `DOCKER_GUIDE.md`, `OBSERVABILITY.md`, cùng cập nhật `ARCHITECTURE.md`, `ERD.md`, `TEST_PLAN.md`, `DATA_DICTIONARY.md`, `DEPLOYMENT_GUIDE.md`).
- **5 Technical BuildingBlocks:** `AUTO360.BuildingBlocks.Contracts`, `Security`, `Observability`, `Web`, `Messaging`.
- **`AUTO360.Gateway` (`:5000`):** YARP Reverse Proxy, JWT edge validation, `AuthorizationPolicy: default`, per-user/IP rate limiting, fail-closed CORS, Correlation ID forwarding, Security Headers + CSP.
- **`AUTO360.Identity.API` (`:5011` → `auto360_identity_db`):** 15 bảng SQL Server (`database/scripts/identity_001_Initial.sql`), Register/Login/Refresh Rotation + Reuse Detection/Logout/Me, Users/Roles/Permissions/AuditLogs, 37 Permissions, 8 Roles, 9 Dev Users, Outbox `UserRegisteredV1` & `UserPermissionsChangedV1`.
- **`AUTO360.Catalog.API` (`:5012` → `auto360_catalog_db`):** 18 bảng SQL Server (`database/scripts/catalog_001_Initial.sql`), 8 Brands, 24 CarModels, 30 CarVariants, 180 Specs, 7 Car3DAssets (`poc-coupe.glb`), Defense-in-Depth JWT, Outbox `CarPriceChangedV1`, Idempotent Consumer `UserRegisteredAuditHandler`, static `/storage`.
- Multi-stage non-root Dockerfiles (`USER $APP_UID`), `.dockerignore`, `docker-compose.yml` (profiles `infra`, `core`, `business`, `extended`) và `.env.example`.
- Kết nối cả `frontend/customer` và `frontend/admin` qua duy nhất `AUTO360.Gateway` (`:5000`) với cấu hình CSRF `XSRF-TOKEN`/`X-XSRF-TOKEN`.
- Bộ kiểm thử tự động `AUTO360.Microservices.Tests` (**13/13 PASSED**).

### Fixed (Phase B Independent Code Review Hardening)
- **Critical (7/7):** Chặn self-privilege escalation trong `CreateRoleAsync`; bật `AuthorizationPolicy: default` + Edge JWT Rejection + đảo `UseAuthentication()` trước `UseRateLimiter()` trên Gateway; thay refresh rotation bằng atomic SQL `ExecuteUpdateAsync` chống concurrency race; bắt SQL `2627`/`2601` trong `IdempotentMessageProcessor` để không đẩy duplicate vào DLQ; chuyển 3 Dockerfile sang non-root `USER $APP_UID` + cài `curl` cho `HEALTHCHECK`; loại bỏ default RabbitMQ `guest`/`guest` với fail-closed validation; sửa thứ tự middleware (`SecurityHeaders`/`Observability`/`CORS` trước `ExceptionHandler`) để bảo toàn headers và log chính xác HTTP 4xx.
- **Important (9/9):** Validate regex + forward `X-Correlation-ID` ở Gateway; SQL `UPDLOCK, READPAST` + Publisher Confirms + shutdown reconnect listener + W3C `traceparent` cho RabbitMQ; `ChangeTracker.Clear()` trong EF Core retry loops; `sp_getapplock` cho Last SuperAdmin + thu hồi refresh tokens khi deactivate + bảo vệ quyền cốt lõi `SuperAdmin`; lọc `PublishStatus.Published` & gộp bộ lọc giá/biến thể ở Catalog; ẩn nội bộ DB/topology ngoài Development; thêm `UseForwardedHeaders()`, timing-safe CSRF `FixedTimeEquals`, xóa N+1 trong `GetUsersAsync`, và thêm CSP `sandbox` cho `/storage`.

### Verified
- Backend: `dotnet build` (`0 warnings, 0 errors`), `AUTO360.Microservices.Tests` (`13/13 PASSED`), Live Gateway `:5000` Proxy Smoke (`5/5 PASSED`), `sqlcmd` xác minh `auto360_identity_db` (15 bảng) & `auto360_catalog_db` (18 bảng) và bảo toàn `AUTO360_DB`.
- Frontends: `frontend/customer` (`2/2 Vitest PASSED`, build 0 lỗi), `frontend/admin` (build 0 lỗi), `SECRET_HYGIENE_CLEAN`.

---

## [0.2.0-monolith-checkpoint] – 2026-11-27

### Added
- Phase 1 Modular Monolith Foundation (`AUTO360_DB` 57 bảng + Seed Data + Code Review Fix Pass) — lưu trữ nguyên vẹn tại tag `v0.2.0-monolith-checkpoint` (`d47b017`) và thư mục `backend/legacy/`.

---

## [0.1.0-phase0] – 2026-11-27

### Added
- Khảo sát môi trường phát triển cục bộ, bộ tài liệu thiết kế ban đầu và kiểm chứng **3D GLB Color Interpolation POC** (`poc/3d-color-poc/`, `storage/models/poc-coupe.glb` — `7/7` Vitest passed, build 0 errors).
