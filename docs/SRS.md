# Software Requirements Specification (SRS) – AUTO360

> **Mã dự án:** AUTO360  
> **Tiêu chuẩn tham chiếu:** IEEE 830 / ISO/IEC/IEEE 29148  
> **Phiên bản:** 1.0.0  
> **Trạng thái:** Baseline (Phase 0)

---

## 1. Giới thiệu (Introduction)

### 1.1 Mục đích
Tài liệu này đặc tả đầy đủ yêu cầu chức năng (Functional Requirements), yêu cầu phi chức năng (Non-Functional Requirements), ràng buộc nghiệp vụ (Business Rules) và giao diện ngoài (External Interfaces) của hệ thống **AUTO360 – Premium Automotive Digital Showroom & 3D Car Configurator**.

### 1.2 Các tác nhân (Actors)
1. **Guest (Khách vãng lai):** Người dùng chưa đăng nhập; xem danh mục, chi tiết xe, trải nghiệm Showroom 3D & Configurator, chia sẻ liên kết cấu hình, so sánh xe, dùng công cụ tài chính, gửi yêu cầu tư vấn cơ bản.
2. **Customer (Khách hàng đã xác thực):** Kế thừa quyền Guest + lưu nhiều cấu hình vào My Garage, quản lý yêu thích, đặt/đổi/hủy lịch lái thử, tạo yêu cầu báo giá, xác nhận đơn & đặt cọc mô phỏng, theo dõi đơn hàng, nhận thông báo thời gian thực.
3. **Sales Staff (Nhân viên kinh doanh):** Xử lý lịch hẹn lái thử/tư vấn, tiếp nhận và xác nhận báo giá, tạo/cập nhật đơn hàng, quản lý ghi chú CRM trong phạm vi chi nhánh được phân công.
4. **Inventory Staff (Nhân viên kho xe):** Quản lý xe thực tế theo số VIN, nhập/xuất/chuyển kho, giữ xe/nhả giữ xe, theo dõi cảnh báo tồn kho trong chi nhánh.
5. **Marketing Staff (Nhân viên nội dung/Marketing):** Quản trị CMS (Banner, Bài viết, Trang tĩnh, Khuyến mãi, Menu, Media Library) ở trạng thái Draft/Published/Scheduled.
6. **Accountant (Kế toán):** Xem và xác nhận giao dịch đặt cọc/thanh toán, xử lý hoàn tiền, xuất báo cáo tài chính/doanh thu/tiền cọc.
7. **3D Content Manager (Quản trị nội dung 3D):** Upload mô hình GLB/GLTF, texture, HDRI, cấu hình camera/ánh sáng mặc định, mapping mesh & material, quản lý phiên bản model 3D và ảnh fallback.
8. **Showroom Manager (Quản lý chi nhánh):** Quản lý toàn diện chi nhánh được phân công (nhân sự, kho xe, lịch hẹn, báo giá, đơn hàng, báo cáo hiệu quả chi nhánh).
9. **Super Admin (Quản trị hệ thống tối cao):** Toàn quyền trên tất cả chi nhánh, quản trị người dùng, vai trò động, ma trận quyền (Permissions), cấu hình hệ thống và Audit Logs.

---

## 2. Yêu cầu Chức năng – Customer Portal (FR-CUST)

### FR-CUST-01: Trang chủ (Cinematic Landing Page)
- **FR-CUST-01.1:** Hiển thị Cinematic Hero Section toàn màn hình (`100svh`) lấy dữ liệu banner/xe tiêu điểm từ CMS API (có thể hiển thị visual độ phân giải cao hoặc 3D Showcase tải lười có điều kiện thiết bị).
- **FR-CUST-01.2:** Thanh điều hướng (Navigation Bar) trong suốt trên Hero, tự động chuyển sang nền Carbon Black có `backdrop-filter: blur` khi cuộn xuống; hỗ trợ Mega Drawer phân cấp theo thương hiệu/dòng xe.
- **FR-CUST-01.3:** Các phân khu động lấy từ API: Danh sách thương hiệu nổi bật, Xe nổi bật, Xe mới ra mắt, Xe được quan tâm nhiều, Giới thiệu showroom AUTO360, Khu vực kêu gọi trải nghiệm 3D Configurator, Chương trình khuyến mãi đang hiệu lực, Tin tức ô tô, Form đăng ký nhận tư vấn nhanh (lưu vào CRM/Leads), và Footer động từ CMS.
- **FR-CUST-01.4:** Hiệu ứng scroll-driven storytelling (GSAP ScrollTrigger + Motion) tôn trọng `prefers-reduced-motion` và điều hướng bàn phím.

