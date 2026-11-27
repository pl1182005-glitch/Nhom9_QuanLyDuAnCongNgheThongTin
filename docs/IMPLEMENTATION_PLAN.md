# Implementation Plan – AUTO360

> **Mục tiêu:** Xây dựng trọn vẹn hệ thống **AUTO360 – Premium Automotive Digital Showroom & 3D Car Configurator** theo mô hình Modular Monolith + Clean Architecture, triển khai tuần tự từ Phase 0 đến Phase 8, mỗi phase đều phải build, run, test thực tế và cập nhật `PROGRESS.md` + `CHANGELOG.md`.
>
> **Tech Stack đã chốt & kiểm chứng (Phase 0):**
> - Backend: ASP.NET Core Web API (`.NET 10.0.301 LTS`), EF Core `10.0.15`, Identity `10.0.15`, JwtBearer `10.0.15`, FluentValidation `12.2.0`, Serilog `10.0.0`, SignalR, Swashbuckle `10.3.1`, xUnit `2.9.3`.
> - Database: Microsoft SQL Server 2022 Developer Edition (`Server=LAPTOP-89PPR49Q;Database=AUTO360_DB;...` cấu hình qua `.NET User Secrets`).
> - Customer Frontend: React `19.3.x`, TypeScript, Vite `8.x`, Tailwind CSS `4.3.x`, Three.js `0.187.x`, R3F `9.8.x`, Drei `10.7.x`, GSAP `3.15.x`, Motion `14.x`, Zustand `5.1.x`, TanStack Query `5.x`, Axios, React Router `7.x`, React Hook Form `7.x`, Zod `4.x`.
> - Admin Portal: React `19.3.x`, TypeScript, Vite `8.x`, Ant Design `6.7.x`, Recharts `3.11.x`.

---

## Global Constraints (Bắt buộc mọi Phase)

1. Không hardcode dữ liệu nghiệp vụ chính; mọi dữ liệu lấy từ SQL Server qua Backend REST API.
2. Không thay SQL Server bằng SQLite/MongoDB/Firebase/Supabase/localStorage.
3. Không lưu secret / mật khẩu SQL / JWT signing key trong Git repository (dùng `.NET User Secrets` & `.env.local` nằm trong `.gitignore`).
4. Mọi tính toán giá cấu hình, kiểm tra xung đột option, kiểm tra trùng lịch hẹn, giữ xe VIN và phân quyền đều thực thi tại Backend.
5. Không báo cáo hoàn thành khi chưa chạy build + test thực tế.
6. Giao diện mặc định Tiếng Việt; mã nguồn, tên bảng, class, biến và REST endpoint dùng Tiếng Anh.

## Review Focus (5 Nhóm Lỗi Rủi ro Cao Phải Gắn Test Chặt)

1. **Double-booking / Race condition trên VIN & Lịch lái thử:** Hai request đồng thời giữ cùng 1 `InventoryVehicle` hoặc đặt suất cuối của `AppointmentSlot` phải có đúng 1 request thành công và 1 request nhận `409 Conflict`.
2. **Price Tampering & Mutated Historical Orders:** Client sửa giá payload hoặc Admin đổi `BasePrice` sau khi khách đã đặt cọc không được làm thay đổi giá tính ở Backend hay đơn hàng cũ (Snapshot integrity).
3. **Refresh Token Reuse & Privilege Escalation:** Gửi lại refresh token đã xoay vòng phải thu hồi toàn bộ `TokenFamilyId`; user không thể tự nâng quyền hay vô hiệu hóa Super Admin cuối cùng; nhân viên chi nhánh A không thể đọc/sửa đơn chi nhánh B (`403`).
4. **3D Memory Leak & Material Cache Mutation:** Chuyển qua lại nhiều xe hoặc đổi màu liên tục không được đột biến shared material trong `useGLTF` cache và phải `dispose()` GPU resources khi unmount.
5. **Invalid File Upload / XSS in CMS:** Upload file giả đuôi `.glb` (sai magic bytes), path traversal (`../../`) hoặc chèn `<script>` vào bài viết CMS phải bị chặn/sanitize hoàn toàn ở Backend.

