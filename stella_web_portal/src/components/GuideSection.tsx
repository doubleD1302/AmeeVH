import { useCallback, useRef, useState } from 'react';
import { useScrollReveal, useSectionParallax } from '../hooks/useMotion';
import { GameIcon } from './GameIcon';
import { PlatformIcon } from './PlatformIcon';

interface GuideSectionProps {
  defaultTab: 'windows' | 'android';
}

interface GuideStep {
  num: string;
  title: string;
  bullets: string[];
  note?: string;
}

const WINDOWS_STEPS: GuideStep[] = [
  {
    num: '01',
    title: 'Mở game bản Global EN một lần rồi đóng hẳn game',
    bullets: [
      'Đảm bảo Stella Sora bản Global EN (trên Yostar Launcher hoặc Steam) đã tải đầy đủ tài nguyên vào màn hình chính ít nhất một lần.',
      'Thoát hoàn toàn khỏi game trước khi chạy bộ cài để tránh khóa tệp.',
    ],
  },
  {
    num: '02',
    title: 'Tải và khởi chạy Launcher Stella Sora Việt Hóa (.exe)',
    bullets: [
      'Bấm nút Tải cho Windows ở trên và mở tệp StellaSora-Windows_v*.exe vừa tải về (tệp chạy độc lập, không cần cài thêm Python hay công cụ ngoài).',
      'Nếu Windows SmartScreen hiện bảng xanh "Windows protected your PC", chọn "More info" (Thông tin thêm) → "Run anyway" (Vẫn chạy).',
    ],
    note: 'Bảng thông báo này xuất hiện do ứng dụng cộng đồng miễn phí không mua chứng thư số thương mại của Microsoft.',
  },
  {
    num: '03',
    title: 'Dò tìm thư mục game & bấm Cài Việt hóa',
    bullets: [
      'Trên màn hình Tổng quan, bấm "Dò tìm" để Launcher tự nhận diện thư mục chứa StellaSora.exe (hỗ trợ cả Yostar lẫn Steam).',
      'Bấm [ Cài Việt hóa ] — ứng dụng sẽ tự tạo bản sao lưu gốc, tải gói song song, đối chiếu mã SHA-256 và áp dụng bản dịch + gói ảnh UI.',
    ],
  },
  {
    num: '04',
    title: 'Vào game an toàn qua lối tắt "Chơi Stella VH"',
    bullets: [
      'Sử dụng lối tắt tròn "Chơi Stella VH" ngoài Desktop để Launcher kiểm tra nhanh bản cập nhật mới từ Yostar (0,2 giây) trước khi mở game, tránh lỗi lệch tệp khi game có bản vá mới.',
      'Tên kỹ năng và tên Tiềm năng được giữ tiếng Anh gốc (phần mô tả là Tiếng Việt đầy đủ) để tương thích máy chủ và dễ tra cứu đội hình.',
    ],
    note: 'Khi tự đặt tên Thiết lập sẵn Tiềm năng (Preset) trong game, hãy gõ không dấu để máy chủ chấp nhận lưu.',
  },
];

