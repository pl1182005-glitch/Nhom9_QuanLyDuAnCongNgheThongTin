# Test Report – AUTO360

> Báo cáo này chỉ ghi nhận các kết quả kiểm thử **đã thực thi thực tế** (kèm lệnh chạy, thời điểm và kết quả thực tế).

---

## 1. Tổng hợp Tiến độ Kiểm thử theo Phase

| Phase | Bộ kiểm thử | Tổng số | Pass | Fail | Trạng thái | Ngày chạy |
|---|---|---:|---:|---:|---|---|
| **Phase 0** | 3D GLB Integrity + Smooth Paint Interpolation POC (`vitest` + `tsc` + `vite build`) | 7 | 7 | 0 | **PASSED** | 2026-11-27 18:20 |
| **Phase 1** | Backend xUnit (`UnitTests` + `IntegrationTests` trên `AUTO360_DB`) + Customer Vitest + Customer/Admin Builds + Secret Scan | 14 | 14 | 0 | **PASSED** | 2026-11-27 18:54 |
| **Phase 2** | Identity, JWT Rotation & RBAC Security Integration Tests | — | — | — | Not Started | — |
| **Phase 3** | Catalog & Filter Integration Tests | — | — | — | Not Started | — |
| **Phase 4** | Option Compatibility Engine, Price Integrity & 3D Engine Tests | — | — | — | Not Started | — |
| **Phase 5** | Admin CRUD, 3D Upload Security & CMS XSS Sanitization Tests | — | — | — | Not Started | — |
| **Phase 6** | Inventory VIN Concurrency, Slot Booking, Idempotency & Snapshot Tests | — | — | — | Not Started | — |
| **Phase 7** | Finance Calculator & AI Grounded Fallback Tests | — | — | — | Not Started | — |
| **Phase 8** | Full Playwright E2E, Responsive & 3D Performance Benchmark | — | — | — | Not Started | — |

---

## 2. Chi tiết Kết quả Phase 1 (2026-11-27 18:54 +07:00 — Sau Code Review Fix Pass)

### 2.1 Backend `.NET 10` Build, Migration & xUnit
- **Lệnh:**
  ```powershell
  cd d:\doanauto360\backend
  dotnet build AUTO360.sln
  dotnet ef database update --project src\AUTO360.Infrastructure --startup-project src\AUTO360.API
  dotnet test AUTO360.sln --verbosity normal
  ```
- **Build:** `Build succeeded. 0 Warning(s), 0 Error(s)` across 6 projects (`Domain`, `Application`, `Infrastructure`, `API`, `UnitTests`, `IntegrationTests`).
- **SQL Server `LAPTOP-89PPR49Q / AUTO360_DB`:** 57 base tables verified via `sqlcmd -i database\seeds\001_VerifySeedSummary.sql`; các database khác trên máy hoàn toàn không bị tác động.
- **Unit Tests (`AUTO360.UnitTests` — 9/9 PASSED):**
  - `OrderStateMachineTests.CanTransition_EnforcesStrictSalesLifecycle` (9 theory cases covering valid & invalid order transitions) — PASS.
- **Integration Tests (`AUTO360.IntegrationTests` trên SQL Server `AUTO360_DB` — 3/3 PASSED):**
  1. `HealthDbEndpoint_ConnectsToSqlServerAuto360DbAndReturnsSecurityHeaders` — PASS (`200 OK`, `status: Healthy`, `database: AUTO360_DB`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`).
  2. `SystemOverviewAndBrandsPreview_ReturnSeededMultiVariantSqlServerData` — PASS (`brands >= 8`, `carModels >= 24`, `carVariants >= 30`, `assets3D >= 7`, `options >= 23`, `showrooms >= 3`).
  3. `Auto360Db_SeedDataSatisfiesIntegrityAndReviewInvariants` — PASS (RBAC `37/8/100`, VIN-to-Brand mapping chính xác cho Porsche/Ferrari/VinFast, 100% ASCII variant slugs, `0` single paint color locked `IsRequired`, `VehicleReservation` active cho VIN `Reserved`, `OrderStatusHistory` cho `ORD-2026-0001`).

### 2.2 Frontends Build & Tests
- **Customer Portal (`frontend/customer`):**
  - `npm run test` (`Vitest 5.1.2`): **2/2 PASSED** (`src/utils/formatters.test.ts`).
  - `npm run build` (`tsc -b && vite build`): **0 errors**, built in `260ms`, `0 vulnerabilities`.
- **Admin Portal (`frontend/admin`):**
  - `npm run build` (`tsc -b && vite build`): **0 errors**, built in `1.19s` (`vendor-antd` & `vendor-charts` tách chunk độc lập), `0 vulnerabilities`.

### 2.3 Security & Secret Hygiene Check
- Quét toàn bộ `.cs`, `.json`, `.ts`, `.tsx`, `.md` loại trừ `bin/obj/node_modules/dist`: **0 mật khẩu / chuỗi kết nối / JWT secret hardcode**.

---

## 3. Chi tiết Kết quả Phase 0 (2026-11-27 18:20 +07:00)
- `poc/3d-color-poc`: **7/7 Vitest PASSED** (gồm `THREE.GLTFLoader.parse()` trên `storage/models/poc-coupe.glb`, SHA-256 checksum, clone material isolation, smooth frame-by-frame interpolation, `reducedMotion`, GPU disposal) + `tsc -b && vite build` 0 errors.
