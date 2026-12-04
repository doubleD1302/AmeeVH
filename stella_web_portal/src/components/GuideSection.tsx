import { useState } from 'react';
import { useScrollReveal } from '../hooks/useMotion';
import { PlatformIcon } from './PlatformIcon';

interface GuideSectionProps {
  defaultTab: 'windows' | 'android';
}

interface GuideStep {
  num: string;
  shortLabel: string;
  title: string;
  bullets: string[];
  note?: string;
}

const WINDOWS_STEPS: readonly GuideStep[] = [
  {
    num: 'Bước 01',
    shortLabel: 'Cập nhật game EN',
    title: 'Mở game Stella Sora bản Global EN một lần rồi thoát hoàn toàn',
    bullets: [
      'Đảm bảo Stella Sora trên Yostar Launcher hoặc Steam đã tải đầy đủ tài nguyên vào màn hình đăng nhập ít nhất một lần.',
      'Đóng hẳn trò chơi trước khi mở bộ cài Việt hóa để không bị khóa tệp tài nguyên.',
    ],
  },
  {
    num: 'Bước 02',
    shortLabel: 'Chạy Launcher .exe',
    title: 'Khởi chạy StellaSora-Windows_v*.exe',
    bullets: [
      'Mở trực tiếp tệp .exe vừa tải về (tệp di động độc lập, không cần cài thêm Python hay thư viện ngoài).',
      'Nếu Windows SmartScreen hiện bảng xanh "Windows protected your PC", chọn "More info" → "Run anyway" (Vẫn chạy).',
    ],
    note: 'Ứng dụng cộng đồng phi thương mại nên không mua chứng thư số EV trả phí của Microsoft.',
  },
  {
    num: 'Bước 03',
    shortLabel: 'Dò tìm & Cài đặt',
    title: 'Dò tìm thư mục game và bấm [ Cài Việt hóa ]',
    bullets: [
      'Bấm "Dò tìm" trên màn hình Tổng quan để ứng dụng tự nhận diện nơi chứa StellaSora.exe (nếu cài cả Yostar lẫn Steam, ứng dụng sẽ cho bạn chọn đúng bản đang chơi).',
      'Bấm [ Cài Việt hóa ] — ứng dụng tự tạo bản sao lưu SHA-256, tải gói dữ liệu song song và áp dụng bản dịch + ảnh UI.',
    ],
  },
  {
    num: 'Bước 04',
    shortLabel: 'Mở qua Chơi Stella VH',
    title: 'Vào game an toàn bằng lối tắt "Chơi Stella VH"',
    bullets: [
      'Mở game qua biểu tượng "Chơi Stella VH" ngoài màn hình Desktop để Launcher kiểm tra máy chủ Yostar trong 0,2 giây trước mỗi lần chơi.',
      'Khi game gốc có bản cập nhật lớn mới, Launcher sẽ nhắc bạn bấm "Khôi phục gốc" trước khi cập nhật để không bao giờ gặp lỗi kiểm tra tệp.',
    ],
  },
];

