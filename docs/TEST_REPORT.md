# Test Report – AUTO360

> Báo cáo này chỉ ghi nhận các kết quả kiểm thử **đã thực thi thực tế** (kèm lệnh chạy, thời điểm và kết quả thực tế — tuân thủ nguyên tắc *Evidence before Assertions*).

---

## 1. Tổng hợp Tiến độ Kiểm thử theo Phase

| Phase | Bộ kiểm thử | Tổng số | Pass | Fail | Trạng thái | Ngày chạy |
|---|---|---:|---:|---:|---|---|
| **Phase 0** | 3D GLB Integrity + Smooth Paint Interpolation POC (`vitest` + `tsc` + `vite build`) | 7 | 7 | 0 | **PASSED** | 2026-11-27 18:20 |
| **Phase 1** | Legacy Monolith Baseline (`AUTO360_DB` — tag `v0.2.0-monolith-checkpoint`) | 14 | 14 | 0 | **PASSED** | 2026-11-27 18:54 |
| **Phase B** | **Microservices Core Vertical Slice** (`AUTO360.Microservices.Tests` trên `auto360_identity_db` & `auto360_catalog_db` + Live Gateway `:5000` Proxy Smoke + Frontends + Secret Scan) | **20** | **20** | **0** | **PASSED** | **2026-11-27 19:35** |
| **Phase C** | Configurator Service, Option Compatibility Engine & 3D Showroom UI Tests | — | — | — | Not Started | — |
| **Phase D** | Inventory VIN Concurrency, Order/Deposit Saga & Payment Idempotency Tests | — | — | — | Not Started | — |
| **Phase E** | Appointment, CMS XSS Sanitization, Notification SignalR & Admin Portal Tests | — | — | — | Not Started | — |
| **Phase F** | AI Advisor Fallback, Full Playwright E2E & RTX 3050 3D FPS Benchmark | — | — | — | Not Started | — |

---

## 2. Chi tiết Kết quả Phase B (2026-11-27 19:35 +07:00 — Sau Independent Code Review Fix Pass)

### 2.1 Backend `.NET 10` Build & xUnit (`AUTO360.Microservices.Tests` — 13/13 PASSED)
- **Lệnh thực thi:**
  ```powershell
  dotnet build backend\AUTO360.sln
  dotnet test backend\AUTO360.sln --no-build --verbosity normal
  ```
- **Kết quả Build:** `Build succeeded. 0 Warning(s), 0 Error(s)` (9 projects: `Contracts`, `Security`, `Observability`, `Web`, `Messaging`, `Gateway`, `Identity.API`, `Catalog.API`, `Microservices.Tests`).
- **Chi tiết 13 test case (`8.72s`, 0 cảnh báo EF Core, 0 lỗi giả 500 trên Serilog):**
  1. `ArchitectureIsolationTests.Services_And_Gateway_Have_Zero_Direct_Assembly_References_Between_Each_Other` — **PASS** (MT-13).
  2. `ArchitectureIsolationTests.All_Five_BuildingBlocks_Contain_No_Concrete_Business_DbContext` — **PASS** (MT-13).
  3. `ArchitectureIsolationTests.Identity_And_Catalog_Use_Strict_Database_Per_Service_Isolation` — **PASS** (`auto360_identity_db` vs `auto360_catalog_db`, tách biệt khỏi `AUTO360_DB`).
  4. `IdentityAndGatewayTests.Gateway_Health_And_Info_Expose_SecurityHeaders_And_CorrelationId` — **PASS** (`/health/live`, `/gateway/info`, Correlation ID, Security Headers, Edge Invalid Bearer `401 INVALID_TOKEN`, Gateway `AuthorizationPolicy: default` chặn `/api/v1/roles` không JWT).
  5. `IdentityAndGatewayTests.Identity_Register_Assigns_Customer_Only_And_Writes_Outbox_Atomically` — **PASS** (`201 Created`, chỉ gán vai trò `Customer`, ghi `identity.user.registered.v1` vào `OutboxMessages` cùng transaction).
  6. `IdentityAndGatewayTests.Identity_Login_RefreshRotation_Csrf_And_TokenReuseDetection_Work_EndToEnd` — **PASS** (`HttpOnly`/`SameSite=Strict`/`Path=/api/v1/auth` cookie, CSRF `403`, atomic `ExecuteUpdateAsync` rotation, Reuse Detection `401 TOKEN_REUSE_DETECTED` thu hồi cả `TokenFamilyId` + AuditLog).
  7. `IdentityAndGatewayTests.Identity_Rbac_Enforces_401_403_200_And_Protects_Last_SuperAdmin` — **PASS** (`401`, Customer `403`, SuperAdmin `200` với 8 roles & 37 permissions, chặn vô hiệu hóa Last SuperAdmin `422 LAST_SUPER_ADMIN_PROTECTED`).
  8. `IdentityAndGatewayTests.Identity_CreateRole_Blocks_SelfPrivilegeEscalation_With_403` — **PASS** (chặn tự nâng quyền trong `CreateRoleAsync` + chặn gỡ quyền cốt lõi của `SuperAdmin` `422 SUPER_ADMIN_CORE_PERMISSIONS_REQUIRED`).
  9. `CatalogServiceTests.Catalog_Public_Endpoints_Serve_Real_SqlServer_Data_And_3D_Metadata` — **PASS** (`/health/ready`, summary `8/24/30/7`, `/api/v1/brands`, `/api/v1/cars?brand=porsche&sort=price_desc`, `/api/v1/cars/porsche-911-carrera`, `/api/v1/assets3d/variant/{id}` trả `poc-coupe.glb` với 6 material mappings & 5 camera presets).
  10. `CatalogServiceTests.Catalog_DefenseInDepth_Validates_IdentityJwt_And_Writes_CarPriceChangedV1_Outbox` — **PASS** (`401` không JWT, `403` với Customer JWT do Identity cấp, `200` với SuperAdmin JWT cập nhật giá và ghi nguyên tử `catalog.car.price_changed.v1` vào `Catalog.OutboxMessages`).
  11. `OutboxAndIdempotencyTests.OutboxDispatch_Handles_BrokerOffline_With_RetryBackoff_And_Publishes_On_Recovery` — **PASS** (MT-04/MT-10: mô phỏng RabbitMQ offline tăng `RetryCount` + backoff, khôi phục phát hành thành công với SQL `UPDLOCK, READPAST`).
  12. `OutboxAndIdempotencyTests.IdempotentConsumer_Processes_Duplicate_MessageId_Exactly_Once` — **PASS** (MT-05: gửi trùng `MessageId` chỉ xử lý đúng 1 lần).
  13. `OutboxAndIdempotencyTests.IdempotentConsumer_Handles_Concurrent_Duplicate_Delivery_Without_Throwing` — **PASS** (3 luồng xử lý song song cùng `MessageId`: đúng 1 luồng commit `true`, 2 luồng bắt trùng khóa PK trả `false`, 0 lỗi ném ra DLQ).

