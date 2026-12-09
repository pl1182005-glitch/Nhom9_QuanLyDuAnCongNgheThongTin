# Quy tắc Agent AUTO360

## Bối cảnh dự án và công nghệ

- AUTO360 phát triển showroom ô tô, cấu hình xe 3D và cổng quản trị. Tiếp tục từ mốc trong [docs/PROGRESS.md](docs/PROGRESS.md) và đối chiếu mã nguồn đang có.
- Stack chính đã chuyển đổi và nghiệm thu gồm **Next.js + TypeScript** (App Router) cho Customer (`frontend/customer/`) và Admin (`frontend/admin/`, xuất tĩnh `basePath: '/admin'` phục vụ chung một cổng `5173` qua `frontend/customer/server.mjs`), **Node.js + NestJS + TypeScript** (`backend-node/`) cho 6 microservices + API Gateway (`:5000`), **Microsoft SQL Server 2022** với 6 database riêng mỗi service, RabbitMQ và Docker Compose. Customer dùng Tailwind CSS, Three.js/R3F/Drei và GSAP; Admin dùng Ant Design 6 (`@ant-design/nextjs-registry`).
- Giữ ranh giới service, framework, database, giao thức và nền tảng triển khai đã thống nhất. Thay đổi kiến trúc hoặc stack cần người dùng đồng ý. Phát triển và khởi chạy backend trong `backend-node/`. Mã .NET cũ đã được lưu cục bộ ngoài cây mã nguồn chính. `AUTO360_DB` phục vụ đối chiếu lịch sử.

## Kiến trúc microservices và chuẩn mã nguồn

- Customer và Admin gọi API qua Gateway (`:5000`, proxy nội bộ từ cổng `5173`). Service sở hữu nghiệp vụ và dữ liệu của mình. `backend-node/src/common/` chỉ chứa hạ tầng kỹ thuật và contract dùng chung. Tra [ranh giới service](docs/SERVICE_BOUNDARIES.md) khi thay đổi luồng liên service.
- Giữ tương thích contract HTTP và event. Dùng RabbitMQ với event có phiên bản, Transactional Outbox cùng giao dịch với dữ liệu nghiệp vụ và consumer idempotent. Giữ correlation ID, tracing và health check ở các điểm tích hợp.
- Theo cấu trúc và quy ước hiện có. Tái sử dụng validation, DTO, policy và API client đúng phạm vi. Giữ thay đổi nhỏ, xử lý lỗi và retry rõ ràng. Giá và tính hợp lệ của cấu hình xe do backend quyết định.

## Database và bảo mật

- Mỗi service sở hữu cấu hình kết nối, schema, migration và seed riêng. Truy cập dữ liệu liên service qua API hoặc event. Kiểm tra khóa, index, transaction và concurrency theo truy vấn thực tế. Bảo toàn dữ liệu hiện có khi chạy migration.
- Identity phát JWT và quản lý RBAC. Gateway xác thực tại biên. Service kiểm tra quyền, phạm vi showroom và quyền sở hữu tài nguyên theo nghiệp vụ. Giữ refresh rotation, CSRF, CORS và các policy hiện hành. Tra [ma trận RBAC](docs/RBAC_MATRIX.md) khi đổi quyền.
- Quản lý bí mật qua biến môi trường hoặc User Secrets. Loại bỏ token, mật khẩu và dữ liệu nhạy cảm khỏi log, checkpoint và diff.

## UI/UX

- Customer ưu tiên luồng khám phá xe, thiết kế responsive, tải 3D theo nhu cầu và fallback phù hợp khi WebGL lỗi hoặc thiếu. Tôn trọng `prefers-reduced-motion`.
- Admin ưu tiên thao tác nghiệp vụ với Ant Design và theme hiện hành. Có trạng thái tải, rỗng, lỗi và phân quyền rõ ràng. Duy trì điều hướng bàn phím, focus, độ tương phản và hiển thị responsive ở cả hai SPA. Tra [Design System](docs/DESIGN_SYSTEM.md) theo phần đang sửa.

## Điều phối Skill

