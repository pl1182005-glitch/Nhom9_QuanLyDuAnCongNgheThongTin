# AUTO360 – Premium Automotive Digital Showroom & 3D Car Configurator

> **Slogan:** *AUTO360 – Configure Your Dream Car.*  
> **Kiến trúc:** Modular Monolith + Clean Architecture (ASP.NET Core `.NET 10 LTS` + Microsoft SQL Server 2022 `AUTO360_DB` + React 19 + Three.js / React Three Fiber + Ant Design 6)

---

## 1. Trạng thái Dự án

- **Phase 0 – Planning & Technical Validation:** Hoàn tất (17 tài liệu `docs/`, 3D GLB Color Interpolation POC — 7/7 Vitest PASS).
- **Phase 1 – Foundation:** Hoàn tất (`.NET 10` Clean Architecture Backend, SQL Server `AUTO360_DB` 57 bảng + Seed Data thực tế, Customer Portal & Admin Portal Foundations, Code Review Fix Pass — toàn bộ build & test xanh).
- **Giai đoạn kế tiếp:** **Phase 2 – Identity, JWT Refresh Rotation & Dynamic RBAC**.

Xem tiến độ chi tiết tại [docs/PROGRESS.md](docs/PROGRESS.md) và kết quả kiểm thử tại [docs/TEST_REPORT.md](docs/TEST_REPORT.md).

---

## 2. Cấu trúc Dự án

```text
AUTO360/
├── .agents/skills/          # 22 Skills gốc + 7 AUTO360 Custom Skills
├── frontend/
│   ├── customer/            # React 19 + TS + Vite 8 + Tailwind 4 + Three/R3F/Drei + GSAP/Motion
│   └── admin/               # React 19 + TS + Vite 8 + Ant Design 6 + Recharts (/admin)
├── backend/
│   ├── AUTO360.sln
│   ├── src/
│   │   ├── AUTO360.Domain/
│   │   ├── AUTO360.Application/
│   │   ├── AUTO360.Infrastructure/
│   │   └── AUTO360.API/
│   └── tests/
│       ├── AUTO360.UnitTests/
│       └── AUTO360.IntegrationTests/
├── database/
│   ├── scripts/             # EF Core Idempotent SQL DDL Scripts
│   ├── seeds/               # SSMS Verification & Reference Lookups SQL Scripts
│   └── diagrams/            # erd.mmd (Mermaid ERD)
├── storage/
│   ├── models/              # poc-coupe.glb + poc-coupe.metadata.json
│   ├── textures/
│   ├── hdri/
│   └── images/              # poc-coupe-fallback.svg
├── poc/3d-color-poc/        # Phase 0 3D GLB Loader & Smooth Paint Interpolation POC
└── docs/                    # Trọn bộ 17 tài liệu kỹ thuật dự án
```

---

## 3. Hướng dẫn Chạy Toàn bộ Hệ thống (Phase 1 Baseline)

### 3.1 Cấu hình SQL Server (`AUTO360_DB`) bằng `.NET User Secrets`
Không lưu mật khẩu trong mã nguồn. Từ `backend/src/AUTO360.API`:
```powershell
dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Server=LAPTOP-89PPR49Q;Database=AUTO360_DB;Trusted_Connection=True;TrustServerCertificate=True;MultipleActiveResultSets=True;"
```

### 3.2 Chạy Backend ASP.NET Core API (`http://localhost:5080`)
```powershell
cd backend
dotnet ef database update --project src\AUTO360.Infrastructure --startup-project src\AUTO360.API
dotnet run --project src\AUTO360.API
```
- Swagger UI: `http://localhost:5080/swagger`
- SQL Server Health Check: `http://localhost:5080/health/db`
- System Overview API: `http://localhost:5080/api/v1/system/overview`

### 3.3 Chạy Customer Portal (`http://localhost:5173`) & Admin Portal (`http://localhost:5174/admin/`)
```powershell
# Terminal 1 – Customer Portal
cd frontend\customer
npm install
npm run dev

# Terminal 2 – Admin Portal
cd frontend\admin
npm install
npm run dev
```

### 3.4 Chạy Toàn bộ Kiểm thử
```powershell
# Backend Unit + Integration Tests (chạy thật trên AUTO360_DB)
dotnet test backend\AUTO360.sln

# Customer Portal Tests
cd frontend\customer && npm run test

# Phase 0 3D GLB POC Tests
cd poc\3d-color-poc && npm run test
```