---

## Phase 0 – Planning & Technical Validation *(Đã hoàn tất – 2026-11-27)*

**Deliverables:**
- [x] Khảo sát workspace & kiểm chứng toàn bộ công cụ (`Node 24`, `.NET 10 LTS`, `dotnet-ef 10`, `SQL Server 2022`, `Git`, `RTX 3050`, `Ollama`).
- [x] Kiểm chứng ma trận tương thích thư viện (NuGet .NET 10 + npm React 19 / R3F 9 / Drei 10 / AntD 6 / Vite 8 / Tailwind 4).
- [x] Hoàn thiện bộ tài liệu trong `docs/` (17 tài liệu chuẩn + `database/diagrams/erd.mmd`).
- [x] Sinh file mô hình 3D thật chuẩn glTF 2.0 (`storage/models/poc-coupe.glb` + `poc-coupe.metadata.json`, đánh dấu `isPlaceholder: true`).
- [x] Xây dựng & kiểm chứng **3D Proof of Concept** (`poc/3d-color-poc/`): tải GLB, clone material theo metadata, nội suy mượt màu sơn `MeshPhysicalMaterial` (Metallic/Glossy/Matte/Pearl) theo từng frame bằng `useFrame` không reload model, bật/tắt cánh gió & đèn, chuyển camera preset, kiểm thử build (`tsc` + `vite build`) & unit tests (`vitest` — 7/7 passed).
- [x] Cập nhật `PROGRESS.md`, `CHANGELOG.md`, `TEST_REPORT.md` và trình duyệt trước khi khởi tạo cấu trúc đầy đủ ở Phase 1.

**Exit Gate Phase 0:** Tài liệu đầy đủ, `poc-coupe.glb` hợp lệ chuẩn glTF 2.0, POC build xanh và toàn bộ Vitest tests pass.

---

## Phase 1 – Foundation (Khởi tạo Kiến trúc & SQL Server Baseline) *(Đã hoàn tất – 2026-11-27)*

**Deliverables:**
- [x] Khởi tạo Git repository + `.gitignore` chuẩn (.NET, Node, `.env*`, `*.tsbuildinfo`, `storage/uploads/`, bin/obj).
- [x] Khởi tạo cấu trúc thư mục chuẩn: `frontend/customer`, `frontend/admin`, `backend/` (`AUTO360.sln` + `Domain`, `Application`, `Infrastructure`, `API`, `tests/AUTO360.UnitTests`, `tests/AUTO360.IntegrationTests`), `database/{scripts,seeds,diagrams}`, `storage/{models,textures,hdri,images}`.
- [x] Cấu hình `.NET User Secrets` cho SQL Server Connection String (`AUTO360_DB`) và JWT/Dev Seed settings; cấu hình Serilog + Global Exception Handling (`ProblemDetails`) + OpenAPI/Swagger + Health Check (`/health`, `/health/db`) + Security Headers + Partitioned Rate Limiter.
- [x] Xây dựng toàn bộ Entities trong `AUTO360.Domain` và `Auto360DbContext` + Fluent Configurations (`IEntityTypeConfiguration`) trong `AUTO360.Infrastructure`.
- [x] Chạy `dotnet ef migrations add InitialCreate` + `Phase1ReviewHardening` và `dotnet ef database update` tạo thực tế database `AUTO360_DB` (57 bảng) trên Microsoft SQL Server `LAPTOP-89PPR49Q`.
- [x] Viết Modular Seeders idempotent (8 thương hiệu, 24 mẫu xe, 30 phiên bản, 7 3D assets placeholder, 23 options, 6 rules, 3 chi nhánh showroom, 9 tài khoản demo 8 vai trò chỉ chạy trong Development, 12 tồn kho VIN, lịch hẹn/đơn hàng/CMS mẫu) + xuất SQL scripts vào `database/scripts/` và `database/seeds/`.
- [x] Khởi tạo `frontend/customer` (React 19 + TS + Vite 8 + Tailwind 4 `@theme` Design Tokens + Axios + TanStack Query + Router) và `frontend/admin` (React 19 + TS + Vite 8 + Ant Design 6 `viVN` + Recharts + Router) kết nối dữ liệu thật từ `AUTO360_DB`.
- [x] Thực hiện Code Review độc lập Phase 1, sửa triệt để 5/5 Critical & 7/7 Important, pass toàn bộ build & test (`9` Unit + `3` Integration + `2` Customer Vitest + builds xanh).

