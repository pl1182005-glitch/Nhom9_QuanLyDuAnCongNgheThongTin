# Test Report – AUTO360

> Báo cáo này chỉ ghi nhận các kết quả kiểm thử **đã thực thi thực tế** (kèm lệnh chạy, thời điểm và kết quả thực tế — tuân thủ nguyên tắc *Evidence before Assertions*).

---

## 1. Tổng hợp Tiến độ Kiểm thử theo Phase

| Phase | Bộ kiểm thử | Tổng số | Pass | Fail | Trạng thái | Ngày chạy |
|---|---|---:|---:|---:|---|---|
| **Phase 0** | 3D GLB Integrity + Smooth Paint Interpolation POC (`vitest` + `tsc` + `vite build`) | 7 | 7 | 0 | **PASSED** | 2026-11-27 18:20 |
| **Phase 1** | Legacy Monolith Baseline (`AUTO360_DB` — tag `v0.2.0-monolith-checkpoint`) | 14 | 14 | 0 | **PASSED** | 2026-11-27 18:54 |
| **Phase B** | Core Microservices Vertical Slice (`Gateway` + `Identity` + `Catalog` + Review Fix Pass — tag `v0.3.0-microservices-phaseB`) | 20 | 20 | 0 | **PASSED** | 2026-11-27 19:35 |
| **Phase C** | Configurator Service (`auto360_configurator_db`), Option Compatibility Engine, 4-Service Live Gateway Smoke & Luxury 3D Customer Portal (tag `v0.4.0-microservices-phaseC`) | 27 | 27 | 0 | **PASSED** | 2026-11-27 20:06 |
| **Phase D** | **Inventory (`auto360_inventory_db`), Payment (`auto360_payment_db`), Sales (`auto360_sales_db`), Order/Deposit Saga, S2S HMAC Security, 7-Service Live Gateway Smoke & Customer Checkout/Orders UI (Sau Review Fix Pass)** | **41** | **41** | **0** | **PASSED** | **2026-11-27 21:43** |
| **Phase E** | Appointment, CMS XSS Sanitization, Notification SignalR & Admin Portal Tests | — | — | — | Not Started | — |
| **Phase F** | AI Advisor Fallback, Full Playwright E2E & RTX 3050 3D FPS Benchmark | — | — | — | Not Started | — |

---

## 2. Chi tiết Kết quả Phase D (2026-11-27 21:43 +07:00 — Sau Independent Code Review Fix Pass)

### 2.1 Backend `.NET 10` Build, Migrations & xUnit (`AUTO360.Microservices.Tests` — 29/29 PASSED)
- **Lệnh thực thi:**
  ```powershell
  dotnet build backend\AUTO360.sln --nologo
  dotnet test backend\AUTO360.sln --verbosity normal --nologo
  ```
