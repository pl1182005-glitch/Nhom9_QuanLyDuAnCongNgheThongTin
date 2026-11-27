# Service Catalog – AUTO360

| # | Service Name | Project Path | Local HTTP Port | Container Port | Gateway Route Prefix | SQL Server Database | Phase | Status |
|---|---|---|---:|---:|---|---|---|---|
| 0 | **AUTO360.Gateway** | `backend/src/ApiGateway/AUTO360.Gateway` | `5000` | `8080` | `/` (Public Entry) | *(Stateless)* | Phase B | In Progress |
| 1 | **Identity Service** | `backend/src/Services/Identity/AUTO360.Identity.API` | `5011` | `8080` | `/api/v1/auth`, `/api/v1/users`, `/api/v1/roles`, `/api/v1/permissions`, `/api/v1/audit-logs` | `auto360_identity_db` | Phase B | In Progress |
| 2 | **Catalog Service** | `backend/src/Services/Catalog/AUTO360.Catalog.API` | `5012` | `8080` | `/api/v1/brands`, `/api/v1/segments`, `/api/v1/cars`, `/api/v1/variants`, `/api/v1/assets3d`, `/storage` | `auto360_catalog_db` | Phase B | In Progress |
| 3 | **Configurator Service** | `backend/src/Services/Configurator/AUTO360.Configurator.API` | `5013` | `8080` | `/api/v1/options`, `/api/v1/configurations` | `auto360_configurator_db` | Phase C | Planned |
| 4 | **Inventory Service** | `backend/src/Services/Inventory/AUTO360.Inventory.API` | `5014` | `8080` | `/api/v1/showrooms`, `/api/v1/inventory` | `auto360_inventory_db` | Phase D | Planned |
| 5 | **Sales Service** | `backend/src/Services/Sales/AUTO360.Sales.API` | `5015` | `8080` | `/api/v1/quotations`, `/api/v1/orders`, `/api/v1/crm` | `auto360_sales_db` | Phase D | Planned |
| 6 | **Payment Service** | `backend/src/Services/Payment/AUTO360.Payment.API` | `5016` | `8080` | `/api/v1/payments` | `auto360_payment_db` | Phase D | Planned |
| 7 | **Appointment Service** | `backend/src/Services/Appointment/AUTO360.Appointment.API` | `5017` | `8080` | `/api/v1/appointments` | `auto360_appointment_db` | Phase D | Planned |
| 8 | **CMS Service** | `backend/src/Services/CMS/AUTO360.Cms.API` | `5018` | `8080` | `/api/v1/cms`, `/api/v1/promotions` | `auto360_cms_db` | Phase E | Planned |
| 9 | **Notification Service** | `backend/src/Services/Notification/AUTO360.Notification.API` | `5019` | `8080` | `/api/v1/notifications`, `/hubs/notifications` | `auto360_notification_db` | Phase E | Planned |
| 10 | **AI Advisor Service** | `backend/src/Services/AIAdvisor/AUTO360.AIAdvisor.API` | `5020` | `8080` | `/api/v1/ai` | `auto360_ai_db` *(optional)* | Phase F | Planned |

## Health & Documentation Standard (Mọi Service)
- Liveness: `GET /health/live` (luôn trả `200 Healthy` nếu process sống, không query DB).
- Readiness: `GET /health/ready` (kiểm tra kết nối SQL Server database riêng của service).
- OpenAPI/Swagger (Development): `GET /swagger`.
