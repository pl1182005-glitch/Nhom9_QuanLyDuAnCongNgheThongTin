# Service Boundaries & Bounded Contexts – AUTO360

> Áp dụng **Domain-Driven Design (DDD)**: mỗi Microservice là chủ sở hữu duy nhất (Single Authoritative Owner) của dữ liệu và quy tắc nghiệp vụ trong Bounded Context của mình.

---

## 1. Bảng Ranh giới Nghiệp vụ (Bounded Context Matrix)

| Bounded Context | Service | Aggregate Roots & Owned Tables | Dữ liệu Đọc/Tham chiếu từ Service khác (KHÔNG JOIN DB) | Integration Events Phát ra | Integration Events Tiêu thụ |
|---|---|---|---|---|---|
| **Identity & Access** | `Identity.API` | `Users`, `Roles`, `UserRoles`, `Permissions`, `RolePermissions`, `RefreshTokens`, `AuditLogs`, `OutboxMessages`, `ProcessedMessages` | Không phụ thuộc nghiệp vụ Service khác | `UserRegisteredV1`, `UserPermissionsChangedV1` | — |
| **Vehicle Catalog & 3D** | `Catalog.API` | `Brands`, `Segments`, `BodyTypes`, `FuelTypes`, `CarModels`, `CarVariants`, `CarSpecifications`, `CarImages`, `CarVideos`, `Car3DAssets`, `MaterialMappings`, `MeshMappings`, `CameraPresets`, `EnvironmentPresets`, `OutboxMessages`, `ProcessedMessages` | Chỉ kiểm tra JWT claims từ Identity | `CarModelCreatedV1`, `CarModelUpdatedV1`, `CarPriceChangedV1` | `UserRegisteredV1` (audit/telemetry mẫu ở vertical slice) |
| **Vehicle Configuration** | `Configurator.API` | `OptionGroups`, `Options`, `VariantOptions`, `OptionRules`, `Configurations`, `ConfigurationItems`, `CatalogVariantSnapshots` (local read model), `OutboxMessages`, `ProcessedMessages` | Local read model `CatalogVariantSnapshots` đồng bộ qua `CarModelCreatedV1`/`CarPriceChangedV1` + fallback HTTP resilient | `ConfigurationSavedV1` | `CarModelCreatedV1`, `CarModelUpdatedV1`, `CarPriceChangedV1` |
| **Showroom & Inventory** | `Inventory.API` | `Showrooms`, `StaffShowrooms`, `InventoryVehicles`, `InventoryTransactions`, `VehicleReservations`, `OutboxMessages`, `ProcessedMessages` | `CarVariantId` (opaque GUID reference) | `VehicleReservedV1`, `VehicleReservationFailedV1`, `VehicleReservationExpiredV1`, `VehicleReleasedV1` | `VehicleReservationRequestedV1`, `OrderConfirmedV1`, `OrderCancelledV1`, `PaymentFailedV1` |
| **Sales & Order Saga** | `Sales.API` | `Quotations`, `QuotationItems`, `Orders`, `OrderItems`, `OrderStatusHistory`, `CustomerNotes`, `OrderSagaStates`, `OutboxMessages`, `ProcessedMessages` | Gọi HTTP tới Configurator để xác thực giá & option trước khi tạo Snapshot bất biến | `QuotationCreatedV1`, `OrderCreatedV1`, `VehicleReservationRequestedV1`, `PaymentRequestedV1`, `OrderConfirmedV1`, `OrderCancelledV1` | `VehicleReservedV1`, `VehicleReservationFailedV1`, `PaymentSucceededV1`, `PaymentFailedV1`, `PaymentRefundedV1` |
| **Payment & Settlement** | `Payment.API` | `Payments`, `Refunds`, `PaymentTransactions`, `OutboxMessages`, `ProcessedMessages` | `OrderId`, `CustomerId` (opaque GUID) | `PaymentSucceededV1`, `PaymentFailedV1`, `PaymentRefundedV1` | `PaymentRequestedV1`, `OrderCancelledV1` |
| **Test Drive & Consultation** | `Appointment.API` | `AppointmentSlots`, `Appointments`, `OutboxMessages`, `ProcessedMessages` | `ShowroomId`, `CarModelId`, `CarVariantId` (opaque GUID) | `AppointmentBookedV1`, `AppointmentConfirmedV1`, `AppointmentCancelledV1` | — |
| **Content & Marketing** | `CMS.API` *(Mở rộng)* | `Banners`, `Articles`, `Pages`, `Promotions`, `MediaAssets`, `NavigationItems`, `SystemSettings` | Không truy cập DB khác | `PromotionPublishedV1` | — |
| **Customer Notifications** | `Notification.API` *(Mở rộng)* | `Notifications`, `NotificationTemplates`, `DeliveryLogs`, `ProcessedMessages` | Chỉ đọc payload từ Integration Events | — | `UserRegisteredV1`, `OrderConfirmedV1`, `OrderCancelledV1`, `PaymentSucceededV1`, `AppointmentConfirmedV1` |
| **AI Car Advisor** | `AIAdvisor.API` *(Mở rộng)* | `AdvisorConversations` (tùy chọn) | Gọi HTTP có xác thực tới Catalog & Configurator API (cấm truy cập DB) | — | — |

---

## 2. Quy tắc Chống Trôi về Distributed Monolith

1. **Không chia sẻ Entity Domain:** Nếu Sales cần lưu tên mẫu xe hoặc đơn giá, Sales lưu **Snapshot** vào bảng của `auto360_sales_db` tại thời điểm đặt hàng — không tham chiếu class `CarVariant` của Catalog Service.
2. **Không gọi HTTP dây chuyền sâu:** Tối đa 1 hop đồng bộ cần thiết (ví dụ Sales gọi Configurator xác thực cấu hình trước khi chốt báo giá); mọi phối hợp đa bước sau đó dùng **RabbitMQ + Saga**.
3. **Mọi Service đều có `OutboxMessages` & `ProcessedMessages`:** Không có dịch vụ nào được phép gửi sự kiện trực tiếp lên RabbitMQ bỏ qua SQL transaction cục bộ.
