import { useState, type ReactNode } from 'react';
import { PlatformIcon } from './PlatformIcon';
import { SectionHead } from './SectionHead';

type Tab = 'windows' | 'android';

/** A string is one paragraph; an array of strings is a numbered list of steps. */
type Answer = ReadonlyArray<string | readonly string[]>;

interface Item {
  id: string;
  q: string;
  a: Answer;
}

const DISCORD_URL = 'https://discord.gg/a7t5tEasu';

const WINDOWS: readonly Item[] = [
  {
    id: 'w-smartscreen',
    q: 'Windows hiện “Windows protected your PC”, có sao không?',
    a: [
      'Không sao cả. Đây là SmartScreen: Windows cảnh báo mọi phần mềm chưa mua chứng nhận ký số của Microsoft. Chứng nhận này khá đắt, mà dự án làm miễn phí nên không mua.',
      'Bấm More info, rồi bấm Run anyway là ứng dụng chạy. Chỉ làm vậy với file tải từ web này hoặc trang GitHub của dự án.',
    ],
  },
  {
    id: 'w-two-copies',
    q: 'Máy có cả bản Yostar lẫn bản Steam thì sao?',
    a: [
      'Dùng chung một ứng dụng là được. Bấm Dò tìm, ứng dụng sẽ thấy cả hai bản, bạn chọn bản muốn cài.',
      'Mỗi bản có bản sao lưu và nhật ký riêng, ứng dụng không bao giờ chép file từ bản này sang bản kia. Muốn Việt hóa cả hai thì cài lần lượt từng bản.',
    ],
  },
  {
    id: 'w-not-found',
    q: 'Bấm Dò tìm mà không thấy game?',
    a: [
      'Trước hết, hãy chắc là bạn đã mở game ít nhất một lần và chờ tải xong dữ liệu. Sau đó chọn thư mục game bằng tay, là thư mục có file StellaSora.exe.',
      'Chơi bằng Steam: chuột phải vào Stella Sora trong Thư viện → Manage → Browse local files, Windows sẽ mở đúng thư mục đó. Chơi bằng Yostar Launcher: mở thư mục bạn đã chọn khi cài game.',
    ],
  },
  {
    id: 'w-grey-button',
    q: 'Nút Cài Việt hóa bị xám, không bấm được?',
    a: [
      'Bấm dòng “Vì sao chưa cài được?” ngay dưới nút, ứng dụng sẽ nói đúng lý do kèm mã lỗi. Hay gặp nhất là:',
      [
        'Game vẫn đang mở: tắt hẳn game rồi thử lại.',
        'Chưa kết nối được GitHub, nơi chứa bản dịch: xem câu “Báo lỗi mạng, không tải được bản dịch”.',
        'Chưa chọn đúng thư mục game: xem câu “Bấm Dò tìm mà không thấy game”.',
      ],
    ],
  },
  {
    id: 'w-antivirus',
    q: 'Phần mềm diệt virus chặn hoặc xóa ứng dụng?',
    a: [
      'Để cài bản dịch, ứng dụng phải ghi file vào thư mục game. Một số phần mềm diệt virus, hoặc tính năng “Controlled folder access” của Windows, coi việc này là đáng ngờ và chặn lại. Khi đó ứng dụng báo E-CFA-BLOCKED hoặc E-FILE-DENIED.',
      'Cách sửa: thêm ứng dụng Việt hóa vào danh sách cho phép (Allow) của phần mềm đó, rồi bấm cài lại. Nếu file đã bị xóa, tải lại từ web này.',
    ],
  },
  {
    id: 'w-shortcut',
    q: 'Sao nên mở game bằng lối tắt “Chơi Stella VH”?',
    a: [
      'Trước khi mở game, lối tắt ngoài Desktop hỏi máy chủ Yostar xem game có sắp cập nhật không. Nếu có, nó nhắc bạn bấm Khôi phục gốc trước để game cập nhật không bị lỗi.',
      'Nếu bạn mở game thẳng từ Yostar Launcher hay Steam, ứng dụng không kịp nhắc. Lỡ xóa mất lối tắt thì cứ mở ứng dụng Việt hóa, nó sẽ hướng dẫn tạo lại.',
    ],
  },
  {
    id: 'w-space',
    q: 'Cần bao nhiêu dung lượng trống?',
    a: [
      'Nên chừa vài trăm MB trống ở ổ đĩa chứa game. Ứng dụng cần chỗ cho bản sao lưu file gốc và các gói tải về. Nếu ổ đầy, ứng dụng dừng lại và báo E-STORAGE trước khi động vào game, nên game không bị hỏng.',
    ],
  },
];

