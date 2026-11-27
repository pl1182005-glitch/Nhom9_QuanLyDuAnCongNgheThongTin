# Use Case Specification – AUTO360

> **Mục đích:** Mô tả các kịch bản sử dụng cốt lõi (Core Use Cases), luồng chính, luồng ngoại lệ và điều kiện hậu kiểm cho hệ thống AUTO360.

---

## 1. Sơ đồ Tổng quan Use Cases

```mermaid
flowchart LR
    Guest([Guest])
    Customer([Customer])
    Sales([Sales Staff])
    Inv([Inventory Staff])
    Acc([Accountant])
    C3D([3D Content Mgr])
    Mkt([Marketing Staff])
    Admin([Super Admin])

    Customer -.->|Kế thừa| Guest

    subgraph CustomerPortal["Customer Portal"]
        UC01[UC-01: Khám phá & Lọc danh mục xe]
        UC02[UC-02: Trải nghiệm Showroom 3D]
        UC03[UC-03: Cấu hình xe 3D & Kiểm tra tương thích]
        UC04[UC-04: Lưu My Garage & Chia sẻ cấu hình]
        UC05[UC-05: So sánh 2-4 mẫu xe]
        UC06[UC-06: Đăng ký & Quản lý lịch lái thử]
        UC07[UC-07: Yêu cầu báo giá & Đặt cọc mô phỏng]
        UC08[UC-08: Tư vấn AI Car Advisor - Phase 7]
    end

    subgraph AdminPortal["Admin Portal"]
        UC09[UC-09: Quản trị Thương hiệu & Xe]
        UC10[UC-10: Upload GLB & Mapping Mesh/Material]
        UC11[UC-11: Quản trị Option & Luật tương thích]
        UC12[UC-12: Quản trị Kho xe VIN & Giữ xe]
        UC13[UC-13: Duyệt báo giá, Đơn hàng & Thanh toán]
        UC14[UC-14: Quản trị CMS & Media]
        UC15[UC-15: Quản trị RBAC & Audit Logs]
    end

    Guest --> UC01 & UC02 & UC03 & UC05
    Customer --> UC04 & UC06 & UC07 & UC08
    Sales --> UC13
    Inv --> UC12
    Acc --> UC13
    C3D --> UC10 & UC11
    Mkt --> UC14
    Admin --> UC09 & UC15
```

---

## 2. Đặc tả Chi tiết Các Use Case Trọng tâm

### UC-03: Cấu hình xe 3D & Kiểm tra Tương thích Option
- **Tác nhân:** Guest / Customer.
- **Tiền điều kiện:** Mẫu xe & phiên bản (`CarVariant`) ở trạng thái `Published`, có ít nhất 1 `Car3DAsset` (hoặc fallback 2D hợp lệ) và các `VariantOptions` trong SQL Server.
- **Luồng chính:**
  1. Người dùng mở `/configure/:variantSlug`.
  2. Frontend tải metadata phiên bản, danh sách option nhóm theo 6 tab, bộ luật tương thích (`OptionRules`) và `Car3DAsset` metadata từ Backend API.
  3. 3D Engine tải GLB, áp dụng option mặc định và đặt camera ở góc `CINEMATIC`.
  4. Người dùng chọn màu sơn mới (vd: *Racing Red Metallic*): 3D Engine nội suy mượt màu & thuộc tính `MeshPhysicalMaterial` theo từng frame mà không tải lại GLB; tổng giá tự động cập nhật.
  5. Người dùng chuyển sang tab *Mâm xe* / *Nội thất*: Camera tự động di chuyển mượt đến `CameraPreset` tương ứng.
  6. Người dùng chọn một gói hoặc option có phụ thuộc/xung đột → **Option Compatibility Engine** hiển thị hộp thoại minh bạch (tự thêm option bắt buộc / đề xuất gỡ option xung đột / đánh dấu 0 ₫ nếu đã bao gồm trong Package).
  7. Người dùng bấm *Xem tổng kết* → xem bảng chi tiết option, giá cơ bản, giá tùy chọn và tổng cộng.
- **Luồng ngoại lệ:**
  - Thiết bị không hỗ trợ WebGL → tự động chuyển chế độ 2D Studio Fallback, vẫn giữ đủ tính năng chọn option và tính giá.
  - Option gửi lên server không hợp lệ hoặc bị sửa giá ở client → Backend trả lỗi `422` kèm chi tiết xung đột và luôn tự tính lại giá từ SQL Server.