const ANDROID_STEPS: GuideStep[] = [
  {
    num: '01',
    title: 'Chuẩn bị điện thoại Android 11+ & mạng Wi-Fi',
    bullets: [
      'Cài và mở Stella Sora bản Global EN (com.YoStarEN.StellaSora) tải đủ dữ liệu một lần, sau đó vuốt đóng hẳn game khỏi đa nhiệm.',
      'Kết nối điện thoại vào mạng Wi-Fi (tính năng Gỡ lỗi không dây của Android yêu cầu Wi-Fi ở bước ghép nối, sau khi cài xong chơi bằng 4G/5G bình thường).',
    ],
  },
  {
    num: '02',
    title: 'Cài đặt ứng dụng Stella Sora Việt Hóa (.apk)',
    bullets: [
      'Tải tệp StellaSora-Android_v*.apk ở mục trên và mở để cài đặt.',
      'Cho phép quyền Thông báo khi ứng dụng hỏi để hiển thị khung nhập mã ghép đôi 6 số thuận tiện ngay trên thanh thông báo.',
    ],
  },
  {
    num: '03',
    title: 'Bật Tùy chọn nhà phát triển & Gỡ lỗi không dây',
    bullets: [
      'Mở Cài đặt điện thoại → Giới thiệu điện thoại (hoặc Thông tin phần mềm trên Samsung) → chạm 7 lần liên tiếp vào "Số bản dựng" (trên Xiaomi chạm 7 lần vào Phiên bản HyperOS / MIUI).',
      'Vào Tùy chọn nhà phát triển → bật "Gỡ lỗi không dây" (Wireless debugging) và chọn Cho phép trên mạng Wi-Fi hiện tại.',
    ],
  },
  {
    num: '04',
    title: 'Ghép đôi mã 6 số lần đầu (các lần sau chỉ cần 1 chạm)',
    bullets: [
      'Trong ứng dụng Việt hóa, mở mục Local ADB → bấm "Ghép đôi qua thông báo" để chuyển sang trang Gỡ lỗi không dây.',
      'Chạm dòng "Ghép đôi thiết bị bằng mã ghép nối" để hiện mã 6 số, sau đó kéo thanh thông báo xuống nhập 6 số vào ô trả lời (không bấm thoát làm đóng hộp thoại mã).',
    ],
    note: 'Chỉ cần ghép đôi 1 lần duy nhất. Ở các bản cập nhật sau, bạn chỉ việc bật Gỡ lỗi không dây rồi bấm "Kết nối nhanh".',
  },
  {
    num: '05',
    title: 'Cài Việt hóa & tạo lối tắt "Chơi Stella VH"',
    bullets: [
      'Quay lại màn hình Tổng quan, bấm [ Cài Việt hóa ] và chờ hoàn tất. Ứng dụng sẽ tự động tắt Gỡ lỗi không dây ngay sau khi cài để không ảnh hưởng app Ngân hàng hay VNeID.',
      'Tạo lối tắt tròn "Chơi Stella VH" ra màn hình chính điện thoại để mở game an toàn mỗi ngày (không cần quyền Trợ năng hay Hiển thị nổi).',
    ],
  },
];

const OEM_NOTES = [
  {
    oem: 'OPPO / Realme / OnePlus (ColorOS / OxygenOS)',
    tip: 'Trong Tùy chọn nhà phát triển, kéo xuống cuối cùng và BẬT dòng "Tắt giám sát quyền" (Disable permission monitoring), sau đó tắt rồi bật lại Gỡ lỗi không dây để tránh lỗi chặn ghi thư mục Android/data (E-ADB-PERM).',
  },
  {
    oem: 'Xiaomi / Redmi / POCO (HyperOS / MIUI)',
    tip: 'Trong Tùy chọn nhà phát triển, bật thêm "Gỡ lỗi USB (Cài đặt bảo mật)" và cho phép Thông báo nổi đối với ứng dụng Stella Sora Việt Hóa để nhập mã 6 số nhanh.',
  },
  {
    oem: 'Samsung Galaxy (One UI)',
    tip: 'Mục "Số hiệu bản tạo" nằm trong Cài đặt → Thông tin điện thoại → Thông tin phần mềm. Khi hiện mã 6 số, kéo thanh thông báo từ trên xuống để nhập mã hoặc dùng Chia đôi màn hình.',
  },
  {
    oem: 'Vivo / iQOO (FuntouchOS / OriginOS)',
    tip: 'Giữ kết nối Wi-Fi ổn định trong suốt 20 giây cài đặt và bật quyền hiển thị Thông báo cho ứng dụng để nhận ô nhập mã ghép đôi trực tiếp.',
  },
];