const ANDROID: readonly Item[] = [
  {
    id: 'a-devices',
    q: 'Điện thoại nào dùng được?',
    a: [
      'Máy chạy Android 11 đến 16, có cài Stella Sora bản Global (bản tiếng Anh). Không cần root, không cần máy tính.',
      'Điện thoại phải bắt được Wi-Fi, vì Gỡ lỗi không dây chỉ chạy khi có Wi-Fi. iPhone và iPad chưa dùng được, vì iOS không cho ứng dụng khác thay file của game.',
    ],
  },
  {
    id: 'a-wireless-debug',
    q: 'Gỡ lỗi không dây là gì, có nguy hiểm không?',
    a: [
      'Đây là tính năng có sẵn trong Android. Bình thường Android không cho app này đụng vào thư mục của app khác, và Gỡ lỗi không dây là cách được phép để app Việt hóa chép bản dịch vào thư mục game.',
      'Kết nối này chỉ nằm trong chính điện thoại của bạn, không gửi gì ra ngoài. App chỉ dùng nó lúc cài hoặc khôi phục, và tự tắt ngay khi xong việc.',
    ],
  },
  {
    id: 'a-banking',
    q: 'App có làm app ngân hàng, VNeID báo lỗi không?',
    a: [
      'Không. Từ bản v2.1.10, app không còn xin quyền Trợ năng hay Hiển thị nổi, và tự tắt Gỡ lỗi không dây ngay sau khi cài xong.',
      'Nếu một app ngân hàng vẫn báo lỗi, hãy vào Tùy chọn nhà phát triển xem Gỡ lỗi không dây và Gỡ lỗi USB đã tắt chưa. Một số app khó tính hơn thì cần tắt hẳn Tùy chọn nhà phát triển; lần cài sau bạn bật lại là được.',
    ],
  },
  {
    id: 'a-pair',
    q: 'Không ghép đôi được, hoặc không thấy chỗ nhập mã 6 số?',
    a: [
      'Làm đúng thứ tự sau, và nhập mã ngay khi nó vừa hiện, vì mỗi lần mở lại hộp ghép nối là mã đổi:',
      [
        'Mở app Việt hóa → bấm Bắt đầu ghép đôi.',
        'Vào Tùy chọn nhà phát triển → Gỡ lỗi không dây → chọn “Ghép nối thiết bị bằng mã ghép nối”.',
        'Kéo thanh thông báo xuống, nhập mã 6 số vào thông báo của app Việt hóa.',
      ],
      'Không thấy thông báo nào thì app chưa có quyền hiện thông báo (mã E-NOTIF-PERMISSION). Vào Cài đặt → Ứng dụng → app Việt hóa → Thông báo và bật lên. Trong lúc ghép, giữ nguyên mạng Wi-Fi.',
    ],
  },
  {
    id: 'a-oem',
    q: 'OPPO, Realme, Xiaomi kết nối được nhưng báo lỗi quyền E-ADB-PERM?',
    a: [
      'Vài hãng chặn thêm một lớp quyền nữa, nên app kết nối được nhưng không chép được file vào game.',
      'OPPO, Realme, OnePlus: kéo xuống cuối Tùy chọn nhà phát triển, bật “Tắt giám sát quyền”. Xiaomi, Redmi, POCO: bật “Gỡ lỗi USB (Cài đặt bảo mật)”, đồng ý cả 3 cảnh báo, rồi tắt và bật lại Gỡ lỗi không dây. Các hãng khác xem mục “Máy báo lỗi quyền?” trong phần Cài đặt ở trên.',
    ],
  },
  {
    id: 'a-no-game',
    q: 'App báo chưa tìm thấy game?',
    a: [
      'App chỉ hỗ trợ Stella Sora bản Global (tiếng Anh). Nếu máy bạn cài bản của khu vực khác, app sẽ báo E-GAME-WRONG-EDITION.',
      'Nếu đúng bản Global rồi mà vẫn báo (thường là E-GAME-NO-DATA), hãy mở game một lần và chờ tải hết dữ liệu tới màn hình đăng nhập. Game chưa tải dữ liệu thì chưa có thư mục để cài bản dịch vào.',
    ],
  },
  {
    id: 'a-battery',
    q: 'Đang cài thì bị dừng giữa chừng?',
    a: [
      'Nhiều máy tự dừng app chạy nền để tiết kiệm pin (mã E-OEM-BG-RESTRICT). Vào Cài đặt → Ứng dụng → app Việt hóa → Pin, chọn Không hạn chế, rồi bấm cài lại. Để màn hình sáng trong lúc cài cũng giúp ổn định hơn.',
      'Bị ngắt giữa chừng cũng đừng lo: lần mở sau, app tự phát hiện và đưa game về trạng thái an toàn trước khi làm tiếp.',
    ],
  },
  {
    id: 'a-update-app',
    q: 'Cập nhật app Việt hóa trên Android thế nào?',
    a: [
      'App tự báo khi có bản mới và tải giúp bạn. Lần đầu, Android sẽ hỏi có cho app “cài ứng dụng không rõ nguồn gốc” không, bấm Cho phép.',
      'Nếu app bị lỗi không mở được nữa, tải file APK mới trên web này rồi cài đè lên. Không cần gỡ bản cũ, cấu hình và khóa ghép đôi vẫn được giữ nguyên.',
    ],
  },
  {
    id: 'a-shortcut',
    q: 'Sao nên mở game bằng lối tắt “Chơi Stella VH”?',
    a: [
      'Lối tắt hỏi máy chủ Yostar trước khi vào game. Nếu game sắp cập nhật, nó nhắc bạn khôi phục gốc trước để game cập nhật không bị lỗi.',
      'Nếu bạn bấm biểu tượng game gốc, app không kịp nhắc gì cả. Mẹo nhỏ: đặt lối tắt ở chỗ cũ của biểu tượng game để khỏi bấm nhầm.',
    ],
  },
];