### FR-CUST-02: Danh mục xe & Tìm kiếm đa điều kiện
- **FR-CUST-02.1:** Hỗ trợ tối thiểu 8 thương hiệu (Porsche, BMW, Mercedes-Benz, Audi, Ferrari, Lamborghini, Toyota, VinFast) và cho phép Admin mở rộng không cần sửa code.
- **FR-CUST-02.2:** Lọc kết hợp theo: Thương hiệu (`brand`), Dòng xe (`model`), Phân khúc (`segment`), Kiểu dáng (`bodyType`), Loại động cơ (`fuelType`), Khoảng giá (`minPrice`, `maxPrice`), Năm sản xuất (`year`), Số chỗ ngồi (`seats`), Công suất (`minHorsepower`), Tình trạng xe (`availability`).
- **FR-CUST-02.3:** Tìm kiếm toàn văn có debounce (`300ms`), sắp xếp (Giá tăng/giảm, Mới nhất, Công suất cao nhất, Phổ biến nhất), phân trang server-side và **đồng bộ hoàn toàn trạng thái bộ lọc lên URL Query String**.

### FR-CUST-03: Trang chi tiết xe (Vehicle Detail Page)
- **FR-CUST-03.1:** Hiển thị thông tin đầy đủ từ API: Tên xe, Thương hiệu, Bộ chọn Phiên bản (Variant selector cập nhật giá & thông số tức thời), Giá khởi điểm (VND), Gallery ngoại thất & nội thất độ phân giải cao, Video giới thiệu, nhúng nhanh chế độ xem 3D Showroom.
- **FR-CUST-03.2:** Bảng thông số kỹ thuật chi tiết: Động cơ, Công suất (HP/kW), Mô-men xoắn (Nm), Tốc độ tối đa (km/h), Tăng tốc 0–100 km/h (s), Kích thước DxRxC & chiều dài cơ sở, Mức tiêu hao nhiên liệu / tầm hoạt động điện, Công nghệ an toàn, Các gói trang bị.
- **FR-CUST-03.3:** Hiển thị tình trạng xe sẵn có theo từng chi nhánh showroom, danh sách xe tương tự và nhóm CTA: *Cấu hình xe 3D*, *Đăng ký lái thử*, *Yêu cầu báo giá*, *Đặt cọc*, *Yêu thích*, *So sánh*.

### FR-CUST-04: Interactive 3D Showroom
- **FR-CUST-04.1:** Render mô hình 3D thật (GLB/GLTF 2.0) bằng Three.js + React Three Fiber + Drei với ánh sáng HDRI, PBR materials, Contact Shadows, sàn showroom phản chiếu và ánh sáng studio.
- **FR-CUST-04.2:** Hỗ trợ xoay 360° & zoom mượt (chuột + cảm ứng), preset góc nhìn (Trước, Sau, Trái, Phải, Điện ảnh, Nội thất), chế độ Auto-rotate, chuyển đổi môi trường showroom (Studio Tối / Phòng trưng bày Sáng / Đêm Đô thị), chế độ Ngày/Đêm, bật/tắt đèn pha & đèn hậu, mở/đóng cửa-capo-cốp (khi metadata model hỗ trợ), Hotspot thông tin bộ phận, Toàn màn hình, Reset camera.
- **FR-CUST-04.3:** Hiển thị thanh tiến trình tải (Loading progress %), bộ chọn chất lượng đồ họa (`Low` / `Medium` / `High`), tự động dọn dẹp GPU resources khi unmount, và fallback ảnh 2D độ phân giải cao khi trình duyệt/thiết bị không hỗ trợ WebGL.

