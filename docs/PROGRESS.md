# AUTO360 – Project Progress Tracker

> Tài liệu này được cập nhật sau mỗi phase phát triển.

---

## Trạng thái Tổng thể: **Hoàn tất Phase 0 & Phase 1 – Foundation (Sẵn sàng chuyển Phase 2 – Identity & RBAC)**

### 1. Đã hoàn thành (Completed)

#### Phase 0 – Planning & Technical Validation
- Khảo sát môi trường (`.NET 10.0.301 LTS`, `dotnet-ef 10.0.8`, `Node.js v24.14.0`, `SQL Server 2022 Developer`, `RTX 3050 4GB`, `Git 2.54.0`, `Ollama client 0.40.16`).
- Hoàn thiện 17 tài liệu trong `docs/` + `database/diagrams/erd.mmd`.
- Xây dựng & kiểm chứng **3D GLB Color Interpolation POC** (`poc/3d-color-poc/`, `storage/models/poc-coupe.glb` — 7/7 Vitest PASS, build 0 lỗi).

#### Skills & Governance
- Xác minh toàn bộ **22 Skills** trong `.agents/skills/` (kiểm tra frontmatter & tương thích Antigravity; ghi nhận các script POSIX bash của Superpowers được chuyển hóa theo quy trình gốc trên Windows PowerShell + `invoke_subagent`).
- Tạo bổ sung **7 Custom Skills chuyên biệt** cho AUTO360 trong `.agents/skills/`: `auto360-architecture`, `auto360-threejs`, `auto360-animation`, `auto360-backend`, `auto360-sql-server`, `auto360-security`, `auto360-performance` (**tổng 29 Skills**, không trùng lặp, không chứa mật khẩu/secret).

