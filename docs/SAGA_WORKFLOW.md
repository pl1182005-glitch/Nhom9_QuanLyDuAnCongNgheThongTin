# Order Saga Workflow – AUTO360 (Sales Orchestrator)

> **Vị trí triển khai:** `AUTO360.Sales.API` (`OrderSagaOrchestrator` + bảng `OrderSagaStates` trong `auto360_sales_db`)  
> **Nguyên tắc:** Không sử dụng Distributed Transaction (2PC/MSDTC) xuyên nhiều SQL Server database. Sử dụng **Orchestration Saga** kết hợp **Transactional Outbox** và **Compensating Actions**.

---

## 1. Saga State Diagram (Đơn xe có sẵn trong kho – In-Stock VIN Flow)

```mermaid
stateDiagram-v2
    [*] --> PendingValidation: Khách xác nhận đặt xe
    PendingValidation --> AwaitingReservation: Configurator xác thực OK\n[Emit VehicleReservationRequestedV1]
    PendingValidation --> Cancelled: Cấu hình không hợp lệ

    AwaitingReservation --> AwaitingDeposit: Nhận VehicleReservedV1\n[Emit PaymentRequestedV1]
    AwaitingReservation --> Cancelled: Nhận VehicleReservationFailedV1\n(Xe vừa bị giữ bởi người khác)

    AwaitingDeposit --> DepositPaid: Nhận PaymentSucceededV1\n[Emit OrderConfirmedV1]
    AwaitingDeposit --> CompensatingRelease: Nhận PaymentFailedV1 hoặc\nVehicleReservationExpiredV1 hoặc Khách hủy

    CompensatingRelease --> Cancelled: Nhận VehicleReleasedV1\n[Emit OrderCancelledV1]

    DepositPaid --> Processing: Sales xác nhận xử lý
    Processing --> Preparing: Showroom chuẩn bị bàn giao
    Preparing --> ReadyForDelivery: Hoàn tất PDI
    ReadyForDelivery --> Delivered: Bàn giao xe thành công

    DepositPaid --> RefundPending: Khách hủy có hoàn cọc\n[Emit OrderCancelledV1]
    RefundPending --> Refunded: Nhận PaymentRefundedV1 + VehicleReleasedV1

    Delivered --> [*]
    Cancelled --> [*]
    Refunded --> [*]
```

---

## 2. Luồng Đặt xe Cấu hình Theo Yêu cầu (Made-to-Order / Pre-Order Flow)

Đối với xe khách tùy chỉnh 3D chưa có sẵn VIN khớp trong kho showroom:
1. Sales tạo `Order` với `FulfillmentType = MadeToOrder` (không yêu cầu `InventoryVehicleId` ngay).
2. Bỏ qua bước `AwaitingReservation`, chuyển thẳng sang `AwaitingDeposit` (`PaymentRequestedV1`).
3. Sau khi `PaymentSucceededV1`, đơn chuyển `DepositPaid → FactoryOrderQueued → InTransit → Preparing → ReadyForDelivery → Delivered`; khi xe về kho (`Inventory.API`), nhân viên kho gán số VIN thực tế và cập nhật liên kết vào đơn.

---

## 3. Bảng Hành động Bù trừ & Xử lý Ngoại lệ (Compensating Actions)

| Tình huống sự cố | Cơ chế phát hiện | Hành động bù trừ (Compensation) | Kết quả nhất quán cuối cùng (Eventual Consistency) |
|---|---|---|---|
| **Thanh toán thất bại** | `PaymentFailedV1` | Sales đánh dấu `Order = Cancelled` + phát `OrderCancelledV1`; Inventory nhả khóa VIN (`VehicleReservation = Released`, `InventoryVehicle = Available`) + phát `VehicleReleasedV1`. | Xe quay lại kho để khách khác đặt; đơn hủy rõ lý do. |
| **Giữ xe thất bại (2 khách tranh 1 VIN)** | `VehicleReservationFailedV1` | Inventory chặn bằng `UX_VehicleReservations_ActiveVIN` + `RowVersion`; Sales chuyển `Order = Cancelled` kèm mã gợi ý chọn xe/chi nhánh khác. | Không bao giờ 2 đơn giữ cùng 1 VIN. |
| **Quá hạn thanh toán cọc** | Background job của Inventory kiểm tra `ExpiresAtUtc < UtcNow` → phát `VehicleReservationExpiredV1` | Inventory giải phóng VIN; Sales hủy đơn chờ cọc. | Tránh giam kho vô thời hạn. |
| **Khách hủy sau khi đã đặt cọc** | `OrderCancelledV1` | Inventory giải phóng VIN; Payment tạo bản ghi `Refund (Requested)` để Kế toán duyệt → phát `PaymentRefundedV1`. | Tiền cọc và trạng thái kho đồng bộ đầy đủ Audit trail. |
| **Thanh toán đến muộn sau khi đơn đã hủy** | `PaymentSucceededV1` đến khi `OrderSagaState == Cancelled` | Sales **không** mở lại đơn đã nhả VIN; tự động ghi nhận cờ `RequiresReconciliation` và yêu cầu hoàn tiền tự động (`RefundRequested`) + cảnh báo Kế toán. | Không tạo đơn trùng hoặc giao nhầm xe. |
| **Message bị gửi trùng / Service restart giữa chừng** | `ProcessedMessages` (Inbox) + `OrderSagaStates.RowVersion` | Mọi handler đều idempotent: bản sao message thứ 2 được ACK bỏ qua an toàn; trạng thái Saga đọc từ SQL Server khôi phục tiếp ngay sau khi Service khởi động lại. | Chịu lỗi crash & network partition an toàn. |