### FR-CUST-05: 3D Car Configurator (Tính năng trọng tâm)
- **FR-CUST-05.1:** Bố cục chia đôi chuẩn luxury: Khu vực 3D Viewport lớn (~65–70% desktop) kết hợp Sidebar lựa chọn option (~30–35%) và thanh tổng kết giá cố định.
- **FR-CUST-05.2:** Hỗ trợ đầy đủ 6 nhóm tùy chọn động theo phiên bản xe (`CarVariant`):
  1. **Exterior:** Màu sơn (Metallic, Glossy, Matte, Pearl), Body Kit, Cánh gió, Màu kẹp phanh.
  2. **Wheels:** Thiết kế mâm, Kích thước mâm, Màu mâm, Loại lốp.
  3. **Interior:** Màu ghế, Chất liệu ghế/da cao cấp, Đường chỉ may, Màu vô lăng, Ốp trang trí nội thất.
  4. **Performance:** Nâng cấp động cơ/ống xả, Gói thể thao, Hệ thống phanh, Hệ thống treo.
  5. **Technology & Comfort:** Camera 360, HUD, Hệ thống âm thanh, Ghế massage, Cửa sổ trời, Gói hỗ trợ lái (ADAS).
  6. **Packages:** Sport Package, Premium Package, Luxury Package, Carbon Package.
- **FR-CUST-05.3:** Khi đổi màu sơn, nội suy màu mượt theo từng frame (`THREE.Color.lerp` trong `useFrame`) kết hợp chuyển đổi thuộc tính `MeshPhysicalMaterial` (`clearcoat`, `clearcoatRoughness`, `roughness`, `metalness`, `sheen`) **không tải lại mô hình GLB**; clone material độc lập cho từng instance; chuyển camera mượt bằng GSAP/damping theo nhóm option đang chọn.
- **FR-CUST-05.4:** **Option Compatibility Engine** (chạy kiểm tra trực quan ở Frontend và **bắt buộc xác thực lại ở Backend**):
  - `Requires`: Chọn option A tự động thông báo & bổ sung option B bắt buộc.
  - `Conflicts`: Chọn option A cảnh báo và đề xuất gỡ option B xung đột.
  - `Includes` (Package): Chọn Package tự động khóa/đánh dấu "Đã bao gồm" (0 VND phát sinh thêm) các option con bên trong.
  - `VariantScope`: Từ chối mọi option không thuộc phiên bản xe đang cấu hình.
- **FR-CUST-05.5:** Tính tổng giá trực tiếp (Giá cơ bản + Tổng giá trang bị), hiển thị giá chênh lệch từng option, hỗ trợ Reset, Undo/Redo stack, Lưu vào My Garage, Chia sẻ qua mã cấu hình (`ShareCode` / URL), Xuất trang tóm tắt cấu hình (in/PDF), Chuyển thẳng sang *Yêu cầu báo giá* hoặc *Đặt cọc*.

### FR-CUST-06: My Garage & So sánh xe
- **FR-CUST-06.1:** Khách hàng đăng nhập quản lý danh sách cấu hình đã lưu: đặt tên, xem lại trên 3D viewer, chỉnh sửa, nhân bản (clone), xóa, chia sẻ liên kết, so sánh giữa các cấu hình, và tiếp tục tạo báo giá/đặt cọc.
- **FR-CUST-06.2:** So sánh đồng thời 2–4 mẫu xe/phiên bản trên bảng đối chiếu thông số, có chế độ *"Chỉ hiện điểm khác biệt"* và highlight giá trị vượt trội.

### FR-CUST-07: Đặt lịch lái thử & Tư vấn
- **FR-CUST-07.1:** Khách chọn Mẫu xe → Phiên bản → Chi nhánh Showroom → Ngày → Khung giờ còn trống (tải từ `AppointmentSlots`) → Thông tin liên hệ & ghi chú.
- **FR-CUST-07.2:** Backend khóa kiểm tra trùng lịch và giới hạn sức chứa khung giờ (`MaxBookingsPerSlot`) trong transaction; hỗ trợ vòng đời trạng thái `Pending → Confirmed → Completed | Cancelled | NoShow`. Khách có thể xem, đổi lịch hoặc hủy lịch theo quy định (trước giờ hẹn tối thiểu N giờ).

