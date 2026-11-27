# Role-Based Access Control (RBAC) Matrix – AUTO360

> **Cơ chế:** Dynamic Role-Based & Permission-Based Authorization kết hợp Showroom Data Scoping  
> **Thực thi:** 100% tại Backend ASP.NET Core (`[HasPermission("...")]` + `IShowroomScopeService`), Frontend chỉ ẩn/hiện giao diện tương ứng.

---

## 1. Danh mục Quyền chuẩn (35 Atomic Permissions)

| Nhóm | Permission Code | Mô tả |
|---|---|---|
| **Brands** | `brand.view` | Xem danh sách & chi tiết thương hiệu trong Admin |
| | `brand.create` | Tạo thương hiệu mới |
| | `brand.update` | Chỉnh sửa thông tin thương hiệu |
| | `brand.delete` | Xóa mềm thương hiệu |
| **Vehicles** | `vehicle.view` | Xem danh sách mẫu xe, phiên bản, thông số trong Admin |
| | `vehicle.create` | Tạo mẫu xe / phiên bản mới |
| | `vehicle.update` | Chỉnh sửa thông tin xe & thông số |
| | `vehicle.delete` | Xóa mềm mẫu xe / phiên bản |
| | `vehicle.publish` | Chuyển trạng thái Draft / Published / Archived |
| **3D Assets** | `asset3d.view` | Xem danh sách & preview model 3D trong Admin |
| | `asset3d.upload` | Tải lên file GLB/GLTF, texture, HDRI |
| | `asset3d.update` | Cấu hình mesh/material mapping, camera/lighting presets, phiên bản |
| | `asset3d.delete` | Xóa mềm tài nguyên 3D không còn sử dụng |
| **Configurator** | `option.view` | Xem nhóm option, option & luật tương thích |
| | `option.create` | Tạo nhóm option, option và quy tắc mới |
| | `option.update` | Chỉnh sửa giá, màu sắc, thông số PBR, quy tắc tương thích |
| | `option.delete` | Xóa mềm option / quy tắc |
| **Inventory** | `inventory.view` | Xem kho xe thực tế theo VIN |
| | `inventory.manage` | Nhập/xuất/chuyển kho, giữ xe, đổi trạng thái VIN |
| **Orders & Quotes** | `order.view` | Xem báo giá & đơn đặt xe |
| | `order.approve` | Xác nhận báo giá, duyệt và cập nhật tiến độ đơn hàng |
| | `order.cancel` | Hủy báo giá / đơn hàng hợp lệ theo State Machine |
| **Payments** | `payment.view` | Xem lịch sử giao dịch cọc & thanh toán |
| | `payment.confirm` | Xác nhận tiền cọc / đối soát giao dịch |
| | `payment.refund` | Khởi tạo & phê duyệt hoàn tiền |
| **Appointments** | `appointment.manage` | Xem, xác nhận, phân công, đổi/hủy lịch lái thử & tư vấn |
| **CRM** | `customer.manage` | Xem hồ sơ khách hàng 360°, ghi chú tư vấn, phân công Sales, phân loại Lead |
| **Showrooms** | `showroom.manage` | CRUD chi nhánh showroom & gán nhân viên chi nhánh |
| **CMS** | `cms.manage` | Quản lý Banner, Bài viết, Trang tĩnh, Khuyến mãi, Menu, Media Library |
| **Reports** | `report.view` | Xem Dashboard KPI và báo cáo tổng hợp |
| | `report.export` | Xuất báo cáo Excel & PDF |
| **Security & RBAC** | `user.manage` | Tạo/khóa/mở khóa tài khoản nhân sự & gán vai trò |
| | `role.manage` | Tạo/chỉnh sửa/xóa vai trò động |
| | `permission.manage` | Gán/gỡ quyền cho từng vai trò |
| **System & Audit** | `audit.view` | Tra cứu nhật ký kiểm toán (`AuditLogs`) |
| | `system.manage` | Cấu hình tham số hệ thống (`SystemSettings`), thuế/phí, quy tắc vận hành |
| | `system.all_showrooms` | Truy cập dữ liệu liên chi nhánh (không bị giới hạn `StaffShowrooms`) |

---

## 2. Ma trận Phân quyền Mặc định theo 8 Vai trò

Ký hiệu: `✓` = Có quyền mặc định | `Branch` = Có quyền nhưng chỉ giới hạn trong chi nhánh được gán (`StaffShowrooms`) | `—` = Không có quyền.

