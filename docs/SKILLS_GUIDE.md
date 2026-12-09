# Hướng dẫn Skill AUTO360

## Định tuyến theo tác vụ

Chọn Skill chính theo phần việc đang làm. Mở Skill phụ khi có mục tiêu kiểm tra cụ thể. Với tác vụ nhiều lớp, áp dụng từng nhóm ở bước tương ứng. Nếu Skill chưa có hoặc công cụ không hỗ trợ, tiếp tục bằng quy tắc workspace, tài liệu liên quan và lệnh sẵn có.

Khi cần hướng dẫn bổ sung, tìm và đọc `SKILL.md` phù hợp trong bản clone cục bộ `system_prompts_leaks/`. Nếu trùng tên, ưu tiên bản trong `.agents/skills/`. Áp dụng phần tương thích với công cụ và Design System của AUTO360.

- **Planning và Architecture** — `auto360-architecture` cho cấu trúc module, layer và luồng nội bộ. Dùng `auto360-microservices` làm Skill chính nếu quyết định thay đổi ranh giới service, event, gateway hoặc triển khai phân tán. Thêm `brainstorming` khi đầu bài còn quyết định thiết kế và `writing-plans` khi cần kế hoạch nhiều bước.
- **Customer Website Design** — `frontend-design` cho bố cục, trải nghiệm khám phá xe và art direction. Thêm `design-system` khi thay đổi token hoặc `ui-ux-pro-max` khi cần nghiên cứu pattern, responsive hoặc accessibility.
- **Admin Dashboard Design** — `ui-ux-pro-max` cho luồng quản trị, bảng, biểu mẫu và trạng thái. Dùng theme và component Ant Design hiện có. Thêm `dataviz` cho biểu đồ và KPI, hoặc `design-system` khi tác vụ liên quan đến token dùng chung.
- **React Development** — `vercel-react-best-practices` cho data fetching, render và bundle trên React/Vite. Dùng `vercel-composition-patterns` khi thay đổi API component hoặc cấu trúc composition.
- **Backend Microservices** — `auto360-backend` cho endpoint, validation và service logic. Chuyển sang `auto360-microservices` làm Skill chính nếu trọng tâm là YARP, hợp đồng liên service, Outbox/Inbox hoặc Saga.
- **SQL Server Database** — `auto360-sql-server` cho EF Core, migration, query, index và concurrency trong DB của service. Thêm `auto360-performance` khi cần đo và tối ưu bottleneck.
- **Three.js và 3D Configurator** — `auto360-threejs` cho GLB, vật liệu, camera và tương tác WebGL. Dùng `auto360-backend` ở bước thay đổi option compatibility hoặc giá server-side.
- **Animation và Performance** — `auto360-animation` cho GSAP, chuyển cảnh và reduced motion. Dùng `auto360-performance` làm Skill chính khi cần đo FPS, tải tài nguyên, bundle hoặc độ trễ.
- **Security và RBAC** — `auto360-security` cho JWT, refresh, quyền và phạm vi showroom. Đọc phần liên quan trong [ma trận RBAC](RBAC_MATRIX.md) và [kiến trúc bảo mật](SECURITY_ARCHITECTURE.md).
- **Debugging** — `systematic-debugging` để tái hiện lỗi và xác định nguyên nhân. Thêm Skill chuyên môn của lớp gây lỗi khi đã khoanh vùng.
- **Testing** — `test-driven-development` khi thay đổi hành vi cần test hồi quy. Dùng `webapp-testing` khi cần Playwright và `verification-before-completion` khi tổng hợp bằng chứng nghiệm thu. Xem [test plan](TEST_PLAN.md) cho các luồng phân tán.
- **Code Review** — `requesting-code-review` cho review trước khi bàn giao khi có hỗ trợ. Dùng `receiving-code-review` khi đánh giá góp ý và thêm `auto360-security` nếu thay đổi liên quan đến quyền hoặc dữ liệu nhạy cảm.
- **Documentation** — Chọn Skill của phần đang tài liệu hóa như `auto360-microservices` cho hợp đồng liên service hoặc `auto360-security` cho RBAC. Dùng `writing-plans` cho kế hoạch và `writing-skills` khi bảo trì Skill. Với cập nhật tiến độ đơn giản, đối chiếu mã nguồn và phép kiểm tra rồi cập nhật [PROGRESS.md](PROGRESS.md).
- **Token Optimization** — `three-tier-orchestrator` từ nguồn agent hiện có cho log dài, batch và checkpoint. Áp dụng [VieForge](#vieforge) theo khả năng thực tế.

## Danh mục workspace

### AUTO360 (8)

- [auto360-animation](../.agents/skills/auto360-animation/SKILL.md) — GSAP ScrollTrigger, motion, reduced motion.
- [auto360-architecture](../.agents/skills/auto360-architecture/SKILL.md) — Cấu trúc module, layer, ranh giới và luồng xuyên lớp.
- [auto360-backend](../.agents/skills/auto360-backend/SKILL.md) — ASP.NET Core, validation, nghiệp vụ Configurator, xUnit.
- [auto360-microservices](../.agents/skills/auto360-microservices/SKILL.md) — Bounded context, YARP, RabbitMQ, Saga, observability và contract test.
- [auto360-performance](../.agents/skills/auto360-performance/SKILL.md) — Đo FPS, bundle, SQL, độ trễ gateway, throughput và tài nguyên.
- [auto360-security](../.agents/skills/auto360-security/SKILL.md) — JWT, refresh rotation, RBAC, phạm vi showroom, upload và CMS.
- [auto360-sql-server](../.agents/skills/auto360-sql-server/SKILL.md) — EF Core, schema, migration, seed, index và transaction theo service.
- [auto360-threejs](../.agents/skills/auto360-threejs/SKILL.md) — R3F/Drei, GLB, sơn PBR, camera và asset mapping.

### UI, React và nội dung (11)

- [banner-design](../.agents/skills/banner-design/SKILL.md) — Banner marketing hoặc hero khi cần một thiết kế riêng.
- [brand](../.agents/skills/brand/SKILL.md) — Giọng điệu, nhận diện và tính nhất quán thương hiệu.
- [dataviz](../.agents/skills/dataviz/SKILL.md) — Dạng biểu đồ, màu theo ý nghĩa dữ liệu, nhãn và tương tác cho KPI. Cài từ `system_prompts_leaks` tại commit `6a053c2`.
- [design](../.agents/skills/design/SKILL.md) — Thiết kế logo, bộ nhận diện, banner và ấn phẩm theo phạm vi.
- [design-system](../.agents/skills/design-system/SKILL.md) — Token, thông số component và quy ước hiển thị.
- [frontend-design](../.agents/skills/frontend-design/SKILL.md) — Art direction và thiết kế màn hình mới hoặc cải tổ giao diện.
- [slides](../.agents/skills/slides/SKILL.md) — Bài thuyết trình HTML, biểu đồ và token.
- [ui-styling](../.agents/skills/ui-styling/SKILL.md) — Styling responsive và accessibility khi kỹ thuật tương thích stack.
- [ui-ux-pro-max](../.agents/skills/ui-ux-pro-max/SKILL.md) — Nghiên cứu UX, layout, thiết kế tương tác và review accessibility.
- [vercel-composition-patterns](../.agents/skills/vercel-composition-patterns/SKILL.md) — Component composition và API React có thể mở rộng.
- [vercel-react-best-practices](../.agents/skills/vercel-react-best-practices/SKILL.md) — Hiệu năng React, data fetching, render và bundle.

### Quy trình và kiểm thử (16)

- [brainstorming](../.agents/skills/brainstorming/SKILL.md) — Làm rõ yêu cầu và quyết định thiết kế trước phần việc mới.
- [diagnosing-superpowers](../.agents/skills/diagnosing-superpowers/SKILL.md) — Điều tra lỗi của phiên agent hoặc quy trình Superpowers.
- [dispatching-parallel-agents](../.agents/skills/dispatching-parallel-agents/SKILL.md) — Phân công các phần độc lập khi agent hỗ trợ và phạm vi cho phép.
- [executing-plans](../.agents/skills/executing-plans/SKILL.md) — Thực thi trực tiếp kế hoạch đã chốt.
- [finishing-a-development-branch](../.agents/skills/finishing-a-development-branch/SKILL.md) — Tích hợp nhánh sau khi xác minh, theo phạm vi Git được giao.
- [receiving-code-review](../.agents/skills/receiving-code-review/SKILL.md) — Kiểm tra căn cứ và xử lý góp ý review.
- [requesting-code-review](../.agents/skills/requesting-code-review/SKILL.md) — Chuẩn bị diff và bằng chứng cho reviewer.
- [subagent-driven-development](../.agents/skills/subagent-driven-development/SKILL.md) — Thực thi kế hoạch bằng subagent khi có phần việc độc lập và được phép.
- [systematic-debugging](../.agents/skills/systematic-debugging/SKILL.md) — Tái hiện, khoanh vùng và sửa nguyên nhân gốc.
- [test-driven-development](../.agents/skills/test-driven-development/SKILL.md) — Test hồi quy theo chu kỳ red–green–refactor.
- [using-git-worktrees](../.agents/skills/using-git-worktrees/SKILL.md) — Cô lập phần việc khi cần và giữ đúng baseline.
- [using-superpowers](../.agents/skills/using-superpowers/SKILL.md) — Chọn Skill quy trình và tra cách dùng theo agent.
- [verification-before-completion](../.agents/skills/verification-before-completion/SKILL.md) — Kiểm tra bằng chứng mới trước khi kết luận.
- [webapp-testing](../.agents/skills/webapp-testing/SKILL.md) — Playwright, kiểm tra UI, ảnh và browser logs.
- [writing-plans](../.agents/skills/writing-plans/SKILL.md) — Kế hoạch triển khai có bước và kết quả kiểm tra cụ thể.
- [writing-skills](../.agents/skills/writing-skills/SKILL.md) — Soạn, sửa và kiểm chứng một Skill.

## Discovery Antigravity

Kết quả quét YAML `name` và `description` ngày 27/11/2026. Số liệu đếm theo file tìm thấy trên đĩa, với trạng thái plugin kiểm tra riêng bằng CLI.

- Workspace `.agents/skills/` có **34 Skill** và 34 tên riêng. Root legacy `.agent/skills/` không tồn tại.
- Global cá nhân `~/.gemini/config/skills/` có **2 Skill**. `find-skills` tìm Skill khi cần khả năng mới. `three-tier-orchestrator` điều phối xử lý cục bộ và tối ưu context.
- Global plugin `~/.gemini/config/plugins/superpowers/skills/` có **15 Skill**. `agy plugin list --json` xác nhận plugin Superpowers 7.0.2 đang bật.
- Built-in tại `~/.gemini/antigravity/builtin/skills/` có **16 Skill**. Kho IDE `~/.gemini/antigravity-ide/builtin/skills/` có thêm **3 file** trùng tên với bộ built-in trên.
- Các thư mục Skill cá nhân legacy của IDE và CLI đã kiểm tra đều vắng mặt. `~/.gemini/antigravity/skills.txt` trỏ tới thư mục ngoài workspace hiện không tồn tại. Không có `skills.json` tại root discovery của workspace hoặc global cá nhân.
- Tổng phạm vi Antigravity trên đĩa là **70 file và 52 tên riêng**. App, IDE và CLI có thể hiển thị tập Skill khác nhau vì nguồn và điều kiện kích hoạt khác nhau. Bản `three-tier-orchestrator` của Codex tại `~/.agents/skills/` trùng từng byte với bản Antigravity và được tính riêng ngoài phạm vi này.

Built-in được dò theo metadata. `agy-customizations` và `antigravity-guide` dùng khi cần kiểm tra discovery hoặc cách sử dụng agent. `automation` và `conversations` dành cho lịch chạy và quản lý phiên. `generative_ui`, `mcp-app-development` và `ui-plugin-navigation` hỗ trợ giao diện agent. `plugin`, `migrate-agent-settings` và `migrate-workflows` dành cho quản trị customization. `permissioned-github` áp dụng khi làm việc với GitHub trong môi trường giới hạn. `run-workflow` và `swarm` điều phối nhiều agent khi phù hợp với yêu cầu và quota. `swarm_monitor`, `swarm_narrator` và `swarm_pane` dành cho vai trò tương ứng trong phiên swarm.

Antigravity hỗ trợ `AGENTS.md` ở root và discovery Skill từ `.agents/skills/`. Khi kiểm tra runtime, mục **Customizations → Rules / Skills** trong IDE cho thấy nguồn đang dùng. CLI có `/skills` để xem danh sách và `/skills reload` để nạp lại danh sách khi cần. Khi trùng tên, có thể mở trực tiếp đường dẫn workspace để chọn đúng bản. [Tài liệu discovery Antigravity](https://antigravity.google/docs/customization-discovery/), [tài liệu Rules](https://antigravity.google/docs/rules-workflows/), [tài liệu Agent Skills](https://antigravity.google/docs/skills/).

Phiên 27/11/2026 đã kiểm tra đường dẫn, độ sâu và metadata trên đĩa. Việc nạp quy tắc và Skill trong phiên Antigravity vẫn cần kiểm tra trực tiếp. `agy` tương tác bị từ chối khi tạo `~/.gemini/antigravity-cli/` trong sandbox và yêu cầu truy cập cửa sổ IDE hết thời gian chờ.

## Skill trùng và chỉ dẫn chồng lấn

- **15 cặp trùng từng byte** giữa workspace và Superpowers. Các tên gồm `brainstorming`, `diagnosing-superpowers`, `dispatching-parallel-agents`, `executing-plans`, `finishing-a-development-branch`, `receiving-code-review`, `requesting-code-review`, `subagent-driven-development`, `systematic-debugging`, `test-driven-development`, `using-git-worktrees`, `using-superpowers`, `verification-before-completion`, `writing-plans` và `writing-skills`. Chọn một bản workspace.
- **3 tên built-in có biến thể theo bề mặt** gồm `agy-customizations`, `antigravity-guide` và `permissioned-github`. Mỗi cặp có mô tả giống nhau và SHA-256 khác nhau. Dùng bản của IDE hoặc CLI/App đang chạy.
- **Các Skill AUTO360 về kiến trúc, backend và DB** cùng đề cập Outbox, isolation hoặc testing. Chọn theo lớp sở hữu thay đổi. Lấy contract và phiên bản dependency từ mã nguồn, manifest và lockfile hiện hành.
- **`ui-styling` và các Skill thiết kế** có hướng dẫn shadcn/ui hoặc stack UI khác. Giữ Ant Design trong Admin và stack hiện có của Customer. Chỉ áp dụng các phần tương thích như accessibility, layout và token.
- **`vercel-react-best-practices`** có quy tắc dành riêng cho Next.js. Chỉ áp dụng các quy tắc phù hợp React/Vite khi làm AUTO360.
- **Các Skill Superpowers** có thể đề xuất thêm bước phê duyệt, worktree, commit hoặc subagent. Áp dụng theo quy mô, khả năng môi trường và quyền của tác vụ. Với phần đã chốt trong yêu cầu, tiếp tục theo phạm vi đã giao.
- **`banner-design` và `design`** có thể dẫn tới Skill hoặc công cụ tạo ảnh ngoài danh mục workspace, như `ai-artist` và `ai-multimodal`. Dùng công cụ đã có và phù hợp với ngân sách, hoặc tiếp tục với asset hiện có.
- **`three-tier-orchestrator`** có nhánh hướng dẫn API trả phí và chạy preflight local LLM. AUTO360 chỉ dùng nhánh không mất phí. Giữ xử lý xác định làm mặc định và xem local LLM là tùy chọn.

## VieForge

- Đường dẫn CLI trên máy hiện tại là `D:\tools\vieforge-env\Scripts\vieforge.exe`. Bắt đầu bằng `--help` để kiểm tra lệnh được cài. Chẩn đoán cục bộ với `check --json --ollama-url http://127.0.0.1:11434`. Phiên bản 0.4.2 hỗ trợ kiểm tra Python, SQLite WAL và các thành phần tùy chọn.
- Với log dài, dùng `core.output_trimmer.trim_output` qua Python cùng môi trường VieForge nếu module có sẵn, hoặc dùng script cục bộ. Giữ nguyên exit code và lệnh ở bên gọi. Đối chiếu log gốc cục bộ nếu bản rút gọn thiếu nguyên nhân, mã lỗi hoặc stack frame chính.
- Với batch có thể chạy lại, dùng mã xác định để đọc và biến đổi dữ liệu. Khi cần resume, `core.state_db.StateDB` hỗ trợ lưu trạng thái theo job và mục cùng hash đầu vào. Giữ DB checkpoint ở nơi cục bộ phù hợp, ngoài Git. Dùng log tóm tắt gồm số lượng và ID mục thất bại.
- Các helper Python trên được kiểm tra với bản cài hiện tại và có thể thay đổi theo phiên bản. CLI 0.4.2 không có lệnh `trim`, `batch` hoặc `checkpoint` độc lập trong `--help`. Nếu helper vắng mặt hoặc VieForge không có trên máy, dùng Python, PowerShell hoặc SQLite có sẵn theo quy mô.
- Local LLM chỉ bổ sung cho phân loại hoặc tóm tắt khi có endpoint cục bộ phù hợp và thật sự cần. MCP là giao diện tùy chọn. Giữ checkpoint trước bước có chi phí xử lý lớn và dùng phần tóm tắt đã loại dữ liệu nhạy cảm khi cần chuyển context.