### FR-CUST-08: Quy trình Báo giá, Đặt cọc & Đơn hàng
- **FR-CUST-08.1:** Quy trình 10 bước chuẩn khép kín: Chọn xe → Cấu hình 3D → Xác thực Option & Giá tại Backend → Tạo Báo giá (`Quotation`) → Nhân viên xác nhận báo giá → Khách xác nhận → Tạo Đơn hàng (`Order`) & Đặt cọc qua **Mock Payment Gateway (Sandbox — ghi nhãn mô phỏng rõ ràng)** với `Idempotency-Key` → Nhân viên xử lý & gán xe kho (nếu sẵn có) → Chuẩn bị xe → Bàn giao.
- **FR-CUST-08.2:** Khi tạo Báo giá hoặc Đơn hàng, toàn bộ cấu hình, tên option và đơn giá phải được đóng băng thành **Snapshot** trong CSDL.

### FR-CUST-09: Công cụ Tài chính & Tài khoản Khách hàng
- **FR-CUST-09.1:** Tính chi phí lăn bánh (Phí trước bạ theo khu vực, phí đăng kiểm, biển số, bảo hiểm TNDS — cấu hình trong `SystemSettings`, hiển thị rõ disclaimer *"Dữ liệu ước tính tham khảo, không phải báo giá tài chính chính thức"*) và tính trả góp hàng tháng (trả trước %, kỳ hạn tháng, lãi suất %/năm).
- **FR-CUST-09.2:** Quản lý tài khoản đầy đủ: Đăng ký, Đăng nhập, Đăng xuất, Quên/Đổi mật khẩu, Hồ sơ cá nhân, Yêu thích, Lịch sử cấu hình, Báo giá, Đặt cọc, Đơn hàng, Lịch hẹn, Trung tâm thông báo (SignalR + REST).

---

## 3. Yêu cầu Chức năng – Admin Portal (FR-ADM)

- **FR-ADM-01 (Dashboard):** KPI thực từ SQL Server (Thương hiệu, Mẫu xe, Tồn kho, Khách hàng, Cấu hình, Lịch lái thử, Đơn hàng, Tiền cọc, Doanh thu, Tỷ lệ chuyển đổi), biểu đồ theo thời gian, top xe quan tâm, top màu sơn, hiệu quả chi nhánh; lọc theo khoảng thời gian & showroom.
- **FR-ADM-02 (Brand & Vehicle CRUD):** Quản lý đầy đủ Thương hiệu, Phân khúc, Kiểu dáng, Nhiên liệu, Mẫu xe, Phiên bản, Thông số, Gallery ảnh/video, SEO metadata, trạng thái `Draft / Published / Archived` và Preview trước khi xuất bản.
- **FR-ADM-03 (3D Asset Studio):** Upload file GLB/GLTF, texture, HDRI (có kiểm tra magic bytes, dung lượng, extension); xem trước trực tiếp 3D trong Admin; quét tự động cây Mesh & danh sách Material của file GLB; cấu hình Camera/Lighting presets; ánh xạ `MaterialMappings` & `MeshMappings` với nhóm option; cấu hình animation cửa/capo/cốp; thiết lập ảnh fallback; đánh phiên bản (`Version`) cho phép thay thế model mà không hỏng cấu hình khách hàng cũ.
- **FR-ADM-04 (Configurator Management):** CRUD OptionGroups, Options (mã màu HEX, PBR params, giá phát sinh, thumbnail), VariantOptions (gán theo phiên bản, mặc định, bắt buộc), và OptionRules (`Requires`, `Conflicts`, `Includes`).
- **FR-ADM-05 (Inventory Management):** Quản lý xe thực tế theo VIN duy nhất, chi nhánh, màu sắc, phiên bản, trạng thái (`Available`, `Reserved`, `Sold`, `InTransit`, `Maintenance`), phiếu nhập/xuất/chuyển kho (`InventoryTransactions`), cơ chế giữ xe (`VehicleReservations`) có thời hạn và khóa đồng thời (RowVersion + Transaction) ngăn 2 đơn giữ cùng 1 VIN.
- **FR-ADM-06 (Order & Payment State Machine):** Quản lý báo giá, duyệt/chuyển trạng thái đơn hàng theo State Machine chặt chẽ, xác nhận thanh toán/đặt cọc, xử lý hoàn tiền (`Refunds`), ghi chú nội bộ, lịch sử thay đổi (`OrderStatusHistory`) và xuất chứng từ/báo cáo.
- **FR-ADM-07 (CRM, Appointments & Showrooms):** Hồ sơ khách hàng 360° (cấu hình, xe quan tâm, lịch hẹn, báo giá, đơn hàng, phân công Sales, phân loại Lead Hot/Warm/Cold); quản lý lịch hẹn dạng Calendar & Table; quản lý chi nhánh showroom & phân công nhân viên (`StaffShowrooms`).
- **FR-ADM-08 (CMS & Media Library):** Quản lý Banner, Trang chủ, Featured Vehicles, Tin tức/Bài viết, Trang tĩnh (FAQ, Chính sách, Điều khoản), Khuyến mãi, Navigation Menu, SEO, Media Library; hỗ trợ `Draft / Published / Scheduled` và sanitize HTML chống XSS (cấm chèn `<script>`).
- **FR-ADM-09 (RBAC, Users, Reports & Audit):** Tạo/sửa vai trò động, gán ma trận 32+ permissions, khóa tự nâng quyền, khóa vô hiệu hóa Super Admin cuối cùng, lọc dữ liệu theo phạm vi chi nhánh, xuất báo cáo Excel/PDF, tra cứu Audit Logs.

