# Changelog – AUTO360

Tất cả các thay đổi đáng chú ý của dự án được ghi nhận tại tệp này theo chuẩn [Keep a Changelog](https://keepachangelog.com/vi/1.1.0/).

---

## [0.2.0-phase1] – 2026-11-27

### Added
- Xác minh 22 Skills trong `.agents/skills/` và bổ sung **7 Custom Skills chuyên biệt** (`auto360-architecture`, `auto360-threejs`, `auto360-animation`, `auto360-backend`, `auto360-sql-server`, `auto360-security`, `auto360-performance`).
- Khởi tạo Git repository (`main`) và toàn bộ cấu trúc dự án chuẩn (`backend/`, `frontend/customer/`, `frontend/admin/`, `database/`, `storage/`).
- Khởi tạo Clean Architecture Backend `.NET 10 LTS` (`AUTO360.sln`: `Domain`, `Application`, `Infrastructure`, `API`, `UnitTests`, `IntegrationTests`) với 48+ thực thể nghiệp vụ + ASP.NET Core Identity.
- Tạo thực tế cơ sở dữ liệu **`AUTO360_DB`** trên Microsoft SQL Server 2022 (`LAPTOP-89PPR49Q`, Windows Authentication qua `.NET User Secrets`) với **57 bảng**, 2 EF Core Migrations (`InitialCreate`, `Phase1ReviewHardening`), DDL idempotent (`database/scripts/002_FullSchema_Idempotent.sql`) và Modular Seed Data (8 Brands, 24 CarModels, 30 CarVariants, 7 Car3DAssets placeholder hợp lệ, 23 Options, 6 OptionRules, 3 Showrooms, 12 VIN InventoryVehicles, 168 AppointmentSlots, 37 Permissions, 8 Roles, 9 Dev Users, CMS & SystemSettings).
- Khởi tạo **Customer Portal** (`frontend/customer` — React 19, TS, Vite 8, Tailwind CSS 4 `@theme` Design System tokens, R3F/Three/Drei, GSAP, Motion, Zustand, TanStack Query, Axios, React Router, RHF, Zod) và **Admin Portal** (`frontend/admin` — React 19, TS, Vite 8, Ant Design 6 `viVN`, Recharts) kết nối trực tiếp `/api/v1/system/*` & `/health/db`.

### Fixed (Phase 1 Code Review Hardening)
- Sửa ánh xạ VIN sang `CarVariant` theo `ModelSlug` tường minh thay vì chỉ mục mảng; chuẩn hóa slug sang ASCII không dấu; thêm 6 phiên bản xe thứ cấp (30 variants); gỡ `IsRequired` khỏi màu sơn đơn; bổ sung `VehicleReservation` và `OrderStatusHistory` đồng bộ cho dữ liệu seed.
- Bảo toàn `DeleteBehavior.Cascade` cho các bảng con ASP.NET Core Identity, `RolePermissions` và owned collections đồng thời giữ `Restrict` mặc định tránh lỗi multiple cascade paths trên SQL Server.
- Chuyển truy vấn thống kê từ `SystemStatusController` sang `ISystemStatusService` trong tầng Application (đảm bảo ranh giới Clean Architecture).
- Nâng cấp Rate Limiter sang cơ chế phân vùng theo User/IP; khóa fallback CORS localhost trong Production; bổ sung Security Response Headers (`nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy`), `UseHsts`/`UseHttpsRedirection` ngoài Development, covering `INCLUDE` indexes, `DESC` timestamp indexes và các `CHECK` constraints bổ sung.

### Verified
- Backend: `dotnet build` (`0 warnings, 0 errors`), `AUTO360.UnitTests` (`9/9 PASSED`), `AUTO360.IntegrationTests` trên `AUTO360_DB` (`3/3 PASSED`), `sqlcmd` xác minh 57 bảng & dữ liệu seed.
- Frontends: `frontend/customer` (`2/2 Vitest PASSED`, `tsc -b && vite build` 0 errors), `frontend/admin` (`tsc -b && vite build` 0 errors), `0 vulnerabilities`, `0 hardcoded secrets`.

---

## [0.1.0-phase0] – 2026-11-27

### Added
- Hoàn tất khảo sát môi trường phát triển cục bộ, kiểm chứng ma trận tương thích, khởi tạo 17 tài liệu trong `docs/` và kiểm chứng **3D GLB Color Interpolation POC** (`poc/3d-color-poc/`, `storage/models/poc-coupe.glb` — 7/7 Vitest passed, build 0 errors).
