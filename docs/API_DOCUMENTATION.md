# REST API Specification – AUTO360 (v1)

> **Base Path:** `/api/v1`  
> **Media Type:** `application/json; charset=utf-8` (và `multipart/form-data` cho Upload)  
> **Error Format:** RFC 7807 `application/problem+json`  
> **OpenAPI Docs:** `/swagger` (Development) & `/openapi/v1.json`

---

## 1. Quy ước Chung (API Conventions)

### 1.1 Pagination & Filtering Envelope
```json
{
  "items": [],
  "page": 1,
  "pageSize": 12,
  "totalCount": 28,
  "totalPages": 3,
  "hasPreviousPage": false,
  "hasNextPage": true
}
```

### 1.2 Standard Error Response (RFC 7807 ProblemDetails)
```json
{
  "type": "https://auto360.local/errors/option-conflict",
  "title": "Xung đột cấu hình tùy chọn",
  "status": 422,
  "detail": "Gói Carbon Package không thể kết hợp với Mâm tiêu chuẩn 19 inch.",
  "instance": "/api/v1/configurations/validate",
  "traceId": "00-7d9a...8f12-01",
  "errorCode": "OPTION_CONFLICT",
  "errors": {
    "selectedOptionIds": ["Tùy chọn WHEEL_19_STD xung đột với PKG_CARBON."]
  }
}
```

### 1.3 HTTP Status Codes
- `200 OK` | `201 Created` (có `Location` header) | `204 No Content`
- `400 Bad Request` (Validation error từ FluentValidation)
- `401 Unauthorized` (Thiếu hoặc hết hạn JWT)
- `403 Forbidden` (Thiếu Permission hoặc truy cập ngoài phạm vi Showroom / vi phạm IDOR)
- `404 Not Found`
- `409 Conflict` (Optimistic concurrency `RowVersion`, trùng VIN, trùng lịch hẹn, trùng Slug)
- `422 Unprocessable Entity` (Lỗi nghiệp vụ: Option conflict, sai State Machine, xóa Super Admin cuối cùng)
- `429 Too Many Requests` (Rate limiting)

---

## 2. Danh mục Endpoint Đầy đủ (23 Nhóm API)

### 2.1 Auth (`/api/v1/auth`)
- `POST /api/v1/auth/register` — Đăng ký tài khoản Customer (gán mặc định role `Customer`, không nhận field `role` từ client!).
- `POST /api/v1/auth/login` — Trả Access Token (JSON) + set `HttpOnly` Refresh Token Cookie + CSRF Cookie.
- `POST /api/v1/auth/refresh` — Xoay vòng Refresh Token (yêu cầu `X-XSRF-TOKEN` + Cookie).
- `POST /api/v1/auth/logout` — Thu hồi Refresh Token hiện tại & xóa Cookie.
- `GET /api/v1/auth/me` — Trả hồ sơ người dùng, danh sách roles, permissions hiệu lực & danh sách showrooms được gán.
- `POST /api/v1/auth/change-password` — Đổi mật khẩu (xác thực mật khẩu cũ + thu hồi refresh token family khác).
- `POST /api/v1/auth/forgot-password` / `POST /api/v1/auth/reset-password` — Luồng khôi phục mật khẩu (token có hạn 15 phút, log sandbox ở môi trường Dev).

### 2.2 Users, Roles & Permissions (`/api/v1/users`, `/api/v1/roles`, `/api/v1/permissions`)
- `GET /api/v1/users` (`user.manage` / `customer.manage`), `GET /api/v1/users/{id}`, `POST /api/v1/users` (`user.manage`), `PUT /api/v1/users/{id}`, `PATCH /api/v1/users/{id}/status`, `PUT /api/v1/users/{id}/roles`, `PUT /api/v1/users/{id}/showrooms`.
- `GET /api/v1/roles` (`role.manage`), `POST /api/v1/roles`, `PUT /api/v1/roles/{id}`, `DELETE /api/v1/roles/{id}`, `PUT /api/v1/roles/{id}/permissions` (`permission.manage`).
- `GET /api/v1/permissions` (`role.manage` / `permission.manage`).

