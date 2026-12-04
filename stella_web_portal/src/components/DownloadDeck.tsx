import { useRef, useState } from 'react';
import {
  usePrefersReducedMotion,
  useScrollReveal,
  useSectionParallax,
} from '../hooks/useMotion';
import {
  formatBytes,
  formatViDateTime,
  formatViNumber,
} from '../services/githubSync';
import type { PlatformArtifact, SyncState } from '../types/release';
import { GameIcon } from './GameIcon';
import { PlatformIcon } from './PlatformIcon';

interface DownloadDeckProps {
  syncState: SyncState;
  visitorPlatform: 'windows' | 'android' | 'other';
}

interface PlatformStageMeta {
  indexNum: string;
  os: 'windows' | 'android';
  title: string;
  subtitle: string;
  osTag: string;
  bannerSrc: string;
  videoSrc?: string;
  bannerAlt: string;
  ornamentSrc: string;
  tone: 'cyan' | 'gold';
  ctaLabel: string;
  packHint: string;
  points: string[];
}

const WINDOWS_STAGE: PlatformStageMeta = {
  indexNum: '01',
  os: 'windows',
  title: 'Windows PC',
  subtitle: 'Hỗ trợ cả bản Yostar Launcher & Steam · Windows 10 / 11 (64-bit)',
  osTag: 'WINDOWS PC',
  bannerSrc: './assets/art/windows-nova.webp',
  bannerAlt: 'Quảng trường Lục địa Nova — Bộ cài Stella Sora Windows PC',
  ornamentSrc: './assets/ui/emblem_guild.png',
  tone: 'cyan',
  ctaLabel: 'Tải cho Windows',
  packHint:
    'Launcher tự động tải các gói này tốc độ cao và kiểm tra SHA-256; chỉ tải lẻ khi bạn muốn cài ngoại tuyến.',
  points: [
    'Tự động dò tìm cả bản cài Yostar chính thức và Steam (AppID 4813850), chuyển đổi linh hoạt không sao chép chéo.',
    'Tải gói song song hiển thị tốc độ MB/s, tự sao lưu & khôi phục bản gốc chuẩn MD5 từ máy chủ Yostar không lỗi cập nhật game.',
    'Tự động cập nhật trực tiếp ngay trong ứng dụng và tạo lối tắt bảo vệ "Chơi Stella VH" ngoài màn hình Desktop.',
  ],
};

const ANDROID_STAGE: PlatformStageMeta = {
  indexNum: '02',
  os: 'android',
  title: 'Android',
  subtitle: 'Android 11–16 · Cài trực tiếp qua Wi-Fi (Local ADB) ngay trên máy',
  osTag: 'ANDROID APK',
  bannerSrc: './assets/art/android-meadows.webp',
  videoSrc: './assets/video/starlight-loop.mp4',
  bannerAlt: 'Cự Tháp Tinh Tú trên thảo nguyên Nova — Bộ cài Stella Sora Android',
  ornamentSrc: './assets/brand/shortcut-vh.png',
  tone: 'gold',
  ctaLabel: 'Tải cho Android',
  packHint:
    'Ứng dụng Android tự tải và cài đặt gói ảnh bên trong; bạn không cần tải riêng tệp .zip này.',
  points: [
    'Thao tác 100% trên điện thoại qua Gỡ lỗi không dây (Wi-Fi) — không cần cắm máy tính, không cần Root hay ứng dụng phụ.',
    'An toàn cho app Ngân hàng & VNeID: Không yêu cầu quyền Trợ năng / Hiển thị nổi và tự tắt Gỡ lỗi không dây ngay sau khi cài.',
    'Tích hợp lối tắt tròn "Chơi Stella VH" tự kiểm tra bản vá Yostar trước khi vào game và khôi phục gốc 1 chạm.',
  ],
};

interface PlatformStageProps {
  artifact: PlatformArtifact | undefined;
  meta: PlatformStageMeta;
  recommended: boolean;
  reverse?: boolean;
}

