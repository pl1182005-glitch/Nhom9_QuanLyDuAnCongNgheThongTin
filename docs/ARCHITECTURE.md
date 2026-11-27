# System Architecture – AUTO360

> **Kiến trúc tổng thể:** Modular Monolith + Clean Architecture  
> **Backend:** ASP.NET Core Web API (.NET 10 LTS)  
> **Frontend:** Dual SPA (Customer Portal + Admin Portal) trên React + TypeScript + Vite  
> **Database:** Microsoft SQL Server 2022

---

## 1. Sơ đồ Kiến trúc Tổng quan (High-Level Architecture)

```mermaid
flowchart TB
    subgraph Clients["Client Layer (Browser)"]
        CP["Customer Portal\nReact 19 + TS + Vite\nTailwind CSS + R3F/Three.js + GSAP/Motion\nZustand + TanStack Query"]
        AP["Admin Portal (/admin)\nReact 19 + TS + Vite\nAnt Design 6 + Recharts + R3F Preview"]
    end

    subgraph Edge["API & Realtime Gateway (ASP.NET Core .NET 10)"]
        MW["Middleware Pipeline\nGlobal Exception (ProblemDetails) -> Serilog -> CORS -> Rate Limiter -> AuthN (JWT) -> AuthZ (Permission Policy)"]
        REST["Versioned REST Controllers\n/api/v1/*"]
        HUB["SignalR Hubs\n/hubs/notifications"]
        STATIC["Secure Asset Delivery\n/storage/* (GLB, HDRI, Images)"]
    end

    subgraph Core["Clean Architecture Layers"]
        APP["AUTO360.Application\nUse Cases / Services / DTOs\nFluentValidation / Option Compatibility Engine\nPrice Calculator / Order State Machine"]
        DOM["AUTO360.Domain\nEntities / Value Objects / Enums\nDomain Rules / Domain Exceptions"]
        INF["AUTO360.Infrastructure\nEF Core DbContext / Repositories\nASP.NET Core Identity / JWT + Refresh Token\nLocal File Storage / Mock Payment Gateway\nExcel & PDF Exporter / Ollama AI Adapter"]
    end

    subgraph Data["Persistence & External Services"]
        SQL[("Microsoft SQL Server\nServer: LAPTOP-89PPR49Q\nDatabase: AUTO360_DB")]
        FS[("Local Storage\nstorage/models, textures, hdri, images")]
        OLLAMA["Ollama Local LLM\n(Phase 7 Optional — RTX 3050)"]
    end

    CP -->|HTTPS / REST + SignalR| MW
    AP -->|HTTPS / REST + SignalR| MW
    CP -->|GLB / HDRI Fetch| STATIC
    AP -->|3D Preview Fetch| STATIC

    MW --> REST
    MW --> HUB
    REST --> APP
    HUB --> APP
    APP --> DOM
    INF --> DOM
    INF -.->|Implements Interfaces| APP
    INF --> SQL
    INF --> FS
    INF -.->|Optional Grounded RAG| OLLAMA
```

---

## 2. Kiến trúc Backend (Clean Architecture + Modular Monolith)

### 2.1 Nguyên tắc phụ thuộc (Dependency Rule)
```
AUTO360.API  ──▶  AUTO360.Application  ──▶  AUTO360.Domain
     │                                             ▲
     └──────────▶  AUTO360.Infrastructure ─────────┘
                   (cũng tham chiếu AUTO360.Application để implement interfaces)
```

1. **`AUTO360.Domain`** (Zero external package dependencies):
   - Chứa Entities (`Brand`, `CarModel`, `CarVariant`, `Car3DAsset`, `Option`, `OptionRule`, `Configuration`, `InventoryVehicle`, `Quotation`, `Order`, `Payment`, `Appointment`, `AuditLog`, ...).
   - Base classes (`BaseEntity`, `AuditableEntity`, `SoftDeletableEntity`).
   - Enums (`VehiclePublishStatus`, `InventoryStatus`, `OrderStatus`, `PaymentStatus`, `AppointmentStatus`, `OptionRuleType`, `PaintFinishType`, `LeadTemperature`).
   - Pure domain rules (vd: `OrderStateMachine.CanTransition(from, to)`).

