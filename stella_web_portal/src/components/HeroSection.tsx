import { useEffect, useRef } from 'react';
import {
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

  // Smooth desktop mouse-driven 2.5D depth parallax across Star Tower hero layers
  useEffect(() => {
    if (reducedMotion) return;
    const el = heroRef.current;
    if (!el) return;

    let rafId = 0;
    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;

    const animate = () => {
      currentX += (targetX - currentX) * 0.08;
      currentY += (targetY - currentY) * 0.08;
      el.style.setProperty('--hero-px', currentX.toFixed(3));
      el.style.setProperty('--hero-py', currentY.toFixed(3));

      if (Math.abs(targetX - currentX) > 0.002 || Math.abs(targetY - currentY) > 0.002) {
        rafId = window.requestAnimationFrame(animate);
      } else {
        rafId = 0;
      }
    };

    const schedule = () => {
      if (!rafId) rafId = window.requestAnimationFrame(animate);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      targetX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      targetY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      schedule();
    };

    const onPointerLeave = () => {
      targetX = 0;
      targetY = 0;
      schedule();
    };

    el.addEventListener('pointermove', onPointerMove, { passive: true });
    el.addEventListener('pointerleave', onPointerLeave, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      el.removeEventListener('pointermove', onPointerMove);
      el.removeEventListener('pointerleave', onPointerLeave);
    };
  }, [reducedMotion]);

  const statusHeadline =
    syncState.source === 'live'
      ? 'Trực tiếp GitHub'
      : syncState.source === 'cached'
        ? 'Bản lưu gần đây'
        : 'Bản lưu sẵn';

  const primaryPlatform = isAndroidVisitor
    ? {
        os: 'android' as const,
        label: 'Tải cho Android',
        href: adb?.downloadUrl ?? '#download',
        fileName: adb?.fileName,
        sub: adb ? `v${adb.version} · ${formatBytes(adb.size)}` : 'Đang kiểm tra…',
      }
    : {
        os: 'windows' as const,
        label: 'Tải cho Windows',
        href: win?.downloadUrl ?? '#download',
        fileName: win?.fileName,
        sub: win ? `v${win.version} · ${formatBytes(win.size)}` : 'Đang kiểm tra…',
      };

  const secondaryPlatform = isAndroidVisitor
    ? {
        os: 'windows' as const,
        label: 'Tải cho Windows',
        href: win?.downloadUrl ?? '#download',
        fileName: win?.fileName,
        sub: win ? `v${win.version} · ${formatBytes(win.size)}` : 'Đang kiểm tra…',
      }
    : {
        os: 'android' as const,
        label: 'Tải cho Android',
        href: adb?.downloadUrl ?? '#download',
        fileName: adb?.fileName,
        sub: adb ? `v${adb.version} · ${formatBytes(adb.size)}` : 'Đang kiểm tra…',
      };

  return (
    <section
      id="top"
      ref={heroRef}
      className={`ss-hero ${revealed ? 'ss-hero--revealed' : ''}`}
    >
      <div className="ss-hero-backdrop" aria-hidden="true">
        <div className="ss-hero-art-layer">
          <img
            src="./assets/art/hero-keyart.webp"
            alt=""
            className="ss-hero-img ss-hero-img--desktop"
          />
          <img
            src="./assets/art/hero-portrait.webp"
            alt=""
            className="ss-hero-img ss-hero-img--mobile"
          />
        </div>
        <div className="ss-hero-scrim" />
        <div className="ss-hero-starlight-glow" />

        {/* Celestial Astrolabe Orbit SVG & Trekker Guild Emblem */}
        <svg viewBox="0 0 500 500" className="ss-hero-orbit-ring">
          <circle
            cx="250"
            cy="250"
            r="224"
            stroke="rgba(103, 232, 249, 0.42)"
            strokeWidth="1.5"
            fill="none"
            strokeDasharray="10 8"
          />
          <circle
            cx="250"
            cy="250"
            r="176"
            stroke="rgba(255, 255, 255, 0.24)"
            strokeWidth="1"
            fill="none"
          />
          <circle
            cx="250"
            cy="250"
            r="132"
            stroke="rgba(251, 191, 36, 0.36)"
            strokeWidth="1.4"
            fill="none"
            strokeDasharray="18 10"
          />
        </svg>
        <img src="./assets/ui/emblem_guild.png" alt="" className="ss-hero-emblem" />
      </div>

      <div className="ss-container ss-hero-content">
        <div className="ss-hero-copy">
          <div className="ss-hero-kicker ss-enter ss-enter--1">
            <img src="./assets/ui/star_gold.png" alt="" className="ss-hero-kicker-star" />
            <span>Dự án cộng đồng phi lợi nhuận · Hỗ trợ Global EN (Yostar &amp; Steam)</span>
          </div>

          <h1 className="ss-hero-lockup ss-enter ss-enter--1">
            <span className="ss-sr-only">Stella Sora Việt Hóa</span>
            <img
              src="./assets/brand/logo-stella-sora.webp"
              alt="Stella Sora"
              className="ss-hero-logo-img"
            />
            <img
              src="./assets/brand/viet-hoa-wordmark.webp"
              alt="Việt Hóa"
              className="ss-hero-vh-img"
            />
          </h1>

          <p className="ss-hero-lead ss-enter ss-enter--2">
            Trải nghiệm trọn vẹn hành trình chinh phục Cự Tháp Tinh Tú bằng Tiếng Việt văn phong
            Light Novel cùng hàng trăm ảnh giao diện Việt hóa. Bộ cài tự cập nhật trực tiếp trên cả{' '}
            <strong>Windows PC</strong> và <strong>Android</strong>.
          </p>

          <div className="ss-hero-actions ss-enter ss-enter--3">
            <a
              href={primaryPlatform.href}
              className="ss-cta-btn ss-cta-btn--cyan ss-btn-shimmer"
              download={primaryPlatform.fileName}
            >
              <PlatformIcon
                platform={primaryPlatform.os}
                size={primaryPlatform.os === 'android' ? 22 : 20}
              />
              <span className="ss-btn-meta">
                <span className="ss-btn-title">{primaryPlatform.label}</span>
                <span className="ss-btn-sub">{primaryPlatform.sub}</span>
              </span>
              <span className="ss-cta-star-accent" aria-hidden="true" />
            </a>

            <a
              href={secondaryPlatform.href}
              className="ss-cta-btn ss-cta-btn--porcelain"
              download={secondaryPlatform.fileName}
            >
              <PlatformIcon
                platform={secondaryPlatform.os}
                size={secondaryPlatform.os === 'android' ? 22 : 19}
              />
              <span className="ss-btn-meta">
                <span className="ss-btn-title">{secondaryPlatform.label}</span>
                <span className="ss-btn-sub">{secondaryPlatform.sub}</span>
              </span>
            </a>
          </div>

          <div className="ss-star-ribbon ss-enter ss-enter--4">
            <img
              src="./assets/brand/shortcut-vh.png"
              alt=""
              aria-hidden="true"
              className="ss-star-ribbon-badge"
            />
            <span>
              Đi kèm lối tắt bảo vệ <strong>Chơi Stella VH</strong> kiểm tra cập nhật Yostar trước
              khi mở game &amp; tự tắt Gỡ lỗi không dây trên Android.
            </span>
          </div>
        </div>
      </div>

      {/* Open Architectural Telemetry Ledger + Music Disc Harmonic Wave */}
      <div className="ss-container">
        <div
          className="ss-ledger ss-enter ss-enter--5"
          role="region"
          aria-label="Thông số phiên bản hiện tại"
        >
          <div className="ss-ledger-grid">
            <div className="ss-ledger-cell">
              <div className="ss-ledger-top">
                <span className="ss-ledger-index">01</span>
                <span className="ss-ledger-label">Phiên bản phát hành</span>
              </div>
              <div className="ss-ledger-value ss-ledger-value--accent">
                {data?.displayVersion ? `v${data.displayVersion}` : '—'}
              </div>
              <div className="ss-ledger-meta">
                <span>PC v{win?.version ?? '—'}</span>
                <span className="ss-ledger-dot" aria-hidden="true" />
                <span>Android v{adb?.version ?? '—'}</span>
                <span className="ss-ledger-dot" aria-hidden="true" />
                <span>Game {stats.clientGameVersion}</span>
              </div>
            </div>

            <div className="ss-ledger-cell">
              <div className="ss-ledger-top">
                <span className="ss-ledger-index">02</span>
                <span className="ss-ledger-label">Cập nhật gần nhất</span>
              </div>
              <div className="ss-ledger-value">
                <span>{updated.date}</span>
                {updated.time && <span className="ss-ledger-time">{updated.time}</span>}
              </div>
              <div className="ss-ledger-meta">Đồng bộ tự động từ kho phát hành AmeeVH</div>
            </div>

            <div className="ss-ledger-cell">
              <div className="ss-ledger-top">
                <span className="ss-ledger-index">03</span>
                <span className="ss-ledger-label">Quy mô bản địa hóa</span>
              </div>
              <div className="ss-ledger-value">
                {totalLines > 0 ? `${formatViNumber(animatedTotalLines)} chuỗi` : '—'}
              </div>
              <div className="ss-ledger-bar" aria-hidden="true">
                <span className="ss-ledger-bar-table" style={{ width: `${tableRatio}%` }} />
                <span
                  className="ss-ledger-bar-story"
                  style={{ width: `${100 - tableRatio}%` }}
                />
              </div>
              <div className="ss-ledger-meta">
                <span>{formatViNumber(stats.tableStrings)} dữ liệu</span>
                <span className="ss-ledger-dot" aria-hidden="true" />
                <span>{formatViNumber(stats.storyDialogues)} thoại</span>
                <span className="ss-ledger-dot" aria-hidden="true" />
                <span>{formatViNumber(stats.texturesPatched)} ảnh UI</span>
              </div>
            </div>

            <div className="ss-ledger-cell">
              <div className="ss-ledger-top">
                <span className="ss-ledger-index">04</span>
                <span className="ss-ledger-label">Kênh máy chủ</span>
              </div>
              <div className="ss-ledger-value">
                <span
                  className={`ss-hud-beacon ${
                    syncState.source === 'live' ? 'ss-hud-beacon--live' : 'ss-hud-beacon--muted'
                  }`}
                  aria-hidden="true"
                />
                <span>{statusHeadline}</span>
              </div>
              <div className="ss-ledger-meta">
                GitHub Releases{checked.time ? ` · kiểm tra ${checked.time}` : ''}
              </div>
            </div>
          </div>

          <div className="ss-ledger-wave-bar" aria-hidden="true">
            <StarWaveCanvas active={revealed} />
          </div>
        </div>
      </div>
    </section>
  );
}
