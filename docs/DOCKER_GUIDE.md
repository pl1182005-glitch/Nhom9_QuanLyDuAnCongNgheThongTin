# Docker & Local Hybrid Deployment Guide – AUTO360

> **Trạng thái môi trường máy hiện tại (Audit 2026-11-27):**  
> Máy Windows `LAPTOP-89PPR49Q` hiện **chưa cài Docker Desktop** và **chưa cài RabbitMQ Server native**, trong khi **Microsoft SQL Server 2022 Developer Edition** và **`.NET 10.0.301 LTS`** đang chạy ổn định native.
>
> Tài liệu này hướng dẫn đầy đủ cả **Chế độ 1 (Local Development với `dotnet`)** và **Chế độ 2 (Docker Development với Docker Compose Profiles)** ngay khi bạn cài đặt Docker Desktop.

---

## 1. Kiến trúc Docker Compose Profiles (Giảm tải Laptop RTX 3050)

Tệp [docker-compose.yml](file:///d:/doanauto360/docker-compose.yml) chia dịch vụ thành 4 profiles để không phải chạy tất cả cùng lúc:

| Profile | Dịch vụ khởi chạy | Lệnh chạy |
|---|---|---|
| `infra` | **RabbitMQ** (AMQP `:5672`, Management UI `:15672`), **Jaeger** (UI `:16686`, OTLP `:4317`), **Redis** (`:6379`) | `docker compose --profile infra up -d` |
| `core` | `AUTO360.Gateway` (`:5000`), `Identity.API` (`:5011`), `Catalog.API` (`:5012`) + `infra` | `docker compose --profile infra --profile core up -d --build` |
| `business` | `Configurator`, `Inventory`, `Sales`, `Payment`, `Appointment` (Phase C/D) | `docker compose --profile infra --profile core --profile business up -d` |
| `extended` | `CMS`, `Notification`, `AIAdvisor` (Phase E/F) | `docker compose --profile extended up -d` |

---

## 2. Kết nối Container Docker tới SQL Server trên Windows Host (Lưu ý Quan trọng)

> **CẢNH BÁO KỸ THUẬT:**  
> **Windows Authentication (`Trusted_Connection=True`) KHÔNG hoạt động mặc định từ Linux Docker container sang SQL Server chạy trên Windows Host.**

1. **Chế độ Local Development (`dotnet run` trực tiếp trên Windows — Khuyến nghị trên máy hiện tại):**
   - Dùng trực tiếp Windows Authentication (`Server=LAPTOP-89PPR49Q;Database=auto360_*_db;Trusted_Connection=True;TrustServerCertificate=True;`) cấu hình trong `.NET User Secrets`.
   - Nếu cài Docker Desktop, bạn chỉ cần bật hạ tầng `docker compose --profile infra up -d` (chạy RabbitMQ + Jaeger) trong khi các dịch vụ `.NET` vẫn chạy native với Windows Auth! **Đây là chế độ Hybrid nhẹ nhất và nhanh nhất cho laptop!**

2. **Chế độ Full Docker Containers (chạy `.NET` services bên trong Linux container):**
   - Không tự ý bật SQL Authentication hay mở firewall nếu chưa có sự chấp thuận của chủ máy.
   - Khi muốn chạy toàn bộ service trong Docker, người dùng cần tự thực hiện thủ công các bước bảo mật sau:
     1. Trong **SQL Server Configuration Manager**: bật giao thức **TCP/IP** trên cổng `1433` (chỉ bind nội bộ/LAN riêng, **tuyệt đối không mở cổng `1433` ra Internet**).
     2. Trong **SSMS**: tạo tài khoản SQL Login riêng có quyền tối thiểu theo từng database (ví dụ `auto360_identity_user` chỉ có quyền trên `auto360_identity_db` — **KHÔNG dùng `sa`**).
     3. Trong **Windows Defender Firewall**: cho phép inbound TCP `1433` chỉ từ dải subnet Docker local.
     4. Sao chép `.env.example` thành `.env` (đã nằm trong `.gitignore`) và điền chuỗi kết nối dùng `Server=host.docker.internal,1433;Database=auto360_*_db;User Id=...;Password=...;TrustServerCertificate=True;`.

---

## 3. Hướng dẫn Cài đặt RabbitMQ / Docker Desktop (Nếu chưa có)

- **Cách nhanh nhất (Khuyến nghị):** Cài **Docker Desktop for Windows** (WSL2 backend) → tại `d:\doanauto360`, tạo `.env` từ `.env.example` → chạy:
  ```powershell
  docker compose --profile infra up -d
  ```
  Sau đó truy cập RabbitMQ Management UI tại `http://localhost:15672` và Jaeger Tracing UI tại `http://localhost:16686`.
- **Cách thay thế (Native Windows):** Cài Erlang OTP + RabbitMQ Server Windows Installer; RabbitMQ lắng nghe mặc định tại `localhost:5672`.
