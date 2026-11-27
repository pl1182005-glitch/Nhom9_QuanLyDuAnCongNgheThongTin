# Test Plan – AUTO360

> **Mục tiêu:** Bảo đảm chất lượng thương mại thông qua kiểm thử đa tầng (Unit, Integration, E2E, Security, Concurrency, 3D Rendering & Responsive). Không đánh dấu bất kỳ test case nào `PASS` nếu chưa thực thi thực tế.

---

## 1. Chiến lược Kiểm thử (Testing Pyramid)

| Tầng kiểm thử | Công cụ | Phạm vi | Mục tiêu |
|---|---|---|---|
| **Backend Unit Tests** | `xUnit` (`AUTO360.UnitTests`) | OptionCompatibilityEngine, PriceCalculator, OrderStateMachine, FinanceCalculator, Validators | Kiểm chứng logic nghiệp vụ thuần túy, nhanh, cô lập |
| **Backend Integration Tests** | `xUnit` + `WebApplicationFactory` + SQL Server Test DB (`AUTO360.IntegrationTests`) | Auth/JWT/Refresh Rotation, RBAC/Permissions, Showroom Scope, Concurrency VIN/Slot, Idempotency Payment, Snapshot Integrity, File Upload Validation | Kiểm chứng end-to-end API + EF Core + SQL Server Constraints |
| **Frontend Unit/Component Tests** | `Vitest` + Testing Library | Paint color interpolation math, PBR preset mapping, Material cloning & GPU disposal, VND formatting, URL filter sync, Configurator Zustand store | Kiểm chứng logic 3D/state mà không phụ thuộc trình duyệt đầy đủ |
| **End-to-End & Responsive Tests** | `Playwright` | Luồng khách hàng (Browse → 3D Config → Save → Quote → Sandbox Deposit → Test Drive), Luồng Admin (CRUD → Customer visible), Mobile/Tablet/Desktop viewports | Kiểm chứng tích hợp toàn hệ thống trên trình duyệt thật |

---

## 2. Ma trận 22 Kịch bản Kiểm thử Bắt buộc (Theo Section 14)

