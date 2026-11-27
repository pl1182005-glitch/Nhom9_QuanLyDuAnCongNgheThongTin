# AUTO360 – Premium Automotive Digital Showroom & 3D Car Configurator

> **Slogan:** *AUTO360 – Configure Your Dream Car.*  
> **Kiến trúc chính thức:** **Microservices Architecture** (ASP.NET Core `.NET 10 LTS` + YARP API Gateway + Database-per-Service trên Microsoft SQL Server 2022 + RabbitMQ Event-Driven Architecture / Transactional Outbox / Idempotent Consumer + OpenTelemetry + Serilog + Docker Compose + Dual-SPA React 19 / Three.js / Ant Design 6)

---

## 1. Trạng thái Dự án

- **Phase 0 – Planning & Technical Validation:** Hoàn tất (3D GLB Color Interpolation POC — `7/7` Vitest PASS, `storage/models/poc-coupe.glb`).
- **Phase 1 – Baseline Checkpoint (Legacy Monolith):** Đã lưu checkpoint Git tại tag **`v0.2.0-monolith-checkpoint`** (`d47b017`), bảo toàn mã nguồn cũ tại `backend/legacy/` và database lịch sử `AUTO360_DB` không xóa bỏ.
- **Phase A – Microservices Architecture Migration:** Hoàn tất (30 Skills trong `.agents/skills/` bao gồm `auto360-microservices`, bộ tài liệu Microservices đầy đủ trong `docs/` kèm sơ đồ Mermaid, ADR chọn `RabbitMQ.Client 7.3.0` Apache-2.0 thay MassTransit commercial).
- **Phase B – Core Microservices Vertical Slice (ĐÃ HOÀN TẤT & NGHIỆM THU):**
  - `BuildingBlocks/*` (5 thư viện kỹ thuật thuần: `Contracts`, `Security`, `Observability`, `Web`, `Messaging` — không chứa `DbContext` nghiệp vụ).
  - `AUTO360.Gateway` (`:5000`, YARP Reverse Proxy, JWT perimeter + edge invalid-token rejection, `AuthorizationPolicy`, per-user/IP rate limiter, Correlation ID propagation, Security Headers/CSP).
  - `AUTO360.Identity.API` (`:5011`, DB độc lập `auto360_identity_db` — 15 bảng, Auth, JWT 15p, HttpOnly Refresh Token Rotation + atomic `ExecuteUpdateAsync` + Reuse Detection, CSRF double-submit, Dynamic RBAC 37 quyền / 8 vai trò, chống tự nâng quyền, bảo vệ Last SuperAdmin, Transactional Outbox).
  - `AUTO360.Catalog.API` (`:5012`, DB độc lập `auto360_catalog_db` — 18 bảng, 8 Brands, 24 CarModels, 30 CarVariants, 180 Specs, 7 Car3DAssets placeholder GLB, Defense-in-Depth JWT, Outbox `CarPriceChangedV1`, Idempotent Consumer `UserRegisteredAuditHandler`, static `/storage`).
  - `frontend/customer` (`:5173`) và `frontend/admin` (`:5174/admin/`) đã kết nối hoàn toàn qua **`AUTO360.Gateway` (`:5000`)**.
  - **Đã pass Code Review độc lập + Fix Pass (7/7 Critical, 9/9 Important):** `13/13` xUnit Microservices Tests PASSED, Live Gateway Proxy Smoke PASSED, Frontends Build & Tests PASSED, `SECRET_HYGIENE_CLEAN`.
- **Giai đoạn kế tiếp:** **Phase C – Configurator Service (`auto360_configurator_db`), Option Compatibility Engine & Interactive 3D Showroom / Car Configurator UI**.

Xem chi tiết tại [docs/PROGRESS.md](docs/PROGRESS.md), [docs/MICROSERVICES_ARCHITECTURE.md](docs/MICROSERVICES_ARCHITECTURE.md) và [docs/TEST_REPORT.md](docs/TEST_REPORT.md).

---

## 2. Cấu trúc Dự án

