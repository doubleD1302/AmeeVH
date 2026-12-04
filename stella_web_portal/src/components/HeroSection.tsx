import { useEffect, useRef, useState } from 'react';
import {
  smoothScrollToSection,
  useCountUp,
  usePrefersReducedMotion,
  useSectionParallax,
} from '../hooks/useMotion';
import {
  DEFAULT_STELLA_STATS,
  formatBytes,
  formatViNumber,
} from '../services/githubSync';
import type { SyncState } from '../types/release';
import { PlatformIcon } from './PlatformIcon';
import { StarWaveCanvas } from './StarWaveCanvas';

interface HeroSectionProps {
  syncState: SyncState;
  visitorPlatform: 'windows' | 'android' | 'other';
  revealed: boolean;
}

type HeroSceneMode = 'plaza' | 'camper' | 'monolith';

function splitDateParts(iso: string | null | undefined): { date: string; time: string } {
  if (!iso) return { date: '—', time: '' };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { date: iso, time: '' };
  const date = new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
  const time = new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
  return { date, time };
}

export function HeroSection({
  syncState,
  visitorPlatform,
  revealed,
}: HeroSectionProps) {
  const heroRef = useRef<HTMLElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  useSectionParallax(heroRef);

  const [scene, setScene] = useState<HeroSceneMode>('plaza');

  const data = syncState.data;
  const win = data?.windows;
  const adb = data?.android;
  const stats = data?.stats ?? DEFAULT_STELLA_STATS;

  const isAndroidVisitor = visitorPlatform === 'android';
  const totalLines = stats.totalStrings;
  const tableRatio =
    totalLines > 0 ? Math.round((stats.tableStrings / totalLines) * 100) : 55;
  const animatedTotalLines = useCountUp(totalLines, revealed && totalLines > 0, 1050);

  const updated = splitDateParts(data?.lastUpdatedAt);
  const checked = splitDateParts(syncState.lastCheckedAt);
  const latestNotices = (data?.announcements ?? []).slice(0, 3);

  // Subtle 2.5D pointer parallax on desktop
  useEffect(() => {
    if (reducedMotion) return;
    const el = heroRef.current;
    if (!el) return;

    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;
    let raf = 0;

    const tick = () => {
      curX += (targetX - curX) * 0.1;
      curY += (targetY - curY) * 0.1;
      el.style.setProperty('--mx', curX.toFixed(4));
      el.style.setProperty('--my', curY.toFixed(4));
      if (Math.abs(targetX - curX) > 0.001 || Math.abs(targetY - curY) > 0.001) {
        raf = window.requestAnimationFrame(tick);
      } else {
        raf = 0;
      }
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      targetX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      targetY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      if (!raf) raf = window.requestAnimationFrame(tick);
    };

    const onLeave = () => {
      targetX = 0;
      targetY = 0;
      if (!raf) raf = window.requestAnimationFrame(tick);
    };

    el.addEventListener('pointermove', onMove, { passive: true });
    el.addEventListener('pointerleave', onLeave, { passive: true });
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
    };
  }, [reducedMotion]);

  return (
    <section
      id="top"
      ref={heroRef}
      className={`ss-hero ${revealed ? 'ss-hero--revealed' : ''}`}
    >
      {/* Authentic In-Game 2.4K Login Plaza Video & Switchable Nova Key-Art */}
      <div className="ss-hero-backdrop" aria-hidden="true">
        {scene === 'plaza' && !reducedMotion ? (
          <video
            className="ss-hero-video"
            src="./assets/video/login-plaza-2k.mp4"
            poster="./assets/art/hero-monolith-sky.webp"
            autoPlay
            loop
            muted
            playsInline
            preload="metadata"
          />
        ) : (
          <img
            src={
              scene === 'camper'
                ? './assets/art/hero-camper-sunny.webp'
                : './assets/art/hero-monolith-sky.webp'
            }
            alt=""
            className="ss-hero-bg-img ss-hero-bg-img--desktop"
          />
        )}

        <img
          src="./assets/art/hero-mobile-sky.webp"
          alt=""
          className="ss-hero-bg-img ss-hero-bg-img--mobile"
        />

        <div className="ss-hero-scrim" />
        <div className="ss-hero-staff-deco" />
      </div>

      <div className="ss-container ss-hero-shell">
        {/* Left Column: Stella Sora + Viet Hoa Lockup & Authentic Faceted Game CTAs */}
        <div className="ss-hero-left">
          <div className="ss-hero-kicker">
            <img src="./assets/game/star_gold.png" alt="" aria-hidden="true" />
            <span>Bản Việt hóa miễn phí · Không thương mại · Hỗ trợ Yostar &amp; Steam</span>
          </div>

          <div className="ss-hero-lockup">
            <img
              src="./assets/brand/logo-white.webp"
              alt="Stella Sora"
              className="ss-hero-logo-main"
            />
            <img
              src="./assets/brand/viet-hoa-wordmark.webp"
              alt="Việt Hóa"
              className="ss-hero-logo-vh"
            />
          </div>

          <div className="ss-hero-runic-line" aria-hidden="true">
            <img
              src="./assets/game/runes_white.png"
              alt=""
              className="ss-hero-runes-img"
            />
          </div>

          <p className="ss-hero-lead">
            Đồng hành cùng các <strong>Lữ Khách (Trekkers)</strong> khám phá Lục địa Nova và Cự Tháp Tinh Tú
            trọn vẹn bằng Tiếng Việt văn phong Light Novel, phông chữ <strong>MiSans</strong> chuẩn trong game
            cùng hơn <strong>749 ảnh giao diện</strong> đã Việt hóa.
          </p>

          <div className="ss-hero-actions">
            {win && (
              <a
                href={win.downloadUrl}
                download={win.fileName}
                className={`ss-game-cta ${
                  isAndroidVisitor ? 'ss-game-cta--porcelain' : 'ss-game-cta--turquoise'
                }`}
              >
                <span className="ss-game-cta-icon">
                  <PlatformIcon platform="windows" size={20} />
                </span>
                <span className="ss-game-cta-copy">
                  <span className="ss-game-cta-main">Tải cho Windows PC</span>
                  <span className="ss-game-cta-sub">
                    v{win.version} · {formatBytes(win.size)} · Yostar / Steam
                  </span>
                </span>
                <img
                  src="./assets/game/star_gold_sm.png"
                  alt=""
                  aria-hidden="true"
                  className="ss-game-cta-star"
                />
              </a>
            )}

            {adb && (
              <a
                href={adb.downloadUrl}
                download={adb.fileName}
                className={`ss-game-cta ${
                  isAndroidVisitor ? 'ss-game-cta--turquoise' : 'ss-game-cta--porcelain'
                }`}
              >
                <span className="ss-game-cta-icon">
                  <PlatformIcon platform="android" size={22} />
                </span>
                <span className="ss-game-cta-copy">
                  <span className="ss-game-cta-main">Tải cho Android</span>
                  <span className="ss-game-cta-sub">
                    v{adb.version} · {formatBytes(adb.size)} · Local ADB
                  </span>
                </span>
              </a>
            )}
          </div>

          <div className="ss-shortcut-banner">
            <img src="./assets/brand/shortcut-vh.png" alt="Lối tắt Chơi Stella VH" />
            <span>
              Tự động tạo lối tắt bảo vệ <strong>Chơi Stella VH</strong> kiểm tra cập nhật máy chủ Yostar trước khi mở game
              và tự tắt <strong>Gỡ lỗi không dây</strong> sau khi cài trên Android.
            </span>
          </div>
        </div>

        {/* Right Column: Backdrop Switcher + In-Game Latest Notices Panel (matches Launcher v2 Overview) */}
        <div className="ss-hero-right">
          <div className="ss-scene-switcher" role="group" aria-label="Đổi cảnh nền Lục địa Nova">
            <button
              type="button"
              className={`ss-scene-pill ${scene === 'plaza' ? 'ss-scene-pill--active' : ''}`}
              onClick={() => setScene('plaza')}
            >
              Sảnh Nova (Động 2.4K)
            </button>
            <button
              type="button"
              className={`ss-scene-pill ${scene === 'camper' ? 'ss-scene-pill--active' : ''}`}
              onClick={() => setScene('camper')}
            >
              Xe Van Lữ Hành
            </button>
            <button
              type="button"
              className={`ss-scene-pill ${scene === 'monolith' ? 'ss-scene-pill--active' : ''}`}
              onClick={() => setScene('monolith')}
            >
              Cự Tháp Tinh Tú
            </button>
          </div>

          <aside className="ss-overview-dock" aria-label="Thông báo mới từ dự án">
            <div className="ss-overview-dock-head">
              <h2 className="ss-overview-dock-title">
                <img src="./assets/game/icon_notice.png" alt="" aria-hidden="true" />
                <span>Thông báo mới</span>
              </h2>
              <button
                type="button"
                className="ss-overview-dock-more"
                onClick={() => smoothScrollToSection('changelog')}
              >
                <span>Tất cả</span>
                <img src="./assets/game/icon_next.png" alt="" aria-hidden="true" />
              </button>
            </div>

            <div className="ss-luminous-line" aria-hidden="true">
              <img src="./assets/game/divider_luminous.png" alt="" />
            </div>

            <div className="ss-mini-notices">
              {latestNotices.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  className="ss-mini-notice-row"
                  onClick={() => smoothScrollToSection('changelog')}
                >
                  {idx === 0 ? (
                    <img
                      src="./assets/game/badge_moi_vi.png"
                      alt="MỚI!!"
                      className="ss-badge-moi"
                    />
                  ) : (
                    <span className="ss-mini-dot" aria-hidden="true" />
                  )}
                  <span className="ss-mini-notice-title">{item.title}</span>
                  <span className="ss-mini-notice-date">{item.date}</span>
                </button>
              ))}
            </div>
          </aside>
        </div>
      </div>

      {/* Crisp Porcelain Telemetry Ledger Strip */}
      <div className="ss-container ss-ledger-wrap">
        <div className="ss-ledger-card">
          <div className="ss-ledger-top-accent" aria-hidden="true" />
          <div className="ss-ledger-grid">
            <div className="ss-ledger-cell">
              <span className="ss-ledger-kicker">
                <span className="ss-ledger-idx">01</span>
                <span>Phiên bản phát hành</span>
              </span>
              <span className="ss-ledger-val ss-ledger-val--cyan">
                v{data?.displayVersion || '2.1.10'}
              </span>
              <span className="ss-ledger-sub">
                PC v{win?.version || '2.1.10'} · Android v{adb?.version || '2.1.10'} · Game {stats.clientGameVersion}
              </span>
            </div>

            <div className="ss-ledger-cell">
              <span className="ss-ledger-kicker">
                <span className="ss-ledger-idx">02</span>
                <span>Cập nhật gần nhất</span>
              </span>
              <span className="ss-ledger-val">{updated.date}</span>
              <span className="ss-ledger-sub">
                Lúc {updated.time || '—'} · Tự cập nhật trực tiếp trong app
              </span>
            </div>

            <div className="ss-ledger-cell">
              <span className="ss-ledger-kicker">
                <span className="ss-ledger-idx">03</span>
                <span>Quy mô bản địa hóa</span>
              </span>
              <span className="ss-ledger-val">
                {formatViNumber(animatedTotalLines || totalLines)} chuỗi
              </span>
              <div className="ss-ratio-bar" aria-hidden="true">
                <div className="ss-ratio-bar-data" style={{ width: `${tableRatio}%` }} />
                <div className="ss-ratio-bar-story" style={{ width: `${100 - tableRatio}%` }} />
              </div>
              <span className="ss-ledger-sub">
                {formatViNumber(stats.tableStrings)} dữ liệu · {formatViNumber(stats.storyDialogues)} thoại · {formatViNumber(stats.texturesPatched)} ảnh UI
              </span>
            </div>

            <div className="ss-ledger-cell">
              <span className="ss-ledger-kicker">
                <span className="ss-ledger-idx">04</span>
                <span>Kênh máy chủ</span>
              </span>
              <span className="ss-ledger-val">
                {syncState.source === 'live' ? 'Trực tiếp GitHub' : 'Bản chụp sẵn sàng'}
              </span>
              <span className="ss-ledger-sub">
                Kho AmeeVH · Kiểm tra lúc {checked.time || 'vừa xong'}
              </span>
            </div>
          </div>
        </div>

        <StarWaveCanvas />
      </div>
    </section>
  );
}