2. **`AUTO360.Application`** (Phụ thuộc `Domain` + `FluentValidation` + abstractions):
   - Tổ chức theo **Module nghiệp vụ** (Modular Monolith):
     - `Modules/Identity` (Auth, Users, Roles, Permissions)
     - `Modules/Catalog` (Brands, Segments, BodyTypes, FuelTypes, CarModels, CarVariants, Specs)
     - `Modules/Assets3D` (3D Assets, Material/Mesh Mappings, Camera/Environment Presets)
     - `Modules/Configurator` (OptionGroups, Options, Compatibility Engine, Price Calculator, Configurations)
     - `Modules/Showrooms` (Showrooms, StaffShowrooms)
     - `Modules/Inventory` (VIN Vehicles, Reservations, Transactions)
     - `Modules/Sales` (Quotations, Orders, Payments, Refunds)
     - `Modules/Appointments` (Slots, Booking, Conflict Check)
     - `Modules/Customers` (Favorites, CRM Notes, Reviews, Notifications)
     - `Modules/Cms` (Banners, Articles, Pages, Promotions, Menus, Media)
     - `Modules/Reports` (Analytics KPIs, Exports)
     - `Modules/Audit` (AuditLogs, SystemSettings)
     - `Modules/AiAdvisor` (Phase 7 — Grounded Catalog Retrieval + Prompt Orchestration)
   - Chứa Interfaces (`IApplicationDbContext`, `IFileStorageService`, `ITokenService`, `IPaymentGateway`, `IAuditService`, `ICurrentUserService`, `IHtmlSanitizerService`).

3. **`AUTO360.Infrastructure`**:
   - `Persistence/Auto360DbContext` kế thừa `IdentityDbContext<ApplicationUser, ApplicationRole, Guid>`.
   - Fluent API `IEntityTypeConfiguration<T>` riêng cho từng entity (Index, Unique, Check Constraint, `DECIMAL(19,2)`, `RowVersion`, Global Query Filter cho Soft Delete).
   - Seeders tách module (`IdentitySeeder`, `CatalogSeeder`, `Asset3DSeeder`, `ConfiguratorSeeder`, `OperationsSeeder`, `CmsSeeder`).
   - JWT Generator + Refresh Token Rotation (lưu hash của refresh token trong SQL Server, thu hồi cả token family nếu phát hiện reuse attack!).
   - Permission Authorization Handler (`PermissionPolicyProvider` + `PermissionAuthorizationHandler`) kiểm tra claim/cache quyền từ SQL Server.
   - Showroom Scope Service (`IShowroomScopeService`): nếu user không có quyền truy cập toàn hệ thống (`system.all_showrooms` hoặc SuperAdmin), mọi query Inventory/Order/Appointment tự động lọc theo `StaffShowrooms`.
   - File Storage Service (kiểm tra magic bytes GLB `glTF`, PNG/JPG/WEBP, HDR; giới hạn dung lượng; chống Path Traversal; sinh SHA-256 checksum).

4. **`AUTO360.API`**:
   - REST Controllers với route chuẩn `/api/v1/{resource}` và Attribute `[HasPermission("...")]`.
   - Global Exception Handling (`IExceptionHandler`) trả về chuẩn RFC 7807 `ProblemDetails` (400 Validation, 401 Unauthorized, 403 Forbidden, 404 NotFound, 409 Concurrency/Conflict, 422 BusinessRuleViolation, 429 TooManyRequests, 500 InternalServerError ẩn stack trace ở Production).
   - `Program.cs` cấu hình Serilog (redacting Password/Token/Authorization header), Health Checks (`/health`, `/health/db` kiểm tra trực tiếp SQL Server), Rate Limiting, CORS chặt chẽ, OpenAPI + Swagger UI, SignalR Hub.

---

## 3. Kiến trúc Frontend (Dual SPA)

### 3.1 Customer Portal (`frontend/customer/`)
```
frontend/customer/src/
├── app/                # Router, QueryClientProvider, AuthProvider, Theme/MotionProvider
├── components/
│   ├── ui/             # Reusable luxury primitives (Button, Drawer, Modal, Skeleton, Badge)
│   ├── layout/         # Transparent-to-Solid Header, MegaDrawer, Footer, PageTransition
│   └── 3d/             # 3D Rendering Engine (ShowroomCanvas, CarModelRig, PaintInterpolator,
│                       #   CameraDirector, StudioEnvironment, Hotspots, WebGLFallback, QualityControl)
├── features/
│   ├── home/           # Cinematic Hero, BrandStrip, Featured/New/Popular, Stories, LeadForm
│   ├── catalog/        # FilterSidebar, UrlFilterSync, VehicleGrid, SearchBar
│   ├── vehicle-detail/ # VariantSelector, SpecTabs, Gallery, 3DInlinePreview, Actions
│   ├── configurator/   # ConfiguratorWorkspace, OptionSidebar, SwatchGrid, CompatibilityDialog,
│   │                   #   PriceBar, UndoRedoHistory, SummaryView, ShareCodeModal
│   ├── garage/         # MyGarage, ConfigCompare, SavedConfigCard
│   ├── compare/        # 2-4 Vehicle Spec Diff Table
│   ├── appointments/   # TestDriveWizard, SlotPicker
│   ├── sales/          # QuotationRequest, DepositCheckout (Sandbox), OrderTracker
│   ├── finance/        # RollingCost & Loan Calculator
│   ├── account/        # Auth (Login/Register/Reset), Profile, Orders, Favorites, Notifications
│   └── ai-advisor/     # Phase 7 Floating Concierge Panel (graceful offline degradation)
├── services/           # Axios client (auto silent refresh on 401, CSRF header), API modules, SignalR
├── stores/             # Zustand (configuratorStore + temporal undo/redo, compareStore, authStore, qualityStore)
├── types/              # TypeScript DTO interfaces mirroring Backend API
└── utils/              # VND currency formatter, spec formatters, WebGL capability detector
```