### UC-06: Đăng ký Lịch lái thử (Chống trùng lịch)
- **Tác nhân:** Customer.
- **Luồng chính:**
  1. Khách chọn Mẫu xe, Phiên bản, Chi nhánh Showroom và Ngày.
  2. Frontend gọi `GET /api/v1/appointments/available-slots?showroomId=...&date=...`.
  3. Khách chọn khung giờ còn chỗ, nhập ghi chú và xác nhận.
  4. Backend mở SQL Server Transaction (mức cô lập phù hợp / khóa hàng `AppointmentSlots` với `RowVersion`), kiểm tra số lượng lịch hẹn hiệu lực (`Pending`, `Confirmed`) < `MaxCapacity` và khách chưa đặt trùng khung giờ đó.
  5. Lưu `Appointment` trạng thái `Pending`, gửi thông báo SignalR tới Sales chi nhánh và trả kết quả cho khách.
- **Luồng ngoại lệ:** Hai khách đặt cùng lúc suất cuối cùng → 1 giao dịch thành công, giao dịch còn lại nhận `409 Conflict` (`SLOT_FULL`) và giao diện tự động tải lại danh sách khung giờ trống.

### UC-07: Báo giá, Đặt cọc Mô phỏng & Giữ xe Kho (Concurrency Safe)
- **Tác nhân:** Customer, Sales Staff, Accountant.
- **Luồng chính:**
  1. Từ cấu hình đã xác thực, khách bấm *Yêu cầu báo giá* → Backend xác thực toàn bộ option, đóng băng giá & cấu hình vào `Quotations` + `QuotationItems` (Snapshot).
  2. Sales Staff kiểm tra, xác nhận báo giá (`Confirmed`, gán hạn hiệu lực `ExpiresAtUtc`).
  3. Khách xác nhận đặt mua → tạo `Order` (Snapshot bất biến từ báo giá) ở trạng thái `PendingDeposit`.
  4. Khách thực hiện đặt cọc qua **Mock Payment Gateway (Sandbox)** gửi kèm header `Idempotency-Key`.
  5. Nếu đơn gắn với 1 xe cụ thể trong kho (`InventoryVehicleId`), Backend khóa và tạo `VehicleReservation` bằng `RowVersion` + Transaction — đảm bảo không bao giờ 2 đơn giữ cùng 1 số VIN.
  6. Thanh toán mô phỏng hoàn tất → `Payment` lưu giao dịch, Accountant hoặc webhook sandbox xác nhận → `Order` chuyển `DepositPaid → Processing → Preparing → ReadyForDelivery → Delivered`; toàn bộ lịch sử lưu trong `OrderStatusHistory`.
- **Luồng ngoại lệ:**
  - Khách bấm nút thanh toán 2 lần liên tiếp (double-click) → `Idempotency-Key` trả về đúng kết quả giao dịch đầu tiên, không tạo 2 khoản cọc trùng.
  - Hai khách cùng giữ 1 số VIN → người sau nhận `409 Conflict` (`VEHICLE_ALREADY_RESERVED`).
  - Admin cập nhật giá bán mới cho phiên bản xe sau khi khách đã đặt cọc → đơn hàng cũ **không bị thay đổi giá** nhờ `OrderItems` Snapshot.

### UC-10: Upload & Mapping Model 3D trong Admin Portal
- **Tác nhân:** 3D Content Manager / Super Admin.
- **Luồng chính:**
  1. Admin mở mục *Quản lý 3D Asset* → chọn phiên bản xe → tải lên file `.glb` (và tùy chọn `.hdr` môi trường, ảnh fallback 2D).
  2. Backend kiểm tra định dạng thực tế (magic bytes `glTF`), giới hạn dung lượng, lưu tệp vào `storage/models/{variantId}/v{n}/model.glb` và tính SHA-256 checksum.
  3. Admin Portal tự động render file GLB vừa tải trong **3D Inspector**, trích xuất toàn bộ tên Mesh và tên Material thực tế của file.
  4. Admin gán `SemanticRole` (`BODY_PAINT`, `WHEEL_RIM`, `BRAKE_CALIPER`, `SEAT_LEATHER`, ...) vào đúng tên Material của model này, thiết lập góc `CameraPresets` trực tiếp bằng cách kéo camera trong preview rồi bấm *Lưu góc nhìn*.
  5. Xuất bản phiên bản model mới (`IsActive = true`); các cấu hình cũ của khách hàng tham chiếu theo `OptionCode` & `SemanticRole` vẫn hiển thị chính xác trên model mới mà không bị vỡ dữ liệu.