#### Phase 1 – Foundation
- **Git & Cấu trúc thư mục chuẩn:** Khởi tạo `git` nhánh `main`, cấu trúc đầy đủ `backend/`, `frontend/customer/`, `frontend/admin/`, `database/{scripts,seeds,diagrams}/`, `storage/{models,textures,hdri,images}/`, `docs/`.
- **Backend Clean Architecture (`.NET 10 LTS`):**
  - `backend/AUTO360.sln` gồm 6 project: `AUTO360.Domain` (pure C#, 48+ entities, `OrderStateMachine`, `RoleNames`, `PermissionCodes`), `AUTO360.Application` (`IApplicationDbContext`, `ISystemStatusService`, FluentValidation), `AUTO360.Infrastructure` (`Auto360DbContext`, Fluent API configs, ASP.NET Core Identity, `DatabaseSeeder`), `AUTO360.API` (Serilog, RFC 7807 `GlobalExceptionHandler`, partitioned Rate Limiter, fail-closed Production CORS, security response headers, `/health`, `/health/db`, `/api/v1/system/*`, Swagger, static `/storage`), `AUTO360.UnitTests`, `AUTO360.IntegrationTests`.
  - Toàn bộ Connection String (`Server=LAPTOP-89PPR49Q;Database=AUTO360_DB;Trusted_Connection=True;...`), JWT Secret và Dev Demo Seed Password lưu trong **`.NET User Secrets`** (0 secret trong repo).
- **SQL Server `AUTO360_DB` thực tế trên `LAPTOP-89PPR49Q`:**
  - Sinh và áp dụng 2 EF Core Migrations (`InitialCreate` + `Phase1ReviewHardening`), xuất DDL idempotent tại `database/scripts/001_InitialCreate.sql` và `database/scripts/002_FullSchema_Idempotent.sql`, kèm script SQL tại `database/seeds/001_VerifySeedSummary.sql` và `002_ReferenceLookupsSeed.sql`.
  - Đã tạo **57 bảng** thực tế trong `AUTO360_DB` (không tác động các database khác) và nạp Seed Data idempotent: **8 Brands**, **24 CarModels**, **30 CarVariants**, **180 CarSpecifications**, **7 Car3DAssets** (placeholder GLB hợp lệ), **23 Options**, **690 VariantOptions**, **6 OptionRules**, **3 Showrooms**, **12 InventoryVehicles** (VIN chuẩn theo hãng), **168 AppointmentSlots**, **37 Permissions**, **8 Roles**, **100 RolePermissions**, **9 Demo Users (Dev)**, cùng dữ liệu mẫu `Appointments`, `Configurations`, `Orders` (có `OrderStatusHistory`), `Payments (IsSandbox=true)`, `VehicleReservations`, CMS & `SystemSettings`.
- **Frontends Foundation:**
  - `frontend/customer`: React 19 + TypeScript + Vite 8 + Tailwind CSS 4 (`@theme` Design System tokens) + R3F/Three/Drei + GSAP + Motion + Zustand + TanStack Query + Axios + React Router + RHF + Zod; giao diện Luxury Obsidian/Carbon kết nối trực tiếp `/api/v1/system/*` (không hardcode dữ liệu xe/thương hiệu).
  - `frontend/admin`: React 19 + TypeScript + Vite 8 + Ant Design 6 (`viVN` locale, theme AUTO360) + Recharts + TanStack Query + SignalR proxy; Dashboard Foundation kết nối trực tiếp `AUTO360_DB`.
- **Phase 1 Independent Code Review & Fix Pass:**
  - Đã chạy review độc lập và xử lý triệt để **5/5 Critical** (khớp VIN theo `ModelSlug`, bảo toàn Cascade cho Identity & owned collections, Rate Limiter phân vùng theo IP/User, khóa localhost CORS trong Production, chuyển truy vấn khỏi `SystemStatusController` sang `ISystemStatusService`) và **7/7 Important** (gỡ `IsRequired` khỏi màu sơn đơn, chuẩn hóa slug ASCII, thêm 6 biến thể thứ cấp, per-record idempotency + `VehicleReservation` + `OrderStatusHistory`, `MediaAsset` soft-delete + `UserNameIndex` filtered, covering `INCLUDE` + `DESC` + `CHECK` constraints, di chuyển `RoleNames`/`PermissionCodes` về Domain, security headers & Serilog cleanup, hoàn thiện Tailwind `@theme` & Admin `viVN`).

### 2. Đang thực hiện (In Progress)
- Chuẩn bị triển khai **Phase 2 – Identity, JWT Refresh Rotation & Dynamic RBAC**.

### 3. Chưa thực hiện (Not Started)
- Phase 2 – Identity & Authorization (Auth API, JWT + Refresh Token Rotation + Reuse Detection, Dynamic `[HasPermission]` Policy, Showroom Scope, Audit Logging, Auth UI).
- Phase 3 – Catalog & Customer Experience (Full CRUD APIs, Luxury Homepage + GSAP/Motion, Catalog URL-sync filters, Vehicle Detail, Compare 2–4 cars, Favorites).
- Phase 4 – Interactive 3D Showroom & 3D Car Configurator (Option Compatibility Engine, Server-side Price Calculator, Full 3D Showroom + Configurator, My Garage, ShareCode).
- Phase 5 – Administration Portal & CMS.
- Phase 6 – Business Operations (Inventory VIN concurrency, Test Drive slots, CRM, Quotations, Orders State Machine, Sandbox Deposit + Idempotency, SignalR, Excel/PDF Reports).
- Phase 7 – Advanced Features (Finance Calculator, Ollama Local AI Car Advisor).
- Phase 8 – Finalization, Security Review, Full Playwright E2E, 3D FPS Benchmark & Demo Guide.

### 4. Lỗi còn tồn tại & Giới hạn Hiện tại
- **Lỗi build/test:** Không có (`0 errors`, `0 warnings` trên Backend `.NET 10`; `0 vulnerabilities` & `0 errors` trên cả 2 Frontend).
- **Ghi chú kỹ thuật:**
  - `dotnet-ef` global tool trên máy hiện là `10.0.8` trong khi EF Core runtime là `10.0.15` (chạy migration bình thường; có thể cập nhật `dotnet tool update --global dotnet-ef` nếu muốn).
  - Các tài khoản demo chỉ được seed trong môi trường `Development` với mật khẩu sinh ngẫu nhiên trong `.NET User Secrets` (`Seed:DemoPassword`).
  - EF Core ghi nhận cảnh báo thông tin (`[WRN]`) ở quan hệ giữa bảng cha soft-delete (`CarModel`/`CarVariant`/`Showroom`) và bảng lịch sử không soft-delete (`Orders`/`Appointments`/`Quotations`) — đây là thiết kế chủ đích để bảo toàn chứng từ lịch sử.
  - Chưa đo FPS 3D runtime trực tiếp trên trình duyệt RTX 3050 (thuộc phạm vi Phase 4 & Phase 8).

### 5. Kết quả Kiểm thử (Đã thực thi thực tế)
- **Phase 0 POC (Vitest):** `7/7` PASSED + `tsc -b && vite build` PASSED.
- **Phase 1 Backend Unit Tests (`AUTO360.UnitTests`):** `9/9` PASSED.
- **Phase 1 Backend Integration Tests (`AUTO360.IntegrationTests` trên `AUTO360_DB` thật):** `3/3` PASSED (bao gồm hồi quy VIN-brand, ASCII slug, multi-variant, `VehicleReservation`, `OrderStatusHistory`, security headers và `/health/db`).
- **Phase 1 Customer Portal (`frontend/customer`):** `2/2` Vitest PASSED + `tsc -b && vite build` PASSED (`260ms`).
- **Phase 1 Admin Portal (`frontend/admin`):** `tsc -b && vite build` PASSED (`1.19s`).
- **Secret Scan:** `0` mật khẩu / chuỗi kết nối nhạy cảm trong mã nguồn & cấu hình.

### 6. Công việc Tiếp theo (Phase 2 – Identity & Authorization)
1. Triển khai JWT Access Token (15p) + Refresh Token Rotation (`HttpOnly` Cookie + `TokenFamilyId` Reuse Detection) + CSRF `X-XSRF-TOKEN`.
2. Xây dựng Dynamic Permission Authorization (`[HasPermission]`, `IShowroomScopeService`, chống tự nâng quyền, bảo vệ Super Admin cuối cùng) & `AuditLog` middleware/service.
3. Xây dựng đầy đủ `/api/v1/auth`, `/api/v1/users`, `/api/v1/roles`, `/api/v1/permissions`, `/api/v1/audit-logs`.
4. Dựng giao diện Đăng nhập/Đăng ký/Hồ sơ ở Customer Portal & Đăng nhập + Dynamic Permission Sidebar ở Admin Portal.
5. Chạy bộ xUnit Security & RBAC Integration Tests (TC-01..TC-04).
