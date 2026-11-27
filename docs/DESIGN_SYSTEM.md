# Design System – AUTO360

> **Thương hiệu:** AUTO360  
> **Slogan:** *AUTO360 – Configure Your Dream Car.*  
> **Định hướng thẩm mỹ:** Luxury Automotive · Cinematic · Futuristic Minimalism · Editorial Precision  
> **Tham khảo ngôn ngữ trải nghiệm:** Lấy cảm hứng về nhịp độ không gian, kiến trúc điều hướng gọn gàng, độ tương phản cao và hệ thống lưới chuẩn xác từ các website Luxury Automotive (Porsche, BMW, Mercedes-Benz, Ferrari) — tuyệt đối không sao chép mã nguồn, font độc quyền hay tài sản thương hiệu.

---

## 1. Triết lý Thiết kế (Design Principles)

1. **The Car is the Hero (Chiếc xe là nhân vật chính):** Giao diện đóng vai trò sân khấu tối giản, sử dụng khoảng thở rộng, nền tối sâu (Obsidian/Carbon) hoặc nền studio sạch để làm nổi bật đường nét thân xe và phản chiếu ánh sáng 3D.
2. **Precision & Restraint (Chính xác & Tiết chế):** Hạn chế tối đa bo góc lớn kiểu app phổ thông; ưu tiên góc sắc gọn (`2px`–`6px`), đường kẻ hairline (`1px`), không lạm dụng gradient sặc sỡ, không neon, không bóng đổ dày.
3. **Motion with Purpose (Chuyển động có chủ đích):** Mỗi chuyển cảnh đều mô phỏng độ đầm chắc cơ khí của xe sang (cubic-bezier mượt mà, giảm tốc tự nhiên, không giật nảy hoạt hình), luôn tôn trọng `prefers-reduced-motion`.
4. **Dual-Mode Visual Clarity (Tách biệt vai trò Customer vs Admin):**
   - **Customer Portal:** Dark Luxury Showroom làm chủ đạo (`#08090B` / `#141518`), kết hợp các phân khu Editorial trắng/xám sáng (`#F5F5F5`) tại khu vực đọc thông số chi tiết và bảng tổng kết cấu hình để tạo nhịp thị giác cao cấp.
   - **Admin Portal:** Giao diện quản trị doanh nghiệp tinh gọn, mật độ thông tin hợp lý (Ant Design 6 custom theme đồng bộ bảng màu AUTO360), ưu tiên tốc độ thao tác và tính rõ ràng của số liệu.

---

## 2. Color Tokens (Bảng màu Chính thức)

### 2.1 Core Brand Palette (Bắt buộc)
| Token | Tên màu | HEX | RGB | Vai trò sử dụng |
|---|---|---|---|---|
| `--color-obsidian` | **Obsidian Black** | `#08090B` | `8, 9, 11` | Nền chính Customer Portal, nền Hero, nền Footer |
| `--color-carbon` | **Carbon Black** | `#141518` | `20, 21, 24` | Bề mặt Card tối, Sidebar Configurator, Sticky Header, Modal |
| `--color-graphite` | **Graphite Elevated** | `#1E2025` | `30, 32, 37` | Trạng thái hover bề mặt tối, ô input tối, panel phụ |
| `--color-titanium` | **Titanium Silver** | `#BFC3C9` | `191, 195, 201` | Chữ phụ trên nền tối, đường viền nhấn tinh tế, icon phụ |
| `--color-platinum` | **Platinum White** | `#F5F5F5` | `245, 245, 245` | Chữ chính trên nền tối, nền bề mặt sáng (Editorial/Summary) |
| `--color-racing-red` | **Racing Red** | `#D71920` | `215, 25, 32` | Accent hiệu năng cao, điểm nhấn CTA đặc biệt, trạng thái active/hot, lỗi nghiêm trọng |
| `--color-metallic-gray` | **Metallic Gray** | `#727780` | `114, 119, 128` | Nhãn phụ, metadata, placeholder, đường chia hairline |

### 2.2 Semantic & Status Tokens
| Token | HEX | Sử dụng |
|---|---|---|
| `--color-surface-light` | `#FFFFFF` | Card thông số/tổng kết trên nền `#F5F5F5` |
| `--color-ink-dark` | `#0E1013` | Chữ chính trên nền sáng |
| `--color-border-dark` | `rgba(191, 195, 201, 0.14)` | Đường kẻ hairline trên nền tối |
| `--color-border-light` | `rgba(8, 9, 11, 0.12)` | Đường kẻ hairline trên nền sáng |
| `--color-success` | `#16A34A` | Xe có sẵn (`Available`), thanh toán xác nhận, hợp lệ |
| `--color-warning` | `#D97706` | Xe đang giữ (`Reserved`), lịch chờ xác nhận (`Pending`), tồn kho thấp |
| `--color-danger` | `#D71920` | Xung đột option (`Conflicts`), hủy đơn, lỗi validation |
| `--color-info` | `#2563EB` | Trạng thái vận chuyển (`InTransit`), gợi ý bao gồm trong gói |

