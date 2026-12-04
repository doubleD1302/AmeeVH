import { useState, type CSSProperties } from 'react';
import { PlatformIcon } from './PlatformIcon';
import { SectionHead } from './SectionHead';

interface GuideProps {
  defaultTab: 'windows' | 'android';
}

interface Step {
  title: string;
  body: string[];
  note?: string;
}

const WINDOWS: readonly Step[] = [
  {
    title: 'Mở game một lần, rồi tắt hẳn',
    body: [
      'Vào Stella Sora như mọi khi (bằng Yostar Launcher hoặc Steam) và đợi game tải xong dữ liệu. Thấy màn hình đăng nhập là được.',
      'Tắt hẳn game trước khi cài, để Windows không khóa file của game.',
    ],
  },
  {
    title: 'Mở file vừa tải về',
    body: [
      'File có tên dạng StellaSora-Windows_v….exe. Mở là chạy, không phải cài thêm gì.',
      'Nếu Windows hiện màn hình xanh “Windows protected your PC”: bấm More info, rồi bấm Run anyway.',
    ],
    note: 'Cảnh báo này hiện ra vì dự án làm miễn phí nên không mua chứng nhận ký số của Microsoft. Toàn bộ mã nguồn công khai trên GitHub, ai cũng kiểm tra được.',
  },
  {
    title: 'Bấm Dò tìm, rồi bấm Cài Việt hóa',
    body: [
      'Ứng dụng tự tìm game trên máy. Nếu bạn có cả bản Yostar lẫn bản Steam, hãy chọn bản bạn hay chơi.',
      'Bấm Cài Việt hóa và chờ thanh tiến trình chạy hết. Ứng dụng cất bản gốc, tải bản dịch, kiểm tra từng file còn nguyên vẹn rồi mới chép vào game.',
    ],
  },
  {
    title: 'Từ giờ, vào game bằng lối tắt “Chơi Stella VH”',
    body: [
      'Lối tắt này nằm ngoài Desktop. Mỗi lần bạn mở game, nó hỏi máy chủ Yostar xem game có sắp cập nhật không.',
      'Khi game có bản cập nhật lớn, ứng dụng nhắc bạn bấm Khôi phục gốc trước để game cập nhật trơn tru. Cập nhật xong, bấm Cài Việt hóa lại là có tiếng Việt.',
    ],
  },
];

const ANDROID: readonly Step[] = [
  {
    title: 'Mở game, tải đủ dữ liệu rồi tắt hẳn',
    body: [
      'Vào Stella Sora bản Global, đợi game tải dữ liệu tới màn hình đăng nhập, rồi vuốt tắt game khỏi danh sách ứng dụng gần đây.',
      'Nhớ bật Wi-Fi: Android chỉ cho dùng Gỡ lỗi không dây khi điện thoại đang kết nối Wi-Fi.',
    ],
  },
  {
    title: 'Bật Gỡ lỗi không dây',
    body: [
      'Vào Cài đặt → Giới thiệu điện thoại (có máy ghi là Thông tin phần mềm) → chạm liên tục 7 lần vào “Số bản dựng” cho tới khi máy báo bạn đã là nhà phát triển.',
      'Quay lại Cài đặt, mở Tùy chọn nhà phát triển → bật “Gỡ lỗi không dây” → bấm Cho phép với mạng Wi-Fi đang dùng.',
    ],
    note: 'Nghe thì có vẻ “kỹ thuật” nhưng đây là tính năng có sẵn của Android, giúp app chép bản dịch vào thư mục game. App Việt hóa tự tắt nó khi xong việc.',
  },
  {
    title: 'Ghép đôi bằng mã 6 số (chỉ lần đầu)',
    body: [
      'Mở app Việt hóa → bấm Bắt đầu ghép đôi. Sau đó, trong mục Gỡ lỗi không dây, chọn “Ghép nối thiết bị bằng mã ghép nối”.',
      'Điện thoại hiện một mã 6 số. Kéo thanh thông báo xuống và nhập mã đó vào thông báo của app Việt hóa.',
    ],
    note: 'Từ lần sau app đã nhớ, bạn chỉ cần bật lại công tắc Gỡ lỗi không dây.',
  },
  {
    title: 'Bấm Cài đặt / Cập nhật Việt hóa',
    body: [
      'App tải bản dịch cốt truyện, kỹ năng, Đĩa phù văn và hình ảnh, kiểm tra từng file còn nguyên vẹn rồi chép vào game.',
      'Xong việc, app tự tắt Gỡ lỗi không dây, nên app ngân hàng, ví điện tử và VNeID vẫn dùng bình thường.',
    ],
  },
  {
    title: 'Ghim lối tắt “Chơi Stella VH”',
    body: [
      'Bấm “Tạo lối tắt Chơi Stella VH” để đặt biểu tượng ra màn hình chính.',
      'Từ nay hãy mở game bằng lối tắt này thay cho biểu tượng game gốc, để app kịp kiểm tra bản cập nhật của game trước khi vào.',
    ],
  },
];