1. Phân loại tác vụ theo kết quả cần giao và lớp bị ảnh hưởng. Dùng [định tuyến theo tác vụ](docs/SKILLS_GUIDE.md#định-tuyến-theo-tác-vụ) khi chưa rõ Skill phù hợp.
2. Chọn một Skill chuyên môn chính từ `name` và `description`. Thêm Skill quy trình hoặc chuyên môn phụ khi có yêu cầu riêng. Mở `SKILL.md` và các mục tham chiếu cần dùng cho bước hiện tại.
3. Với cùng `name`, dùng một bản. Ưu tiên đường dẫn `.agents/skills/<skill>/SKILL.md` khi có bản workspace. Với các Skill khác tên nhưng cùng phạm vi, ưu tiên Skill AUTO360 phù hợp nhất. Chỉ dẫn của Skill áp dụng trong giới hạn của yêu cầu người dùng, quy tắc workspace và kiến trúc đã chốt.

## Kiểm thử

- Chạy kiểm tra theo phạm vi. Backend NestJS dùng `npm run test` và `npm run build` tại `backend-node`. Customer dùng `npm run test`, `npm run typecheck` và `npm run build` tại `frontend/customer`. Admin dùng `npm run build` và `npm run typecheck` tại `frontend/admin`. Thay đổi UI cần kiểm tra luồng và kích thước màn hình liên quan khi có môi trường.
- Khi thay đổi ranh giới service, quyền, giá hoặc lưu dữ liệu, kiểm tra hợp đồng, trường hợp bị từ chối, retry/concurrency hoặc luồng qua Gateway theo rủi ro. Ghi rõ bằng chứng build, test, runtime và các kiểm tra còn thiếu.

## Git và checkpoint

- Kiểm tra `git status --short` trước khi sửa. Bảo toàn thay đổi của người dùng. Trước thay đổi lớn, ghi HEAD và phạm vi thay đổi, rồi lưu checkpoint có thể khôi phục phù hợp với quyền Git hiện có. Dùng worktree khi cần cô lập và có thể mang theo đúng baseline.
- Giữ diff tập trung. Chỉ commit, tag, push hoặc mở PR trong phạm vi đã được giao. Cập nhật [PROGRESS.md](docs/PROGRESS.md) khi có mốc tiến độ, thay đổi hướng hoặc kết quả kiểm chứng mới.
- Khởi chạy qua `./run` trên Windows và dùng `./status`, `./logs`, `./stop` để quản lý phiên. Khi thêm service NestJS, đăng ký cổng, database và dependency trong `backend-node/src/common/services.json`, rồi cập nhật Gateway và health endpoint theo phạm vi. Xem [Startup Manager](docs/STARTUP_MANAGER.md).

## Tối ưu context và VieForge

- Tiếp tục từ tiến độ và checkpoint gần nhất. Dùng `rg` và đọc theo đường dẫn hoặc đoạn liên quan. Bỏ qua `node_modules`, `dist`, `bin`, `obj` và dữ liệu build trừ khi cần đối chiếu đúng hiện vật.
- Code First → Local LLM Second → Cloud Last. Dùng `three-tier-orchestrator` khi có batch, log dài hoặc nhu cầu resume. Dùng VieForge tại `D:\tools\vieforge-env\Scripts\vieforge.exe` theo khả năng đã kiểm chứng trong [hướng dẫn Skill](docs/SKILLS_GUIDE.md#vieforge). MCP và Ollama là tùy chọn. Không gọi API trả phí.
- Khi rút gọn log, giữ lệnh, exit code, mã lỗi, đường dẫn và stack frame chính. Giữ số lượng lỗi và ID mục thất bại khi xử lý batch. Chất lượng mã, bảo mật và giao diện là điều kiện nghiệm thu.

## Definition of Done

- Kết quả đáp ứng yêu cầu, giữ kiến trúc, contract, quyền và dữ liệu đúng phạm vi.
- Đã xem diff và chạy kiểm tra phù hợp. Các kết quả và giới hạn môi trường được ghi rõ.
- Cập nhật tiến độ và hướng dẫn liên quan khi có thay đổi về trạng thái hoặc cách làm việc.
