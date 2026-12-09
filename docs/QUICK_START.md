# Khởi chạy AUTO360 trên Windows

1. Mở `D:\doanauto360` trong Windows PowerShell 5.1. Cài **Node.js 22.12+ LTS** kèm `npm`. Đảm bảo sáu database trên SQL Server 2022 đã có schema và cấu hình truy cập qua biến môi trường hoặc User Secrets hiện có. Xem [cấu hình SQL Server](STARTUP_MANAGER.md#sql-server-và-migration).
2. Chạy `./run` từ thư mục gốc để khởi chạy toàn bộ dự án bằng **bản production tối ưu** (**Next.js Customer + Admin chung cổng `5173`** và **NestJS `:5000`, `:5011`–`:5019`**). Launcher tự tái sử dụng bản build khi mã nguồn/cấu hình chưa đổi và tự build lại khi phát hiện thay đổi. Dùng `./run -Build` để ép build lại, hoặc `./run -Dev` khi cần chế độ hot reload để lập trình UI. Nếu PowerShell không phân giải tên lệnh, dùng `.\run.cmd` hoặc `.\run.ps1`.
3. Khi terminal báo `[READY]`:
   - Trình duyệt mặc định **chỉ tự mở 1 tab Customer** tại <http://localhost:5173/> (dùng `-NoBrowser` nếu không muốn mở tab nào).
   - Admin Portal được build và xác minh sẵn tại <http://localhost:5173/admin/> (chung cổng `5173`, không mở cổng `5174`). Mở thủ công khi cần quản trị và đăng nhập tại <http://localhost:5173/admin/login> bằng tài khoản Identity có vai trò `SuperAdmin`.
   - Dùng `./status` để kiểm tra toàn bộ tiến trình (`customer` và `admin` dùng chung PID trên cổng `5173`).
4. Khi ngừng phát triển, chạy `./stop` từ thư mục gốc.

SQL Server dùng 6 database riêng trên `LAPTOP-89PPR49Q`. Development mặc định chạy với RabbitMQ tắt. Docker Desktop chỉ cần khi chạy hạ tầng Compose cục bộ (`docker compose --profile infra up -d`). Ollama/AI Advisor hiện tạm hoãn.

Nếu có lỗi, dùng `./run -Doctor` để kiểm tra môi trường và `./logs -Errors` để xem lỗi của các tiến trình đã chạy. Xem chi tiết tại [Startup Manager](STARTUP_MANAGER.md).
