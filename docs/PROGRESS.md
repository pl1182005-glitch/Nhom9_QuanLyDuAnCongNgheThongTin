# AUTO360 – Project Progress Tracker

> Tài liệu này được cập nhật sau mỗi phase phát triển.

---

## Trạng thái Tổng thể: **Hoàn tất Phase A, Phase B & Phase C – Core Microservices + Configurator Service + Luxury 3D Showroom & Car Configurator UI (Sẵn sàng chuyển Phase D – Inventory, Sales & Payment Saga)**

### 1. Đã hoàn thành (Completed)

#### Phase 0 – Planning & Technical Validation
- Khảo sát môi trường (`.NET 10.0.301 LTS`, `dotnet-ef 10.0.8`, `Node.js v24.14.0`, `SQL Server 2022 Developer`, `RTX 3050 4GB`, `Git 2.54.0`, `VieForge v0.4.2` preflight PASS).
- Xây dựng & kiểm chứng **3D GLB Color Interpolation POC** (`poc/3d-color-poc/`, `storage/models/poc-coupe.glb` — `7/7` Vitest PASS, build 0 lỗi).

#### Phase 1 – Legacy Modular Monolith Baseline (Bảo toàn tại Checkpoint)
- Lưu checkpoint Git **`v0.2.0-monolith-checkpoint`** (`d47b017`), bảo toàn mã nguồn cũ tại `backend/legacy/` và database `AUTO360_DB` (57 bảng) trên `LAPTOP-89PPR49Q`.

#### Phase A & Phase B – Microservices Migration & Core Vertical Slice (`v0.3.0-microservices-phaseB`, `6700c4c`)
- **30 Agent Skills** (22 gốc + 8 AUTO360 Custom Skills gồm `auto360-microservices`) + trọn bộ tài liệu Microservices & sơ đồ Mermaid trong `docs/`.
- **5 Technical BuildingBlocks** (`Contracts`, `Security`, `Observability`, `Web`, `Messaging` với `RabbitMQ.Client 7.3.0` Apache-2.0, Publisher Confirms, SQL `UPDLOCK, READPAST`, Idempotent Consumer chống race `2627`/`2601`).
- **`AUTO360.Gateway` (`:5000`):** YARP Reverse Proxy, JWT edge validation + `AuthorizationPolicy: default`, per-user/IP rate limiter, Correlation ID regex + forwarding, Security Headers/CSP, fail-closed CORS.
- **`AUTO360.Identity.API` (`:5011` → `auto360_identity_db`, 15 bảng):** Register/Login/atomic Refresh Token Rotation + Reuse Detection/Logout/Me, 37 Permissions, 8 Roles, 9 Dev Users, chống tự nâng quyền, bảo vệ Last SuperAdmin, Outbox `UserRegisteredV1` & `UserPermissionsChangedV1`.
- **`AUTO360.Catalog.API` (`:5012` → `auto360_catalog_db`, 18 bảng):** 8 Brands, 24 CarModels, 30 CarVariants, 180 Specs, 7 Car3DAssets (`poc-coupe.glb`), Defense-in-Depth JWT, Outbox `CarPriceChangedV1`, Idempotent Consumer `UserRegisteredAuditHandler`, static `/storage` với CSP `sandbox`.
- Đã pass Independent Code Review Phase B (**7/7 Critical**, **9/9 Important**).

#### Phase C – Configurator Service & Luxury Customer 3D Studio (ĐÃ HOÀN TẤT & NGHIỆM THU)
- **`AUTO360.Configurator.API` (`:5013` → `auto360_configurator_db`, 10 bảng):**
  - 2 EF Core Migrations (`InitialConfiguratorCreate`, `ConfiguratorReviewHardening`), xuất DDL idempotent tại `database/scripts/configurator_002_FullSchema_Idempotent.sql`.
  - Seed Data đồng bộ (`sp_getapplock`): **6 OptionGroups**, **23 Options** (sơn PBR Glossy/Metallic/Matte/Pearl, kẹp phanh, cánh gió Carbon GT, mâm 20"/21", da Nappa, phanh gốm PCCB, gói trang bị), **6 OptionRules** (`Includes`, `Requires`, `Conflicts`) kèm filtered unique index cho cả global rules (`CarVariantId IS NULL`) lẫn variant rules.
  - **`OptionCompatibilityEngine` (Server-side Authoritative):** Xử lý Single/SubCategory exclusivity, `Includes` miễn phí `0 ₫` không tính đúp, tính **Net `PackageSavings`** chính xác (`27 triệu ₫` cho Carbon Sport Package), `Requires`, `Conflicts`, chống vòng lặp/oscillation, xác thực lại toàn bộ bất biến sau vòng lặp.
  - **Cross-service HTTP & Eventual Consistency:** `ResilientCatalogPricingClient` gọi `GET /api/v1/variants/{id}` sang `Catalog.API` lưu cache `VariantPriceSnapshots` (atomic upsert chống concurrent PK `2627`, tự xóa cache nếu Catalog trả `404`), đồng bộ bất đồng bộ qua Idempotent Consumer `CarPriceChangedConsumerHandler` (có bảo vệ chống đảo ngược giá out-of-order).
  - **Persistence & Privacy:** Lưu `SavedConfigurations` + `SavedConfigurationItems` (giữ nguyên lịch sử snapshot ngay cả khi option bị ẩn/xóa mềm) + Outbox nguyên tử `ConfigurationSavedV1`, tạo `ShareCode` (`A360-XXXXXXXX`), ẩn `UserId` khi truy cập ẩn danh, cho phép chủ sở hữu mở lại cấu hình riêng tư (`IsPublic=false`), chặn IDOR khi xóa (`403`), và cấu hình Gateway fail-closed (`Order: 1` cho route public tường minh, `Order: 2` `AuthorizationPolicy: default` cho catch-all).