const COMMON: readonly Item[] = [
  {
    id: 'c-free',
    q: 'Bản Việt hóa có mất phí không?',
    a: [
      'Hoàn toàn miễn phí. Đây là dự án của người chơi làm cho người chơi, không bán gì và không trực thuộc Yostar.',
      'Nếu thấy ai bán lại bản này thì đừng mua. File chính thức chỉ có trên web này và trang GitHub của dự án.',
    ],
  },
  {
    id: 'c-ban',
    q: 'Dùng bản Việt hóa có bị khóa tài khoản không?',
    a: [
      'Bản Việt hóa chỉ thay chữ và hình ảnh hiển thị trong game, giống như thay một cuốn từ điển. Nó không sửa file chạy của game (.exe, .dll, APK), không động vào bộ nhớ hay chỉ số nhân vật, nên không can thiệp hệ thống chống gian lận AntiCheatExpert.',
      'Dù vậy, đây vẫn là bản không chính thức, dự án không thể bảo đảm thay Yostar. Bạn cân nhắc trước khi dùng nhé.',
    ],
  },
  {
    id: 'c-scope',
    q: 'Đã dịch những gì? Phần nào còn tiếng Anh?',
    a: [
      'Đã dịch: lời thoại cốt truyện chính, sự kiện và ngoại truyện; mô tả kỹ năng, Đĩa phù văn và vật phẩm; menu và hình ảnh có chữ.',
      'Còn tiếng Anh: tên kỹ năng và tên Tiềm năng (lý do ở câu ngay dưới), giọng lồng tiếng, và nội dung game vừa ra mà nhóm dịch chưa kịp làm. Phần mới được dịch dần và tự về qua các bản cập nhật.',
    ],
  },
  {
    id: 'c-en-names',
    q: 'Sao tên kỹ năng và tên Tiềm năng vẫn để tiếng Anh?',
    a: [
      'Khi bạn lưu Thiết lập sẵn Tiềm năng hay kế hoạch tự động thám hiểm, game gửi những cái tên này lên máy chủ. Máy chủ không nhận chữ có dấu và báo “Tên chứa ký tự không hợp lệ”.',
      'Vì vậy tên được giữ nguyên tiếng Anh, còn phần mô tả vẫn là tiếng Việt. Khi tự đặt tên trong game, bạn cũng nên gõ không dấu.',
    ],
  },
  {
    id: 'c-still-en',
    q: 'Cài xong vào game mà vẫn thấy tiếng Anh?',
    a: [
      'Thường là do game chưa tắt hẳn trong lúc cài. Tắt hẳn game rồi mở lại bằng lối tắt “Chơi Stella VH”.',
      'Nếu vẫn chưa được, mở ứng dụng Việt hóa xem có báo “đã cài” chưa. Chưa thì bấm cài lại; nếu ứng dụng báo lỗi, xem câu “Ứng dụng báo lỗi có mã E-…”.',
    ],
  },
  {
    id: 'c-auto-update',
    q: 'Có bản dịch mới thì phải lên web tải lại à?',
    a: [
      'Không cần. Mỗi lần mở, ứng dụng tự kiểm tra xem có bản dịch mới không. Có thì bấm Cập nhật là xong, cấu hình của bạn vẫn giữ nguyên.',
      'Bạn chỉ phải quay lại web khi chính ứng dụng bị hỏng, không mở được.',
    ],
  },
  {
    id: 'c-game-update',
    q: 'Game vừa có bản cập nhật thì làm gì?',
    a: [
      'Trước khi cập nhật, game kiểm tra lại từng file của nó. File đã Việt hóa khác bản gốc, nên phải trả về bản gốc trước thì game mới cập nhật suôn sẻ:',
      [
        'Mở ứng dụng Việt hóa, bấm Khôi phục gốc.',
        'Vào game, để game tải bản cập nhật như bình thường.',
        'Quay lại ứng dụng, bấm Cài Việt hóa.',
      ],
      'Nếu bản dịch cho phiên bản game mới chưa ra, ứng dụng sẽ báo cho bạn. Cứ chơi tiếng Anh vài hôm, có bản mới thì Bảng tin ở trên sẽ thông báo.',
    ],
  },
  {
    id: 'c-patch-failed',
    q: 'Game báo “Patch file verification failed” hoặc “Data check fail”?',
    a: [
      'Lỗi này xảy ra khi game tự cập nhật trong lúc vẫn còn bản Việt hóa. Mở ứng dụng Việt hóa và bấm Khôi phục gốc: ứng dụng tải lại đúng file gốc từ máy chủ Yostar, kiểm tra từng file rồi mới thay vào.',
      'Sau đó mở game cho cập nhật xong rồi mới cài lại Việt hóa. Lần sau, vào game bằng lối tắt “Chơi Stella VH” để được nhắc trước.',
    ],
  },
  {
    id: 'c-restore',
    q: 'Muốn quay về tiếng Anh gốc thì làm sao?',
    a: [
      'Mở ứng dụng, bấm Khôi phục gốc. Ứng dụng tải lại file gốc từ máy chủ Yostar và kiểm tra kỹ trước khi thay, nên game sạch như lúc mới cài. Nếu mất mạng giữa chừng, bấm lại sẽ làm tiếp phần còn thiếu.',
      'Muốn có tiếng Việt lại thì chỉ cần bấm Cài Việt hóa.',
    ],
  },
  {
    id: 'c-network',
    q: 'Báo lỗi mạng, không tải được bản dịch?',
    a: [
      'Bản dịch được tải từ GitHub. Một số mạng (Wi-Fi quán, trường, công ty) hoặc VPN, DNS riêng có thể chặn GitHub. Thử lần lượt:',
      [
        'Đổi sang mạng khác, ví dụ 4G hoặc Wi-Fi ở nhà.',
        'Tắt VPN và DNS riêng tư (trên Android, nằm trong phần cài đặt mạng).',
        'Trên máy tính: cho phép ứng dụng đi qua tường lửa hoặc phần mềm diệt virus.',
      ],
      'Nếu mã lỗi là E-HTTP-RATE thì GitHub đang giới hạn lượt tải. Đợi chừng một tiếng rồi thử lại.',
    ],
  },
  {
    id: 'c-error-code',
    q: 'Ứng dụng báo lỗi có mã E-… thì làm sao?',
    a: [
      'Mỗi lỗi có một mã riêng (ví dụ E-NET-DNS), kèm phần Cách xử lý ngay trong hộp thoại. Hãy đọc và làm theo trước.',
      'Nếu vẫn lỗi, bấm Sao chép mã lỗi rồi dán vào Discord của dự án. Báo cáo này không chứa mật khẩu, mã ghép đôi hay tên tài khoản máy của bạn.',
    ],
  },
  {
    id: 'c-safe',
    q: 'Làm sao biết ứng dụng an toàn?',
    a: [
      'Toàn bộ mã nguồn công khai trên GitHub (doubleD1302/AmeeVH), ai cũng đọc được. Mỗi file tải về đều có “dấu vân tay” SHA-256, ghi ở mục Thông tin file. Ứng dụng dùng dấu này để chắc file không bị ai sửa trên đường tải.',
      'Bạn cũng có thể nhờ ChatGPT, Gemini hay Claude đọc thử mã nguồn. Trong ứng dụng có sẵn hướng dẫn tự kiểm tra.',
    ],
  },
  {
    id: 'c-feedback',
    q: 'Thấy câu dịch sai hoặc muốn góp ý?',
    a: [
      'Vào Discord của dự án, gửi ảnh chụp màn hình câu thoại kèm góp ý của bạn. Các bản sửa được gom lại và phát hành trong những lần cập nhật sau; Bảng tin ở trên ghi lại từng lần như vậy.',
    ],
  },
];

