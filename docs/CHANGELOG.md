# Changelog – AUTO360

Tất cả các thay đổi đáng chú ý của dự án được ghi nhận tại tệp này theo chuẩn [Keep a Changelog](https://keepachangelog.com/vi/1.1.0/).

---

## [0.3.0-microservices-phaseB] – 2026-11-27

### Changed (Official Architectural Migration)
- Chuyển đổi kiến trúc Backend chính thức từ Modular Monolith (Single DB `AUTO360_DB`) sang **Microservices Architecture** với Database-per-Service trên Microsoft SQL Server 2022, YARP API Gateway (`:5000`), RabbitMQ Event-Driven Architecture (`RabbitMQ.Client 7.3.0` Apache-2.0), Transactional Outbox, Idempotent Consumer, OpenTelemetry và Serilog.
- Bảo toàn toàn bộ Phase 1 Modular Monolith tại Git checkpoint tag `v0.2.0-monolith-checkpoint` (`d47b017`), di dời dự án cũ sang `backend/legacy/` và giữ nguyên database `AUTO360_DB`.

### Added
- Custom Skill **`auto360-microservices`** trong `.agents/skills/auto360-microservices/SKILL.md` và cập nhật toàn bộ 7 Custom Skills còn lại cho đồng nhất kiến trúc Microservices (**30 Skills**).
- Bộ tài liệu Microservices đầy đủ trong `docs/` (`MICROSERVICES_ARCHITECTURE.md`, `MICROSERVICES_MIGRATION_PLAN.md`, `SERVICE_BOUNDARIES.md`, `SERVICE_CATALOG.md`, `DATABASE_PER_SERVICE.md`, `API_GATEWAY.md`, `SERVICE_COMMUNICATION.md`, `EVENT_CATALOG.md`, `SAGA_WORKFLOW.md`, `SECURITY_ARCHITECTURE.md`, `DOCKER_GUIDE.md`, `OBSERVABILITY.md`, cùng cập nhật `ARCHITECTURE.md`, `ERD.md`, `TEST_PLAN.md`, `DATA_DICTIONARY.md`, `DEPLOYMENT_GUIDE.md`).
- **5 Technical BuildingBlocks:** `AUTO360.BuildingBlocks.Contracts`, `Security`, `Observability`, `Web`, `Messaging`.
- **`AUTO360.Gateway` (`:5000`):** YARP Reverse Proxy, JWT edge validation, `AuthorizationPolicy: default`, per-user/IP rate limiting, fail-closed CORS, Correlation ID forwarding, Security Headers + CSP.
- **`AUTO360.Identity.API` (`:5011` → `auto360_identity_db`):** 15 bảng SQL Server (`database/scripts/identity_001_Initial.sql`), Register/Login/Refresh Rotation + Reuse Detection/Logout/Me, Users/Roles/Permissions/AuditLogs, 37 Permissions, 8 Roles, 9 Dev Users, Outbox `UserRegisteredV1` & `UserPermissionsChangedV1`.
- **`AUTO360.Catalog.API` (`:5012` → `auto360_catalog_db`):** 18 bảng SQL Server (`database/scripts/catalog_001_Initial.sql`), 8 Brands, 24 CarModels, 30 CarVariants, 180 Specs, 7 Car3DAssets (`poc-coupe.glb`), Defense-in-Depth JWT, Outbox `CarPriceChangedV1`, Idempotent Consumer `UserRegisteredAuditHandler`, static `/storage`.
- Multi-stage non-root Dockerfiles (`USER $APP_UID`), `.dockerignore`, `docker-compose.yml` (profiles `infra`, `core`, `business`, `extended`) và `.env.example`.
- Kết nối cả `frontend/customer` và `frontend/admin` qua duy nhất `AUTO360.Gateway` (`:5000`) với cấu hình CSRF `XSRF-TOKEN`/`X-XSRF-TOKEN`.
- Bộ kiểm thử tự động `AUTO360.Microservices.Tests` (**13/13 PASSED**).

### Fixed (Phase B Independent Code Review Hardening)
- **Critical (7/7):** Chặn self-privilege escalation trong `CreateRoleAsync`; bật `AuthorizationPolicy: default` + Edge JWT Rejection + đảo `UseAuthentication()` trước `UseRateLimiter()` trên Gateway; thay refresh rotation bằng atomic SQL `ExecuteUpdateAsync` chống concurrency race; bắt SQL `2627`/`2601` trong `IdempotentMessageProcessor` để không đẩy duplicate vào DLQ; chuyển 3 Dockerfile sang non-root `USER $APP_UID` + cài `curl` cho `HEALTHCHECK`; loại bỏ default RabbitMQ `guest`/`guest` với fail-closed validation; sửa thứ tự middleware (`SecurityHeaders`/`Observability`/`CORS` trước `ExceptionHandler`) để bảo toàn headers và log chính xác HTTP 4xx.
- **Important (9/9):** Validate regex + forward `X-Correlation-ID` ở Gateway; SQL `UPDLOCK, READPAST` + Publisher Confirms + shutdown reconnect listener + W3C `traceparent` cho RabbitMQ; `ChangeTracker.Clear()` trong EF Core retry loops; `sp_getapplock` cho Last SuperAdmin + thu hồi refresh tokens khi deactivate + bảo vệ quyền cốt lõi `SuperAdmin`; lọc `PublishStatus.Published` & gộp bộ lọc giá/biến thể ở Catalog; ẩn nội bộ DB/topology ngoài Development; thêm `UseForwardedHeaders()`, timing-safe CSRF `FixedTimeEquals`, xóa N+1 trong `GetUsersAsync`, và thêm CSP `sandbox` cho `/storage`.

### Verified
- Backend: `dotnet build` (`0 warnings, 0 errors`), `AUTO360.Microservices.Tests` (`13/13 PASSED`), Live Gateway `:5000` Proxy Smoke (`5/5 PASSED`), `sqlcmd` xác minh `auto360_identity_db` (15 bảng) & `auto360_catalog_db` (18 bảng) và bảo toàn `AUTO360_DB`.
- Frontends: `frontend/customer` (`2/2 Vitest PASSED`, build 0 lỗi), `frontend/admin` (build 0 lỗi), `SECRET_HYGIENE_CLEAN`.

---

## [0.2.0-monolith-checkpoint] – 2026-11-27

### Added
- Phase 1 Modular Monolith Foundation (`AUTO360_DB` 57 bảng + Seed Data + Code Review Fix Pass) — lưu trữ nguyên vẹn tại tag `v0.2.0-monolith-checkpoint` (`d47b017`) và thư mục `backend/legacy/`.

---

## [0.1.0-phase0] – 2026-11-27

### Added
- Khảo sát môi trường phát triển cục bộ, bộ tài liệu thiết kế ban đầu và kiểm chứng **3D GLB Color Interpolation POC** (`poc/3d-color-poc/`, `storage/models/poc-coupe.glb` — `7/7` Vitest passed, build 0 errors).
