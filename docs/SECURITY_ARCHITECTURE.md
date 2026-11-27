# Distributed Security Architecture – AUTO360

> **Mô hình:** Zero-Trust Defense-in-Depth across API Gateway & Every Microservice  
> **Trung tâm danh tính:** `AUTO360.Identity.API` (`auto360_identity_db`)

---

## 1. Các Lớp Bảo mật Phân tán

1. **Identity Service (Authoritative IdP):**
   - ASP.NET Core Identity với PBKDF2-HMAC-SHA512 hashing, mật khẩu mạnh (≥8 ký tự, hoa/thường/số/ký tự đặc biệt), Account Lockout (5 lần sai → khóa 15 phút).
   - Phát hành **JWT Access Token** ngắn hạn (**15 phút**) ký HMAC-SHA256 (hoặc RSA/ECDSA sẵn sàng cho OIDC), chứa claims chuẩn: `sub` (UserId), `email`, `name`, `jti`, `role`, `perm` (danh sách permission hiệu lực), `showroom_id` (chi nhánh được gán).
   - **Refresh Token Rotation (7 ngày):** Lưu `SHA-256` hash + `TokenFamilyId` trong `auto360_identity_db.RefreshTokens`; gửi raw token qua Cookie `HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth`. Phát hiện **Refresh Token Reuse** → thu hồi toàn bộ `TokenFamilyId` + ghi `AuditLogs`.
   - **CSRF Protection:** Cookie `XSRF-TOKEN` đối chiếu header `X-XSRF-TOKEN` cho endpoint `/api/v1/auth/refresh` & `/logout`.

2. **API Gateway Perimeter (`AUTO360.Gateway`):**
   - Xác thực sớm chữ ký, `Issuer`, `Audience` và `Expiration` của JWT.
   - Partitioned Rate Limiter theo IP / UserId (giới hạn chặt hơn cho `/api/v1/auth/login` và `/register`).
   - Fail-closed CORS ở Production; Security Response Headers (`nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy`); HSTS + HTTPS Redirection ngoài Development.

3. **Per-Service Independent Authorization (Defense-in-Depth):**
   - **Mọi Microservice** tự xác thực JWT (qua `AUTO360.BuildingBlocks.Security`) và kiểm tra `[HasPermission("...")]` tương ứng Bounded Context của chính nó:
     - `Identity.API`: `user.manage`, `role.manage`, `permission.manage`, `audit.view`.
     - `Catalog.API`: `brand.*`, `vehicle.*`, `asset3d.*`.
     - `Configurator.API`: `option.*` + ownership check `Configuration.UserId == sub`.
     - `Inventory.API`: `showroom.manage`, `inventory.*` + `showroom_id` branch scoping.
     - `Sales.API` / `Payment.API` / `Appointment.API`: `order.*`, `payment.*`, `appointment.manage` + branch scoping & anti-IDOR.
   - **Service-to-Service Auth:** Các endpoint nội bộ giữa các service yêu cầu xác thực riêng (`X-Internal-Service-Key` từ secret store hoặc scoped service JWT), tuyệt đối không chia sẻ quyền `SuperAdmin` chung.

4. **RBAC Invariants & Secret Hygiene:**
   - Cấm tự nâng quyền (`user.manage` không thể tự cấp vai trò/quyền cao hơn quyền mình có).
   - Cấm khóa, xóa hoặc gỡ vai trò `SuperAdmin` của tài khoản `SuperAdmin` hoạt động cuối cùng (`422 LAST_SUPER_ADMIN_PROTECTED`).
   - Toàn bộ Connection Strings, JWT Secret, RabbitMQ credentials và Dev Seed Password lưu qua `.NET User Secrets` (Local Dev) hoặc `.env` bị `.gitignore` (Docker Dev) — **0 secret trong mã nguồn và Skills**.
