# Test Report – AUTO360

> Báo cáo này chỉ ghi nhận các kết quả kiểm thử **đã thực thi thực tế** (kèm lệnh chạy, thời điểm và kết quả thực tế — tuân thủ nguyên tắc *Evidence before Assertions*).

---

## 1. Tổng hợp Tiến độ Kiểm thử theo Phase

| Phase | Bộ kiểm thử | Tổng số | Pass | Fail | Trạng thái | Ngày chạy |
|---|---|---:|---:|---:|---|---|
| **Phase 0** | 3D GLB Integrity + Smooth Paint Interpolation POC (`vitest` + `tsc` + `vite build`) | 7 | 7 | 0 | **PASSED** | 2026-11-27 18:20 |
| **Phase 1** | Legacy Monolith Baseline (`AUTO360_DB` — tag `v0.2.0-monolith-checkpoint`) | 14 | 14 | 0 | **PASSED** | 2026-11-27 18:54 |
| **Phase B** | Core Microservices Vertical Slice (`Gateway` + `Identity` + `Catalog` + Review Fix Pass — tag `v0.3.0-microservices-phaseB`) | 20 | 20 | 0 | **PASSED** | 2026-11-27 19:35 |
| **Phase C** | **Configurator Service (`auto360_configurator_db`), Option Compatibility Engine, 4-Service Live Gateway Smoke & Luxury 3D Customer Portal (Sau Review Fix Pass)** | **27** | **27** | **0** | **PASSED** | **2026-11-27 20:06** |
| **Phase D** | Inventory VIN Concurrency, Order/Deposit Saga & Payment Idempotency Tests | — | — | — | Not Started | — |
| **Phase E** | Appointment, CMS XSS Sanitization, Notification SignalR & Admin Portal Tests | — | — | — | Not Started | — |
| **Phase F** | AI Advisor Fallback, Full Playwright E2E & RTX 3050 3D FPS Benchmark | — | — | — | Not Started | — |

---

## 2. Chi tiết Kết quả Phase C (2026-11-27 20:06 +07:00 — Sau Independent Code Review Fix Pass)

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