const OEM = [
  {
    brand: 'OPPO · Realme · OnePlus',
    fix: 'Kéo xuống cuối Tùy chọn nhà phát triển, bật “Tắt giám sát quyền” (Disable permission monitoring). Không bật thì app sẽ báo lỗi E-ADB-PERM.',
  },
  {
    brand: 'Xiaomi · Redmi · POCO',
    fix: 'Bật thêm “Gỡ lỗi USB (Cài đặt bảo mật)” và đồng ý cả 3 cảnh báo (máy có thể đòi đăng nhập tài khoản Mi và lắp SIM). Sau đó tắt rồi bật lại Gỡ lỗi không dây.',
  },
  {
    brand: 'Samsung Galaxy',
    fix: 'Nếu công tắc Gỡ lỗi không dây bị mờ: vào Cài đặt → Bảo mật và quyền riêng tư → Trình tự động chặn, tạm tắt trong lúc cài rồi bật lại sau.',
  },
  {
    brand: 'Vivo · iQOO',
    fix: 'Nếu Tùy chọn nhà phát triển có mục “Cho phép sửa đổi quyền qua ADB”, hãy bật nó trước khi bấm Cài đặt.',
  },
] as const;

export function Guide({ defaultTab }: GuideProps) {
  const [tab, setTab] = useState<'windows' | 'android'>(defaultTab);
  const steps = tab === 'windows' ? WINDOWS : ANDROID;

  return (
    <section id="guide" className="section section--guide">
      <div className="wrap">
        <SectionHead
          ghost="GUIDE"
          kicker="Cài đặt"
          title={<>Vài phút là xong.</>}
          lead={<>Làm lần lượt từng bước bên dưới. Ứng dụng luôn cất bản gốc trước khi cài, nên bạn quay về tiếng Anh lúc nào cũng được.</>}
        />

        <div className="seg" role="tablist" aria-label="Chọn nền tảng" data-reveal>
          {(['windows', 'android'] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              className={`seg__btn ${tab === t ? 'is-on' : ''}`}
              onClick={() => setTab(t)}
            >
              <PlatformIcon platform={t} size={t === 'windows' ? 15 : 17} />
              {t === 'windows' ? 'Windows PC' : 'Android'}
            </button>
          ))}
          <span className={`seg__thumb seg__thumb--${tab}`} aria-hidden="true" />
        </div>

        <div className="route">
          <div className="route__track" aria-hidden="true">
            <span className="route__fill" />
            <span className="route__comet" />
          </div>
          <ol className="steps" role="tabpanel" key={tab}>
            {steps.map((s, i) => {
              const n = String(i + 1).padStart(2, '0');
              return (
                <li className="step" key={s.title} style={{ '--i': i } as CSSProperties}>
                  <span className="step__num">
                    {n}
                    <b aria-hidden="true">{n}</b>
                  </span>
                  <div className="step__body">
                    <h3 className="step__title">{s.title}</h3>
                    {s.body.map((b) => (
                      <p key={b}>{b}</p>
                    ))}
                    {s.note && <p className="step__note">{s.note}</p>}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>

        {tab === 'android' && (
          <div className="oem">
            <img src="./assets/chars/tyrant-magnifier.png" alt="" className="oem__mascot" width={158} height={240} loading="lazy" />
            <div className="oem__content">
              <h3 className="oem__title">Máy báo lỗi quyền? Xem cách sửa theo hãng</h3>
              {OEM.map((o) => (
                <details key={o.brand} className="oem__item">
                  <summary>{o.brand}</summary>
                  <p>{o.fix}</p>
                </details>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
