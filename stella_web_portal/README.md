# Stella Sora Việt Hóa — Cổng Tải Bộ Cài (Windows & Android)

Cổng web tải bộ cài Tiếng Việt cho **Stella Sora (Global EN)** trên **Windows PC (Yostar & Steam)** và **Android (Wi-Fi Local ADB)**.

## Tính năng chính
- **Đồng bộ trực tiếp không cần build lại:** Trình duyệt tự truy vấn GitHub Releases của [`doubleD1302/AmeeVH`](https://github.com/doubleD1302/AmeeVH) (có `ETag` `304 Not Modified` bảo vệ hạn mức) và nguồn tin `launcher/notifications.json` để luôn hiển thị phiên bản, dung lượng, mã SHA-256 và thông báo mới nhất.
- **Dự phòng ngoại tuyến an toàn:** Kèm sẵn `public/data/github-snapshot.json` để hiển thị tức thì và hoạt động mượt kể cả khi GitHub API bị giới hạn truy cập.
- **100% tài nguyên & thẩm mỹ gốc Stella Sora:** Hình nền Cự Tháp Tinh Tú 2K, phông chữ `Be Vietnam Pro` OFL, hoạt cảnh xe van khởi hành, hiệu ứng cánh hoa & ánh sao Nova, sóng cộng hưởng Đĩa Nhạc và biểu tượng lối tắt **Chơi Stella VH**. Nguồn gốc & mã SHA-256 ghi đầy đủ tại `ASSET_PROVENANCE.json`.

## Lệnh phát triển
```bash
npm install
npm run sync:assets   # Trích xuất chỉ đọc 61 asset Stella Sora + tạo ASSET_PROVENANCE.json
npm run sync:github   # Cập nhật public/data/github-snapshot.json từ doubleD1302/AmeeVH
npm test              # Chạy bộ kiểm thử Vitest
npm run dev           # Chạy máy chủ phát triển tại http://127.0.0.1:5173
npm run build         # Kiểm tra kiểu TypeScript & đóng gói tĩnh vào dist/
npm run sync:web      # Đồng bộ dist/ sang ../web/ (giữ nguyên story_translator & downloads)
npm run build:all     # Build tĩnh + đồng bộ sang ../web/
```

Dự án cộng đồng phi lợi nhuận, không trực thuộc Yostar Games.
