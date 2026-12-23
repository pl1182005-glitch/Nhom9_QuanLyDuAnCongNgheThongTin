# HỒ SƠ NỘP BÀI – NHÓM 09 – AUTO360

Thư mục này được đóng gói theo cấu trúc bài tập của repo giảng viên. Chỉ đưa vào các bài nhóm đã chuẩn bị trong bộ hồ sơ này: Bài 3, Bài 5 và Bài 7.

## Cấu trúc

```text
BaiTap/
├── README.md
├── BaiTap3/
│   ├── NopBai/Nhom09/          # PDF + XLSX theo yêu cầu Bài 3
│   └── TaiLieuLamViec/Nhom09/  # Word, CSV và sơ đồ tham khảo
├── BaiTap5/
│   ├── NopBai/Nhom09/          # PDF + XLSX + RTM.csv + MinhChung
│   └── TaiLieuLamViec/Nhom09/  # Bản Word và tài liệu chỉnh sửa
└── BaiTap7/
    ├── NopBai/Nhom09/          # PDF + CommunicationPlan.csv
    └── TaiLieuLamViec/Nhom09/  # Bản Word và workbook hỗ trợ
```

## Tệp chính cần nộp

- **Bài 3:** `BaiTap3/NopBai/Nhom09/Nhom09_BT03_BaoCao.pdf` và `Nhom09_BT03_DuLieu.xlsx`.
- **Bài 5:** `BaiTap5/NopBai/Nhom09/Nhom09_BT05_BaoCao.pdf`, `Nhom09_BT05_DuLieu.xlsx`, `Nhom09_BT05_RTM.csv` và thư mục `MinhChung`.
- **Bài 7:** `BaiTap7/NopBai/Nhom09/Nhom09_BT07_BaoCao.pdf` và `Nhom09_BT07_CommunicationPlan.csv`.

## Tài liệu làm việc

Thư mục `TaiLieuLamViec/Nhom09` chứa Word để chỉnh sửa và bảng tính/CSV/sơ đồ bổ sung. Đây là tài liệu hỗ trợ; không thay thế các tệp chính nêu trên.

## Lưu ý về minh chứng QA

Báo cáo QA Codex được đưa vào `BaiTap5/NopBai/Nhom09/MinhChung`. Báo cáo tổng hợp ghi nhận 212/212 automated tests PASS, 4/4 typecheck PASS, 4/4 production build PASS và 20/20 live API/security checks PASS theo kết quả Codex mà nhóm cung cấp.

Tuy nhiên, thư mục log máy gốc `QA_EVIDENCE` (các JSON/TAP, execution logs, build logs, defects.md và ảnh chụp) chưa được gửi kèm trong cuộc trò chuyện. Không tạo log thay thế. Trước khi nộp chính thức, nhóm nên chép nguyên thư mục QA_EVIDENCE từ máy chạy Codex vào `BaiTap5/NopBai/Nhom09/MinhChung/QA_EVIDENCE/` để giảng viên có thể đối chiếu độc lập.

Các bài Bài 1, Bài 2 và Bài 4 không được tạo thư mục trống vì chúng không thuộc phạm vi gói hồ sơ này.