### 2.3 Catalog (`/api/v1/brands`, `/api/v1/segments`, `/api/v1/cars`, `/api/v1/variants`)
- `GET /api/v1/brands` (Public: chỉ Active; Admin: lọc đầy đủ), `GET /api/v1/brands/{slugOrId}`, `POST` (`brand.create`), `PUT/{id}` (`brand.update`), `DELETE/{id}` (`brand.delete`).
- `GET /api/v1/segments` (kèm lookup `/api/v1/segments/lookups` trả `segments`, `bodyTypes`, `fuelTypes`).
- `GET /api/v1/cars` — Hỗ trợ query: `q`, `brand`, `segment`, `bodyType`, `fuelType`, `minPrice`, `maxPrice`, `year`, `seats`, `minHp`, `availability`, `featured`, `newRelease`, `sort`, `page`, `pageSize`.
- `GET /api/v1/cars/{slugOrId}` — Chi tiết xe đầy đủ (variants, specs, images, videos, active 3D asset summary, showroom stock summary, similar cars).
- `GET /api/v1/cars/compare?variantIds=...` — Đối chiếu 2–4 phiên bản xe.
- `POST /api/v1/cars` (`vehicle.create`), `PUT /api/v1/cars/{id}` (`vehicle.update`), `PATCH /api/v1/cars/{id}/publish-status` (`vehicle.publish`), `DELETE /api/v1/cars/{id}` (`vehicle.delete`).
- `GET /api/v1/variants/{id}`, `POST /api/v1/variants` (`vehicle.create`), `PUT /api/v1/variants/{id}` (`vehicle.update`), `DELETE /api/v1/variants/{id}` (`vehicle.delete`), `PUT /api/v1/variants/{id}/specifications`.

### 2.4 3D Assets (`/api/v1/assets3d`)
- `GET /api/v1/assets3d/variant/{variantId}` (Public active asset + MaterialMappings + MeshMappings + CameraPresets + EnvironmentPresets).
- `GET /api/v1/assets3d` (`asset3d.view`), `POST /api/v1/assets3d/upload` (`asset3d.upload`, multipart GLB/GLTF + fallback image), `PUT /api/v1/assets3d/{id}/mappings` (`asset3d.update`), `PUT /api/v1/assets3d/{id}/camera-presets`, `PATCH /api/v1/assets3d/{id}/activate`, `DELETE /api/v1/assets3d/{id}` (`asset3d.delete`).
- `GET /api/v1/assets3d/environments` (Public), `POST / PUT /api/v1/assets3d/environments` (`asset3d.update`).

### 2.5 Options & Configurations (`/api/v1/options`, `/api/v1/configurations`)
- `GET /api/v1/options/variant/{variantId}` — Trả toàn bộ OptionGroups, Options khả dụng theo variant, giá chênh lệch, option mặc định/bắt buộc và toàn bộ `OptionRules`.
- `GET / POST / PUT / DELETE /api/v1/options/groups`, `/api/v1/options`, `/api/v1/options/rules`, `PUT /api/v1/options/variant/{variantId}/assign` (`option.create/update/delete`).
- `POST /api/v1/configurations/validate` (Public) — Chạy **Option Compatibility Engine** + tính lại giá từ SQL Server (trả `isValid`, `autoAddedOptions`, `conflicts`, `includedByPackage`, `basePrice`, `optionsTotal`, `grandTotal`).
- `POST /api/v1/configurations` (Auth Customer hoặc Guest tạo bản chia sẻ) — Xác thực & lưu cấu hình, trả `shareCode`.
- `GET /api/v1/configurations/mine` (Auth Customer — My Garage).
- `GET /api/v1/configurations/share/{shareCode}` (Public).
- `PUT /api/v1/configurations/{id}`, `POST /api/v1/configurations/{id}/clone`, `DELETE /api/v1/configurations/{id}` (Kiểm tra chủ sở hữu chống IDOR).