- **Build:** `Build succeeded. 0 Error(s)` across 13 projects (`5 BuildingBlocks` + `Gateway` + `6 Microservices` + `Microservices.Tests`).
- **Kết quả 29 test case (`18.65s`, 0 thất bại):**
  - *Architecture Isolation (3/3 PASS):* Zero tham chiếu chéo giữa cả **6 Microservices + Gateway**, 0 `DbContext` trong cả 5 BuildingBlocks, cô lập tuyệt đối **6 SQL Server DB** (`auto360_identity_db`, `auto360_catalog_db`, `auto360_configurator_db`, `auto360_inventory_db`, `auto360_payment_db`, `auto360_sales_db`, không đụng `AUTO360_DB`).
  - *Identity & Gateway (5/5 PASS), Catalog (2/2 PASS), Outbox & Inbox (3/3 PASS), Configurator (4/4 PASS):* toàn bộ 17 bài Phase B/C giữ xanh 100%.
  - *Phase D Business Core, Order Saga & Security Hardening (12/12 PASS):*
    1. `Showrooms_And_Inventory_Availability_Are_Public_And_Seeded` — xác minh 3 showroom & tồn kho VIN công khai.
    2. `Direct_Customer_Calls_To_Internal_Payment_And_Inventory_Mutations_Are_Blocked_403_And_Not_Routed_By_Gateway` — xác minh JWT khách gọi thẳng `/payments/deposit`, `/inventory/reservations`, `/confirm` bị chặn `403 INTERNAL_SERVICE_ONLY` và Gateway trả `404`.
    3. `Inventory_Rejects_Mismatched_ModelSlug_On_PreferredInventoryVehicleId` — chặn dùng VIN Ferrari cho đơn VinFast (`422 MODEL_MISMATCH`).
    4. `Inventory_Vin_Concurrency_Race_Allows_Only_One_Winner_And_Rejects_Other_With_409` — 2 khách tranh cùng 1 VIN đồng thời: đúng 1 `201 Created`, 1 `409 Conflict`.
    5. `Payment_Idempotency_Single_Succeeded_Per_Order_And_Refund_Rbac` — thiếu key `422`, 2 request trùng key đồng thời thu 1 lần (`WasIdempotentReplay = true`), đổi key khác trên đơn đã trả cọc bị chặn `409 ORDER_ALREADY_PAID`, đổi payload trùng key `409 IDEMPOTENCY_KEY_MISMATCH`, khách hoàn tiền `403`, Kế toán hoàn tiền `200` + Outbox `PaymentRefundedV1`.
    6. `Order_Saga_HappyPath_InStock_Idempotent_Retry_Marks_Sold_And_Enforces_StateMachine` — Save 3D Config → Quotation → InStock Order khóa VIN → Deposit (`Success`) → retry idempotent trả `200` replay → VIN thành `Sold` → `OrderStateMachine` chặn `DepositPaid → Delivered` (`422`) và cho phép `DepositPaid → Processing` (`200`).
    7. `Order_Saga_Compensation_Releases_Locked_Vin_Back_To_Available_When_Payment_Fails` — Deposit `Fail` tự động hủy đơn (`CompensatedPaymentFailed`) và giải phóng ngay VIN về `Available`.
    8. `Branch_Scoping_Isolates_Hcm_Manager_Across_Inventory_Sales_And_Payments` — `manager.hcm@auto360.local` chỉ thấy dữ liệu `SR-HCM-Q1` trên cả Inventory, Sales và Payment; bị chặn `403` khi truy cập đơn Hà Nội; `superadmin` thấy liên chi nhánh.
    9. `Order_Status_Update_Enforces_Strict_PerTransition_Rbac_Blocking_SalesStaff_Cancel_And_Manual_DepositPaid` — `sales.hcm@auto360.local` bị chặn `403` khi thử chuyển `Cancelled`, `DepositPaid`, `Refunded`; `manager.hcm` có `order.cancel` hủy hợp lệ `200`.
    10. `PaymentSucceededV1_Mismatched_Amount_Never_Marks_DepositPaid_And_Late_Event_Flags_Reconciliation` — sự kiện giả mạo `1 VND` không mở `DepositPaid`; sự kiện đến muộn trên đơn `Cancelled` không mở lại đơn, bật `RequiresReconciliation = true` và xử lý idempotent 1 lần.
    11. `Inventory_Expiration_Reaper_And_PaymentRefundedV1_Complete_Async_Saga_Lifecycle` — xác minh `ReleaseExpiredReservationsAsync` thu hồi VIN quá hạn + ghi `InventoryTransaction(Expire)` + Outbox `VehicleReservationExpiredV1`, và `PaymentRefundedV1` chuyển đơn sang `Refunded`.
    12. `Gateway_Rejects_Anonymous_Calls_To_Protected_PhaseD_Routes_FailClosed` — xác minh `401` cho tất cả route Phase D cần đăng nhập.