### 3.2 Admin Portal (`frontend/admin/`)
```
frontend/admin/src/
├── app/                # BrowserRouter (basename="/admin" hoặc standalone port dev + reverse proxy)
├── components/         # AdminLayout, DynamicPermissionSidebar, PermissionGate, MediaPicker, GlbInspector3D
├── features/
│   ├── dashboard/      # KPI cards, Time-series charts (Recharts), Showroom & Date filters
│   ├── brands/         # Brand CRUD
│   ├── vehicles/       # Models, Variants, Specs, Gallery, Publish workflow
│   ├── assets3d/       # GLB Upload, Live Three.js Inspector, Mesh/Material Mapper, Camera/Light Presets
│   ├── configurator/   # OptionGroups, Options, VariantOptions, Compatibility Rules Builder
│   ├── inventory/      # VIN Stock, Stock-in/Transfer, Reservations
│   ├── sales/          # Quotations, Orders State Machine, Payments, Refunds
│   ├── crm/            # Customer 360, Lead Pipeline, Notes, Assignment
│   ├── appointments/   # Calendar View & Table View, Slot config
│   ├── showrooms/      # Branches & Staff assignments
│   ├── cms/            # Banners, Articles, Pages, Promotions, Menus, Media Library
│   ├── reports/        # Analytics & Excel/PDF Export
│   ├── rbac/           # Users, Dynamic Roles, Permission Matrix
│   └── audit/          # Audit Logs & System Settings
├── services/           # Axios + API hooks (TanStack Query)
└── stores/             # Auth + Permissions + Active Showroom Filter
```

---

## 4. Kiến trúc 3D Rendering Engine & Asset Metadata

Mỗi file GLB có cấu trúc cây scene và tên material khác nhau (do các nguồn Blender/artist khác nhau). Để tránh hardcode tên mesh/material trong code React:

1. **Metadata-driven Mapping (lưu trong SQL Server):**
   - `Car3DAssets`: URL file GLB, SHA-256 checksum, phiên bản (`Version`), scale/offset chuẩn hóa, ảnh fallback 2D, các animation clip (`OpenDoorFL`, `OpenHood`, `OpenTrunk`).
   - `MaterialMappings`: ánh xạ `SemanticRole` (vd: `BODY_PAINT`, `BRAKE_CALIPER`, `WHEEL_RIM`, `SEAT_LEATHER`, `INTERIOR_TRIM`, `HEADLIGHT_EMISSIVE`, `TAILLIGHT_EMISSIVE`) → mảng tên Material hoặc Regex khớp trong file GLB.
   - `MeshMappings`: ánh xạ `OptionCode` (vd: `SPOILER_CARBON_GT`, `WHEEL_21_FORGED`) → danh sách `MeshName` bật/tắt `visible` hoặc hoán đổi sub-mesh.
   - `CameraPresets`: vị trí `[x, y, z]`, mục tiêu `target [x, y, z]`, `fov`, gắn theo góc nhìn (`FRONT`, `REAR`, `LEFT`, `RIGHT`, `CINEMATIC`, `INTERIOR`) hoặc theo `OptionGroupCode` (`EXTERIOR`, `WHEELS`, `INTERIOR`, `BRAKES`).

