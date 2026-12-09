# Deployment, SQL Server, Microservices & SSMS Setup Guide – AUTO360

> Tài liệu này lưu hướng dẫn triển khai của backend ASP.NET Core trước khi chuyển đổi. Với NestJS và Next.js hiện tại, xem [Khởi chạy nhanh](QUICK_START.md) và [Startup Manager](STARTUP_MANAGER.md).

> **Nguyên tắc bảo mật:** Tuyệt đối **không lưu mật khẩu SQL Server, JWT Secret, RabbitMQ password hoặc API Key** trong mã nguồn Git. Toàn bộ thông tin nhạy cảm sử dụng `.NET User Secrets` (khi chạy native Windows) hoặc `.env` (git-ignored, khi chạy Docker Compose) / Secret Manager ở Production.

---

## 1. Yêu cầu Môi trường (Prerequisites)

- **OS:** Windows 10/11 64-bit (hoặc Linux server khi triển khai container)
- **.NET SDK:** `.NET 10.0 LTS` (`10.0.301+`) + global tool `dotnet-ef` (`10.0.x`)
- **Node.js & npm:** `Node.js 22+` / `24.x LTS`, `npm 10+`
- **Microsoft SQL Server:** SQL Server 2022 Developer / Express (`LAPTOP-89PPR49Q`) + **SSMS 19/20+**
- **Docker Desktop (khuyến nghị cho RabbitMQ & Jaeger):** Cần thiết khi chạy `docker compose --profile infra up -d` hoặc `docker compose --profile core up -d` (trên máy dev hiện tại chưa cài Docker Desktop — các dịch vụ .NET và SQL Server vẫn vận hành hoàn chỉnh ở chế độ native Hybrid).
- **Tùy chọn:** Ollama (cho Phase F AI Car Advisor), Blender 4.x (nếu tự chuẩn hóa model GLB).

---

## 2. Cấu hình Microsoft SQL Server 2022 (Database-per-Service)

### 2.1 Danh sách Database trên Instance `LAPTOP-89PPR49Q`
| Database | Chủ sở hữu | Trạng thái | Ghi chú |
|---|---|---|---|
| **`auto360_identity_db`** | `AUTO360.Identity.API` (`:5011`) | **ONLINE (15 bảng)** | Identity, RBAC, RefreshTokens, AuditLogs, Outbox/Inbox |
| **`auto360_catalog_db`** | `AUTO360.Catalog.API` (`:5012`) | **ONLINE (18 bảng)** | Brands, Models, Variants, Specs, 3D Assets, Outbox/Inbox |
| **`auto360_configurator_db`** | `AUTO360.Configurator.API` (`:5013`) | **ONLINE (10 bảng)** | OptionGroups, Options, OptionRules, VariantPriceSnapshots, SavedConfigurations, Outbox/Inbox |
| `auto360_inventory_db` | `AUTO360.Inventory.API` (`:5014`) | Planned (Phase D) | Showrooms, VIN Inventory, Reservations |
| `auto360_sales_db` | `AUTO360.Sales.API` (`:5015`) | Planned (Phase D) | CRM, Quotations, Orders, OrderSaga |
| `auto360_payment_db` | `AUTO360.Payment.API` (`:5016`) | Planned (Phase D) | Deposit Payments (Sandbox), Refunds |
| `auto360_appointment_db` | `AUTO360.Appointment.API` (`:5017`) | Planned (Phase E) | Slots, Test Drive Appointments |
| `auto360_cms_db` | `AUTO360.Cms.API` (`:5018`) | Planned (Phase E) | Banners, Pages, News, Media |
| `auto360_notification_db` | `AUTO360.Notification.API` (`:5019`) | Planned (Phase E) | Notifications, Email Outbox |
| `AUTO360_DB` | Legacy Phase 1 Checkpoint | **Preserved (57 bảng)** | Giữ nguyên tham chiếu, không dùng cho Microservices mới |

> **Lưu ý quan trọng khi kết nối `sqlcmd` / SSMS:** Tài khoản Windows `LAPTOP-89PPR49Q\minhs` có Default DB cũ không còn tồn tại trên instance, nên **luôn chỉ định rõ `-d master` hoặc `-d auto360_identity_db` / `-d auto360_catalog_db`** khi chạy `sqlcmd` hoặc chọn database trong tab **Options → Connection Properties** của SSMS.

### 2.2 Cấu hình `.NET User Secrets` độc lập cho từng Microservice (Chế độ Native Hybrid)
Mỗi service có User Secrets ID riêng và chỉ biết Connection String của đúng database mình sở hữu:

```powershell
# 1. API Gateway (không có DB connection string!)
dotnet user-secrets set "Jwt:SecretKey" "<SHARED_JWT_SECRET_MIN_64_CHARS>" --project backend\src\ApiGateway\AUTO360.Gateway
dotnet user-secrets set "Jwt:Issuer" "AUTO360.Identity" --project backend\src\ApiGateway\AUTO360.Gateway
dotnet user-secrets set "Jwt:Audience" "AUTO360.Platform" --project backend\src\ApiGateway\AUTO360.Gateway

# 2. Identity Service (chỉ truy cập auto360_identity_db)
dotnet user-secrets set "ConnectionStrings:IdentityDb" "Server=LAPTOP-89PPR49Q;Database=auto360_identity_db;Trusted_Connection=True;TrustServerCertificate=True;" --project backend\src\Services\Identity\AUTO360.Identity.API
dotnet user-secrets set "Jwt:SecretKey" "<SHARED_JWT_SECRET_MIN_64_CHARS>" --project backend\src\Services\Identity\AUTO360.Identity.API
dotnet user-secrets set "Seed:DemoPassword" "<STRONG_DEV_DEMO_PASSWORD>" --project backend\src\Services\Identity\AUTO360.Identity.API

# 3. Catalog Service (chỉ truy cập auto360_catalog_db)
dotnet user-secrets set "ConnectionStrings:CatalogDb" "Server=LAPTOP-89PPR49Q;Database=auto360_catalog_db;Trusted_Connection=True;TrustServerCertificate=True;" --project backend\src\Services\Catalog\AUTO360.Catalog.API
dotnet user-secrets set "Jwt:SecretKey" "<SHARED_JWT_SECRET_MIN_64_CHARS>" --project backend\src\Services\Catalog\AUTO360.Catalog.API

# 4. Configurator Service (chỉ truy cập auto360_configurator_db)
dotnet user-secrets set "ConnectionStrings:ConfiguratorDb" "Server=LAPTOP-89PPR49Q;Database=auto360_configurator_db;Trusted_Connection=True;TrustServerCertificate=True;" --project backend\src\Services\Configurator\AUTO360.Configurator.API
dotnet user-secrets set "Jwt:SecretKey" "<SHARED_JWT_SECRET_MIN_64_CHARS>" --project backend\src\Services\Configurator\AUTO360.Configurator.API
```

> Lưu ý: Không thêm `MultipleActiveResultSets=True` để EF Core bật đầy đủ SQL Server transaction savepoints.

---

## 3. Chạy EF Core Migrations Độc lập & Khởi động Dịch vụ

```powershell
# Áp dụng Migration độc lập cho từng database
dotnet ef database update --project backend\src\Services\Identity\AUTO360.Identity.API --startup-project backend\src\Services\Identity\AUTO360.Identity.API
dotnet ef database update --project backend\src\Services\Catalog\AUTO360.Catalog.API --startup-project backend\src\Services\Catalog\AUTO360.Catalog.API
dotnet ef database update --project backend\src\Services\Configurator\AUTO360.Configurator.API --startup-project backend\src\Services\Configurator\AUTO360.Configurator.API

# Khởi chạy 4 service (4 terminal)
dotnet run --project backend\src\Services\Identity\AUTO360.Identity.API --urls http://localhost:5011
dotnet run --project backend\src\Services\Catalog\AUTO360.Catalog.API --urls http://localhost:5012
dotnet run --project backend\src\Services\Configurator\AUTO360.Configurator.API --urls http://localhost:5013
dotnet run --project backend\src\ApiGateway\AUTO360.Gateway --urls http://localhost:5000
```

Script SQL DDL idempotent đã được xuất sẵn để chạy/đối chiếu trực tiếp trên SSMS:
- `database/scripts/identity_001_Initial.sql`
- `database/scripts/catalog_001_Initial.sql`
- `database/scripts/configurator_002_FullSchema_Idempotent.sql`

---

## 4. Triển khai Docker Compose (Infra & Full Core Stack)

Xem hướng dẫn chi tiết tại [DOCKER_GUIDE.md](DOCKER_GUIDE.md). Tóm tắt nhanh sau khi cài Docker Desktop:

```powershell
copy .env.example .env
# Điền các giá trị mạnh cho RABBITMQ_PASS, REDIS_PASSWORD, JWT_SECRET_KEY, DEV_SEED_PASSWORD,
# IDENTITY_DB_CONNECTION và CATALOG_DB_CONNECTION (dùng SQL Login phân quyền tối thiểu, KHÔNG dùng sa!)

# Chế độ Hybrid (khuyên dùng trên laptop RTX 3050): chỉ chạy RabbitMQ + Jaeger trong Docker
docker compose --profile infra up -d

# Khi bật RabbitMQ cho native .NET services:
dotnet user-secrets set "RabbitMq:Enabled" "true" --project backend\src\Services\Identity\AUTO360.Identity.API
dotnet user-secrets set "RabbitMq:UserName" "auto360_mq" --project backend\src\Services\Identity\AUTO360.Identity.API
dotnet user-secrets set "RabbitMq:Password" "<RABBITMQ_PASS>" --project backend\src\Services\Identity\AUTO360.Identity.API
# (lặp lại tương tự cho AUTO360.Catalog.API)

# Hoặc chạy trọn gói Core Microservices bằng container:
docker compose --profile core up -d --build
```

---

## 5. Backup & Restore từng Database Microservice trên SQL Server

```sql
-- Backup độc lập từng service DB
BACKUP DATABASE [auto360_identity_db]
TO DISK = N'D:\Backups\auto360_identity_db_Full.bak' WITH FORMAT, INIT, COMPRESSION;

BACKUP DATABASE [auto360_catalog_db]
TO DISK = N'D:\Backups\auto360_catalog_db_Full.bak' WITH FORMAT, INIT, COMPRESSION;
```

Restore từng DB độc lập với `RESTORE FILELISTONLY` và `RESTORE DATABASE ... WITH REPLACE, RECOVERY` giúp cô lập hoàn toàn sự cố dữ liệu giữa các Bounded Context.