- **Customer Portal Luxury UI (`frontend/customer/`):**
  - Thiết kế chuẩn Luxury Automotive (Obsidian `#08090B` / Carbon `#141518` / Racing Red `#D71920`, tiếng Việt, VND tabular):
    - `SiteHeader` (Mega-Menu 8 thương hiệu & kiểu dáng, phím `Escape`, `aria-expanded`) + `SiteFooter` + `AuthModal` (đăng nhập/đăng ký qua Gateway + single-flight silent 401 refresh interceptor trong `apiClient.ts`, memory-only JWT).
    - `HomePage` (GSAP `gsap.context()` + `matchMedia` reduced-motion, Hero 3D Spotlight, 6 tuyệt tác nổi bật, 8 thương hiệu).
    - `CatalogPage` (bộ lọc đa tiêu chí đồng bộ URL SearchParams, tìm kiếm debounce 280ms với `replace: true`, phân trang, chọn so sánh tối đa 4 xe).
    - `CarDetailPage` (chọn đa phiên bản, thanh thông số hiệu năng HP/Nm/0–100/TopSpeed, mở thẳng Studio 3D).
    - **`ConfiguratorPage` (Flagship 3D Showroom & Car Configurator):** Lazy-loaded Three.js/R3F/Drei chunk tách khỏi main bundle (`52 kB gzip`), nội suy màu sơn & vật liệu PBR theo dữ liệu DB mượt từng frame, không dispose nhầm shared textures trong cache `useGLTF`, `ModelErrorBoundary` + giữ `<Canvas>` khi mất WebGL context + nút khôi phục, Day/Night re-bake `<Environment>` & `toneMappingExposure`, `ContactShadows frames={1}` tối ưu RTX 3050 4GB, 5 góc máy camera tự động trượt theo tab, AbortController + sequence guard chống stale `evaluate`, hiển thị cảnh báo xung đột + 1-click **"Tự động điều chỉnh hợp lệ"**, khóa toggle mục đã miễn phí trong gói, lưu cấu hình nhận `ShareCode`.
    - `ComparePage` (so sánh 2–4 xe) & `MyGaragePage` (khôi phục phiên mượt mà không nháy màn hình đăng nhập, lỗi/tải lại rõ ràng, xác nhận xóa).
- **Phase C Independent Code Review & Fix Pass:** Đã rà soát độc lập và khắc phục **7/7 Critical** & **13/13 Important**.

### 2. Đang thực hiện (In Progress)
- Chờ xác nhận từ người dùng để chuyển sang **Phase D – Inventory Service (`auto360_inventory_db`), Sales Service (`auto360_sales_db`), Payment Service (`auto360_payment_db`) & Order/Deposit Saga**.

### 3. Chưa thực hiện (Not Started)
- **Phase D:** `AUTO360.Inventory.API` (`:5014`), `AUTO360.Sales.API` (`:5015`), `AUTO360.Payment.API` (`:5016`), Order & Deposit Saga + VIN RowVersion concurrency + Sandbox Payment Idempotency.
- **Phase E:** `AUTO360.Appointment.API` (`:5017`), `AUTO360.Cms.API` (`:5018`), `AUTO360.Notification.API` (`:5019`, SignalR), Admin Portal đầy đủ (Dynamic Permission Sidebar, CRUD Catalog/3D/Options/Inventory/Orders/RBAC/CMS).
- **Phase F:** `AUTO360.AiAdvisor.API` (`:5020`, Ollama local), Full Playwright E2E, đo FPS 3D runtime trên RTX 3050 & tài liệu Demo bảo vệ đồ án.

### 4. Giới hạn Môi trường & Ghi nhận Trung thực
- **Docker Desktop & RabbitMQ Server** hiện chưa được cài đặt trên máy host Windows, và dịch vụ **Ollama** hiện chưa khởi chạy (`vieforge check`: Python/SQLite WAL/GPU RTX 3050/Configs PASS, Ollama WARN unreachable). Do đó chưa chạy live AMQP broker `:5672` hay `docker compose build`; toàn bộ Transactional Outbox, Retry/Backoff và Idempotent Consumer (bao gồm concurrent redelivery & out-of-order guard) đã được kiểm chứng thực tế trên SQL Server 2022 qua `AUTO360.Microservices.Tests`.
- Legacy `AUTO360_DB` và toàn bộ 7 database không liên quan trên `LAPTOP-89PPR49Q` vẫn nguyên vẹn.

### 5. Kết quả Kiểm thử (Đã thực thi thực tế sau Phase C Review Fix Pass)
- **Backend `.NET 10` Build (10 projects):** `Build succeeded. 0 Warning(s), 0 Error(s)`.
- **`AUTO360.Microservices.Tests` (xUnit trên 3 SQL Server DB thật):** **`17/17` PASSED** (`18.75s`).
- **Live 4-Service Gateway Proxy Smoke Test (`:5000` → `:5011` / `:5012` / `:5013`):** **PASSED** (Option groups, HTTP Configurator → Catalog, Evaluate auto-resolve, Gateway `401` `/configurations/my`, Save + ShareCode + Delete).
- **Customer Portal (`frontend/customer`):** `4/4` Vitest PASSED + `tsc -b && vite build` PASSED (`1.92s`, main chunk `52.18 kB gzip`, Three.js/R3F tách lazy chunk).
- **Admin Portal (`frontend/admin`):** `tsc -b && vite build` PASSED (`1.65s`).
- **Secret Hygiene Scan:** **`SECRET_HYGIENE_CLEAN`**.