### 2.6 Showrooms & Inventory (`/api/v1/showrooms`, `/api/v1/inventory`)
- `GET /api/v1/showrooms` (Public active; Admin full), `POST / PUT / DELETE /api/v1/showrooms` (`showroom.manage`).
- `GET /api/v1/inventory` (`inventory.view` + showroom scope), `POST /api/v1/inventory` (`inventory.manage`), `PUT /api/v1/inventory/{id}`, `POST /api/v1/inventory/{id}/transfer`, `POST /api/v1/inventory/{id}/reserve`, `POST /api/v1/inventory/{id}/release`, `GET /api/v1/inventory/{id}/transactions`.

### 2.7 Appointments (`/api/v1/appointments`)
- `GET /api/v1/appointments/available-slots?showroomId=&date=` (Public).
- `POST /api/v1/appointments` (Auth Customer — tạo lịch lái thử/tư vấn trong transaction chống trùng).
- `GET /api/v1/appointments/mine` (Auth Customer), `PATCH /api/v1/appointments/{id}/reschedule`, `PATCH /api/v1/appointments/{id}/cancel`.
- `GET /api/v1/appointments` (`appointment.manage` + showroom scope), `PATCH /api/v1/appointments/{id}/status`, `POST /api/v1/appointments/slots/generate`.

### 2.8 Quotations, Orders & Payments (`/api/v1/quotations`, `/api/v1/orders`, `/api/v1/payments`)
- `POST /api/v1/quotations` (Auth Customer — lưu snapshot cấu hình & giá từ Backend).
- `GET /api/v1/quotations/mine`, `GET /api/v1/quotations` (`order.view`), `PATCH /api/v1/quotations/{id}/confirm` (`order.approve`), `PATCH /api/v1/quotations/{id}/cancel`.
- `POST /api/v1/orders` (Auth Customer — chuyển đổi từ Quotation hoặc cấu hình đã validate, lưu snapshot bất biến).
- `GET /api/v1/orders/mine`, `GET /api/v1/orders` (`order.view`), `GET /api/v1/orders/{id}`, `PATCH /api/v1/orders/{id}/status` (`order.approve` / `order.cancel` — bắt buộc kiểm tra Order State Machine), `POST /api/v1/orders/{id}/allocate-vin`.
- `POST /api/v1/payments/deposit` (Auth Customer — **bắt buộc header `Idempotency-Key`**, chạy Mock Sandbox Gateway, cập nhật đơn & giữ VIN nếu có).
- `GET /api/v1/payments` (`payment.view`), `PATCH /api/v1/payments/{id}/confirm` (`payment.confirm`), `POST /api/v1/payments/{id}/refund` (`payment.refund`).

### 2.9 Promotions, Favorites, Notifications, CMS, Reports, Audit & AI
- `/api/v1/promotions`: `GET` public đang hiệu lực, CRUD (`cms.manage`).
- `/api/v1/favorites`: `GET`, `POST /{carModelId}`, `DELETE /{carModelId}` (Auth Customer).
- `/api/v1/notifications`: `GET`, `PATCH /{id}/read`, `PATCH /read-all` + SignalR Hub `/hubs/notifications`.
- `/api/v1/cms`: `/banners`, `/articles`, `/pages`, `/menus`, `/media` (Public GET Published; Admin CRUD `cms.manage` với HTML sanitization).
- `/api/v1/reports`: `/dashboard` (`report.view`), `/sales`, `/inventory`, `/appointments`, `/top-models`, `/export/excel`, `/export/pdf` (`report.export`).
- `/api/v1/audit-logs`: `GET` (`audit.view`), `/api/v1/system-settings` (Public finance/booking settings vs Admin `system.manage`).
- `/api/v1/ai-advisor/chat` (Phase 7 — Grounded Ollama advisor; trả `503` nhẹ nhàng nếu Ollama offline mà không ảnh hưởng API khác).
- `/health` & `/health/db` (Public liveness + SQL Server readiness check).
