# Observability, Distributed Tracing & Health Architecture – AUTO360

> **Mục tiêu:** Theo dõi trọn vẹn hành trình một yêu cầu (đăng nhập, đổi giá xe, giữ xe VIN, đặt cọc) xuyên qua **API Gateway → HTTP Services → RabbitMQ Outbox/Consumer → SQL Server**.

---

## 1. Ba Trụ cột Observability (`AUTO360.BuildingBlocks.Observability`)

1. **Structured Logging (Serilog):**
   - Mọi service ghi log có cấu trúc kèm `ServiceName`, `Environment`, `CorrelationId`, `TraceId`, `SpanId`, `RequestPath`, `StatusCode`, `ElapsedMs`.
   - Quy tắc bảo mật log: Tuyệt đối không ghi `Authorization`, `Cookie`, `Password`, `RefreshToken`, `ConnectionString`.

2. **Distributed Tracing & Metrics (OpenTelemetry `1.21.0`, Apache-2.0):**
   - `AddOpenTelemetry().WithTracing(...)` gắn `ResourceBuilder.AddService(serviceName)` + `AddAspNetCoreInstrumentation()` + `AddHttpClientInstrumentation()` + `AddSource("AUTO360.*")` (tạo span tùy chỉnh cho RabbitMQ Outbox Publish và RabbitMQ Consumer Receive!).
   - `WithMetrics(...)` thu thập Request Duration (`http.server.request.duration`), ASP.NET Core & HttpClient metrics.
   - Export qua OTLP (`OTEL_EXPORTER_OTLP_ENDPOINT`, mặc định `http://localhost:4317` tới Jaeger All-in-One trong `docker-compose.yml` profile `infra`).

3. **Correlation ID End-to-End:**
   - Header chuẩn: `X-Correlation-ID`.
   - `AUTO360.Gateway` kiểm tra header từ client; nếu trống thì sinh mới, ghi vào Response header và forward xuống Downstream HTTP.
   - `CorrelationIdDelegatingHandler` tự động đính kèm `X-Correlation-ID` lên mọi `Typed HttpClient` gọi nội bộ.
   - `OutboxMessage.CorrelationId` lưu lại `CorrelationId` của HTTP request gốc và gắn vào AMQP Message Header khi phát lên RabbitMQ, để Consumer nối tiếp chung chuỗi trace!

---

## 2. Health, Readiness & Liveness Probes

Mỗi Microservice và API Gateway triển khai thống nhất:
- **`GET /health/live` (Liveness):** Trả `200 OK` ngay khi tiến trình ASP.NET Core phản hồi (không phụ thuộc DB/Broker).
- **`GET /health/ready` (Readiness):** Kiểm tra kết nối thực tế tới SQL Server database riêng của service (và trạng thái RabbitMQ nếu bắt buộc).
- **`GET /health`:** Tổng hợp readiness cho công cụ giám sát / Docker `HEALTHCHECK`.