export function GuideSection({ defaultTab }: GuideSectionProps) {
  const { ref, visible } = useScrollReveal<HTMLElement>(0.04);
  const timelineRef = useRef<HTMLOListElement | null>(null);
  const [tab, setTab] = useState<'windows' | 'android'>(defaultTab);
  const [showOem, setShowOem] = useState(false);
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const steps = tab === 'windows' ? WINDOWS_STEPS : ANDROID_STEPS;

  const handleTimelineProgress = useCallback(
    (progress: number) => {
      const nextIdx = Math.min(steps.length - 1, Math.floor(progress * steps.length));
      setActiveStepIdx((prev) => (prev === nextIdx ? prev : nextIdx));
    },
    [steps.length]
  );

  useSectionParallax(timelineRef, handleTimelineProgress, tab);

  return (
    <section
      id="guide"
      ref={ref}
      className={`ss-section ss-guide-section ss-reveal ${visible ? 'ss-reveal--visible' : ''}`}
    >
      <div className="ss-container">
        <div className="ss-section-head">
          <div className="ss-section-title-row">
            <span className="ss-accent-bar" aria-hidden="true" />
            <h2 className="ss-section-title">HƯỚNG DẪN CÀI ĐẶT</h2>
            <span className="ss-halftone-fill" aria-hidden="true" />
          </div>
          <p className="ss-section-sub">
            Quy trình cài đặt an toàn, tự động sao lưu dữ liệu gốc cho từng nền tảng.
          </p>
        </div>

        <div
          className={`ss-pill-switch ${tab === 'android' ? 'ss-pill-switch--right' : ''}`}
          role="tablist"
          aria-label="Chọn nền tảng xem hướng dẫn"
        >
          <span className="ss-pill-switch-thumb" aria-hidden="true" />
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'windows'}
            className={`ss-pill-tab ${tab === 'windows' ? 'ss-pill-tab--active' : ''}`}
            onClick={() => setTab('windows')}
          >
            <PlatformIcon platform="windows" size={17} />
            <span>Windows PC</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'android'}
            className={`ss-pill-tab ${tab === 'android' ? 'ss-pill-tab--active' : ''}`}
            onClick={() => setTab('android')}
          >
            <PlatformIcon platform="android" size={19} />
            <span>Android</span>
          </button>
        </div>

        <ol key={tab} ref={timelineRef} className="ss-timeline ss-tab-fade" role="tabpanel">
          <span className="ss-timeline-rail" aria-hidden="true">
            <span className="ss-timeline-rail-fill" />
          </span>

          {steps.map((step, idx) => {
            const lit = idx <= activeStepIdx;
            return (
              <li
                key={step.num}
                className={`ss-timeline-row ss-reveal-item ${
                  lit ? 'ss-timeline-row--active' : ''
                }`}
                style={{ transitionDelay: `${idx * 60}ms` }}
              >
                <div className={`ss-step-ring ${lit ? 'ss-step-ring--active' : ''}`}>
                  <span>{step.num}</span>
                </div>
                <div className="ss-timeline-body">
                  <h3 className="ss-step-title">{step.title}</h3>
                  <ul className="ss-step-bullets">
                    {step.bullets.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                  {step.note && (
                    <p className="ss-step-note">
                      <strong>Lưu ý:</strong> {step.note}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>

        {tab === 'android' && (
          <div className="ss-oem-drawer">
            <button
              type="button"
              className="ss-oem-toggle"
              aria-expanded={showOem}
              onClick={() => setShowOem((v) => !v)}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                <GameIcon name="sparkle" size={16} />
                <span>Thiết lập quan trọng theo từng hãng máy: OPPO, Xiaomi, Samsung, Vivo</span>
              </span>
              <span className={`ss-chevron ${showOem ? 'ss-chevron--open' : ''}`}>▼</span>
            </button>

            <div
              className={`ss-collapse ${showOem ? 'ss-collapse--open' : ''}`}
              aria-hidden={!showOem}
            >
              <div className="ss-collapse-inner">
                <div className="ss-oem-ledger" aria-label="Lưu ý theo dòng máy Android">
                  {OEM_NOTES.map((item) => (
                    <div key={item.oem} className="ss-oem-entry">
                      <div className="ss-oem-name">{item.oem}</div>
                      <p className="ss-oem-tip">{item.tip}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="ss-star-ribbon ss-star-ribbon--wide">
          <img
            src="./assets/ui/star_cyan.png"
            alt=""
            aria-hidden="true"
            className="ss-star-ribbon-badge"
          />
          <span>
            Khi Stella Sora có bản cập nhật lớn từ Yostar / Steam, hãy mở Launcher bấm{' '}
            <strong>Khôi phục gốc</strong> (hoặc mở qua lối tắt <strong>Chơi Stella VH</strong> để
            ứng dụng tự nhắc nhở) trước khi cập nhật game.
          </span>
        </div>
      </div>
    </section>
  );
}