const TABS: Record<Tab, { label: string; group: string; items: readonly Item[] }> = {
  windows: { label: 'Windows PC', group: 'Riêng cho Windows', items: WINDOWS },
  android: { label: 'Android', group: 'Riêng cho Android', items: ANDROID },
};

function renderAnswer(a: Answer): ReactNode {
  return a.map((part, i) =>
    typeof part === 'string' ? (
      <p key={i}>{part}</p>
    ) : (
      <ol key={i}>
        {part.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
    ),
  );
}

interface FaqProps {
  /** Picked from the visitor's device; the visitor can switch at any time. */
  defaultTab: Tab;
}

export function Faq({ defaultTab }: FaqProps) {
  const [tab, setTab] = useState<Tab>(defaultTab);
  const [open, setOpen] = useState<string | null>(TABS[defaultTab].items[0]?.id ?? null);
  const [nonce, setNonce] = useState(0);

  const groups = [
    { title: TABS[tab].group, items: TABS[tab].items },
    { title: 'Câu hỏi chung', items: COMMON },
  ];

  const pickTab = (t: Tab) => {
    if (t === tab) return;
    setTab(t);
    setOpen(TABS[t].items[0]?.id ?? null);
    setNonce((n) => n + 1);
  };

  let n = 0;
  return (
    <section id="faq" className="section section--faq">
      <div className="wrap faq">
        <div className="faq__side">
          <SectionHead
            ghost="FAQ"
            kicker="Hỏi đáp"
            title={<>Hay được hỏi.</>}
            lead={
              <>
                Chọn đúng máy bạn đang chơi. Chưa thấy câu của bạn? Hỏi trên{' '}
                <a href={DISCORD_URL} target="_blank" rel="noopener noreferrer" className="inline-link">
                  Discord
                </a>
                .
              </>
            }
          />
          <img src="./assets/chars/standee-firstlight-noya.webp" alt="" aria-hidden="true" className="faq__standee" loading="lazy" decoding="async" width={747} height={1080} />
        </div>

        <div className="faq__main">
          <div className="seg faq__seg" role="tablist" aria-label="Câu hỏi cho máy nào">
            {(['windows', 'android'] as const).map((t) => (
              <button key={t} type="button" role="tab" aria-selected={tab === t} className={`seg__btn ${tab === t ? 'is-on' : ''}`} onClick={() => pickTab(t)}>
                <PlatformIcon platform={t} size={t === 'windows' ? 15 : 17} />
                {TABS[t].label}
              </button>
            ))}
            <span className={`seg__thumb seg__thumb--${tab}`} aria-hidden="true" />
          </div>

          {/* keyed by tab so the list replays its entrance when the visitor switches */}
          <div className="faq__list" role="tabpanel" key={tab}>
            {groups.map((g) => (
              <div className="faq__group" key={g.title}>
                <h3 className="faq__group-title">{g.title}</h3>
                {g.items.map((it) => {
                  n += 1;
                  const num = n;
                  const isOpen = open === it.id;
                  return (
                    <details
                      key={it.id}
                      className="faq__item"
                      open={isOpen}
                      onToggle={(e) => {
                        const nowOpen = e.currentTarget.open;
                        if (nowOpen && open !== it.id) {
                          setOpen(it.id);
                          setNonce((x) => x + 1);
                        } else if (!nowOpen && open === it.id) {
                          setOpen(null);
                        }
                      }}
                    >
                      <summary>
                        <span className="faq__n" aria-hidden="true">
                          {String(num).padStart(2, '0')}
                        </span>
                        <span className="faq__q">{it.q}</span>
                        <span className="faq__icon" aria-hidden="true" />
                      </summary>
                      {/* remounted on every open so the "typing" beat replays */}
                      <div className={`faq__reply ${isOpen ? 'is-active' : ''}`} key={isOpen ? `open-${nonce}` : 'closed'}>
                        <img src="./assets/chars/tyrant-wink.png" alt="" aria-hidden="true" className="faq__avatar" loading="lazy" decoding="async" />
                        <div className="faq__bubbles">
                          <span className="faq__typing" aria-hidden="true">
                            <i />
                            <i />
                            <i />
                          </span>
                          <div className="faq__text">{renderAnswer(it.a)}</div>
                        </div>
                      </div>
                    </details>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
