# AUTO360 – Project Overview

> **Sản phẩm:** AUTO360 – Premium Automotive Digital Showroom & 3D Car Configurator  
> **Slogan:** *AUTO360 – Configure Your Dream Car.*  
> **Phiên bản tài liệu:** 1.0.0 (Phase 0 – Planning & Technical Validation)  
> **Ngày lập:** 2026-11-27

---

## 1. Tầm nhìn & Bối cảnh Dự án

**AUTO360** là nền tảng showroom ô tô kỹ thuật số đa thương hiệu (Multi-brand Luxury Automotive Digital Showroom) và hệ thống cấu hình xe 3D thời gian thực (Real-time 3D Car Configurator), kết hợp trọn bộ nghiệp vụ vận hành đại lý ô tô hiện đại (Inventory, Quotation, Deposit, Order, Appointment, CRM, CMS, RBAC và AI Car Advisor).

Khác với các website bán xe tĩnh truyền thống chỉ hiển thị danh sách ảnh 2D, AUTO360 mang đến trải nghiệm tương tác chân thực lấy cảm hứng từ ngôn ngữ thiết kế **Luxury Automotive** (Porsche, BMW, Mercedes-Benz, Audi, Ferrari, Lamborghini, Tesla) — nhưng được thiết kế nhận diện độc lập, mã nguồn mới hoàn toàn và vận hành trên dữ liệu động 100% từ **Microsoft SQL Server** qua **ASP.NET Core Web API (.NET 10 LTS)**.

---

## 2. Phạm vi Hệ thống (System Scope)

| Phân hệ | Đối tượng sử dụng | Mô tả chính |
|---|---|---|
| **Customer Portal** (`frontend/customer`) | Khách vãng lai (Guest), Khách hàng (Customer) | Trang chủ điện ảnh, danh mục đa thương hiệu, tìm kiếm & lọc nâng cao, chi tiết xe, **Interactive 3D Showroom**, **3D Car Configurator**, My Garage, so sánh 2–4 xe, đặt lịch lái thử, yêu cầu báo giá, đặt cọc mô phỏng, theo dõi đơn hàng, công cụ tài chính, hồ sơ cá nhân. |
| **Administration Portal** (`frontend/admin`) | Super Admin, Showroom Manager, Sales, Inventory, Marketing, Accountant, 3D Content Manager | Dashboard phân tích trực quan theo thời gian/chi nhánh, quản trị Thương hiệu, Mẫu xe/Phiên bản, **3D Asset & Mesh/Material Mapping**, Configurator & Option Compatibility Rules, Kho xe (VIN), Báo giá/Đơn hàng/Thanh toán, CRM, Lịch hẹn, Chi nhánh, CMS, Báo cáo Excel/PDF, RBAC & Audit Logs. |
| **Backend REST API** (`backend/`) | Customer Portal, Admin Portal, AI Car Advisor | ASP.NET Core Web API (.NET 10 LTS), Clean Architecture + Modular Monolith, EF Core Code First, ASP.NET Core Identity, JWT + Refresh Token Rotation, Permission-Based Authorization, Option Compatibility & Server-side Price Calculation Engine, SignalR Real-time Notifications, Serilog, ProblemDetails, OpenAPI/Swagger. |
| **SQL Server Database** (`database/`) | Backend API | Cơ sở dữ liệu quan hệ chuẩn hóa trên Microsoft SQL Server 2022 Developer Edition, quản lý toàn bộ nghiệp vụ, snapshot báo giá/đơn hàng, kiểm soát đồng thời (Optimistic Concurrency via `RowVersion` + Serializable/RepeatableRead Transactions cho giữ xe/đặt cọc). |
| **3D Rendering Engine & Asset Pipeline** (`storage/`) | Customer Portal, Admin Portal (3D Preview) | Three.js + React Three Fiber + Drei, định dạng GLB/GLTF 2.0, vật liệu PBR (`MeshPhysicalMaterial`), ánh sáng HDRI, Contact Shadows, nội suy màu mượt theo từng frame, schema metadata chuẩn hóa mapping mesh/material độc lập giữa các model. |
| **AI Car Advisor** (Giai đoạn nâng cao – Phase 7) | Khách hàng | Trợ lý tư vấn xe thông minh chạy cục bộ qua Ollama (tối ưu cho RTX 3050 4GB VRAM), chỉ truy xuất dữ liệu thật từ Backend API (grounded retrieval), tuyệt đối không sinh SQL tùy ý hay bịa giá/thông số. |