2. **Pipeline xử lý runtime trên Client:**
   - Tải GLB qua `useGLTF` (hỗ trợ Draco / Meshopt decoder cấu hình cục bộ).
   - Clone `scene` và clone riêng các material thuộc danh sách `MaterialMappings` để tránh đột biến cache dùng chung của Three.js.
   - Khi đổi màu sơn, cập nhật target color + PBR params (`clearcoat`, `clearcoatRoughness`, `roughness`, `metalness`) vào ref, và trong `useFrame((_, delta))` nội suy mượt (`THREE.MathUtils.damp` / `Color.lerp`) ở mọi frame — **0 lần reload model, 0 lần re-mount Canvas**.
   - Khi rời khỏi trang hoặc đổi xe, gọi `disposeObject3D()` giải phóng geometries, materials và textures khỏi VRAM.

---

## 5. Luồng Xác thực & Bảo mật Chính

### 5.1 JWT + Refresh Token Rotation Flow
1. `POST /api/v1/auth/login` → xác thực bằng ASP.NET Core Identity (hỗ trợ Account Lockout sau 5 lần sai).
2. Backend phát hành:
   - **Access Token (JWT, hạn 15 phút):** trả trong JSON body, lưu **trong bộ nhớ RAM (Zustand memory)** ở Frontend (KHÔNG lưu trong `localStorage` để giảm thiểu rủi ro XSS!).
   - **Refresh Token (Opaque 64-byte random, hạn 7 ngày):** lưu **SHA-256 hash** vào bảng `RefreshTokens` (kèm `TokenFamilyId`, `UserId`, `ExpiresAtUtc`, `ReplacedByTokenHash`) và gửi về trình duyệt qua `Set-Cookie: auto360_rt=...; HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth`.
   - **CSRF Cookie:** `XSRF-TOKEN` readable cookie đối chiếu với header `X-XSRF-TOKEN` trên các request dùng cookie (`refresh`, `logout`).
3. Khi Access Token hết hạn (401), Axios Interceptor tự động gọi `POST /api/v1/auth/refresh` (kèm queue chống gọi song song):
   - Backend xoay vòng token cũ (`RevokedAtUtc = now`), cấp cặp Access + Refresh mới cùng `TokenFamilyId`.
   - Nếu phát hiện token đã bị thu hồi được gửi lại (**Reuse Detection**) → lập tức thu hồi toàn bộ `TokenFamilyId` và ghi `AuditLog` mức cảnh báo bảo mật!

### 5.2 Option Compatibility & Server-side Pricing Flow
- Khi khách bấm *Lưu cấu hình*, *Tạo báo giá* hoặc *Đặt cọc*, Frontend chỉ gửi `{ carVariantId, selectedOptionIds[] }`.
- Backend nạp `CarVariant.BasePrice` và danh sách `VariantOptions` + `OptionRules` trực tiếp từ SQL Server → chạy `OptionCompatibilityEngine.ValidateAndCalculate()` → loại bỏ/chặn option không hợp lệ, tự động áp giá `0 VND` cho option đã nằm trong Package, tính lại `OptionsTotalPrice` và `GrandTotalPrice` → lưu kết quả. **Giá gửi từ Frontend luôn bị bỏ qua.**

---

## 6. Chiến lược Triển khai & Ma trận Phiên bản Đã kiểm chứng

| Lớp | Công nghệ | Phiên bản đích (đã kiểm chứng) |
|---|---|---|
| Runtime Backend | .NET SDK | `.NET 10.0.301` (`net10.0` LTS) |
| ORM & Auth | EF Core + Identity + JwtBearer | `10.0.15` |
| Validation & Logging | FluentValidation + Serilog | `12.2.0` / `10.0.0` |
| OpenAPI | Microsoft.AspNetCore.OpenApi + Swashbuckle | `10.0.15` / `10.3.1` |
| Database | Microsoft SQL Server | SQL Server 2022 Developer (`localhost`) |
| Customer SPA | React + TypeScript + Vite | React `19.3.x`, Vite `7/8`, Tailwind CSS `4.3.x` |
| 3D Stack | Three.js + R3F + Drei | `three 0.187.x`, `@react-three/fiber 9.8.x`, `@react-three/drei 10.7.x` |
| Animation | GSAP + Motion | `gsap 3.15.x`, `motion 14.x` |
| State & Forms | Zustand + TanStack Query + RHF + Zod | `zustand 5.1.x`, `react-query 5.x`, `react-hook-form 7.x`, `zod 4.x` (hoặc `zod 3.x` nếu resolver yêu cầu — kiểm chứng ở Phase 0) |
| Admin SPA | React + Ant Design + Recharts | React `19.3.x`, `antd 6.7.x`, `recharts` |
| Testing | xUnit + Vitest + Playwright | `xunit 2.9.3`, `vitest`, `@playwright/test` |
