# AUTO360 Startup Manager

## Lệnh

Chạy từ thư mục gốc trong Windows PowerShell 5.1. Mỗi lệnh có bản `.cmd` và `.ps1`. Bản `.cmd` gọi Windows PowerShell với execution policy ở phạm vi tiến trình.

```powershell
./run
./run -BackendOnly
./run -FrontendOnly
./run -NoBrowser -Build
./run -Dev
./run -Doctor
./run -Help
./status
./logs
./logs configurator -Errors -Tail 100
./logs customer -Follow
./logs rabbitmq -Follow
./restart -NoBrowser
./restart -Dev
./stop
```

- Launcher chạy **Next.js** (Customer và Admin chung cổng `5173`) và **NestJS** (`backend-node/`, cổng `5000` và `5011`–`5019`). Cổng, database và dependency backend được khai báo trong `backend-node/src/common/services.json`.
- `-BackendOnly` chạy 10 tiến trình backend và hạ tầng cần thiết. `-FrontendOnly` phục vụ cả hai cổng Next.js bằng một tiến trình Node (`frontend/customer/server.mjs`), kiểm tra Gateway và cảnh báo nếu Gateway chưa sẵn sàng.
- **Mặc định production & tái sử dụng bản build thông minh:** Khi chạy `./run` (hoặc `./restart`), launcher mặc định phục vụ bản production đã tối ưu cho cả **Customer** (`server.mjs --prod`) và **Admin** (xuất tĩnh tại `frontend/admin/out`) cùng **Backend (`backend-node/dist`)**. Script `scripts/startup/BuildFingerprint.cjs` tính dấu vân tay SHA-256 của mã nguồn (`src/`), cấu hình (`next.config.*`, `tsconfig.json`, `.env*`, `NEXT_PUBLIC_*`), lockfile (`package.json`, `package-lock.json`, `node_modules/.package-lock.json`) và tài sản `public/` rồi đối chiếu với chữ ký đầu ra (`.next/BUILD_ID`, `out/`, `dist/`). Khi chưa có thay đổi, terminal báo tái sử dụng (`Reusing ... build`) và bỏ qua build; khi có tệp đổi hoặc thiếu đầu ra build, launcher tự dừng worker liên quan (nếu đang chạy) và build lại ngay.
- **Ép build lại & chế độ phát triển hot reload:** Dùng `-Build` để ép build lại dù mã nguồn chưa đổi. Dùng **`-Dev`** (`./run -Dev` hoặc `./restart -Dev`) để chạy Customer bằng Next.js Development (`hot reload`) khi cần sửa giao diện trực tiếp; Admin vẫn giữ nguyên bản xuất tĩnh `/admin/`. Khi chuyển từ `-Dev` về `./run`, launcher tự nhận diện thay đổi trong `.next/` để build lại bản production sạch.
- **Hành vi mở trình duyệt:** Ở chế độ mặc định (`./run` hoặc `./restart` không kèm `-NoBrowser`), launcher **chỉ mở duy nhất một tab Customer (`http://localhost:5173/`)** và không tự mở tab Admin. Admin vẫn được build/tái sử dụng, kiểm tra readiness (`/admin/` và `/admin/login`) và in URL trong terminal & `./status`. Khi truyền `-NoBrowser`, launcher không mở tab trình duyệt nào.
- `-Doctor` kiểm tra cấu hình, runtime, cổng, phiên bản schema của 9 database SQL Server, package lock và hạ tầng. Các kiểm tra database chỉ đọc.
- `-TimeoutSeconds` điều chỉnh thời gian chờ readiness mỗi ứng dụng, mặc định 90 giây. Launcher kiểm tra `/health/ready` của backend, HTTP 200 tại `/` và nội dung HTML bản build Next.js Admin (`/admin/_next/`) tại `/admin/` và `/admin/login`. Gateway còn được gọi qua `/api/v1/brands`, `/api/v1/options/groups` và `/api/v1/showrooms`.
- `./restart` dùng cùng tùy chọn với `./run`.

## Thứ tự và endpoint