---

## 3. Kết quả Khảo sát Môi trường Thực tế (Phase 0 Audit)

Đã kiểm tra trực tiếp trên máy phát triển ngày `2026-11-27`:

| Thành phần | Trạng thái | Phiên bản / Chi tiết kiểm chứng | Ghi chú kỹ thuật |
|---|---|---|---|
| **Workspace** | Sẵn sàng | `d:\doanauto360` (trống) | Không xung đột file cũ |
| **Git** | Sẵn sàng | `git 2.54.0.windows.1` | Khởi tạo repo ở Phase 1 |
| **Node.js / npm** | Sẵn sàng | `Node.js v24.14.0`, `npm 11.9.0` | Dùng `npm` thống nhất |
| **.NET SDK** | Sẵn sàng | `.NET 10.0.301` (LTS) & `.NET 8.0.421` | Chọn **`.NET 10 LTS`** (`net10.0`) |
| **EF Core CLI** | Sẵn sàng | `dotnet-ef 10.0.8` (global tool) | Khớp EF Core 10 |
| **SQL Server (Default)** | Đang chạy | `LAPTOP-89PPR49Q` — SQL Server 2022 Developer (`16.0.1000.6`) | Kết nối OK qua Integrated Auth khi chỉ định `Database` (`-d master` / `AUTO360`) |
| **SQL Server (Named)** | Đang chạy | `LAPTOP-89PPR49Q\MSSQLSERVER01` — SQL Server 2022 Developer | Instance dự phòng sạch (chưa có user DB) |
| **SQL LocalDB** | Sẵn sàng | `(localdb)\MSSQLLocalDB` — SQL Server 2025 Express (`17.0.4025.3`) | Dự phòng cho test nếu cần |
| **SQLCMD** | Sẵn sàng | ODBC 17 `SQLCMD.EXE` | Dùng để chạy kiểm tra & script SQL |
| **GPU** | Sẵn sàng | `NVIDIA GeForce RTX 3050 Laptop GPU (4096 MiB)` | Đáp ứng WebGL 3D & Ollama quantized (3B–4B Q4_K_M) |
| **Ollama** | Đã cài client | `ollama 0.40.16` (daemon đang tắt) | Kích hoạt ở Phase 7 |
| **Docker** | Chưa cài | Không tìm thấy trong PATH | Tùy chọn — không bắt buộc vì SQL Server chạy native |
| **Blender** | Chưa cài | Không tìm thấy trong PATH | Tùy chọn cho tác vụ chuẩn hóa model ngoài code; đã có hướng dẫn chi tiết trong `3D_ASSET_GUIDE.md` |

---

## 4. Nguyên tắc Vận hành Cốt lõi (Non-Negotiable Principles)

1. **Zero Hardcode cho nghiệp vụ chính:** Mọi thương hiệu, mẫu xe, phiên bản, thông số, màu sơn, option, luật tương thích, tồn kho, lịch hẹn, báo giá, đơn hàng, CMS và quyền đều lưu trữ và phục vụ từ **Microsoft SQL Server**.
2. **Server is the Single Source of Truth:** Toàn bộ kiểm tra tương thích option, tính tổng giá, giữ xe VIN, xác nhận đặt cọc, chuyển trạng thái đơn hàng và phân quyền đều thực thi bắt buộc tại Backend API.
3. **Real WebGL 3D Engine:** Tuyệt đối không dùng ảnh 2D giả lập 3D; mọi model thử nghiệm/placeholder đều được ghi nhãn rõ ràng kèm quy trình thay thế model thương mại/CC0 chuẩn hóa.
4. **Snapshot Bất biến (Immutable Sales Snapshots):** Khi tạo báo giá hoặc đơn hàng, hệ thống lưu ảnh chụp (snapshot) cấu hình và đơn giá tại thời điểm đó để các cập nhật giá sau này không làm sai lệch chứng từ cũ.
5. **Ngôn ngữ nhất quán:** Giao diện mặc định **Tiếng Việt** (hỗ trợ đa ngôn ngữ/Tiếng Anh mở rộng), toàn bộ mã nguồn, bảng CSDL, class, biến và REST API dùng **Tiếng Anh** chuẩn xác.
