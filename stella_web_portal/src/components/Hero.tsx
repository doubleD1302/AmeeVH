import { useEffect, useRef, type CSSProperties } from 'react';
import { prefersReducedMotion } from '../hooks/useMotion';
import { DEFAULT_STELLA_STATS, formatBytes, formatViNumber } from '../services/githubSync';
import type { PlatformArtifact, SyncState } from '../types/release';
import { Logo } from './Logo';
import { PlatformIcon } from './PlatformIcon';

interface HeroProps {
  syncState: SyncState;
  visitorPlatform: 'windows' | 'android' | 'other';
  /** Starts the entrance animation (after the intro curtain opens). */
  play: boolean;
}

const delay = (n: number) => ({ '--d': n }) as CSSProperties;

/** The loader's van sprite, recoloured through a mask so it reads on a light sky
 * (CSS url() paths break under the dev server, so the mask is set inline). */
const VAN_SRC = 'url("./assets/loading/van_body.png")';
const VAN_MASK = { WebkitMaskImage: VAN_SRC, maskImage: VAN_SRC } as CSSProperties;

/** Written by scripts/sync-launcher-bg.py from the official launcher (CI, every 6 hours). */
export const HERO_COVER = './assets/art/launcher-bg.webp';
export const HERO_FALLBACK = './assets/art/hero-monolith-sky.webp';

function Cta({
  artifact,
  primary,
}: {
  artifact: PlatformArtifact;
  primary: boolean;
}) {
  const isWin = artifact.platform === 'windows';
  return (
    <a
      href={artifact.downloadUrl}
      download={artifact.fileName}
      className={`btn hero__btn ${primary ? 'btn--primary hero__btn--go' : 'btn--dark'}`}
    >
      <PlatformIcon platform={artifact.platform} size={isWin ? 18 : 20} />
      <span className="btn__text">
        <span className="btn__main">{isWin ? 'Tải cho Windows' : 'Tải cho Android'}</span>
        <span className="btn__sub">
          {formatBytes(artifact.size)} · {isWin ? 'Yostar & Steam' : 'Bản Global'}
        </span>
      </span>
      <span className="hero__go" aria-hidden="true">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 4v14M6 12l6 6 6-6" />
        </svg>
      </span>
    </a>
  );
}

export function Hero({ syncState, visitorPlatform, play }: HeroProps) {
  const tiltRef = useRef<HTMLDivElement | null>(null);
  const data = syncState.data;
  const stats = data?.stats ?? DEFAULT_STELLA_STATS;

  // Mouse-only depth shift on the art. Runs rAF only while easing toward the cursor.
  useEffect(() => {
    const el = tiltRef.current;
    const host = el?.closest('.hero') as HTMLElement | null;
    if (!el || !host || prefersReducedMotion()) return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

    let tx = 0;
    let ty = 0;
    let cx = 0;
    let cy = 0;
    let raf = 0;
    const tick = () => {
      cx += (tx - cx) * 0.08;
      cy += (ty - cy) * 0.08;
      el.style.transform = `translate3d(${(cx * -14).toFixed(2)}px, ${(cy * -10).toFixed(2)}px, 0)`;
      raf = Math.abs(tx - cx) + Math.abs(ty - cy) > 0.002 ? requestAnimationFrame(tick) : 0;
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      tx = e.clientX / window.innerWidth - 0.5;
      ty = e.clientY / window.innerHeight - 0.5;
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const onLeave = () => {
      tx = 0;
      ty = 0;
      if (!raf) raf = requestAnimationFrame(tick);
    };
    host.addEventListener('pointermove', onMove, { passive: true });
    host.addEventListener('pointerleave', onLeave, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  const androidFirst = visitorPlatform === 'android';
  const first = androidFirst ? data?.android : data?.windows;
  const second = androidFirst ? data?.windows : data?.android;

  return (
    <section id="top" className={`hero ${play ? 'is-play' : ''}`} data-loop>
      <div className="hero__sky" aria-hidden="true" />
      <div className="hero__art" aria-hidden="true">
        <div className="hero__tilt" ref={tiltRef}>
          <img
            src={HERO_COVER}
            alt=""
            className="hero__img"
            width={1280}
            height={734}
            fetchPriority="high"
            decoding="async"
            onError={(e) => {
              const img = e.currentTarget;
              if (!img.src.endsWith(HERO_FALLBACK.slice(1))) img.src = HERO_FALLBACK;
            }}
          />
        </div>
      </div>

      {/* soft sky dressing: twinkles up high, clouds drifting along the bottom */}
      <div className="hero__twinkles" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <img key={i} src="./assets/game/star_prismatic.png" alt="" className={`hero__twinkle hero__twinkle--${i}`} width={85} height={90} />
        ))}
      </div>
      <div className="hero__clouds" aria-hidden="true">
        <span className="cloud cloud--far" />
        <span className="cloud cloud--mid" />
        <span className="cloud cloud--near" />
      </div>

      <div className="wrap hero__inner">
        <div className="hero__copy">
          {/* the game's own logo is the headline, like its title screen */}
          <h1 className="hero__title">
            <span className="hero__line" style={delay(0)}>
              <span className="hero__brand">
                <Logo className="hero__logo" />
              </span>
            </span>
            <span className="hero__line" style={delay(1)}>
              <span className="hero__tag">
                <b>Việt Hóa</b>
                <span>v{data?.displayVersion ?? '…'} · miễn phí cho bản Global</span>
              </span>
            </span>
            <span className="hero__line" style={delay(2)}>
              <span className="hero__tagline">
                Lục địa Nova giờ đã nói{' '}
                <em>
                  tiếng Việt
                  <svg viewBox="0 0 200 14" preserveAspectRatio="none" aria-hidden="true">
                    <path d="M3 9 C 40 3, 70 12, 104 7 S 165 3, 197 8" />
                  </svg>
                </em>
                .
              </span>
            </span>
          </h1>

          <p className="hero__lead" style={delay(3)}>
            Cốt truyện, kỹ năng, Đĩa phù văn và {formatViNumber(stats.texturesPatched)} hình ảnh trong game đều đã sang tiếng
            Việt. Cài một lần trên máy tính hoặc điện thoại, bản dịch mới sẽ tự về.
          </p>

          <div className="hero__ctas" style={delay(4)}>
            {first ? <Cta artifact={first} primary /> : <span className="btn btn--primary is-loading">Đang lấy bản mới nhất…</span>}
            {second && <Cta artifact={second} primary={false} />}
          </div>

          {/* the whole trip in three stops, with the game's camper van rolling along */}
          <div className="hero__trip" style={delay(5)}>
            <ol aria-label="Ba bước để chơi bằng tiếng Việt">
              <li>Tải ứng dụng</li>
              <li>Bấm Cài Việt hóa</li>
              <li>Vào game thôi!</li>
            </ol>
            <span className="hero__van" aria-hidden="true">
              <span className="van">
                <img className="van__wheel van__wheel--rear" src="./assets/loading/van_wheel.png" alt="" />
                <img className="van__wheel van__wheel--front" src="./assets/loading/van_wheel.png" alt="" />
                <span className="van__body hero__vanbody" style={VAN_MASK} />
              </span>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
