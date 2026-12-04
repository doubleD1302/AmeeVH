import { useMemo, useState, type CSSProperties } from 'react';
import { useCountUp, useInView } from '../hooks/useMotion';
import {
  DEFAULT_STELLA_STATS,
  formatBytes,
  formatViDateTime,
  formatViNumber,
} from '../services/githubSync';
import type { PlatformArtifact, PortalReleaseData, StellaProgressStats, SyncState } from '../types/release';
import { PlatformIcon } from './PlatformIcon';
import { SectionHead } from './SectionHead';

interface DownloadsProps {
  syncState: SyncState;
  visitorPlatform: 'windows' | 'android' | 'other';
}

interface PlatformMeta {
  os: 'windows' | 'android';
  code: string;
  name: string;
  req: string;
  art: string;
  gate: string;
  points: string[];
}

const META: Record<'windows' | 'android', PlatformMeta> = {
  windows: {
    os: 'windows',
    code: 'PC',
    name: 'Windows PC',
    req: 'Windows 10 hoặc 11 · chỉ một file, mở là chạy',
    art: './assets/art/stage-pc-maptable.webp',
    gate: 'Yostar & Steam',
    points: [
      'Tự tìm game trên máy, dù bạn chơi bằng Yostar Launcher hay Steam.',
      'Cất sẵn bản gốc trước khi cài. Muốn về tiếng Anh chỉ cần bấm “Khôi phục gốc”.',
      'Lối tắt “Chơi Stella VH” ngoài Desktop nhắc bạn khi game sắp cập nhật.',
    ],
  },
  android: {
    os: 'android',
    code: 'APK',
    name: 'Android',
    req: 'Android 11 đến 16 · dành cho Stella Sora bản Global (tiếng Anh)',
    art: './assets/art/stage-android-breeze.webp',
    gate: 'Global EN',
    points: [
      'Cài ngay trên điện thoại, không cần máy tính, không cần root.',
      'Không xin quyền nhạy cảm. Cài xong app tự tắt Gỡ lỗi không dây, nên app ngân hàng và VNeID vẫn chạy bình thường.',
      'Ghim lối tắt “Chơi Stella VH” ra màn hình chính để vào game đúng cách.',
    ],
  },
};

/** Decorative barcode drawn from real bytes (the file's SHA-256), so every build prints its own. */
function Barcode({ seed, className }: { seed: string; className?: string }) {
  const bars = useMemo(() => {
    const hex = (seed.replace(/[^0-9a-f]/gi, '') || 'a3f19c07be4d2865').toLowerCase().slice(0, 48);
    const out: Array<{ x: number; w: number }> = [];
    let x = 0;
    for (const ch of hex) {
      const v = parseInt(ch, 16);
      const w = 1 + (v & 3);
      out.push({ x, w });
      x += w + 1 + ((v >> 2) & 1);
    }
    return { out, width: x };
  }, [seed]);
  return (
    <svg className={className} viewBox={`0 0 ${bars.width} 40`} preserveAspectRatio="none" aria-hidden="true">
      {bars.out.map((b) => (
        <rect key={b.x} x={b.x} y="0" width={b.w} height="40" />
      ))}
    </svg>
  );
}

