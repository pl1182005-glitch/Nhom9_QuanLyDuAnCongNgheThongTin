# AUTO360 – Premium Automotive Digital Showroom & 3D Car Configurator

> **Slogan:** *AUTO360 – Configure Your Dream Car.*  
> **Kiến trúc chính thức:** **Microservices** với Node.js, NestJS và TypeScript, cùng Next.js cho Customer và Admin. Dữ liệu dùng SQL Server 2022, mỗi service một database. Giao tiếp sự kiện dùng RabbitMQ với Transactional Outbox và consumer idempotent. Customer dùng Three.js, Admin dùng Ant Design 6.

---

## 1. Trạng thái Dự án

- **Phase 0 – Planning & Technical Validation:** Hoàn tất (3D GLB Color Interpolation POC — `7/7` Vitest PASS, `storage/models/poc-coupe.glb`).
- **Phase 1 – Baseline Checkpoint (Legacy Monolith):** Xem mã nguồn lịch sử tại tag **`v0.2.0-monolith-checkpoint`** (`d47b017`) và database lịch sử `AUTO360_DB`.
- **Phase A – Microservices Architecture Migration:** Hoàn tất (30 Skills trong `.agents/skills/` bao gồm `auto360-microservices`, bộ tài liệu Microservices đầy đủ trong `docs/` kèm sơ đồ Mermaid, ADR chọn `RabbitMQ.Client 7.3.0` Apache-2.0 thay MassTransit commercial).
- **Phase B – Core Microservices Vertical Slice (`v0.3.0-microservices-phaseB`):** Hoàn tất (`BuildingBlocks/*`, `AUTO360.Gateway :5000`, `Identity.API :5011` → `auto360_identity_db`, `Catalog.API :5012` → `auto360_catalog_db`).
- **Phase C – Configurator Service & Luxury 3D Customer Portal (`v0.4.0-microservices-phaseC`):** Hoàn tất (`Configurator.API :5013` → `auto360_configurator_db`, `OptionCompatibilityEngine`, Customer Portal 3D Showroom/Configurator/Garage).
- **Phase D – Business Core Microservices & Order/Deposit Saga (ĐÃ HOÀN TẤT & NGHIỆM THU):**
  - **`AUTO360.Inventory.API`** (`:5014` → `auto360_inventory_db`, 7 bảng): 3 Showrooms, 12 xe VIN, giữ chỗ concurrency an toàn (`UPDLOCK, READPAST`, `RowVersion`, `UX_VehicleReservations_ActiveVehicle`, `UX_VehicleReservations_ActiveOrder`), expiration reaper 30s, Branch Scoping & S2S HMAC Auth.
  - **`AUTO360.Payment.API`** (`:5016` → `auto360_payment_db`, 5 bảng): Sandbox Deposit có Idempotency theo `(CustomerId, IdempotencyKey)` + `RequestHash`, `UX_Payments_SucceededOrder`, Refund RBAC (`payment.refund`) + Branch Scoping theo `ShowroomId`.
  - **`AUTO360.Sales.API`** (`:5015` → `auto360_sales_db`, 9 bảng): Quotations 7 ngày, Orders (`OrderStateMachine`), **Order & Deposit Saga Orchestrator** (khóa VIN + tự động bù trừ giải phóng VIN khi thanh toán thất bại/hủy/hết hạn + 4 Idempotent Saga Consumers), phân quyền RBAC theo từng transition + Branch Scoping.
  - **Customer Portal Checkout & `/orders`:** `CheckoutDrawerModal` trong Studio 3D + trang `OrdersPage` với Order Timeline, Saga Telemetry, thanh toán Sandbox `Idempotency-Key` bền vững và demo Saga Compensation.
  - **Đã pass Code Review độc lập Phase D (9/9 Critical, 8/8 Important):** **`29/29`** xUnit Tests PASSED trên 6 SQL Server DB thật, Startup Manager (`Smoke.Tests.ps1` + `./run -Doctor`) & Live 7-Service Gateway Smoke PASSED, `4/4` Customer Vitest & 2 Frontend Builds PASSED, `SECRET_HYGIENE_CLEAN`.
- **Giai đoạn kế tiếp:** **Phase E – Appointment Service (`auto360_appointment_db`), CMS Service (`auto360_cms_db`), Notification Service (`auto360_notification_db`, SignalR) & Full Admin Portal**.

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
│   ├── customer/                        # Next.js + TypeScript + Tailwind 4 + Three/R3F/Drei
│   └── admin/                           # Next.js + TypeScript + Ant Design 6 (/admin/)
├── backend-node/                        # NestJS Gateway và sáu service nghiệp vụ
│   └── src/common/services.json         # Cổng, database và dependency của các service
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

## 3. Khởi chạy AUTO360 trên Windows

Mở PowerShell tại thư mục gốc và chạy `./run`. Launcher khởi chạy NestJS và Next.js rồi tự mở một tab Customer. Truy cập Admin thủ công ở <http://localhost:5173/admin/> bằng tài khoản có vai trò `SuperAdmin`. Dùng `./status` để xem tiến trình và `./stop` khi kết thúc. Trên PowerShell 5.1 có thể dùng `.\run.cmd` nếu cần.

Xem [Quick Start](docs/QUICK_START.md) để cấu hình lần đầu và [Startup Manager](docs/STARTUP_MANAGER.md) để tra các lệnh Doctor, restart và logs.

### 3.1 Kiểm tra môi trường

Dùng `./run -Doctor` để kiểm tra runtime Node.js, cấu hình, cổng và SQL Server. Dùng `./logs <service> -Errors` để đọc lỗi của một service. Xem [cấu hình NestJS và các database](docs/STARTUP_MANAGER.md#sql-server-và-migration).

### 3.2 Chạy Toàn bộ Kiểm thử Tự động
```powershell
npm --prefix backend-node run test
npm --prefix backend-node run build
npm --prefix frontend/customer run test
npm --prefix frontend/customer run build
npm --prefix frontend/admin run build
npm --prefix poc/3d-color-poc run test
```