**Exit Gate Phase 1:** `dotnet build`, `dotnet test`, `dotnet ef database update`, `/health/db` trả `Healthy` từ SQL Server thật, cả 2 frontend build xanh.

---

## Phase 2 – Identity, Security & Dynamic RBAC

**Deliverables:**
- [ ] Triển khai ASP.NET Core Identity + JWT Access Token (15p) + Refresh Token Rotation (`HttpOnly` Cookie + `RefreshTokens` table + Reuse Attack Family Revocation) + CSRF double-submit protection.
- [ ] Triển khai Account Lockout, Password Reset flow (sandbox dev log), Change Password.
- [ ] Triển khai Dynamic Permission Authorization (`PermissionPolicyProvider`, `PermissionAuthorizationHandler`, `[HasPermission]`) + `IShowroomScopeService`.
- [ ] API đầy đủ cho `/api/v1/auth`, `/api/v1/users`, `/api/v1/roles`, `/api/v1/permissions`, `/api/v1/audit-logs`.
- [ ] Invariants bảo mật: chặn self-privilege escalation, chặn vô hiệu hóa Super Admin cuối cùng, tự động ghi `AuditLogs` cho mọi thao tác nhạy cảm, không ghi password/token vào Serilog.
- [ ] Customer Auth UI (Đăng nhập / Đăng ký / Quên mật khẩu / Hồ sơ) & Admin Auth UI + Dynamic Permission Sidebar.
- [ ] Integration Tests (xUnit) kiểm chứng đăng nhập, xoay vòng refresh token, reuse detection, truy cập trái phép `401/403`, showroom isolation và bảo vệ Super Admin cuối cùng.

**Exit Gate Phase 2:** Tất cả test bảo mật & phân quyền xUnit pass 100%, đăng nhập hoạt động đồng bộ trên Customer & Admin.

---

## Phase 3 – Catalog & Customer Luxury Experience

**Deliverables:**
- [ ] Backend API: `/api/v1/brands`, `/api/v1/segments`, `/api/v1/cars`, `/api/v1/variants`, `/api/v1/favorites`, `/api/v1/cars/compare` với tìm kiếm, lọc đa điều kiện, sắp xếp, server-side pagination và Redis/Memory cache ngắn hạn hợp lý.
- [ ] Customer Homepage điện ảnh: Transparent-to-Solid Header + Double-Drawer Mega Menu, Cinematic Hero (GSAP ScrollTrigger + reduced-motion), Brand Strip, Featured / New / Popular Cars, Showroom Story, 3D Configurator Teaser, Promotions, Automotive News, Quick Lead Form, CMS Footer.
- [ ] Trang Danh mục xe (`/cars`): bộ lọc đa điều kiện đồng bộ 2 chiều với URL query string, debounce search, skeleton loading, pagination.
- [ ] Trang Chi tiết xe (`/cars/:slug`): Variant switcher cập nhật giá/thông số tức thời, Gallery ngoại/nội thất, Video, bảng thông số kỹ thuật, tồn kho theo chi nhánh, xe tương tự, yêu thích, so sánh, nút dẫn sang Showroom 3D & Configurator.
- [ ] Trang So sánh xe (`/compare`): so sánh 2–4 phiên bản, highlight khác biệt & toggle *"Chỉ hiện khác biệt"*.