const ANDROID_STEPS: readonly GuideStep[] = [
  {
    num: 'Bước 01',
    shortLabel: 'Mở game Global EN',
    title: 'Tải đầy đủ dữ liệu trong game Stella Sora Global EN rồi đóng hẳn game',
    bullets: [
      'Mở Stella Sora (com.YoStarEN.StellaSora) tải xong tài nguyên lần đầu tới sảnh đăng nhập, sau đó vuốt đóng hoàn toàn game.',
      'Đảm bảo điện thoại đang kết nối mạng Wi-Fi ổn định (cần Wi-Fi để hệ thống Android cho phép Gỡ lỗi không dây).',
    ],
  },
  {
    num: 'Bước 02',
    shortLabel: 'Bật Gỡ lỗi không dây',
    title: 'Bật Tùy chọn nhà phát triển & Gỡ lỗi không dây (Wireless Debugging)',
    bullets: [
      'Vào Cài đặt → Giới thiệu điện thoại → chạm 7 lần liên tiếp vào "Số bản dựng" (hoặc Phiên bản OS) để mở Tùy chọn nhà phát triển.',
      'Vào Tùy chọn nhà phát triển → bật "Gỡ lỗi không dây" (Wireless debugging) và chọn "Cho phép" đối với mạng Wi-Fi hiện tại.',
    ],
  },
  {
    num: 'Bước 03',
    shortLabel: 'Ghép đôi mã 6 số',
    title: 'Ghép đôi Local ADB ngay trên thanh thông báo (chỉ làm lần đầu)',
    bullets: [
      'Mở ứng dụng Stella Sora Việt Hóa vừa cài → bấm "Bắt đầu ghép đôi" rồi mở màn hình Gỡ lỗi không dây → chọn "Ghép nối thiết bị bằng mã ghép nối".',
      'Nhập Mã ghép nối 6 chữ số ngay trên khung thông báo nổi của ứng dụng Việt Hóa.',
    ],
    note: 'Từ lần cập nhật sau, ứng dụng tự nhớ khóa ghép đôi — bạn chỉ cần bật công tắc Gỡ lỗi không dây là kết nối ngay.',
  },
  {
    num: 'Bước 04',
    shortLabel: 'Cài đặt Việt hóa',
    title: 'Bấm [ Cài đặt / Cập nhật Việt Hóa ] và chờ hoàn tất 100%',
    bullets: [
      'Ứng dụng sẽ tự tải gói dữ liệu cốt truyện, kỹ năng, đĩa nhạc và gói ảnh UI Android, đối chiếu mã SHA-256 và chép vào thư mục dữ liệu game.',
      'Ngay sau khi cài xong, ứng dụng mặc định tự động tắt Gỡ lỗi không dây để các ứng dụng Ngân hàng, ví điện tử và VNeID hoạt động bình thường.',
    ],
  },
  {
    num: 'Bước 05',
    shortLabel: 'Tạo lối tắt tròn',
    title: 'Ghim lối tắt tròn "Chơi Stella VH" ra màn hình chính',
    bullets: [
      'Bấm "Tạo lối tắt Chơi Stella VH" trong ứng dụng để đặt biểu tượng tròn ra màn hình chính điện thoại.',
      'Mở game từ lối tắt này mỗi ngày để tự động kiểm tra cập nhật máy chủ Yostar trước khi vào game.',
    ],
  },
];

const OEM_NOTES = [
  {
    brand: 'OPPO · Realme · OnePlus (ColorOS / OxygenOS)',
    steps:
      'Kéo xuống cuối cùng của "Tùy chọn nhà phát triển" → BẬT mục "Tắt giám sát quyền" (Disable permission monitoring) để không bị báo lỗi quyền E-ADB-PERM khi ghi dữ liệu.',
  },
  {
    brand: 'Xiaomi · Redmi · POCO (HyperOS / MIUI)',
    steps:
      'Trong "Tùy chọn nhà phát triển", ngoài Gỡ lỗi không dây cần BẬT thêm "Gỡ lỗi USB (Cài đặt bảo mật)" — chấp nhận 3 cảnh báo đếm ngược, sau đó tắt rồi bật lại Gỡ lỗi không dây.',
  },
  {
    brand: 'Samsung Galaxy (One UI 6 / 7)',
    steps:
      'Nếu mục Gỡ lỗi không dây bị mờ không bật được, hãy vào Cài đặt → Bảo mật và quyền riêng tư → Trình tự động chặn (Auto Blocker) → Tạm tắt trong lúc cài đặt.',
  },
  {
    brand: 'Vivo · iQOO (OriginOS / FuntouchOS)',
    steps:
      'Trong "Tùy chọn nhà phát triển", bật "Gỡ lỗi không dây" và bật thêm mục "Cho phép sửa đổi quyền qua ADB" (nếu máy có hiển thị) trước khi bấm Cài đặt.',
  },
] as const;