Identity **5011**, Catalog **5012**, Inventory **5014**, Payment **5016**, CMS **5018** và Notification **5019** chạy trước. Configurator **5013** cần Catalog. Appointment **5017** cần Inventory và Catalog. Sales **5015** cần Catalog, Configurator, Inventory và Payment. API Gateway **5000** cần cả chín API. Một tiến trình Node (`frontend/customer/server.mjs`) chạy sau Gateway và phục vụ Customer Next.js tại <http://localhost:5173/> cùng bản xuất tĩnh Admin Next.js tại <http://localhost:5173/admin/>. `/admin` chuyển hướng HTTP `308` sang `/admin/`. Các URL con của Admin (gồm `/admin/login`, `/admin/brands/`, `/admin/cars/`, `/admin/assets3d/`, `/admin/options/`, `/admin/inventory/`, `/admin/orders/`, `/admin/appointments/`, `/admin/customers/`, `/admin/showrooms/`, `/admin/cms/`, `/admin/reports/`, `/admin/roles/`) trả HTTP `200` khi tải trực tiếp, còn tệp tĩnh thiếu trả HTTP `404`. Server chuyển tiếp `/api`, `/health`, `/gateway`, `/storage` và `/hubs` qua Gateway `:5000`.

Admin xác minh phiên qua Identity (`GET /api/v1/auth/admin-session`) trước khi hiển thị Dashboard hoặc tải dữ liệu quản trị. Người dùng đăng nhập tại <http://localhost:5173/admin/login> bằng tài khoản nhân sự Identity có quyền quản trị; tài khoản `Customer` bị từ chối với HTTP `403`. Thanh điều hướng hiển thị động theo tập quyền hiệu lực.

AI Advisor được liệt kê `Not Implemented` (thuộc Phase F).

## SQL Server và migration

- 9 database riêng trên SQL Server 2022 (`LAPTOP-89PPR49Q`): `auto360_identity_db`, `auto360_catalog_db`, `auto360_configurator_db`, `auto360_inventory_db`, `auto360_payment_db`, `auto360_sales_db`, `auto360_appointment_db`, `auto360_cms_db`, `auto360_notification_db`.
- Trên Windows, NestJS đọc thông tin kết nối và khóa JWT hiện có trong User Secrets theo ID của từng service ghi trong manifest. Biến môi trường có ưu tiên cao hơn, gồm `JWT_SECRET_KEY` dùng chung và các biến `<SERVICE>_DB_CONNECTION` (`IDENTITY`, `CATALOG`, `CONFIGURATOR`, `INVENTORY`, `SALES`, `PAYMENT`, `APPOINTMENT`, `CMS`, `NOTIFICATION`).
- Launcher đối chiếu phiên bản schema Phase A–E trong SQL Server với manifest. Để chuẩn bị database mới, dùng các script SQL đã duyệt trong `database/scripts/` cho đúng database. Tạo database và áp dụng schema là bước quản trị riêng.

## RabbitMQ và hạ tầng

RabbitMQ được tắt trong cấu hình Development hiện tại. Khi bật `RabbitMq:Enabled`, đặt `RabbitMq:HostName`, `RabbitMq:UserName` và `RabbitMq:Password` trong cấu hình dịch vụ và cấu hình tương ứng trong `.env` khi chạy Compose `infra`.

## Tiến trình, log và lỗi

- `.runtime/` lưu phiên từng app, PID worker, thời gian tạo tiến trình, đường dẫn thực thi, trạng thái readiness, stdout/stderr và log build. `./status` hiển thị hai URL frontend (`customer` và `admin`) với cùng PID và cổng `5173`. `./logs admin` đọc log build Admin và log tiến trình web dùng chung.
- Tiến độ build hiện trực tiếp trong terminal và được lưu vào đường dẫn log in ở dòng `[STARTING]`. Launcher mở trang Customer sau khi cả hai portal vượt qua kiểm tra readiness.
- Khóa workspace ngăn xung đột start/stop/restart đồng thời; Windows Job Object giới hạn việc dừng đúng cây tiến trình của phiên.
- Startup lỗi trả exit code khác 0 và tự dọn workload mới khởi tạo trong lần chạy đó.

## Kiểm tra

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/startup/Smoke.Tests.ps1
./run -Doctor
./run -Dev
./run -NoBrowser -Build
./status
./restart -NoBrowser
./stop
```
