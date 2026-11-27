# Integration Event Catalog – AUTO360

> **Broker:** RabbitMQ (Topic Exchange durable: `auto360.events`, Dead-Letter Exchange: `auto360.dlx`)  
> **Serialization:** UTF-8 JSON (`camelCase`)  
> **Nguyên tắc:** Tuyệt đối **không dùng EF Core Entity** làm Integration Event. Mọi event kế thừa `IntegrationEventBase` trong `AUTO360.BuildingBlocks.Contracts`.

---

## 1. Chuẩn Envelope Bắt buộc (Message Contract)

```json
{
  "messageId": "01936c8a-7e3f-7a12-9b10-5c8d2a1f4401",
  "eventType": "catalog.car-price-changed",
  "version": "v1",
  "correlationId": "a7f1c20b9c8e4d12a34f567890abcdef",
  "occurredAtUtc": "2026-11-27T12:00:00Z",
  "producer": "AUTO360.Catalog.API",
  "payload": { }
}
```

---

## 2. Danh mục 22 Integration Events Chính thức (`v1`)

| # | Event Name | Routing Key | Producer | Consumers | Mô tả & Tác động nghiệp vụ |
|---|---|---|---|---|---|
| 1 | `UserRegisteredV1` | `identity.user-registered.v1` | Identity | Catalog (audit slice), Sales (CRM profile), Notification | Tài khoản khách hàng mới đăng ký |
| 2 | `UserPermissionsChangedV1` | `identity.user-permissions-changed.v1` | Identity | Gateway / Notification / Audit | Thay đổi vai trò/quyền nhân sự để làm mới cache nếu cần |
| 3 | `CarModelCreatedV1` | `catalog.car-model-created.v1` | Catalog | Configurator, AIAdvisor | Mẫu xe/phiên bản mới xuất bản |
| 4 | `CarModelUpdatedV1` | `catalog.car-model-updated.v1` | Catalog | Configurator, AIAdvisor | Cập nhật thông tin tên/slug/trạng thái mẫu xe |
| 5 | `CarPriceChangedV1` | `catalog.car-price-changed.v1` | Catalog | Configurator, Inventory | Đồng bộ giá cơ bản mới vào read model Configurator (KHÔNG sửa Order cũ) |
| 6 | `ConfigurationSavedV1` | `configurator.configuration-saved.v1` | Configurator | Sales (CRM), Notification | Khách lưu cấu hình 3D vào My Garage |
| 7 | `QuotationCreatedV1` | `sales.quotation-created.v1` | Sales | Notification | Khách tạo yêu cầu báo giá kèm snapshot cấu hình |
| 8 | `OrderCreatedV1` | `sales.order-created.v1` | Sales | Notification, Analytics | Khởi tạo đơn đặt xe mới (Pending) |
| 9 | `VehicleReservationRequestedV1` | `sales.vehicle-reservation-requested.v1` | Sales (Saga) | Inventory | Yêu cầu giữ 1 xe cụ thể (VIN) hoặc xe phù hợp tại showroom |
| 10 | `VehicleReservedV1` | `inventory.vehicle-reserved.v1` | Inventory | Sales (Saga), Notification | Đã khóa giữ VIN thành công (kèm `ExpiresAtUtc`) |
| 11 | `VehicleReservationFailedV1` | `inventory.vehicle-reservation-failed.v1` | Inventory | Sales (Saga), Notification | Giữ VIN thất bại do hết xe hoặc khách khác vừa giữ trước |
| 12 | `VehicleReservationExpiredV1` | `inventory.vehicle-reservation-expired.v1` | Inventory | Sales (Saga), Notification | Hết thời hạn giữ xe chưa thanh toán cọc |
| 13 | `PaymentRequestedV1` | `sales.payment-requested.v1` | Sales (Saga) | Payment, Notification | Mở yêu cầu thanh toán tiền cọc Sandbox cho đơn hàng |
| 14 | `PaymentSucceededV1` | `payment.payment-succeeded.v1` | Payment | Sales (Saga), Inventory, Notification | Thanh toán đặt cọc thành công |
| 15 | `PaymentFailedV1` | `payment.payment-failed.v1` | Payment | Sales (Saga), Inventory, Notification | Thanh toán thất bại → kích hoạt bù trừ giải phóng xe |
| 16 | `PaymentRefundedV1` | `payment.payment-refunded.v1` | Payment | Sales (Saga), Notification | Đã hoàn tiền đặt cọc theo quy trình |
| 17 | `OrderConfirmedV1` | `sales.order-confirmed.v1` | Sales (Saga) | Inventory, Notification | Đơn hàng xác nhận sau khi nhận cọc |
| 18 | `OrderCancelledV1` | `sales.order-cancelled.v1` | Sales (Saga) | Inventory, Payment, Notification | Hủy đơn → giải phóng VIN và khởi tạo hoàn cọc nếu đã thu |
| 19 | `VehicleReleasedV1` | `inventory.vehicle-released.v1` | Inventory | Sales, Notification | Đã nhả khóa VIN quay lại trạng thái `Available` |
| 20 | `AppointmentBookedV1` | `appointment.booked.v1` | Appointment | Notification, Sales (CRM) | Khách đặt lịch lái thử / tư vấn mới |
| 21 | `AppointmentConfirmedV1` | `appointment.confirmed.v1` | Appointment | Notification | Sales xác nhận lịch hẹn lái thử |
| 22 | `AppointmentCancelledV1` | `appointment.cancelled.v1` | Appointment | Notification | Lịch hẹn đã bị hủy và giải phóng slot |

---

## 3. Chính sách Tin cậy (Delivery Guarantees)

- **At-Least-Once Delivery + Idempotent Consumer:** Outbox đảm bảo mọi sự kiện đã commit vào SQL Server sẽ được phát lên RabbitMQ kể cả khi Broker tạm ngắt kết nối; phía Consumer kiểm tra khóa duy nhất `(MessageId, ConsumerName)` trong `ProcessedMessages` để xử lý an toàn mọi bản sao trùng lặp.
- **Retry & Dead Letter Queue:** Consumer retry tối đa 5 lần theo exponential backoff (`2s, 4s, 8s, 16s, 32s`); nếu vẫn lỗi không phục hồi được (poison payload), NACK không requeue để RabbitMQ đẩy sang `auto360.dlx` → `{queue}.dlq` cho vận hành kiểm tra & replay.