function PlatformStage({ artifact, meta, recommended, reverse = false }: PlatformStageProps) {
  const stageRef = useRef<HTMLElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  useSectionParallax(stageRef);

  const [showDetails, setShowDetails] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const isGold = meta.tone === 'gold';

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Ignore clipboard permission blocks
    }
  };

  return (
    <article
      ref={stageRef}
      className={`ss-stage ss-reveal-item ${reverse ? 'ss-stage--reverse' : ''} ${
        isGold ? 'ss-stage--gold' : ''
      }`}
    >
      <div className="ss-stage-visual">
        <div className="ss-stage-media-clip">
          <div className="ss-stage-parallax">
            <img
              src={meta.bannerSrc}
              alt={meta.bannerAlt}
              className="ss-stage-img"
              loading="lazy"
            />
            {meta.videoSrc && !reducedMotion && (
              <video
                className="ss-stage-video"
                src={meta.videoSrc}
                poster={meta.bannerSrc}
                autoPlay
                muted
                loop
                playsInline
                preload="metadata"
                aria-hidden="true"
              />
            )}
          </div>
          <div className="ss-stage-media-scrim" aria-hidden="true" />
          <div className="ss-stage-sheen" aria-hidden="true" />
        </div>

        <img
          src={meta.ornamentSrc}
          alt=""
          aria-hidden="true"
          className="ss-stage-ornament"
        />

        <span className="ss-stage-ghost-num" aria-hidden="true">
          {meta.indexNum}
        </span>

        <div className="ss-stage-float-tags">
          <span className={`ss-stage-tag ${isGold ? 'ss-stage-tag--gold' : ''}`}>
            <PlatformIcon platform={meta.os} size={14} />
            <span>{meta.osTag}</span>
          </span>
          {recommended && <span className="ss-stage-rec">Thiết bị của bạn</span>}
        </div>
      </div>

      <div className="ss-stage-info">
        <div className="ss-stage-head">
          <div className="ss-stage-title-row">
            <span className={`ss-stage-emblem ${isGold ? 'ss-stage-emblem--gold' : ''}`}>
              <PlatformIcon platform={meta.os} size={22} />
            </span>
            <div>
              <h3 className="ss-stage-title">{meta.title}</h3>
              <p className="ss-stage-sub">{meta.subtitle}</p>
            </div>
          </div>
          <span className={`ss-stage-version ${isGold ? 'ss-stage-version--gold' : ''}`}>
            {artifact ? `v${artifact.version}` : '—'}
          </span>
        </div>

        <div className="ss-spec-row">
          <div className="ss-spec-item">
            <span className="ss-spec-k">Dung lượng</span>
            <span className="ss-spec-v">{artifact ? formatBytes(artifact.size) : '—'}</span>
          </div>
          <div className="ss-spec-item">
            <span className="ss-spec-k">Cập nhật</span>
            <span className="ss-spec-v">{formatViDateTime(artifact?.updatedAt)}</span>
          </div>
          <div className="ss-spec-item">
            <span className="ss-spec-k">Lượt tải bản này</span>
            <span className="ss-spec-v">
              {artifact?.downloadCount !== null && artifact?.downloadCount !== undefined
                ? formatViNumber(artifact.downloadCount)
                : '—'}
            </span>
          </div>
        </div>

        <ul className="ss-stage-points">
          {meta.points.map((point, idx) => (
            <li key={idx}>{point}</li>
          ))}
        </ul>

        <div className="ss-stage-actions">
          <a
            href={artifact?.downloadUrl ?? '#'}
            download={artifact?.fileName}
            className={`ss-cta-btn ss-btn-shimmer ${
              isGold ? 'ss-cta-btn--gold' : 'ss-cta-btn--cyan'
            }`}
            aria-disabled={!artifact}
          >
            <PlatformIcon platform={meta.os} size={20} />
            <span className="ss-btn-title">
              {meta.ctaLabel}
              {artifact ? ` · v${artifact.version}` : ''}
            </span>
            <span className="ss-cta-star-accent" aria-hidden="true" />
          </a>

          <button
            type="button"
            className="ss-hairline-toggle"
            aria-expanded={showDetails}
            onClick={() => setShowDetails((v) => !v)}
          >
            <span>Chi tiết tệp &amp; mã SHA-256</span>
            <span className={`ss-chevron ${showDetails ? 'ss-chevron--open' : ''}`}>▼</span>
          </button>
        </div>

        <div
          className={`ss-collapse ${showDetails ? 'ss-collapse--open' : ''}`}
          aria-hidden={!showDetails}
        >
          <div className="ss-collapse-inner">
            {artifact && (
              <div className="ss-data-drawer">
                <div className="ss-detail-line">
                  <span className="ss-spec-k">Tên tệp cài đặt</span>
                  <code className="ss-inline-code">
                    {artifact.fileName}
                    {artifact.versionCode ? ` (versionCode ${artifact.versionCode})` : ''}
                  </code>
                </div>

                <div>
                  <div className="ss-spec-k" style={{ marginBottom: 6 }}>
                    Mã băm kiểm chứng (SHA-256)
                  </div>
                  {artifact.sha256 ? (
                    <div className="ss-textbox-field">
                      <code className="ss-hash-code">{artifact.sha256}</code>
                      <button
                        type="button"
                        className={`ss-copy-btn ${
                          copiedKey === `${artifact.platform}-sha` ? 'ss-copy-btn--done' : ''
                        }`}
                        onClick={() => handleCopy(artifact.sha256!, `${artifact.platform}-sha`)}
                      >
                        <GameIcon
                          name={copiedKey === `${artifact.platform}-sha` ? 'check' : 'copy'}
                          size={13}
                        />
                        {copiedKey === `${artifact.platform}-sha` ? 'Đã chép' : 'Sao chép'}
                      </button>
                    </div>
                  ) : (
                    <span style={{ color: 'var(--ss-muted)' }}>
                      Đang đồng bộ mã SHA-256 từ GitHub Release…
                    </span>
                  )}
                </div>

                {artifact.supplementalPacks.length > 0 && (
                  <div className="ss-packs-list">
                    <div className="ss-spec-k">Gói dữ liệu đi kèm trên GitHub Release</div>
                    <div style={{ color: 'var(--ss-muted)', marginBottom: 4 }}>
                      {meta.packHint}
                    </div>
                    {artifact.supplementalPacks.map((pack) => (
                      <div key={pack.fileName} className="ss-pack-item">
                        <span>
                          {pack.label} ({formatBytes(pack.size)})
                        </span>
                        <a
                          href={pack.downloadUrl}
                          download={pack.fileName}
                          className="ss-inline-link"
                        >
                          Tải gói lẻ
                        </a>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

export function DownloadDeck({ syncState, visitorPlatform }: DownloadDeckProps) {
  const { ref, visible } = useScrollReveal<HTMLElement>(0.04);
  const data = syncState.data;

  return (
    <section
      id="download"
      ref={ref}
      className={`ss-section ss-download-section ss-reveal ${visible ? 'ss-reveal--visible' : ''}`}
    >
      <div className="ss-container">
        <div className="ss-section-head">
          <div className="ss-section-title-row">
            <span className="ss-accent-bar" aria-hidden="true" />
            <h2 className="ss-section-title">TẢI BỘ CÀI VIỆT HÓA</h2>
            <span className="ss-halftone-fill" aria-hidden="true" />
          </div>
          <p className="ss-section-sub">
            Tệp cài đặt được tải trực tiếp từ GitHub Releases chính thức của dự án, không quảng cáo
            và không qua liên kết rút gọn trung gian.
          </p>
        </div>

        <div className="ss-stages-stack">
          <PlatformStage
            artifact={data?.windows}
            meta={WINDOWS_STAGE}
            recommended={visitorPlatform === 'windows'}
          />
          <PlatformStage
            artifact={data?.android}
            meta={ANDROID_STAGE}
            recommended={visitorPlatform === 'android'}
            reverse
          />
        </div>
      </div>
    </section>
  );
}
