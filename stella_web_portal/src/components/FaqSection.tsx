import { useState } from 'react';
import { useScrollReveal } from '../hooks/useMotion';

const FAQ_ITEMS = [
  {
    q: 'Máy tính cài cả bản Yostar Launcher và bản Steam thì có dùng chung bộ cài được không?',
    a: 'Hoàn toàn được. PC Launcher v2 tự động dò tìm cả bản Yostar chính thức lẫn bản Steam (AppID 4813850). Mỗi bản cài có nhật ký và bản sao lưu độc lập, không sao chép chéo tệp giữa hai client.',
  },
  {
    q: 'Ứng dụng Android có cần bật quyền Trợ năng hay ảnh hưởng tới app Ngân hàng, VNeID không?',
    a: 'Không. Từ bản v2.1.10, ứng dụng Android đã gỡ hoàn toàn quyền Trợ năng và Hiển thị nổi, đồng thời mặc định tự động tắt Gỡ lỗi không dây ngay sau khi cài xong để điện thoại dùng app Ngân hàng, ví điện tử và VNeID bình thường.',
  },
  {
    q: 'Vì sao nên mở game bằng lối tắt tròn "Chơi Stella VH" thay vì biểu tượng game gốc?',
    a: 'Mỗi khi bấm "Chơi Stella VH", Launcher sẽ kiểm tra máy chủ Yostar trong 0,2 giây. Nếu phát hiện game vừa có bản cập nhật mới, Launcher sẽ nhắc bạn Khôi phục gốc trước khi trình cập nhật game chạy, tránh lỗi "Patch file verification failed".',
  },
  {
    q: 'Tại sao tên Kỹ năng và tên Tiềm năng được giữ bằng tiếng Anh?',
    a: 'Tên Kỹ năng và tên Tiềm năng được giữ tiếng Anh chuẩn để máy chủ Stella Sora không báo lỗi "Tên chứa ký tự không hợp lệ" khi lưu Thiết lập sẵn (Preset) và giúp người chơi dễ đối chiếu hướng dẫn đội hình quốc tế. Toàn bộ phần mô tả hiệu ứng đều đã Việt hóa 100%.',
  },
  {
    q: 'Máy OPPO, Realme, OnePlus hoặc Xiaomi kết nối Local ADB xong nhưng báo lỗi quyền (E-ADB-PERM)?',
    a: 'Một số bản ROM hãng chặn ghi thư mục Android/data mặc định. Trên OPPO/Realme/OnePlus: vào cuối Tùy chọn nhà phát triển bật "Tắt giám sát quyền" (Disable permission monitoring). Trên Xiaomi/POCO: bật "Gỡ lỗi USB (Cài đặt bảo mật)", sau đó tắt rồi bật lại Gỡ lỗi không dây.',
  },
  {
    q: 'Cài bản Việt hóa có bị AntiCheatExpert phát hiện hoặc ảnh hưởng tài khoản không?',
    a: 'Không. Hệ thống chống gian lận chỉ chặn hành vi can thiệp bộ nhớ RAM hoặc sửa tệp thực thi (.exe / .dll / APK). Bộ cài Việt hóa chỉ cập nhật tài nguyên ngôn ngữ và hình ảnh hiển thị ngoài thư mục lưu trữ, hoàn toàn không chạm vào mã thực thi của trò chơi.',
  },
  {
    q: 'Khi có bản dịch mới hoặc Launcher mới thì có cần lên web tải lại từ đầu không?',
    a: 'Không cần. Cả Launcher Windows PC và ứng dụng Android đều tích hợp sẵn cơ chế tự động kiểm tra và cập nhật trực tiếp ngay bên trong ứng dụng mà vẫn giữ nguyên cấu hình, bản sao lưu và khóa ghép đôi cũ.',
  },
  {
    q: 'Muốn gỡ Tiếng Việt để quay về nguyên bản tiếng Anh gốc thì làm sao?',
    a: 'Mở Launcher trên PC hoặc Android → bấm nút "Khôi phục gốc". Ứng dụng sẽ tự hoàn trả từ bản sao lưu SHA-256 hoặc tải lại tệp sạch chuẩn MD5 trực tiếp từ máy chủ chính thức của Yostar.',
  },
];

export function FaqSection() {
  const { ref, visible } = useScrollReveal<HTMLElement>(0.04);
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  return (
    <section
      id="faq"
      ref={ref}
      className={`ss-section ss-faq-section ss-reveal ${visible ? 'ss-reveal--visible' : ''}`}
    >
      <div className="ss-container">
        <div className="ss-section-head">
          <div className="ss-section-title-row">
            <span className="ss-accent-bar" aria-hidden="true" />
            <h2 className="ss-section-title">CÂU HỎI THƯỜNG GẶP</h2>
            <span className="ss-halftone-fill" aria-hidden="true" />
          </div>
          <p className="ss-section-sub">
            Giải đáp nhanh các thắc mắc phổ biến trong quá trình cài đặt và cập nhật game.
          </p>
        </div>

        <div className="ss-faq-index">
          {FAQ_ITEMS.map((item, idx) => {
            const open = openIndex === idx;
            const num = String(idx + 1).padStart(2, '0');
            return (
              <div
                key={idx}
                className={`ss-faq-row ss-reveal-item ${open ? 'ss-faq-row--open' : ''}`}
                style={{ transitionDelay: `${idx * 40}ms` }}
              >
                <button
                  type="button"
                  className="ss-faq-trigger"
                  aria-expanded={open}
                  onClick={() => setOpenIndex(open ? null : idx)}
                >
                  <span className="ss-faq-num" aria-hidden="true">
                    {num}
                  </span>
                  <span className="ss-faq-q">{item.q}</span>
                  <span
                    className={`ss-faq-plus ${open ? 'ss-faq-plus--open' : ''}`}
                    aria-hidden="true"
                  >
                    +
                  </span>
                </button>
                <div
                  className={`ss-collapse ${open ? 'ss-collapse--open' : ''}`}
                  aria-hidden={!open}
                >
                  <div className="ss-collapse-inner">
                    <div className="ss-faq-answer">{item.a}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