function FileDetails({ artifact }: { artifact: PlatformArtifact }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if (!artifact.sha256) return;
    try {
      await navigator.clipboard.writeText(artifact.sha256);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard blocked */
    }
  };

  return (
    <details className="filed">
      <summary>Thông tin file (dành cho người rành máy)</summary>
      <dl className="filed__list">
        <div>
          <dt>Tệp</dt>
          <dd className="mono">{artifact.fileName}</dd>
        </div>
        <div>
          <dt>Cập nhật</dt>
          <dd>{formatViDateTime(artifact.updatedAt)}</dd>
        </div>
        {artifact.sha256 && (
          <div>
            <dt>SHA-256</dt>
            <dd className="mono filed__hash">
              <span>{artifact.sha256}</span>
              <button type="button" onClick={() => void copy()} className="filed__copy">
                {copied ? 'Đã chép' : 'Chép'}
              </button>
            </dd>
          </div>
        )}
      </dl>
      {artifact.supplementalPacks.length > 0 && (
        <div className="filed__packs">
          <p>Các gói riêng lẻ. Bạn không cần tải, ứng dụng tự lo; chỉ dùng khi phải cài lúc không có mạng:</p>
          <ul>
            {artifact.supplementalPacks.map((p) => (
              <li key={p.fileName}>
                <a href={p.downloadUrl} download={p.fileName}>
                  {p.label}
                </a>
                <span>{formatBytes(p.size)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </details>
  );
}

function Ticket({
  meta,
  artifact,
  mine,
  index,
}: {
  meta: PlatformMeta;
  artifact: PlatformArtifact | undefined;
  mine: boolean;
  index: number;
}) {
  const sha = artifact?.sha256 ?? '';
  return (
    <article
      className={`ticket ticket--${meta.os} ${mine ? 'is-mine' : ''} ${index % 2 ? 'ticket--alt' : ''}`}
      data-reveal
    >
      <div className="ticket__art" aria-hidden="true">
        <img src={meta.art} alt="" loading="lazy" decoding="async" width={1439} height={1020} />
        <span className="ticket__code">{meta.code}</span>
        {mine && <span className="ticket__stamp">Máy bạn đang dùng</span>}
      </div>

      <div className="ticket__main">
        <p className="ticket__kicker">
          <PlatformIcon platform={meta.os} size={meta.os === 'windows' ? 14 : 16} />
          Vé Hành trình · Lục địa Nova
        </p>
        <h3 className="ticket__name">{meta.name}</h3>
        <p className="ticket__req">{meta.req}</p>
        <ul className="ticket__points">
          {meta.points.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
        {artifact && <FileDetails artifact={artifact} />}
      </div>

      <div className="ticket__stub">
        <dl className="ticket__facts">
          <div className="ticket__fact ticket__fact--wide">
            <dt>Phiên bản</dt>
            <dd className="ticket__ver">{artifact ? artifact.version : '…'}</dd>
          </div>
          <div className="ticket__fact">
            <dt>Dung lượng</dt>
            <dd>{artifact ? formatBytes(artifact.size) : '…'}</dd>
          </div>
          <div className="ticket__fact">
            <dt>{artifact?.versionCode ? 'Mã bản' : 'Dành cho'}</dt>
            <dd>{artifact?.versionCode ?? meta.gate}</dd>
          </div>
        </dl>

        {artifact ? (
          <a href={artifact.downloadUrl} download={artifact.fileName} className={`btn ${mine ? 'btn--primary' : 'btn--dark'} btn--block ticket__btn`}>
            <PlatformIcon platform={meta.os} size={18} />
            <span className="btn__text">
              <span className="btn__main">Tải về máy</span>
            </span>
            <span className="ticket__arrow" aria-hidden="true">
              ↓
            </span>
          </a>
        ) : (
          <span className="btn btn--dark btn--block is-loading">Đang lấy bản mới nhất…</span>
        )}

        <div className="ticket__scan" title={sha ? `SHA-256 ${sha}` : undefined}>
          <Barcode seed={sha} className="ticket__barcode" />
          <span className="ticket__sha mono">{sha ? `SHA ${sha.slice(0, 8)}…${sha.slice(-6)}` : 'SHA-256 · đang lấy'}</span>
        </div>
      </div>
    </article>
  );
}

function shortDay(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);
}

/** The localisation numbers, printed as a baggage manifest that feeds out of a slot. */
function Manifest({ data, stats }: { data: PortalReleaseData | null; stats: StellaProgressStats }) {
  const { ref, inView } = useInView<HTMLDivElement>();
  const total = useCountUp(stats.totalStrings, inView, 1700);
  const story = useCountUp(stats.storyDialogues, inView, 1500);
  const table = useCountUp(stats.tableStrings, inView, 1500);
  const tex = useCountUp(stats.texturesPatched, inView, 1300);
  const bundles = useCountUp(stats.bundlesPatched, inView, 1100);
  const storyPct = stats.totalStrings > 0 ? Math.round((stats.storyDialogues / stats.totalStrings) * 100) : 45;
  const ver = data?.displayVersion ?? '2.1.10';

  const rows = [
    { l: 'Câu thoại cốt truyện', s: 'chương chính, sự kiện, ngoại truyện, hẹn hò', v: story },
    { l: 'Chữ trong game', s: 'kỹ năng, Đĩa phù văn, vật phẩm, menu', v: table },
    { l: 'Hình ảnh vẽ lại chữ', s: 'nút bấm, banner, tiêu đề', v: tex },
    { l: 'Gói hình ảnh', s: 'dùng chung cho PC và Android', v: bundles },
  ];

  return (
    <div className={`manifest ${inView ? 'is-in' : ''}`} ref={ref}>
      <div className="manifest__intro">
        <p className="manifest__kicker">Trong gói có gì</p>
        <h3 className="manifest__title">
          Hành lý của
          <br />
          chuyến v{ver}.
        </h3>
        <p className="manifest__lead">
          Gần {Math.round(stats.totalStrings / 1000)} nghìn dòng chữ đã sang tiếng Việt. Cứ 100 dòng thì {storyPct} dòng là lời
          thoại cốt truyện, phần còn lại là tên gọi, mô tả và chữ trên menu.
        </p>
        <div className="manifest__split" style={{ '--story': storyPct / 100 } as CSSProperties} aria-hidden="true">
          <span className="manifest__split-story" />
          <span className="manifest__split-table" />
        </div>
        <p className="manifest__legend">
          <span>
            <i className="dot dot--story" /> Cốt truyện {storyPct}%
          </span>
          <span>
            <i className="dot dot--table" /> Menu &amp; mô tả {100 - storyPct}%
          </span>
        </p>
      </div>

      <div className="receipt">
        <div className="receipt__slot" aria-hidden="true" />
        <div className="receipt__window">
          <div className="receipt__paper">
            <header className="receipt__head">
              <span className="receipt__brand">Stella Sora · Việt Hóa</span>
              <strong>Bản kê hành lý</strong>
              <span>
                Chuyến v{ver} · khớp game {stats.clientGameVersion} Global EN
              </span>
            </header>

            <ul className="receipt__rows">
              {rows.map((r) => (
                <li key={r.l}>
                  <span className="receipt__label">
                    {r.l}
                    <small>{r.s}</small>
                  </span>
                  <span className="receipt__lead" aria-hidden="true" />
                  <span className="receipt__num">{formatViNumber(r.v)}</span>
                </li>
              ))}
            </ul>

            <div className="receipt__total">
              <span>Tổng số dòng tiếng Việt</span>
              <strong>{formatViNumber(total)}</strong>
            </div>

            <dl className="receipt__meta">
              <div>
                <dt>Windows</dt>
                <dd>
                  v{data?.windows.version ?? '…'} · {shortDay(data?.windows.updatedAt)}
                </dd>
              </div>
              <div>
                <dt>Android</dt>
                <dd>
                  v{data?.android.version ?? '…'}
                  {data?.android.versionCode ? ` · mã ${data.android.versionCode}` : ''}
                </dd>
              </div>
              <div>
                <dt>Bản dịch mới nhất</dt>
                <dd>{shortDay(data?.lastUpdatedAt)}</dd>
              </div>
            </dl>

            <footer className="receipt__foot">
              <Barcode seed={data?.windows.sha256 ?? ''} className="receipt__barcode" />
              <span>Cảm ơn Thủ lĩnh đã chọn tiếng Việt</span>
            </footer>
            <span className="receipt__stamp" aria-hidden="true">
              Đã kiểm
              <br />
              an toàn
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Downloads({ syncState, visitorPlatform }: DownloadsProps) {
  const data = syncState.data;
  const stats = data?.stats ?? DEFAULT_STELLA_STATS;
  const order: Array<'windows' | 'android'> = visitorPlatform === 'android' ? ['android', 'windows'] : ['windows', 'android'];

  return (
    <section id="download" className="section section--download">
      <div className="wrap">
        <SectionHead
          ghost="DOWNLOAD"
          kicker="Tải về"
          title={<>Chọn vé của bạn.</>}
          lead={<>Chọn đúng máy bạn đang chơi. Chỉ cần tải một lần, các bản dịch sau sẽ tự cập nhật trong ứng dụng.</>}
        />
        <div className="tickets">
          {order.map((os, i) => (
            <Ticket key={os} meta={META[os]} artifact={data?.[os]} mine={visitorPlatform === os} index={i} />
          ))}
        </div>
        <Manifest data={data} stats={stats} />
      </div>
    </section>
  );
}
