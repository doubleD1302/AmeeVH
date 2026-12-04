import { useState } from 'react';
import { useScrollReveal } from '../hooks/useMotion';
import { formatBytes, formatViDateTime } from '../services/githubSync';
import type { PlatformArtifact, SyncState } from '../types/release';
import { GameIcon } from './GameIcon';
import { PlatformIcon } from './PlatformIcon';

interface DownloadDeckProps {
  syncState: SyncState;
  visitorPlatform: 'windows' | 'android' | 'other';
}

interface CommissionStageMeta {
  code: string;
  os: 'windows' | 'android';
  windowTitle: string;
  title: string;
  subtitle: string;
  cgSrc: string;
  cgAlt: string;
  standeeSrc: string;
  standeeAlt: string;
  ctaVariant: 'turquoise' | 'cerulean';
  ctaLabel: string;
  barTone: 'navy' | 'teal';
  points: string[];
}

const WINDOWS_META: CommissionStageMeta = {
  code: 'ỦY THÁC #01 · WINDOWS PC',
  os: 'windows',
  windowTitle: 'Bộ Cài Launcher Windows PC — Yostar & Steam',
  title: 'Stella Sora Việt Hóa · Windows PC',
  subtitle: 'Tương thích Windows 10 / 11 (64-bit) · Chạy độc lập một tệp .exe duy nhất',
  cgSrc: './assets/art/stage-pc-maptable.webp',
  cgAlt: 'Bàn bản đồ Hiệp hội Lữ Khách Stella Sora',
  standeeSrc: './assets/chars/standee-noya.webp',
  standeeAlt: 'Noya — Lữ Khách đồng hành Stella Sora',
  ctaVariant: 'turquoise',
  ctaLabel: 'Tải cho Windows PC',
  barTone: 'navy',
  points: [
    'Tự động dò tìm cả bản cài Yostar Launcher chính thức và Steam (AppID 4813850), tách biệt nhật ký & sao lưu độc lập.',
    'Tải song song tốc độ cao kèm kiểm chứng mã băm SHA-256; hỗ trợ Khôi phục gốc chuẩn MD5 từ máy chủ Yostar.',
    'Tích hợp cập nhật trực tiếp 1 chạm ngay bên trong ứng dụng và tạo lối tắt bảo vệ "Chơi Stella VH" ngoài Desktop.',
  ],
};

const ANDROID_META: CommissionStageMeta = {
  code: 'ỦY THÁC #02 · ANDROID LOCAL ADB',
  os: 'android',
  windowTitle: 'Ứng Dụng Cài Đặt Android — Wi-Fi Local ADB (Không Cần PC)',
  title: 'Stella Sora Việt Hóa · Android APK',
  subtitle: 'Dành cho Android 11 – 16 · Ghép đôi Gỡ lỗi không dây trực tiếp trên điện thoại',
  cgSrc: './assets/art/stage-android-breeze.webp',
  cgAlt: 'Bầu trời nắng sớm và Cự Tháp Tinh Tú trên Lục địa Nova',
  standeeSrc: './assets/chars/standee-iris.webp',
  standeeAlt: 'Iris — Lữ Khách đồng hành Stella Sora',
  ctaVariant: 'cerulean',
  ctaLabel: 'Tải APK cho Android',
  barTone: 'teal',
  points: [
    'Cài trực tiếp toàn bộ thoại cốt truyện, bảng kỹ năng/đĩa nhạc và gói ảnh UI cho bản Global EN (com.YoStarEN.StellaSora) ngay trên máy.',
    'Đã gỡ hoàn toàn quyền Trợ năng & Hiển thị nổi; mặc định tự động tắt Gỡ lỗi không dây sau khi cài để dùng Ngân hàng, VNeID bình thường.',
    'Hỗ trợ tạo lối tắt tròn "Chơi Stella VH" ngoài màn hình chính để kiểm tra cập nhật game trước khi vào.',
  ],
};