---

## 4. Yêu cầu Chức năng – AI Car Advisor (FR-AI – Phase 7)

- **FR-AI-01:** Giao tiếp tiếng Việt tự nhiên hỗ trợ tư vấn theo ngân sách, xe gia đình, thể thao, xe điện, so sánh, giải thích thông số, đề xuất cấu hình và hướng dẫn dùng AUTO360.
- **FR-AI-02:** Sử dụng **Ollama local** (mô hình lượng tử hóa phù hợp RTX 3050 4GB VRAM như `qwen2.5:3b-instruct-q4_K_M` hoặc `llama3.2:3b-instruct-q4_K_M`) kết hợp **Backend Safe Tool/RAG Retrieval** chỉ đọc dữ liệu thực từ SQL Server qua tầng Application Service (chế độ read-only DTO).
- **FR-AI-03:** Cấm tuyệt đối việc sinh hoặc thực thi SQL tự do; cấm bịa giá, thông số, tồn kho; thiết kế cô lập hoàn toàn để khi Ollama tắt hoặc không khả dụng, toàn bộ hệ thống AUTO360 vẫn vận hành bình thường 100%.

---

## 5. Yêu cầu Phi chức năng (Non-Functional Requirements)

| Hạng mục | Chỉ tiêu kỹ thuật |
|---|---|
| **Hiệu năng Web & API** | TTFB API truy vấn danh sách < 200ms (có index + pagination); kích hoạt code-splitting, lazy load 3D Canvas; không tải GLB toàn bộ tại trang chủ. |
| **Hiệu năng 3D** | Hướng đến 60 FPS trên RTX 3050 ở mức `High`, hỗ trợ hạ cấp tự động/thủ công (`Low` / `Medium` / `High`), Adaptive DPR (`[1, 1.5]` hoặc `[1, 2]`), Render-on-demand khi ở trạng thái tĩnh, `dispose()` triệt để khi chuyển xe. |
| **Bảo mật** | ASP.NET Core Identity (PBKDF2-HMAC-SHA512), JWT Access Token ngắn hạn (15 phút), Refresh Token Rotation lưu trong `HttpOnly + Secure + SameSite=Strict` Cookie, CSRF protection (double-submit / custom header + strict CORS), Rate Limiting, Input Validation (FluentValidation + Zod), HTML Sanitization, Path Traversal & Magic-Byte File Validation, IDOR ownership check, Idempotency-Key cho thanh toán, zero secrets in Git. |
| **Toàn vẹn dữ liệu** | SQL Server Transaction + Optimistic Concurrency (`RowVersion`) cho Inventory Reservation, Appointment Slot, Payment và Order status transitions; `DECIMAL(19,2)` cho mọi giá trị tiền tệ; `DATETIME2` chuẩn UTC. |
| **Khả dụng & Truy cập** | Responsive đầy đủ trên Desktop (≥1280px), Tablet (768–1279px), Mobile (360–767px); hỗ trợ bàn phím (Tab/Esc/Enter), ARIA labels, `prefers-reduced-motion`, fallback 2D khi không có WebGL. |
| **Khả năng bảo trì** | Modular Monolith + Clean Architecture, SOLID, OpenAPI/Swagger, Serilog structured logging, bộ test xUnit + Vitest + Playwright. |
