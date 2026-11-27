# Deployment, SQL Server & SSMS Setup Guide – AUTO360

> **Nguyên tắc bảo mật:** Tuyệt đối **không lưu mật khẩu SQL Server, JWT Secret hoặc API Key** trong mã nguồn Git. Toàn bộ thông tin nhạy cảm sử dụng `.NET User Secrets` ở môi trường Development và Environment Variables / Secret Manager ở Production.

---

## 1. Yêu cầu Môi trường (Prerequisites)

Đã xác minh tương thích với cấu hình máy phát triển hiện tại:
- **OS:** Windows 10/11 64-bit
- **.NET SDK:** `.NET 10.0 LTS` (`dotnet --version` ≥ `10.0.x`) + global tool `dotnet-ef` (`10.0.x`)
- **Node.js & npm:** `Node.js 22+` / `24.x LTS`, `npm 10+`
- **Microsoft SQL Server:** SQL Server 2022 Developer / Express (`localhost` hoặc `localhost\MSSQLSERVER01`)
- **SQL Server Management Studio (SSMS):** phiên bản 19/20+ (dùng để quản trị trực quan & chạy kiểm tra)
- **Tùy chọn:** Blender 4.x (nếu tự chuẩn hóa model 3D), Ollama (cho Phase 7 AI Car Advisor)

---

## 2. Cấu hình Microsoft SQL Server & Kết nối SSMS

### 2.1 Instance đã kiểm chứng trên máy hiện tại
1. **Chính thức (Default Instance):** `LAPTOP-89PPR49Q` (`localhost`, SQL Server 2022 Developer `16.0.1000.6`, dịch vụ `MSSQLSERVER`), Database: **`AUTO360_DB`**, Windows Authentication (`IsSysAdmin = 1`, `CanCreateDb = 1`).
   - *Lưu ý kỹ thuật đã phát hiện trong Phase 0:* Tài khoản Windows `LAPTOP-89PPR49Q\minhs` có Default Database cũ không còn tồn tại trên instance `LAPTOP-89PPR49Q`, nên khi kết nối bằng `sqlcmd` hoặc SSMS **phải chỉ định rõ `Database=AUTO360_DB` (hoặc `master`)** trong Connection String / hộp thoại Options của SSMS.
2. **Dự phòng sạch (Named Instance):** `LAPTOP-89PPR49Q\MSSQLSERVER01` (SQL Server 2022 Developer `16.0.1000.6`, dịch vụ `MSSQL$MSSQLSERVER01`).

### 2.2 Hướng dẫn kết nối bằng SSMS
1. Mở **SQL Server Management Studio (SSMS)**.
2. Tại màn hình *Connect to Server*:
   - **Server type:** Database Engine
   - **Server name:** `LAPTOP-89PPR49Q`
   - **Authentication:** Windows Authentication
   - **Encryption:** Optional / tick **Trust server certificate** (trong môi trường local dev).
   - Bấm **Options >>** → tab **Connection Properties** → ô *Connect to database*: chọn `AUTO360_DB` (hoặc `master`).
3. Bấm **Connect** → kiểm tra database `AUTO360_DB` trong cây **Object Explorer → Databases**.

### 2.3 Thiết lập Connection String an toàn bằng `.NET User Secrets`
Không ghi chuỗi kết nối chứa mật khẩu vào `appsettings.json`. Chạy trong `backend/src/AUTO360.API`:

```powershell
dotnet user-secrets init
dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Server=LAPTOP-89PPR49Q;Database=AUTO360_DB;Trusted_Connection=True;TrustServerCertificate=True;MultipleActiveResultSets=True;"
dotnet user-secrets set "Jwt:SecretKey" "<SINH-CHUOI-NGAU-NHIEN-TOI-THIEU-64-KY-TU>"
dotnet user-secrets set "Jwt:Issuer" "AUTO360.API"
dotnet user-secrets set "Jwt:Audience" "AUTO360.Clients"
```

> Nếu sử dụng SQL Login (`sa` hoặc user riêng), chỉ cấu hình mật khẩu qua `dotnet user-secrets set` hoặc biến môi trường `ConnectionStrings__DefaultConnection` — tuyệt đối không commit vào `appsettings.Development.json`.

---

## 3. Hướng dẫn Chạy Migration & Seed Data (Từ Phase 1)

```powershell
# Từ thư mục gốc d:\doanauto360
dotnet ef database update --project backend/src/AUTO360.Infrastructure --startup-project backend/src/AUTO360.API
```

- Khi khởi chạy `AUTO360.API` ở môi trường `ASPNETCORE_ENVIRONMENT=Development`, Seed Data sẽ tự động nạp dữ liệu mẫu theo cơ chế **idempotent** (chỉ chèn nếu chưa tồn tại, tuyệt đối không xóa dữ liệu đang có).
- Script SQL thuần cũng sẽ được xuất vào `database/seeds/` để có thể đối chiếu trong SSMS.

---

## 4. Hướng dẫn Backup & Restore SQL Server

### 4.1 Backup Database `AUTO360_DB` (Bằng T-SQL / SSMS)
```sql
BACKUP DATABASE [AUTO360_DB]
TO DISK = N'D:\Backups\AUTO360_DB_Full_YYYYMMDD.bak'
WITH FORMAT, INIT, COMPRESSION, STATS = 10,
NAME = N'AUTO360_DB-Full Database Backup';
```

### 4.2 Restore Database `AUTO360_DB` (Sang máy chấm đồ án / máy mới)
```sql
RESTORE FILELISTONLY FROM DISK = N'D:\Backups\AUTO360_DB_Full_YYYYMMDD.bak';

RESTORE DATABASE [AUTO360_DB]
FROM DISK = N'D:\Backups\AUTO360_DB_Full_YYYYMMDD.bak'
WITH REPLACE, RECOVERY, STATS = 10;
```
*(Nếu đường dẫn ổ đĩa của máy đích khác máy nguồn, thêm mệnh đề `MOVE 'AUTO360' TO '...' , MOVE 'AUTO360_log' TO '...'` dựa theo kết quả `RESTORE FILELISTONLY`.)*

---

## 5. Khởi chạy 3D Proof of Concept (Phase 0)

```powershell
cd d:\doanauto360\poc\3d-color-poc
npm install
npm run test
npm run build
npm run dev
```

Mở trình duyệt tại địa chỉ Vite hiển thị (mặc định `http://localhost:5173`) để tương tác trực tiếp với mô hình GLB `poc-coupe.glb` và kiểm chứng nội suy màu mượt theo từng frame.