### 2.2 Startup Manager, Live 7-Service Gateway Smoke & SQL Server 2022 6-DB Audit — 6/6 PASSED
- `powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/startup/Smoke.Tests.ps1` → **PASSED**.
- `./run -Doctor` → **PASSED** (7 backend services + 6 DBs + 2 frontends).
- `./run -BackendOnly -NoBrowser` → khởi chạy đủ 7 service trong `39.5s`, kiểm thử qua `http://localhost:5000`: chặn `404` `/api/v1/payments/deposit` & `/api/v1/inventory/reservations`, lập báo giá, tạo đơn khóa VIN `WP0ZZZ99ZTS000101` qua S2S HMAC, mô phỏng `EWalletSandbox` từ chối → kích hoạt Saga bù trừ (`Status=Cancelled`, `Compensated=True`) → `./stop` dừng sạch 7 tiến trình.
- **SQL Server 2022 (`LAPTOP-89PPR49Q`):** `auto360_identity_db` (15 bảng), `auto360_catalog_db` (18 bảng), `auto360_configurator_db` (10 bảng), `auto360_inventory_db` (7 bảng), `auto360_payment_db` (5 bảng), `auto360_sales_db` (9 bảng), legacy `AUTO360_DB` (57 bảng nguyên vẹn).

### 2.3 Frontends & Secret Hygiene Scan — 6/6 PASSED
- **Customer Portal (`frontend/customer`):** `4/4` Vitest PASSED + `tsc -b && vite build` (`1.19s`, main chunk `57.10 kB gzip`).
- **Admin Portal (`frontend/admin`):** `tsc -b && vite build` (`1.28s`).
- **Secret Hygiene Scan:** **`SECRET_HYGIENE_CLEAN`** (`253` tệp).

---

## 3. Chi tiết Kết quả Phase C (2026-11-27 20:06 +07:00 — Lịch sử)

### 2.1 Backend `.NET 10` Build, Migrations & xUnit (`AUTO360.Microservices.Tests` — 17/17 PASSED)
- **Lệnh thực thi:**
  ```powershell
  dotnet build backend\AUTO360.sln
  dotnet ef database update --project backend\src\Services\Configurator\AUTO360.Configurator.API --startup-project backend\src\Services\Configurator\AUTO360.Configurator.API --no-build
  dotnet test backend\AUTO360.sln --no-build --verbosity normal
  ```
- **Build:** `Build succeeded. 0 Warning(s), 0 Error(s)` across 10 projects (`Contracts`, `Security`, `Observability`, `Web`, `Messaging`, `Gateway`, `Identity.API`, `Catalog.API`, `Configurator.API`, `Microservices.Tests`).
- **Kết quả 17 test case (`18.75s`, 0 cảnh báo, 0 lỗi):**
  - *Architecture Isolation (3/3 PASS):* Zero tham chiếu chéo giữa `Gateway`/`Identity`/`Catalog`/`Configurator`, 0 `DbContext` trong cả 5 BuildingBlocks, cô lập tuyệt đối 3 SQL Server DB (`auto360_identity_db`, `auto360_catalog_db`, `auto360_configurator_db` tách khỏi `AUTO360_DB`).
  - *Identity & Gateway Security (5/5 PASS):* Health/SecurityHeaders/CorrelationId/Edge Invalid JWT `401`/YARP `AuthorizationPolicy`, Register + Outbox `UserRegisteredV1`, Login + HttpOnly/SameSite=Strict Cookie + CSRF `403` + atomic `ExecuteUpdateAsync` Refresh Rotation + Reuse Detection, RBAC `401`/`403`/`200` + Last SuperAdmin `422`, Self-privilege escalation blocked trong `CreateRoleAsync` + khóa quyền cốt lõi `SuperAdmin`.
  - *Catalog Service (2/2 PASS):* Public endpoints + 3D metadata (`poc-coupe.glb`), Defense-in-Depth JWT (`401`/`403`/`200`) + Outbox `CarPriceChangedV1`.
  - *Outbox & Idempotent Consumer (3/3 PASS):* Outbox retry backoff khi broker offline + recovery (`UPDLOCK, READPAST`), Idempotent Consumer xử lý đúng 1 lần kể cả 3 luồng giao trùng đồng thời (bắt SQL `2627`/`2601`).
  - *Configurator Service & Compatibility Engine (4/4 PASS — Mới trong Phase C):*
    1. `Configurator_Options_CompatibilityEngine_Evaluates_Includes_Requires_Conflicts_And_NetSavings` — xác minh 6 groups / 23 options / 6 rules, 0 trùng lặp conflict `Requires`, auto-resolve nâng mâm 21" & đổi kẹp phanh Vàng PCCB, miễn phí `0 ₫` 2 mục trong `PKG_CARBON_SPORT` và tính đúng **Net `PackageSavings = 27,000,000 ₫`**.
    2. `OptionCompatibilityEngine_Detects_RuleCycle_And_Never_Grants_Free_Item_Without_Active_Package` — xác minh gói bị gỡ bỏ không để lại mục miễn phí và phát hiện vòng lặp quy tắc (`RuleCycle`) không bao giờ trả `IsValid = true` sai lệch.
    3. `Configurator_Save_Enforces_Privacy_Ownership_Outbox_And_Gateway_FailClosed_Routes` — xác minh Gateway fail-closed `401` cho `/configurations/my`, `/configurations/future-private-route`, `DELETE`; ẩn `UserId` trên `/share/{code}` ẩn danh; cấu hình riêng tư (`IsPublic=false`) trả `404` cho khách và `200` cho chủ sở hữu; chặn IDOR `403`; Outbox `ConfigurationSavedV1` nguyên tử; chủ sở hữu xóa `204`.
    4. `Configurator_Handles_Concurrent_CacheMiss_And_OutOfOrder_CarPriceChangedV1` — 3 yêu cầu `POST /evaluate` song song trên variant chưa cache đều trả `200 OK` (0 lỗi trùng PK `2627`), và sự kiện `CarPriceChangedV1` đến muộn có `OccurredAtUtc` cũ hơn bị bỏ qua không gây tụt giá.

