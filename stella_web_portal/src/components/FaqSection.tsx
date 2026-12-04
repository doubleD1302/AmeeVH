import { useState } from 'react';
import { useScrollReveal } from '../hooks/useMotion';

const FAQ_ITEMS = [
  {
    q: 'Máy tính cài cả bản Yostar Launcher và bản Steam thì có dùng chung bộ cài được không?',
    a: 'Hoàn toàn được. PC Launcher tự động dò tìm cả bản Yostar chính thức lẫn bản Steam (AppID 4813850). Mỗi bản cài có biên bản và thư mục sao lưu độc lập, không sao chép chéo tệp giữa hai client.',
  },
  {
    q: 'Ứng dụng Android có cần quyền Trợ năng hay ảnh hưởng tới app Ngân hàng, VNeID không?',
    a: 'Không. Từ bản v2.1.10, ứng dụng Android đã gỡ hoàn toàn quyền Trợ năng và Hiển thị nổi, đồng thời mặc định tự động tắt Gỡ lỗi không dây ngay sau khi cài xong để điện thoại dùng app Ngân hàng, ví điện tử và VNeID bình thường.',
  },
  {
    q: 'Vì sao nên mở game bằng lối tắt "Chơi Stella VH" thay vì biểu tượng game gốc?',
    a: 'Mỗi khi mở qua "Chơi Stella VH", Launcher sẽ kiểm tra máy chủ Yostar trong 0,2 giây. Nếu phát hiện game vừa có bản cập nhật mới, ứng dụng sẽ nhắc bạn Khôi phục gốc trước khi trình cập nhật game chạy, tránh lỗi kiểm tra tệp.',
  },
  {
    q: 'Tại sao tên Kỹ năng và tên Tiềm năng được giữ bằng tiếng Anh?',
    a: 'Tên Kỹ năng và tên Tiềm năng được giữ tiếng Anh chuẩn để máy chủ Stella Sora không báo lỗi "Tên chứa ký tự không hợp lệ" khi lưu Thiết lập sẵn (Preset) và giúp người chơi dễ đối chiếu hướng dẫn đội hình quốc tế. Toàn bộ phần mô tả hiệu ứng đều đã Việt hóa 100%.',
  },
  {
    q: 'Máy OPPO, Realme, OnePlus hoặc Xiaomi kết nối Local ADB xong nhưng báo lỗi quyền (E-ADB-PERM)?',
    a: 'Một số bản ROM hãng chặn ghi thư mục Android/data mặc định. Trên OPPO/Realme/OnePlus: vào cuối Tùy chọn nhà phát triển bật "Tắt giám sát quyền". Trên Xiaomi/POCO: bật "Gỡ lỗi USB (Cài đặt bảo mật)", sau đó tắt rồi bật lại Gỡ lỗi không dây.',
  },
  {
    q: 'Cài bản Việt hóa có bị AntiCheatExpert phát hiện hoặc ảnh hưởng tài khoản không?',
    a: 'Không. Hệ thống bảo vệ chỉ kiểm tra hành vi can thiệp bộ nhớ hoặc sửa tệp thực thi (.exe / .dll / APK). Bộ cài Việt hóa chỉ cập nhật gói ngôn ngữ và hình ảnh hiển thị bên ngoài, tuyệt đối không chạm vào tệp thực thi của trò chơi.',
  },
  {
    q: 'Khi có bản dịch mới hoặc Launcher mới thì có cần lên web tải lại không?',
    a: 'Không cần. Cả Launcher Windows PC và ứng dụng Android đều tích hợp sẵn cơ chế tự động kiểm tra và cập nhật trực tiếp ngay bên trong ứng dụng, giữ nguyên cấu hình và khóa ghép đôi cũ.',
  },
  {
    q: 'Muốn gỡ Tiếng Việt để quay về nguyên bản tiếng Anh gốc thì làm sao?',
    a: 'Mở Launcher trên PC hoặc Android → bấm nút "Khôi phục gốc". Ứng dụng sẽ tự hoàn trả từ bản sao lưu SHA-256 hoặc tải lại tệp sạch chuẩn MD5 trực tiếp từ máy chủ Yostar.',
  },
] as const;

export function FaqSection() {
  const { ref, visible } = useScrollReveal<HTMLElement>(0.04);
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section
      id="faq"
      ref={ref}
      className={`ss-section ss-reveal ${visible ? 'ss-reveal--visible' : ''}`}
    >
      <div className="ss-container">
        <div className="ss-section-head">
          <div className="ss-ribbon-bar">
            <div className="ss-ribbon-tag">
              <img
                src="./assets/game/icon_help.png"
                alt=""
                aria-hidden="true"
                className="ss-ribbon-icon"
              />
              <h2 className="ss-ribbon-title">Câu Hỏi Thường Gặp</h2>
            </div>
            <div className="ss-ribbon-halftone" aria-hidden="true" />
            <img
              src="./assets/game/watermark_bird.png"
              alt=""
              aria-hidden="true"
              style={{ width: 42, height: 42, marginLeft: 'auto', objectFit: 'contain' }}
            />
          </div>
          <p className="ss-section-sub">
            Giải đáp nhanh các thắc mắc phổ biến trong quá trình cài đặt, cập nhật và khôi phục dữ liệu gốc.
          </p>
        </div>

        <div className="ss-porcelain-window">
          <div className="ss-window-bar">
            <div className="ss-window-bar-halftone" aria-hidden="true" />
            <div className="ss-window-bar-left">
              <img
                src="./assets/game/icon_help.png"
                alt=""
                aria-hidden="true"
                className="ss-window-bar-icon"
              />
              <span className="ss-window-bar-title">Hỏi đáp nhanh ({FAQ_ITEMS.length} mục)</span>
            </div>
            <img
              src="./assets/game/window_controls_runic.png"
              alt=""
              aria-hidden="true"
              className="ss-window-chrome-img"
            />
          </div>

          <div className="ss-faq-list">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openIndex === idx;
              return (
                <div
                  key={idx}
                  className={`ss-faq-item ${isOpen ? 'ss-faq-item--open' : ''}`}
                >
                  <button
                    type="button"
                    className="ss-faq-trigger"
                    aria-expanded={isOpen}
                    onClick={() => setOpenIndex(isOpen ? null : idx)}
                  >
                    <span className="ss-faq-num">{String(idx + 1).padStart(2, '0')}</span>
                    <span>{item.q}</span>
                    <span className="ss-faq-plus" aria-hidden="true">
                      {isOpen ? '−' : '+'}
                    </span>
                  </button>
                  {isOpen && <div className="ss-faq-answer">{item.a}</div>}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