**Exit Gate Phase 3:** CRUD thương hiệu/xe qua API hiển thị tức thì ở Customer Portal; bộ lọc URL sync, so sánh, yêu thích đều chạy dữ liệu thật từ SQL Server và pass integration + Vitest tests.

---

## Phase 4 – Interactive 3D Showroom & 3D Car Configurator (Trọng tâm)

**Deliverables:**
- [ ] Backend API `/api/v1/assets3d`, `/api/v1/options`, `/api/v1/configurations`:
  - `OptionCompatibilityEngine` (Requires, Conflicts, Includes, VariantScope) + Server-side Price Calculator.
  - Lưu cấu hình vào My Garage, nhân bản, cập nhật, xóa (chống IDOR), sinh `ShareCode` duy nhất và truy xuất qua URL `/configure/share/:code`.
- [ ] Tích hợp 3D Rendering Engine thương mại vào `frontend/customer`:
  - GLB Loader (`useGLTF` + Draco/Meshopt support) + Clone Material + GPU Disposal.
  - Showroom HDRI lighting, Contact Shadows, sàn phản chiếu, chế độ Ngày/Đêm, bật/tắt đèn, môi trường showroom, mở cửa/capo/cốp (khi model hỗ trợ), Hotspots, Auto-rotate, Fullscreen, Reset camera, Quality selector (`Low/Medium/High`), WebGL 2D Fallback.
  - Smooth Paint Color Interpolation (`useFrame` + `MeshPhysicalMaterial`) không tải lại GLB; tự động đổi góc camera theo nhóm option.
- [ ] Giao diện 3D Car Configurator đầy đủ 6 nhóm option (Exterior, Wheels, Interior, Performance, Tech & Comfort, Packages), Undo/Redo, Reset, hộp thoại giải quyết xung đột/phụ thuộc option, thanh tổng giá trực tiếp, trang Tổng kết cấu hình & in/xuất tóm tắt.
- [ ] Trang **My Garage** (`/garage`): quản lý, xem lại 3D, sửa, nhân bản, xóa, so sánh cấu hình, chuyển sang Báo giá/Đặt cọc.

**Exit Gate Phase 4:** Unit & Integration Tests kiểm chứng Compatibility Engine, chống gian lận giá từ client, lưu/mở lại cấu hình qua SQL Server; Vitest & E2E kiểm chứng đổi màu mượt trên model 3D thật.

---

## Phase 5 – Administration Portal & CMS

**Deliverables:**
- [ ] Admin Dashboard KPIs & Biểu đồ Recharts dữ liệu thật từ SQL Server (lọc theo khoảng thời gian & showroom).
- [ ] CRUD Brands, Segments/Lookups, CarModels, CarVariants, Specs, Gallery & quy trình `Draft / Published / Archived` + Preview.
- [ ] **3D Asset Studio** trong Admin: Upload GLB/texture/HDRI (magic-byte validation + SHA-256), Live 3D Inspector quét tự động Mesh/Material, gán `MaterialMappings`/`MeshMappings`/`CameraPresets`, quản lý phiên bản không phá vỡ cấu hình khách hàng cũ.
- [ ] **Configurator Manager**: CRUD OptionGroups, Options (color picker + PBR sliders), VariantOptions, Compatibility Rules Builder.
- [ ] **CMS & Media Library**: CRUD Banners, Articles, Pages, Promotions, NavigationItems (`Draft / Published / Scheduled` + HTML XSS Sanitization) và quản trị file Media Library.
- [ ] **RBAC Manager**: Quản lý Users, Dynamic Roles, Ma trận 35 Permissions, gán chi nhánh nhân viên và Audit Logs viewer.

**Exit Gate Phase 5:** Admin thêm thương hiệu/xe/option/banner mới → Customer Portal hiển thị ngay lập tức; test bảo vệ XSS và upload GLB không hợp lệ pass 100%.

---

## Phase 6 – Business Operations (Showroom, Inventory, Appointments, Sales, CRM, Reports)

