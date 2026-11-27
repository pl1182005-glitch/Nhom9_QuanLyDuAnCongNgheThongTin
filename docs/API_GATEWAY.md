# API Gateway Architecture – AUTO360.Gateway (YARP)

> **Công nghệ:** ASP.NET Core `.NET 10 LTS` + `Yarp.ReverseProxy 2.3.0` (MIT)  
> **Port Local Dev:** `http://localhost:5000` (Container: `8080`)  
> **Vai trò:** Điểm vào API duy nhất cho Customer Portal & Admin Portal. Không chứa business logic.

---

## 1. Bảng Định tuyến Chính thức (YARP Route Table)

| Route Pattern (Gateway) | Downstream Cluster | Local Dev Address | Docker DNS Address | Ghi chú |
|---|---|---|---|---|
| `/api/v1/auth/{**catch-all}` | `identity-cluster` | `http://localhost:5011` | `http://identity-api:8080` | Public login/register/refresh + Auth `/me` |
| `/api/v1/users/{**catch-all}` | `identity-cluster` | `http://localhost:5011` | `http://identity-api:8080` | Protected (`user.manage` / `customer.manage`) |
| `/api/v1/roles/{**catch-all}` | `identity-cluster` | `http://localhost:5011` | `http://identity-api:8080` | Protected (`role.manage`) |
| `/api/v1/permissions/{**catch-all}` | `identity-cluster` | `http://localhost:5011` | `http://identity-api:8080` | Protected (`role.manage` / `permission.manage`) |
| `/api/v1/audit-logs/{**catch-all}` | `identity-cluster` | `http://localhost:5011` | `http://identity-api:8080` | Protected (`audit.view`) |
| `/api/v1/brands/{**catch-all}` | `catalog-cluster` | `http://localhost:5012` | `http://catalog-api:8080` | Public GET; Protected mutations |
| `/api/v1/segments/{**catch-all}` | `catalog-cluster` | `http://localhost:5012` | `http://catalog-api:8080` | Lookups (Segments, BodyTypes, FuelTypes) |
| `/api/v1/cars/{**catch-all}` | `catalog-cluster` | `http://localhost:5012` | `http://catalog-api:8080` | Public catalog/detail; Protected CRUD |
| `/api/v1/variants/{**catch-all}` | `catalog-cluster` | `http://localhost:5012` | `http://catalog-api:8080` | Variant detail & price updates |
| `/api/v1/assets3d/{**catch-all}` | `catalog-cluster` | `http://localhost:5012` | `http://catalog-api:8080` | 3D GLB metadata & Admin upload |
| `/storage/{**catch-all}` | `catalog-cluster` | `http://localhost:5012` | `http://catalog-api:8080` | Static GLB / HDRI / fallback images |
| `/api/v1/options/{**catch-all}` | `configurator-cluster` | `http://localhost:5013` | `http://configurator-api:8080` | Phase C |
| `/api/v1/configurations/{**catch-all}` | `configurator-cluster` | `http://localhost:5013` | `http://configurator-api:8080` | Phase C |
| `/api/v1/showrooms/{**catch-all}` | `inventory-cluster` | `http://localhost:5014` | `http://inventory-api:8080` | Phase D |
| `/api/v1/inventory/{**catch-all}` | `inventory-cluster` | `http://localhost:5014` | `http://inventory-api:8080` | Phase D |
| `/api/v1/quotations/{**catch-all}` | `sales-cluster` | `http://localhost:5015` | `http://sales-api:8080` | Phase D |
| `/api/v1/orders/{**catch-all}` | `sales-cluster` | `http://localhost:5015` | `http://sales-api:8080` | Phase D |
| `/api/v1/payments/{**catch-all}` | `payment-cluster` | `http://localhost:5016` | `http://payment-api:8080` | Phase D |
| `/api/v1/appointments/{**catch-all}` | `appointment-cluster` | `http://localhost:5017` | `http://appointment-api:8080` | Phase D |
| `/api/v1/cms/{**catch-all}` | `cms-cluster` | `http://localhost:5018` | `http://cms-api:8080` | Phase E |
| `/api/v1/notifications/{**catch-all}` | `notification-cluster` | `http://localhost:5019` | `http://notification-api:8080` | Phase E |
| `/api/v1/ai/{**catch-all}` | `ai-cluster` | `http://localhost:5020` | `http://ai-api:8080` | Phase F |

---

## 2. Pipeline Xử lý Yêu cầu Tại Gateway

1. **Security Response Headers:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`.
2. **Correlation ID Middleware:** Đọc `X-Correlation-ID` từ client (nếu hợp lệ) hoặc sinh mới `Guid.NewGuid().ToString("N")`, gắn vào response header, Serilog LogContext, OpenTelemetry Baggage và chuyển tiếp xuống mọi downstream service.
3. **CORS Policy:** Fail-closed ở Production; `localhost:5173/5174` chỉ bật ở Development kèm `AllowCredentials()` cho `HttpOnly` Refresh Token Cookie.
4. **Partitioned Rate Limiting:** Phân vùng theo Authenticated User ID hoặc Remote IP (`120 req/min` chung, `20 req/min` riêng cho `/api/v1/auth/login` chống brute-force).
5. **JWT Perimeter Validation:** Xác thực chữ ký/issuer/audience/hạn JWT và chuyển tiếp nguyên vẹn `Authorization` header (và `Cookie` cho `/api/v1/auth`) để **từng Microservice tự xác thực & kiểm tra RBAC độc lập**.
6. **Load Balancing & Active Health Checks:** YARP `RoundRobin` / `PowerOfTwoChoices` sẵn sàng khi scale ngang nhiều instance.