| ID | Kịch bản bắt buộc | Loại Test | Điều kiện Đạt (Pass Criteria) | Phase thực thi |
|---|---|---|---|---|
| **TC-01** | Đăng ký & Đăng nhập | Integration + E2E | Tạo user role `Customer`, trả Access Token + `HttpOnly` Refresh Cookie; lockout sau 5 lần sai | Phase 2 |
| **TC-02** | Refresh Token Rotation & Reuse Detection | Integration | Token cũ xoay vòng bị thu hồi; gửi lại token đã dùng thu hồi toàn bộ `TokenFamilyId` + ghi `AuditLog` | Phase 2 |
| **TC-03** | Phân quyền Admin & RBAC động | Integration + E2E | Tạo role mới, gán/gỡ quyền; Sidebar & nút Admin ẩn/hiện đúng; chặn xóa Super Admin cuối cùng | Phase 2 / 5 |
| **TC-04** | Truy cập trái phép API & IDOR & Showroom Scope | Integration | Guest gọi Admin API → `401`; thiếu quyền hoặc khác chi nhánh → `403`; Customer đọc cấu hình/đơn người khác → `403` | Phase 2 / 6 |
| **TC-05** | CRUD Thương hiệu | Integration + E2E | Admin tạo/sửa/xóa mềm thương hiệu → Customer Portal cập nhật ngay | Phase 3 / 5 |
| **TC-06** | CRUD Mẫu xe & Phiên bản | Integration + E2E | Draft không hiện ở Customer; Published hiển thị đầy đủ thông số từ SQL Server | Phase 3 / 5 |
| **TC-07** | CRUD Option & Mapping theo Variant | Integration | Admin thêm option mới cho variant → API trả đúng option mà không sửa code Frontend | Phase 4 / 5 |
| **TC-08** | Kiểm tra tương thích Option (`Requires`, `Conflicts`, `Includes`) | Unit + Integration | Tự báo lỗi xung đột, tự yêu cầu option phụ thuộc, tính 0 ₫ cho option đã bao gồm trong Package | Phase 4 |
| **TC-09** | Kiểm tra tổng giá cấu hình (Chống gian lận giá client) | Unit + Integration | Client gửi giá sai hoặc bị sửa → Backend bỏ qua và trả chính xác `BasePrice + Σ(ValidOptions)` từ SQL Server | Phase 4 |
| **TC-10** | Lưu, mở lại, nhân bản & chia sẻ cấu hình (My Garage) | Integration + E2E | Lưu vào SQL Server, mở lại đúng toàn bộ option, truy cập qua `ShareCode` không cần login | Phase 4 |
| **TC-11** | Đặt lịch lái thử | Integration + E2E | Chọn showroom/ngày/slot trống → tạo `Appointment` trạng thái `Pending`, giảm chỗ trống | Phase 6 |
| **TC-12** | Xử lý trùng lịch lái thử (Concurrency) | Integration | 2 request đồng thời đặt suất cuối cùng → đúng 1 request `201`, 1 request `409 Conflict` | Phase 6 |
| **TC-13** | Đặt cọc qua Mock Sandbox Gateway | Integration + E2E | Tạo `Payment (IsSandbox=true)`, chuyển đơn `PendingDeposit → DepositPaid`, lưu `OrderStatusHistory` | Phase 6 |
| **TC-14** | Kiểm tra giao dịch đặt cọc trùng lặp (Idempotency) | Integration | Gửi 2 request cùng `Idempotency-Key` → chỉ tạo 1 bản ghi `Payments` duy nhất | Phase 6 |
| **TC-15** | Hai khách hàng đồng thời giữ cùng một chiếc xe (VIN) | Integration | 2 transaction song song gọi reserve cùng `InventoryVehicleId` → đúng 1 thành công, 1 nhận `409 Conflict` (Filtered Unique Index + RowVersion) | Phase 6 |
| **TC-16** | Cập nhật giá xe mới không làm sai lệch đơn hàng cũ | Integration | Admin tăng `CarVariant.BasePrice` +200 triệu → kiểm tra `Orders` & `OrderItems` cũ giữ nguyên tuyệt đối giá Snapshot | Phase 6 |
| **TC-17** | Quản lý tồn kho (Nhập/Xuất/Chuyển kho/Cảnh báo) | Integration | Chặn trùng VIN, ghi đầy đủ `InventoryTransactions`, cập nhật đúng chi nhánh & trạng thái | Phase 6 |
| **TC-18** | Upload Model 3D (`.glb`) | Integration + E2E | Lưu file vào `storage/models/`, sinh SHA-256, preview & mapping mesh/material thành công | Phase 5 |
| **TC-19** | Xử lý lỗi Upload Model không hợp lệ | Integration | File text đổi đuôi `.glb`, file vượt dung lượng hoặc tên chứa `../` → từ chối `400 Bad Request` | Phase 5 |
| **TC-20** | Đổi màu sơn xe 3D mượt mà (Smooth Color Interpolation) | Unit (Vitest) + E2E | Nội suy màu theo từng frame (`Color.lerp`) trên `MeshPhysicalMaterial`, không reload GLB, không đột biến cache gốc | Phase 0 (POC) & Phase 4 |
| **TC-21** | Responsive Desktop / Tablet / Mobile | Playwright E2E | Kiểm tra không tràn ngang (`scrollWidth <= innerWidth`) ở `1440×900`, `768×1024`, `390×844` | Phase 8 |
| **TC-22** | Đo đạc hiệu năng render 3D | Playwright / Telemetry | Đo thực tế FPS trên `Low/Medium/High`, xác minh `renderer.info.memory` không rò rỉ sau 5 lần đổi xe | Phase 4 / 8 |