### 2.3 Contrast Verification (WCAG AA/AAA)
- `#F5F5F5` trên `#08090B`: tỷ lệ tương phản **18.3:1** (AAA).
- `#BFC3C9` trên `#141518`: tỷ lệ tương phản **10.6:1** (AAA).
- `#FFFFFF` trên `#D71920`: tỷ lệ tương phản **5.4:1** (AA chuẩn cho nút và nhãn đậm).
- `#0E1013` trên `#F5F5F5`: tỷ lệ tương phản **17.4:1** (AAA).

---

## 3. Typography System (Hỗ trợ đầy đủ Tiếng Việt)

Sử dụng bộ font mở miễn phí thương mại (Google Fonts / self-hosted) có đầy đủ dấu tiếng Việt sắc nét, mang phong thái kỹ thuật chính xác của ngành xe sang:

- **Display / Heading Font:** `Space Grotesk` (hoặc `Syne` cho wordmark AUTO360) kết hợp fallback `Be Vietnam Pro`, `sans-serif`.
- **Body / UI Font:** `Be Vietnam Pro` (thiết kế tối ưu dấu tiếng Việt, nét hiện đại, cân đối ở mọi kích cỡ).
- **Technical Specs / Price / VIN / Share Code:** `JetBrains Mono` (tabular-nums bắt buộc: `font-variant-numeric: tabular-nums` để giá VND và thông số tăng/giảm không rung layout).

### Type Scale (Fluid Responsive)
| Token | Desktop | Mobile | Weight | Line Height | Tracking | Vai trò |
|---|---|---|---|---|---|---|
| `display-hero` | `clamp(2.5rem, 5vw, 4.5rem)` | `2.25rem` | 600 | `1.05` | `-0.03em` | Tiêu đề Hero trang chủ |
| `h1-page` | `clamp(2rem, 3.5vw, 3.25rem)` | `1.875rem` | 600 | `1.12` | `-0.025em` | Tên mẫu xe, tiêu đề trang |
| `h2-section` | `clamp(1.5rem, 2.4vw, 2.25rem)` | `1.5rem` | 600 | `1.2` | `-0.02em` | Tiêu đề phân khu |
| `h3-card` | `1.25rem` (20px) | `1.125rem` | 600 | `1.3` | `-0.01em` | Tiêu đề card xe / nhóm option |
| `body-lg` | `1.125rem` (18px) | `1rem` | 400 | `1.6` | `0` | Đoạn giới thiệu editorial |
| `body-base` | `0.9375rem` (15px) | `0.9375rem` | 400 | `1.6` | `0` | Nội dung chuẩn, mô tả option |
| `label-eyebrow` | `0.75rem` (12px) | `0.75rem` | 600 | `1.4` | `0.14em` | Uppercase nhãn thương hiệu/mục |
| `mono-price` | `1.25rem`–`1.75rem` | `1.125rem` | 600 | `1.2` | `-0.01em` | Giá VND (`tabular-nums`) |

---

## 4. Grid, Spacing & Radius Tokens

- **Container Max Width:** `1440px` (nội dung chuẩn), `100%` full-bleed cho Hero & 3D Configurator.
- **Grid System:** 12 cột desktop (`gap: 24px`, margin `clamp(20px, 4vw, 64px)`), 8 cột tablet, 4 cột mobile (`gap: 16px`).
- **Spacing Scale:** Bội số `4px` (`4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 96, 128`). Section padding dọc trên desktop: `96px`–`128px`.
- **Border Radius (Sắc sảo, tiết chế):**
  - `--radius-none`: `0px` (Hero, full-bleed media, divider)
  - `--radius-sm`: `4px` (Buttons, Inputs, Badges, Option Swatches)
  - `--radius-md`: `6px` (Vehicle Cards, Modals, Option Panels)
  - `--radius-full`: `9999px` (Chỉ dùng cho trạng thái dot indicator hoặc nút tròn camera control nhỏ)
  - *Cấm sử dụng bo góc lớn `16px`–`24px` cho card xe để tránh cảm giác template thương mại điện tử giá rẻ.*

---

## 5. Motion & Interaction Language

Lấy cảm hứng từ tính kỷ luật trong motion system của ngành xe Đức:

| Token | Duration | Easing | Sử dụng |
|---|---|---|---|
| `--motion-fast` | `180ms` | `cubic-bezier(0.25, 0.1, 0.25, 1)` | Hover button, border highlight, swatch focus |
| `--motion-moderate` | `320ms` | `cubic-bezier(0.16, 1, 0.3, 1)` | Mega Drawer trượt ngang, Modal, Accordion, Tab |
| `--motion-cinematic` | `650ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | Scroll-triggered reveal, Page transition, Camera preset glide |
| `--motion-paint-lerp` | ~`450ms` (damping λ = 6.5) | Exponential damping `useFrame` | Nội suy màu sơn PBR trên mô hình 3D |

**Quy tắc Reduced Motion:** Khi `@media (prefers-reduced-motion: reduce)` bật:
- Vô hiệu hóa parallax scroll & tự động xoay 3D (`autoRotate = false`).
- Chuyển camera & đổi màu sang chuyển tiếp nhanh (`0.05s` hoặc trực tiếp).
- Thay slide-reveal bằng fade nhẹ `150ms`.

---

## 6. Component Anatomy Trọng tâm

### 6.1 Navigation Bar & Double-Drawer Mega Menu
- **Top Bar (`height: 72px`):** Bên trái là nút `Menu` (mở Navigation Drawer), chính giữa là wordmark **AUTO360**, bên phải là Tìm kiếm nhanh, So sánh (badge số lượng), Yêu thích, My Garage / Tài khoản.
- **Scroll Behavior:** Trong suốt trên Hero (gradient scrim nhẹ phía trên để đảm bảo độ đọc); khi cuộn > `40px` chuyển sang `#08090B/90` + `backdrop-filter: blur(14px)` + viền dưới `1px solid rgba(191,195,201,0.14)`.
- **Mega Drawer 2 cấp:** Cột trái liệt kê danh mục chính (*Thương hiệu & Dòng xe*, *3D Showroom*, *Cấu hình xe*, *Lái thử*, *Ưu đãi*, *Tin tức*, *Chi nhánh*); cột phải hiển thị danh sách thương hiệu / thẻ mẫu xe kèm silhouette, công suất và nút truy cập nhanh *Khám phá* / *Cấu hình 3D*.

### 6.2 Vehicle Card (Luxury Minimalist)
- Tỷ lệ ảnh `16:10` hoặc `4:3` trên nền gradient studio tối tinh tế (`#141518` → `#0C0D10`).
- Góc trên trái: Badge loại nhiên liệu (`Thuần điện` / `Hybrid` / `Xăng`) kiểu tối giản.
- Góc trên phải: Icon Yêu thích + Icon So sánh.
- Thân card: Eyebrow thương hiệu (`12px` uppercase `#727780`), Tên mẫu xe (`20px` `#F5F5F5`), 3 thông số cốt lõi dạng hàng ngang (`Công suất` · `0–100 km/h` · `Vận tốc tối đa`), Giá khởi điểm (`Từ X.XXX.XXX.XXX ₫`), 2 nút hành động: **Cấu hình 3D** (Primary) và **Chi tiết** (Ghost Outline).
- Hover: Ảnh zoom cực nhẹ (`scale: 1.03`, `400ms`), viền sáng nhẹ lên `rgba(191,195,201,0.35)`.

### 6.3 3D Car Configurator Workspace
- **Desktop (≥1024px):**
  - **Top Utility Bar (`56px`):** Nút Quay lại, Tên xe & Phiên bản, Undo / Redo, Reset, Lưu vào My Garage, Chia sẻ mã cấu hình.
  - **Left/Main 3D Stage (`66%` chiều rộng, `calc(100vh - 56px)` sticky):** Canvas WebGL toàn khung, góc trên phải là thanh chế độ chất lượng (`Low/Med/High`) + Ngày/Đêm + Bật/Tắt đèn + Fullscreen; đáy giữa là thanh Floating Camera Dock (`360°`, `Trước`, `Sau`, `Hông`, `Nội thất`, `Điện ảnh`, `Mở cửa`).
  - **Right Configurator Sidebar (`34%`, `min-width: 390px`, `max-width: 480px`):**
    - Thanh Tab 6 nhóm (`Ngoại thất`, `Mâm xe`, `Nội thất`, `Vận hành`, `Công nghệ`, `Gói trang bị`).
    - Nội dung cuộn độc lập: Swatch màu dạng ô vuông sắc nét (`44×44px`) có viền chọn double-ring + tên màu + loại sơn (Metallic/Matte/Pearl/Glossy) + giá chênh lệch; thẻ Mâm/Option có nút info chi tiết và nhãn trạng thái (`Mặc định`, `Đã bao gồm`, `Xung đột`).
    - **Sticky Bottom Price Bar:** Hiển thị Giá cơ bản, Giá tùy chọn, **Tổng cộng (VND)** (animate số mượt) và nút CTA **Xem tổng kết**.
- **Mobile (`<1024px`):**
  - 3D Stage dính trên cùng (`height: 42svh`, có nút thu gọn/mở rộng toàn màn hình).
  - Bên dưới là vùng cuộn danh mục option dạng tab cuộn ngang + danh sách chọn.
  - Đáy màn hình cố định thanh **Tổng giá + Nút Tổng kết**.

### 6.4 Admin Portal Theme (Ant Design 6)
- Áp dụng `ConfigProvider` đồng bộ nhận diện AUTO360:
  - `colorPrimary`: `#141518` (hoặc `#D71920` cho hành động nhấn/CTA quan trọng, `#0F172A` cho điều hướng)
  - Sidebar tối `#08090B` chữ `#F5F5F5`, mục active có thanh chỉ báo dọc `#D71920` (`3px`).
  - Vùng nội dung nền sáng `#F5F5F5`, card bảng dữ liệu `#FFFFFF` viền `1px solid #E5E7EB`, `borderRadius: 6`, font `Be Vietnam Pro` + `JetBrains Mono` cho VIN/Giá/Mã đơn.