**Deliverables:**
- [ ] **Showroom & Inventory:** CRUD chi nhánh, quản lý kho xe theo VIN duy nhất, phiếu nhập/xuất/chuyển kho, giữ xe (`VehicleReservations` + Filtered Unique Index + `RowVersion`) chống 2 đơn cùng giữ 1 VIN, cảnh báo tồn kho.
- [ ] **Appointments:** Quản lý khung giờ (`AppointmentSlots`), đặt lịch lái thử/tư vấn chống trùng lịch trong Transaction, đổi/hủy lịch phía khách, Calendar View & Table View phía Admin.
- [ ] **Quotation → Order → Mock Sandbox Deposit → Delivery:**
  - Snapshot cấu hình & đơn giá bất biến (cập nhật giá xe mới không ảnh hưởng đơn cũ).
  - Mock Payment Gateway (ghi nhãn Sandbox mô phỏng rõ ràng) hỗ trợ `Idempotency-Key` chống thanh toán trùng lặp.
  - Order State Machine chặt chẽ + `OrderStatusHistory` + quy trình hoàn tiền (`Refunds`).
- [ ] **CRM & Notifications:** Hồ sơ khách hàng 360°, ghi chú tư vấn, phân công Sales, phân loại Lead, thông báo thời gian thực qua SignalR Hub `/hubs/notifications`.
- [ ] **Reports:** Báo cáo doanh thu, tiền cọc, đơn hàng, tồn kho, lịch hẹn, nhân viên, mức quan tâm xe + xuất **Excel (ClosedXML)** & **PDF (QuestPDF)**.

**Exit Gate Phase 6:** Pass toàn bộ Integration Tests về race-condition giữ xe VIN, trùng lịch hẹn, idempotency đặt cọc và snapshot đơn hàng bất biến.

---

## Phase 7 – Advanced Features (Cô lập độc lập)

**Deliverables:**
- [ ] **Công cụ Tài chính:** Ước tính chi phí lăn bánh & trả góp đọc tham số thuế/phí/lãi suất từ `SystemSettings`, hiển thị rõ disclaimer dữ liệu tham khảo.
- [ ] **AI Car Advisor (Ollama Local):**
  - Service Backend kết nối Ollama local (mô hình lượng tử hóa tối ưu cho RTX 3050 4GB VRAM).
  - Grounded Retrieval đọc trực tiếp catalog/spec/giá từ SQL Server qua Application Service (read-only, tuyệt đối không sinh SQL, không bịa giá).
  - Cô lập hoàn toàn: nếu Ollama tắt, widget hiển thị thông báo thân thiện và toàn bộ AUTO360 vẫn vận hành bình thường.
- [ ] **Cinematic Polish & Advanced Analytics:** Tối ưu GSAP ScrollTrigger storytelling, phân tích chuyển đổi phễu khách hàng.

**Exit Gate Phase 7:** Công cụ tài chính chính xác theo tham số cấu hình; AI trả lời bám dữ liệu SQL Server khi Ollama chạy và fallback sạch khi Ollama tắt.

---

## Phase 8 – Finalization, Security Review & Verification

**Deliverables:**
- [ ] Chạy toàn bộ bộ kiểm thử: xUnit Unit + Integration Tests, Vitest Frontend/3D Tests, Playwright End-to-End & Responsive Tests (Desktop / Tablet / Mobile).
- [ ] Security Review checklist (Auth, RBAC, IDOR, CSRF, XSS, Upload Validation, Rate Limiting, Secret scan, Log redaction).
- [ ] Đo đạc hiệu năng 3D thực tế (FPS trên các mức Low/Medium/High, kiểm tra GPU disposal) và tối ưu bundle size.
- [ ] Tạo script & hướng dẫn Backup/Restore SQL Server thực tế + hoàn thiện `README.md`, `TEST_REPORT.md`, `DEPLOYMENT_GUIDE.md`, `PROGRESS.md`, `CHANGELOG.md` và kịch bản Demo đồ án.