### 2.2 Live 4-Service Gateway Smoke Test (`:5000` → `:5011` / `:5012` / `:5013`) — 6/6 PASSED
- `GET http://localhost:5000/api/v1/options/groups` → `Groups = 6, Rules = 6`.
- `POST http://localhost:5000/api/v1/configurations/evaluate` (`autoResolve = true`) → `Configurator :5013` gọi HTTP thật sang `Catalog :5012` lấy giá gốc và trả `Valid = True`.
- `GET http://localhost:5000/api/v1/configurations/my` không JWT → `HTTP 401`.
- `POST /api/v1/auth/login` + `POST /api/v1/configurations` → `201 Created` (`ShareCode`), `GET /share/{code}` → `200 OK`, `DELETE /configurations/{id}` → `204 NoContent`.

### 2.3 SQL Server 2022 (`LAPTOP-89PPR49Q`) 3-DB Verification
- `auto360_identity_db` (`ONLINE`, 15 bảng), `auto360_catalog_db` (`ONLINE`, 18 bảng, `MeshMappings.DefaultVisible = 0` cho `EXT_REAR_WING_CARBON`), `auto360_configurator_db` (`ONLINE`, 10 bảng: `OptionGroups: 6`, `Options: 23`, `OptionRules: 6`, `VariantPriceSnapshots`, `SavedConfigurations`, `SavedConfigurationItems`, `OutboxMessages`, `ProcessedMessages`, `VariantOptionOverrides`, `__EFMigrationsHistory`).
- `AUTO360_DB` và toàn bộ 7 database không liên quan khác nguyên vẹn `ONLINE`.

### 2.4 Frontends & Secret Hygiene Scan
- **Customer Portal (`frontend/customer`):** `npm run test` (**4/4 Vitest PASSED**: `formatters.test.ts` + `paintEngine.test.ts`), `npm run build` (`tsc -b && vite build` — 0 lỗi, `1.92s`, main chunk `52.18 kB gzip`, `ConfiguratorPage` & `ShowroomStage` tách lazy chunk).
- **Admin Portal (`frontend/admin`):** `npm run build` (`tsc -b && vite build` — 0 lỗi, `1.65s`).
- **Secret Hygiene Scan:** **`SECRET_HYGIENE_CLEAN`**.

### 2.5 Hạng mục Chưa chạy được do Hạ tầng Local
- Live RabbitMQ AMQP Broker (`:5672`), Docker Compose Build (chưa cài Docker Desktop / RabbitMQ Server trên máy host), và Ollama local daemon (chưa bật cho Phase F).