```text
AUTO360/
├── .agents/skills/                      # 22 Skills gốc + 8 AUTO360 Custom Skills (gồm auto360-microservices)
├── docker-compose.yml                   # Profiles: infra | core | business | extended
├── .env.example                         # Mẫu biến môi trường (0 mật khẩu thật)
├── .dockerignore
├── frontend/
│   ├── customer/                        # React 19 + TS + Vite 8 + Tailwind 4 + Three/R3F/Drei + GSAP/Motion
│   └── admin/                           # React 19 + TS + Vite 8 + Ant Design 6 + Recharts (/admin)
├── backend/
│   ├── AUTO360.sln                      # 9 project .NET 10 (5 BuildingBlocks + Gateway + Identity + Catalog + Tests)
│   ├── src/
│   │   ├── BuildingBlocks/              # Contracts, Security, Observability, Web, Messaging (Outbox/Inbox)
│   │   ├── ApiGateway/AUTO360.Gateway/  # YARP Reverse Proxy (:5000)
│   │   └── Services/
│   │       ├── Identity/AUTO360.Identity.API/   # (:5011) -> auto360_identity_db
│   │       └── Catalog/AUTO360.Catalog.API/     # (:5012) -> auto360_catalog_db
│   ├── tests/AUTO360.Microservices.Tests/       # 13 kiểm thử tự động (Isolation, Security, Outbox, Idempotency)
│   └── legacy/                                  # Bảo toàn nguyên vẹn Phase 1 Modular Monolith
├── database/
│   ├── scripts/                         # identity_001_Initial.sql, catalog_001_Initial.sql (EF Core Idempotent DDL)
│   ├── seeds/                           # Script đối chiếu SSMS
│   └── diagrams/                        # erd.mmd
├── storage/
│   ├── models/                          # poc-coupe.glb (590,280 bytes) + poc-coupe.metadata.json
│   └── images/                          # poc-coupe-fallback.svg
├── poc/3d-color-poc/                    # Phase 0 3D GLB Loader & Smooth Paint Interpolation POC
└── docs/                                # Bộ tài liệu Microservices & Thiết kế toàn diện
```

---

## 3. Hướng dẫn Chạy Hệ thống (Phase B Microservices)

### 3.1 Chế độ Hybrid (Khuyên dùng khi phát triển trên Windows + SQL Server 2022)
1. Thiết lập `.NET User Secrets` cho từng service (xem chi tiết trong [docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md)).
2. Chạy Migration độc lập cho từng service DB:
   ```powershell
   dotnet ef database update --project backend\src\Services\Identity\AUTO360.Identity.API --startup-project backend\src\Services\Identity\AUTO360.Identity.API
   dotnet ef database update --project backend\src\Services\Catalog\AUTO360.Catalog.API --startup-project backend\src\Services\Catalog\AUTO360.Catalog.API
   ```
3. Khởi chạy hạ tầng RabbitMQ + Jaeger bằng Docker (khi máy đã cài Docker Desktop):
   ```powershell
   copy .env.example .env   # điền giá trị bí mật cục bộ vào .env (git-ignored)
   docker compose --profile infra up -d
   ```
4. Khởi chạy 3 tiến trình Backend (mỗi lệnh trong 1 terminal PowerShell):
   ```powershell
   dotnet run --project backend\src\Services\Identity\AUTO360.Identity.API --urls http://localhost:5011
   dotnet run --project backend\src\Services\Catalog\AUTO360.Catalog.API --urls http://localhost:5012
   dotnet run --project backend\src\ApiGateway\AUTO360.Gateway --urls http://localhost:5000
   ```
   - **API Gateway (Điểm vào duy nhất):** `http://localhost:5000` (`/health/live`, `/gateway/info` ở Dev)
   - **Identity Swagger (Dev):** `http://localhost:5011/swagger`
   - **Catalog Swagger (Dev):** `http://localhost:5012/swagger`
5. Khởi chạy Customer Portal (`:5173`) & Admin Portal (`:5174/admin/`):
   ```powershell
   cd frontend\customer && npm run dev
   cd frontend\admin && npm run dev
   ```

### 3.2 Chạy Toàn bộ Kiểm thử Tự động
```powershell
dotnet test backend\AUTO360.sln --verbosity normal
cd frontend\customer && npm run test && npm run build
cd frontend\admin && npm run build
cd poc\3d-color-poc && npm run test
```