export function GuideSection({ defaultTab }: GuideSectionProps) {
  const { ref, visible } = useScrollReveal<HTMLElement>(0.04);
  const [tab, setTab] = useState<'windows' | 'android'>(defaultTab);
  const [oemOpen, setOemOpen] = useState(defaultTab === 'android');

  const steps = tab === 'windows' ? WINDOWS_STEPS : ANDROID_STEPS;

  return (
    <section
      id="guide"
      ref={ref}
      className={`ss-section ss-reveal ${visible ? 'ss-reveal--visible' : ''}`}
    >
      <div className="ss-container">
        <div className="ss-section-head">
          <div className="ss-ribbon-bar">
            <div className="ss-ribbon-tag">
              <img
                src="./assets/game/icon_handbook.png"
                alt=""
                aria-hidden="true"
                className="ss-ribbon-icon"
              />
              <h2 className="ss-ribbon-title">Cẩm Nang Cài Đặt Chi Tiết</h2>
            </div>
            <div className="ss-ribbon-halftone" aria-hidden="true" />
            <img
              src="./assets/game/runes_blue.png"
              alt=""
              aria-hidden="true"
              className="ss-ribbon-runes"
            />
          </div>
          <p className="ss-section-sub">
            Quy trình cài đặt chuẩn an toàn cho từng nền tảng — tự sao lưu dữ liệu gốc và cập nhật trực tiếp không cần tải lại từ đầu.
          </p>
        </div>

        <div className="ss-porcelain-window">
          <div className="ss-window-bar">
            <div className="ss-window-bar-halftone" aria-hidden="true" />
            <div className="ss-window-bar-left">
              <img
                src="./assets/game/icon_handbook.png"
                alt=""
                aria-hidden="true"
                className="ss-window-bar-icon"
              />
              <span className="ss-window-bar-title">
                Hướng dẫn sử dụng · {tab === 'windows' ? 'Windows PC (4 bước)' : 'Android Local ADB (5 bước)'}
              </span>
            </div>
            <img
              src="./assets/game/window_controls_runic.png"
              alt=""
              aria-hidden="true"
              className="ss-window-chrome-img"
            />
          </div>

          <div className="ss-guide-tabs-row">
            <div className="ss-capsule-tabs" role="tablist" aria-label="Chọn nền tảng hướng dẫn">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'windows'}
                className={`ss-capsule-tab ${tab === 'windows' ? 'ss-capsule-tab--active' : ''}`}
                onClick={() => setTab('windows')}
              >
                <PlatformIcon platform="windows" size={16} />
                <span>Windows PC (Yostar &amp; Steam)</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'android'}
                className={`ss-capsule-tab ${tab === 'android' ? 'ss-capsule-tab--active' : ''}`}
                onClick={() => {
                  setTab('android');
                  setOemOpen(true);
                }}
              >
                <PlatformIcon platform="android" size={18} />
                <span>Android (Wi-Fi Local ADB)</span>
              </button>
            </div>

            <div className="ss-guide-helper-chip">
              <img src="./assets/chars/tyrant-magnifier.png" alt="Ma Vương hướng dẫn" />
              <span>Không can thiệp tệp thực thi (.exe / .dll / APK)</span>
            </div>
          </div>

          {/* Stepper overview strip */}
          <div className="ss-guide-stepper" aria-hidden="true">
            {steps.map((s, idx) => (
              <div key={s.num} style={{ display: 'contents' }}>
                <div className="ss-stepper-node">
                  <span className="ss-stepper-num">{idx + 1}</span>
                  <span>{s.shortLabel}</span>
                </div>
                {idx < steps.length - 1 && <span className="ss-stepper-line" />}
              </div>
            ))}
          </div>

          <div className="ss-guide-table" role="tabpanel">
            {steps.map((step) => (
              <div key={step.num} className="ss-guide-row">
                <span className="ss-guide-step-badge">{step.num}</span>
                <div>
                  <h3 className="ss-guide-step-title">{step.title}</h3>
                  <ul className="ss-guide-bullets">
                    {step.bullets.map((b, idx) => (
                      <li key={idx}>{b}</li>
                    ))}
                  </ul>
                  {step.note && <div className="ss-guide-note">{step.note}</div>}
                </div>
              </div>
            ))}
          </div>

          {/* OEM Troubleshooting Accordion */}
          <div className="ss-oem-box">
            <button
              type="button"
              className="ss-oem-trigger"
              aria-expanded={oemOpen}
              onClick={() => setOemOpen((v) => !v)}
            >
              <span className="ss-oem-trigger-left">
                <img src="./assets/game/icon_repair_navy.png" alt="" aria-hidden="true" />
                <span>Thiết lập quan trọng theo từng hãng điện thoại: OPPO, Xiaomi, Samsung, Vivo</span>
              </span>
              <span>{oemOpen ? '▲' : '▼'}</span>
            </button>

            {oemOpen && (
              <div className="ss-oem-grid">
                {OEM_NOTES.map((item) => (
                  <div key={item.brand} className="ss-oem-card">
                    <h4 className="ss-oem-brand">{item.brand}</h4>
                    <p className="ss-oem-steps">{item.steps}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