interface StageCardProps {
  meta: CommissionStageMeta;
  artifact: PlatformArtifact | null | undefined;
  recommended: boolean;
  reverse?: boolean;
}

function CommissionStageCard({ meta, artifact, recommended, reverse = false }: StageCardProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const copyHash = async (sha: string) => {
    try {
      await navigator.clipboard.writeText(sha);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <article
      className={`ss-commission-card ${reverse ? 'ss-commission-card--reverse' : ''} ${
        recommended ? 'ss-commission-card--recommended' : ''
      }`}
    >
      {/* Colorful Travel-Dossier Folder Tabs */}
      <div className="ss-dossier-tabs-deco" aria-hidden="true">
        <span className="ss-dossier-tab-chip ss-dossier-tab-chip--mint" />
        <span className="ss-dossier-tab-chip ss-dossier-tab-chip--blue" />
        <span className="ss-dossier-tab-chip ss-dossier-tab-chip--sky" />
      </div>

      <div className="ss-porcelain-window">
        <div className={`ss-window-bar ${meta.barTone === 'teal' ? 'ss-window-bar--teal' : ''}`}>
          <div className="ss-window-bar-halftone" aria-hidden="true" />
          <div className="ss-window-bar-left">
            <img
              src="./assets/game/crest_trekker_guild.png"
              alt=""
              aria-hidden="true"
              className="ss-window-bar-icon"
            />
            <span className="ss-window-bar-title">{meta.windowTitle}</span>
            {recommended && <span className="ss-window-bar-pill">Khuyên dùng cho thiết bị này</span>}
          </div>
          <img
            src="./assets/game/window_controls_runic.png"
            alt=""
            aria-hidden="true"
            className="ss-window-chrome-img"
          />
        </div>

        <div className="ss-commission-body">
          <div className="ss-commission-visual">
            <img
              src={meta.cgSrc}
              alt={meta.cgAlt}
              className="ss-commission-cg"
              loading="lazy"
            />
            <div className="ss-commission-cg-veil" aria-hidden="true" />
            <img
              src={meta.standeeSrc}
              alt={meta.standeeAlt}
              className="ss-commission-standee"
              loading="lazy"
            />

            <div className="ss-commission-float-badges">
              {recommended && (
                <span className="ss-float-chip ss-float-chip--recommend">
                  ★ Thiết bị của bạn
                </span>
              )}
              {artifact && (
                <>
                  <span className="ss-float-chip">v{artifact.version}</span>
                  <span className="ss-float-chip">{formatBytes(artifact.size)}</span>
                  {artifact.versionCode ? (
                    <span className="ss-float-chip">Mã APK #{artifact.versionCode}</span>
                  ) : null}
                </>
              )}
            </div>
          </div>

          <div className="ss-commission-info">
            <div className="ss-commission-head">
              <div>
                <h3 className="ss-commission-title">{meta.title}</h3>
                <p className="ss-commission-sub">{meta.subtitle}</p>
              </div>
              <img
                src="./assets/game/star_prismatic.png"
                alt=""
                aria-hidden="true"
                className="ss-commission-crest"
              />
            </div>

            <ul className="ss-commission-points">
              {meta.points.map((pt, idx) => (
                <li key={idx}>
                  <img
                    src="./assets/game/star_gold_sm.png"
                    alt=""
                    aria-hidden="true"
                    className="ss-point-star"
                  />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>

            {meta.os === 'android' && (
              <div className="ss-android-vh-note">
                <img src="./assets/brand/shortcut-vh.png" alt="Biểu tượng Chơi Stella VH" />
                <span>
                  Mẹo an toàn: Sau khi cài xong, bấm <strong>Tạo lối tắt Chơi Stella VH</strong> để tự kiểm tra bản cập nhật Yostar trước mỗi lần vào game.
                </span>
              </div>
            )}

            <div className="ss-commission-actions">
              {artifact && (
                <a
                  href={artifact.downloadUrl}
                  download={artifact.fileName}
                  className={`ss-game-cta ss-game-cta--${meta.ctaVariant}`}
                >
                  <span className="ss-game-cta-icon">
                    <PlatformIcon platform={meta.os} size={20} />
                  </span>
                  <span className="ss-game-cta-copy">
                    <span className="ss-game-cta-main">{meta.ctaLabel}</span>
                    <span className="ss-game-cta-sub">
                      {artifact.fileName} · {formatBytes(artifact.size)}
                    </span>
                  </span>
                </a>
              )}

              <button
                type="button"
                className="ss-sha-toggle"
                aria-expanded={drawerOpen}
                onClick={() => setDrawerOpen((v) => !v)}
              >
                <img
                  src="./assets/game/icon_verify_check.png"
                  alt=""
                  aria-hidden="true"
                  className="ss-sha-Toggle-icon"
                />
                <span>Chi tiết tệp &amp; mã SHA-256</span>
              </button>
            </div>

            {drawerOpen && artifact && (
              <div className="ss-tech-drawer">
                <div className="ss-hairline-row">
                  <span className="ss-hairline-label">Tên tệp cài đặt</span>
                  <span className="ss-hairline-mono">{artifact.fileName}</span>
                </div>
                <div className="ss-hairline-row">
                  <span className="ss-hairline-label">Cập nhật lúc</span>
                  <span>{formatViDateTime(artifact.updatedAt)}</span>
                </div>
                {artifact.sha256 && (
                  <div className="ss-hairline-row">
                    <span className="ss-hairline-label">SHA-256 bộ cài</span>
                    <span className="ss-hairline-mono">{artifact.sha256}</span>
                    <button
                      type="button"
                      className="ss-copy-btn"
                      onClick={() => void copyHash(artifact.sha256!)}
                    >
                      <GameIcon name={copied ? 'check' : 'copy'} size={13} />
                      <span>{copied ? 'Đã chép' : 'Sao chép'}</span>
                    </button>
                  </div>
                )}

                {artifact.supplementalPacks.length > 0 && (
                  <>
                    <div className="ss-pack-head">
                      Gói dữ liệu lẻ (Launcher tự tải tự động — chỉ tải tay khi cài ngoại tuyến)
                    </div>
                    {artifact.supplementalPacks.map((pack) => (
                      <div key={pack.fileName} className="ss-hairline-row">
                        <span>
                          <strong>{pack.label}</strong> ({formatBytes(pack.size)})
                        </span>
                        <a href={pack.downloadUrl} download={pack.fileName} className="ss-pack-link">
                          {pack.fileName} ↓
                        </a>
                      </div>
                    ))}
                  </>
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
      className={`ss-section ss-reveal ${visible ? 'ss-reveal--visible' : ''}`}
    >
      <div className="ss-container">
        <div className="ss-section-head">
          <div className="ss-ribbon-bar">
            <div className="ss-ribbon-tag">
              <img
                src="./assets/game/icon_download.png"
                alt=""
                aria-hidden="true"
                className="ss-ribbon-icon"
              />
              <h2 className="ss-ribbon-title">Chọn Bộ Cài Theo Thiết Bị</h2>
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
            Liên kết tải trực tiếp từ kho phát hành chính thức <strong>AmeeVH</strong>, kèm kiểm chứng toàn vẹn mã băm SHA-256 và cơ chế tự động cập nhật trong ứng dụng.
          </p>
        </div>

        <div className="ss-stages-stack">
          <CommissionStageCard
            meta={WINDOWS_META}
            artifact={data?.windows}
            recommended={visitorPlatform === 'windows'}
          />
          <CommissionStageCard
            meta={ANDROID_META}
            artifact={data?.android}
            recommended={visitorPlatform === 'android'}
            reverse
          />
        </div>
      </div>
    </section>
  );
}