| Permission | Super Admin | Showroom Manager | Sales Staff | Inventory Staff | Marketing Staff | Accountant | 3D Content Manager | Customer |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| `brand.view` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — |
| `brand.create / update / delete` | ✓ | — | — | — | ✓ (trừ delete) | — | — | — |
| `vehicle.view` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — |
| `vehicle.create / update` | ✓ | ✓ | — | — | ✓ | — | ✓ (3D refs) | — |
| `vehicle.delete / publish` | ✓ | ✓ (publish) | — | — | — | — | — | — |
| `asset3d.view` | ✓ | ✓ | — | — | ✓ | — | ✓ | — |
| `asset3d.upload / update / delete` | ✓ | — | — | — | — | — | ✓ | — |
| `option.view` | ✓ | ✓ | ✓ | — | ✓ | — | ✓ | — |
| `option.create / update / delete` | ✓ | — | — | — | — | — | ✓ (trừ delete) | — |
| `inventory.view` | ✓ | Branch | Branch | Branch | — | ✓ | — | — |
| `inventory.manage` | ✓ | Branch | — | Branch | — | — | — | — |
| `order.view` | ✓ | Branch | Branch | Branch | — | ✓ | — | Self (API riêng) |
| `order.approve` | ✓ | Branch | Branch (quote) | — | — | — | — | — |
| `order.cancel` | ✓ | Branch | — | — | — | — | — | Self (trước duyệt) |
| `payment.view` | ✓ | Branch | Branch | — | — | ✓ | — | Self |
| `payment.confirm` | ✓ | — | — | — | — | ✓ | — | — |
| `payment.refund` | ✓ | — | — | — | — | ✓ | — | — |
| `appointment.manage` | ✓ | Branch | Branch | — | — | — | — | Self |
| `customer.manage` | ✓ | Branch | Branch | — | — | — | — | — |
| `showroom.manage` | ✓ | — | — | — | — | — | — | — |
| `cms.manage` | ✓ | — | — | — | ✓ | — | — | — |
| `report.view` | ✓ | Branch | — | — | Branch/All | ✓ | — | — |
| `report.export` | ✓ | Branch | — | — | — | ✓ | — | — |
| `user.manage` | ✓ | — | — | — | — | — | — | — |
| `role.manage` | ✓ | — | — | — | — | — | — | — |
| `permission.manage` | ✓ | — | — | — | — | — | — | — |
| `audit.view` | ✓ | — | — | — | — | — | — | — |
| `system.manage` | ✓ | — | — | — | — | — | — | — |
| `system.all_showrooms` | ✓ | — | — | — | ✓ | ✓ | ✓ | — |

> **Ghi chú về Guest:** Người dùng chưa đăng nhập (`Guest`) không lưu thành vai trò trong CSDL; chỉ được gọi các endpoint public (`GET` catalog, CMS published, showroom public, tính toán cấu hình preview, đăng ký/đăng nhập, gửi lead tư vấn có rate-limit).

---

## 3. Quy tắc Bảo mật Phân quyền Bắt buộc (Security Invariants)

1. **Multi-role Union:** Một người dùng có thể đồng thời giữ nhiều vai trò; tập quyền hiệu lực là hợp (Union) tất cả quyền từ các vai trò đang hoạt động của người dùng đó.
2. **No Self-Privilege Escalation:** Người dùng có quyền `user.manage` hoặc `role.manage` **không thể** tự gán thêm vai trò/quyền cho chính mình hoặc gán quyền mà chính mình không sở hữu.
3. **Last Super Admin Protection:** Mọi thao tác khóa tài khoản, xóa mềm hoặc gỡ vai trò `SuperAdmin` phải kiểm tra đếm số lượng tài khoản `SuperAdmin` còn hoạt động; nếu `count <= 1`, Backend trả lỗi `422 Unprocessable Entity` (`LAST_SUPER_ADMIN_PROTECTED`).
4. **Showroom Data Isolation:** Mọi endpoint truy vấn/cập nhật `InventoryVehicles`, `Appointments`, `Quotations`, `Orders`, `CustomerNotes` cho nhân viên không có quyền `system.all_showrooms` phải tự động áp điều kiện `ShowroomId IN (userAssignedShowrooms)`; cố ý truy cập bản ghi chi nhánh khác trả `403 Forbidden`.
5. **Resource Ownership (Anti-IDOR):** Đối với vai trò `Customer`, mọi truy cập tới `Configurations`, `Quotations`, `Orders`, `Payments`, `Appointments`, `Favorites`, `Notifications` bắt buộc xác minh `entity.CustomerId == currentUser.Id` (ngoại trừ truy vấn cấu hình công khai bằng `ShareCode`).
6. **Mandatory Audit Logging:** Mọi thay đổi vai trò, gán/gỡ quyền, khóa tài khoản, xác nhận thanh toán, hoàn tiền, đổi trạng thái đơn hàng hoặc xóa mềm tài nguyên đều tự động ghi nhận vào `AuditLogs` (ai làm, khi nào UTC, IP, UserAgent, OldValues JSON, NewValues JSON).
