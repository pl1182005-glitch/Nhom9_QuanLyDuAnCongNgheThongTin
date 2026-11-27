# Distributed Test Plan – AUTO360 Microservices

> Bao phủ trọn bộ kiểm thử Unit, Integration, API Contract, Service Communication, RabbitMQ Outbox/Inbox, Concurrency, Security, Failure Recovery và End-to-End. Không đánh dấu `PASS` bất kỳ kịch bản nào khi chưa chạy thực tế.

---

## 1. Ma trận Kịch bản Kiểm thử Phân tán Bắt buộc (Section 14)

| ID | Kịch bản bắt buộc | Tầng kiểm thử | Tiêu chí Đạt (Pass Criteria) | Phase |
|---|---|---|---|---|
| **MT-01** | Đăng nhập qua API Gateway (`AUTO360.Gateway` → `Identity.API`) | Integration / E2E | Trả `200 OK`, JWT Access Token 15m + `HttpOnly` Refresh Cookie + `X-Correlation-ID` xuyên Gateway → Identity | Phase B |
| **MT-02** | Truy cập API không có quyền (Gateway + Downstream Defense-in-Depth) | Integration | Gọi thẳng hoặc qua Gateway tới endpoint bảo vệ thiếu JWT → `401`; có JWT thiếu `[HasPermission]` → `403` do chính Service từ chối | Phase B |
| **MT-03** | Refresh Token Rotation & Reuse Detection | Integration | Token cũ bị xoay vòng thu hồi; gửi lại token đã dùng thu hồi toàn bộ `TokenFamilyId` + ghi `AuditLogs` | Phase B |
| **MT-04** | Catalog Service cập nhật giá và ghi Outbox phát `CarPriceChangedV1` | Integration | `PATCH /api/v1/variants/{id}/price` cập nhật `auto360_catalog_db` + ghi `OutboxMessages` trong cùng 1 SQL Transaction | Phase B |
| **MT-05** | Consumer nhận sự kiện & xử lý message bị gửi trùng (Idempotency) | Unit + Integration | Gửi cùng 1 `MessageId` 2 lần vào Consumer → chỉ xử lý nghiệp vụ đúng 1 lần nhờ bảng `ProcessedMessages` | Phase B / C |
| **MT-06** | Configurator nhận `CarPriceChangedV1` & tính giá cấu hình chính xác | Integration | `CatalogVariantSnapshots` cập nhật giá mới; server tính đúng `BasePrice + Σ(ValidOptions)` bất chấp payload client | Phase C |
| **MT-07** | Hai khách hàng cùng giữ một xe (VIN Concurrency) | Integration | 2 request/event đồng thời giữ cùng VIN trong `auto360_inventory_db` → đúng 1 thành công (`VehicleReservedV1`), 1 thất bại (`VehicleReservationFailedV1`) | Phase D |
| **MT-08** | Order Saga: Thanh toán thành công | Integration | `OrderCreated` → `VehicleReserved` → `PaymentSucceeded` → `OrderConfirmed` + VIN chuyển `Sold/Allocated` | Phase D |
| **MT-09** | Order Saga: Thanh toán thất bại & Compensating Action | Integration | `PaymentFailedV1` → Sales hủy đơn (`OrderCancelledV1`), Inventory nhả VIN quay lại `Available` (`VehicleReleasedV1`) | Phase D |
| **MT-10** | RabbitMQ tạm thời mất kết nối & phục hồi Outbox | Failure Recovery | Khi Broker tắt, giao dịch nghiệp vụ vẫn thành công và ghi `OutboxMessages` (`RetryCount` tăng kèm backoff); khi Broker bật lại, Outbox tự gửi bù sạch hàng đợi | Phase B / F |
| **MT-11** | Downstream Service không khả dụng (Resilience / Circuit Breaker) | Failure Recovery | Gateway / Typed HttpClient trả `503` / mở Circuit Breaker có kiểm soát, không treo thread hay sập Gateway | Phase B / F |
| **MT-12** | Khởi động lại Service trong quá trình xử lý đơn | Failure Recovery | `OrderSagaStates` lưu bền vững trong `auto360_sales_db`; sau restart, sự kiện tiếp theo khôi phục và hoàn tất Saga | Phase D / G |
| **MT-13** | Kiểm tra không có truy cập trực tiếp database chéo (Architecture Test) | Unit / Architecture | Quét assembly references & connection strings xác nhận mỗi Service chỉ tham chiếu đúng `DbContext` & database của riêng mình | Phase B |
| **MT-14** | 3D Showroom PBR Color Interpolation, Responsive & E2E | Vitest + Playwright | Đổi màu mượt không reload GLB (7/7 POC PASS), không tràn ngang Desktop/Tablet/Mobile, luồng E2E hoàn chỉnh qua Gateway | Phase 0 / C / G |