### 2.2 Live Socket Proxy Smoke Test (`http://localhost:5000` → `:5011` & `:5012`) — 5/5 PASSED
- `GET http://localhost:5000/api/v1/cars/summary` → `HTTP 200`, sinh tự động `X-Correlation-ID`, kèm `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`.
- `GET http://localhost:5000/api/v1/brands` với `Authorization: Bearer invalid.jwt.token` → `HTTP 401` (bị chặn ngay tại Gateway Edge).
- `GET http://localhost:5000/api/v1/roles` không có JWT → `HTTP 401` (bị chặn bởi YARP `AuthorizationPolicy: default`).
- `POST http://localhost:5000/api/v1/auth/login` + `GET http://localhost:5000/api/v1/roles` (Bearer SuperAdmin) → `HTTP 200`, `Count = 8`.
- `GET http://localhost:5000/storage/models/poc-coupe.glb` → `HTTP 200`, `Bytes = 590280`, `Content-Security-Policy: default-src 'none'; sandbox`.

### 2.3 SQL Server 2022 Live Verification (`LAPTOP-89PPR49Q`)
- **`auto360_identity_db`:** `ONLINE`, **15 bảng** (`Users: 9`, `Roles: 8`, `Permissions: 37`, `RolePermissions: 100`, `UserRoles: 9`, `UserShowroomScopes: 3`, `OutboxMessages`, `ProcessedMessages`, `AuditLogs`, `RefreshTokens`, ...).
- **`auto360_catalog_db`:** `ONLINE`, **18 bảng** (`Brands: 8`, `Segments: 5`, `BodyTypes: 6`, `FuelTypes: 4`, `CarModels: 24`, `CarVariants: 30`, `CarSpecifications: 180`, `CarImages: 24`, `Car3DAssets: 7`, `MaterialMappings: 42`, `MeshMappings: 7`, `CameraPresets: 35`, `EnvironmentPresets: 3`, `OutboxMessages`, `ProcessedMessages`, `CatalogIntegrationAudits`, ...).
- **Bảo toàn dữ liệu sẵn có:** `AUTO360_DB` và 7 database không liên quan khác (`chomeoDB`, `QuanLyDatPhongHop`, `sport_*`, `sporty_*`) vẫn `ONLINE` nguyên vẹn.

### 2.4 Frontends & Secret Hygiene Scan
- **Customer Portal (`frontend/customer`):** `npm run test` (`2/2` Vitest PASSED), `npm run build` (`tsc -b && vite build` — 0 lỗi, `300ms`).
- **Admin Portal (`frontend/admin`):** `npm run build` (`tsc -b && vite build` — 0 lỗi, `1.88s`).
- **Secret Hygiene Scan:** Quét toàn bộ `.cs`, `.json`, `.ts`, `.tsx`, `.yml` → **`SECRET_HYGIENE_CLEAN`** (0 mật khẩu / connection string / JWT secret hardcode).

### 2.5 Hạng mục Chưa chạy được do Hạ tầng Local
- **Live RabbitMQ AMQP Broker (`:5672`) & Docker Compose Build:** Chưa thực thi vì máy host Windows hiện chưa cài **Docker Desktop** và **RabbitMQ Server**. Code AMQP client (`RabbitMQ.Client 7.3.0`), Publisher Confirms, DLQ binding, Outbox & Idempotent Consumer đều đã biên dịch sạch và kiểm thử trên SQL Server thật.
