# Microservices Migration Plan – AUTO360

> **Từ:** Modular Monolith (`AUTO360_DB` đơn lẻ – Phase 1 baseline tại Git tag `v0.2.0-monolith-checkpoint`)  
> **Sang:** Microservices Architecture (YARP API Gateway + Database per Service + RabbitMQ + Outbox + Saga)  
> **Nguyên tắc:** Không xóa `AUTO360.sln`, không xóa POC 3D, không xóa `AUTO360_DB`, tái sử dụng tối đa thành phần đã kiểm chứng.

---

## 1. Kết quả Audit Workspace Hiện tại (2026-11-27)

| Tài sản hiện có | Trạng thái | Quyết định chuyển đổi |
|---|---|---|
| `poc/3d-color-poc/` + `storage/models/poc-coupe.glb` | Hoạt động hoàn hảo (7/7 Vitest PASS) | **GIỮ NGUYÊN 100%** — Catalog Service phục vụ `/storage/models/poc-coupe.glb` qua API Gateway |
| `frontend/customer/` & `frontend/admin/` | Build xanh, 0 vulnerabilities | **TÁI SỬ DỤNG & MỞ RỘNG** — Đổi Vite proxy đích sang `AUTO360.Gateway` (`http://localhost:5000`), giữ nguyên Design System & AntD 6 theme |
| `backend/AUTO360.sln` | Đang chứa 4 project monolith + 2 test | **GIỮ FILE `.sln`**, di chuyển mã monolith sang `backend/legacy/` để bảo toàn tham khảo, cập nhật `.sln` chứa `ApiGateway`, `BuildingBlocks/*`, `Services/*`, `tests/*` |
| `AUTO360.Domain` Entities & Enums | 48+ entities đã chuẩn hóa | **TÁI SỬ DỤNG CÓ CHỌN LỌC** — Tách từng nhóm entity về đúng Bounded Context của mỗi Microservice (không dùng chung entity domain giữa các service) |
| `AUTO360.Infrastructure` Seed Data & Configs | Đã kiểm chứng sau Code Review | **TÁI SỬ DỤNG THEO SERVICE** — Tách Identity Seeder vào `Identity.API` (`auto360_identity_db`), Catalog/3D Seeder vào `Catalog.API` (`auto360_catalog_db`), ... |
| `SQL Server AUTO360_DB` trên `LAPTOP-89PPR49Q` | 57 bảng + Seed Data | **GIỮ NGUYÊN KHÔNG XÓA** cho đến khi toàn bộ `auto360_*_db` được xác minh và người dùng phê duyệt loại bỏ |
| `.agents/skills/` (29 Skills) | Đã cài đặt | **CẬP NHẬT** 5 skill liên quan kiến trúc/SQL/security/backend/performance + thêm `auto360-microservices` |
| **Hạ tầng cục bộ (Docker / RabbitMQ)** | **Chưa cài trên Windows host** | **GHI NHẬN TRUNG THỰC** — Cung cấp `docker-compose.yml` (profiles), Dockerfiles & hướng dẫn cài Docker Desktop / RabbitMQ; triển khai đầy đủ `RabbitMQ.Client 7.3.0` + Transactional Outbox + Idempotent Consumer; kiểm thử Outbox/Inbox/Contract hoạt động ngay cả khi broker chưa khởi chạy và sẵn sàng kết nối AMQP thật ngay khi RabbitMQ bật |

---

## 2. Lộ trình Chuyển đổi Theo Giai đoạn (Phased Strangler / Vertical Slice)

1. **Phase A – Architecture Migration (Đang hoàn tất):**
   - Tạo Git checkpoint `v0.2.0-monolith-checkpoint` bảo toàn Phase 1.
   - Tạo skill `auto360-microservices` & đồng bộ các Custom Skills.
   - Hoàn thiện toàn bộ bộ tài liệu Microservices & sơ đồ Mermaid trong `docs/`.
2. **Phase B – First Working Vertical Slice (Thực thi ngay sau Phase A):**
   - Xây dựng `BuildingBlocks` (Contracts, Messaging/Outbox/Inbox, Security, Observability, Web).
   - Xây dựng `AUTO360.Gateway` (YARP :5000).
   - Xây dựng `AUTO360.Identity.API` (:5011) + Migration tạo **`auto360_identity_db`** thật trên `LAPTOP-89PPR49Q` + Seed Data + Auth/JWT/Refresh Rotation/RBAC/Outbox.
   - Xây dựng `AUTO360.Catalog.API` (:5012) + Migration tạo **`auto360_catalog_db`** thật trên `LAPTOP-89PPR49Q` + Seed Data + Brands/Cars/Variants/3D Assets/Outbox + Idempotent Consumer.
   - Chuyển Frontend Customer & Admin giao tiếp qua `AUTO360.Gateway`.
   - Build, chạy xUnit Unit/Integration/Contract/Outbox/Idempotency tests, Code Review và cập nhật `PROGRESS.md`.
3. **Phase C – Customer Experience & Configurator Service (`auto360_configurator_db`):**
   - Tách Configurator Service (Options, Compatibility Engine, Price Calculator, My Garage, ShareCode + Catalog price read model nhận `CarPriceChangedV1`).
   - Hoàn thiện Customer Portal (Luxury Homepage, Catalog filter URL-sync, Detail, 3D Showroom & Configurator, My Garage, Compare).
4. **Phase D – Business Services & Order Saga (`auto360_inventory_db`, `auto360_sales_db`, `auto360_payment_db`, `auto360_appointment_db`):**
   - Inventory (VIN concurrency lock), Sales (CRM, Quotes, Orders, Saga Orchestrator), Payment (Sandbox + Idempotency + Refunds), Appointment (Slots + Conflict check).
5. **Phase E – Admin Portal, CMS (`auto360_cms_db`) & Notification (`auto360_notification_db`).**
6. **Phase F – Docker Compose Profiles, OpenTelemetry/Jaeger, Resilience & AI Advisor Service (`auto360_ai_db`).**
7. **Phase G – Finalization, Failure Recovery Tests, Security Review & Demo Guide.**

---

## 3. Kế hoạch Bảo toàn & Chuyển đổi Dữ liệu từ `AUTO360_DB`

- **Nguyên tắc:** Không chạy `DROP DATABASE AUTO360_DB` dưới bất kỳ hình thức nào khi chưa có xác nhận trực tiếp từ chủ dự án.
- Trong giai đoạn phát triển đồ án, mỗi Microservice tạo mới database chuẩn sạch (`auto360_identity_db`, `auto360_catalog_db`, ...) qua EF Core Migration riêng và tự chạy Seeder idempotent độc lập (không đọc chéo từ `AUTO360_DB`).
- Trường hợp cần chuyển đổi dữ liệu phát sinh từ `AUTO360_DB` sang các database mới, sử dụng script ETL tách bảng một lần (`database/scripts/migration-etl/`) ánh xạ 1–1 từng nhóm bảng theo Bounded Context và đối soát checksum số dòng trước khi đóng băng `AUTO360_DB`.
