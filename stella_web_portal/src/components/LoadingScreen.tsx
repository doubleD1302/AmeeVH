import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { prefersReducedMotion } from '../hooks/useMotion';

export interface LoadingReadiness {
  fontsReady: boolean;
  heroArtReady: boolean;
  dataReady: boolean;
}

export function computeLoadingTarget({ fontsReady, heroArtReady, dataReady }: LoadingReadiness): number {
  let pct = 14;
  if (fontsReady) pct += 22;
  if (heroArtReady) pct += 32;
  if (dataReady) pct += 32;
  return Math.min(100, pct);
}

export function describeLoadingStage({ fontsReady, heroArtReady, dataReady }: LoadingReadiness): string {
  if (!fontsReady) return 'Đang nạp phông chữ Lục địa Nova…';
  if (!heroArtReady) return 'Đang vén màn khung cảnh…';
  if (!dataReady) return 'Đang lấy bản Việt hóa mới nhất từ GitHub…';
  return 'Khởi hành tới Cự Tháp Tinh Tú!';
}

interface LoadingScreenProps extends LoadingReadiness {
  /** Called when the curtain starts opening; the hero animates in from here. */
  onOpen: () => void;
}

const LOGO_MASK = {
  WebkitMaskImage: 'url("./assets/brand/logo-white.webp")',
  maskImage: 'url("./assets/brand/logo-white.webp")',
} as CSSProperties;
const MIN_HOLD_MS = 650;
const RUNES = 'STELLA SORA VIET HOA NOVA '.repeat(4);
const CHECKS: Array<{ key: keyof LoadingReadiness; label: string }> = [
  { key: 'fontsReady', label: 'Phông chữ tiếng Việt' },
  { key: 'heroArtReady', label: 'Ảnh bìa mới nhất' },
  { key: 'dataReady', label: 'Bản Việt hóa mới nhất' },
];
const HARD_TIMEOUT_MS = 3000;
const REMOVE_AFTER_OPEN_MS = 800;

/**
 * Loading page: the camper van drives along the road as real assets finish
 * (fonts, hero art, release data), then the screen splits diagonally.
 * Only transform/opacity move; the progress loop stops as soon as it arrives.
 */
export function LoadingScreen({ fontsReady, heroArtReady, dataReady, onOpen }: LoadingScreenProps) {
  const [reduced] = useState(prefersReducedMotion);
  const [forced, setForced] = useState(false);
  const [held, setHeld] = useState(false);
  const [shown, setShown] = useState(14);
  const [phase, setPhase] = useState<'loading' | 'open' | 'gone'>('loading');
  const shownRef = useRef(14);

  const flags: LoadingReadiness = forced
    ? { fontsReady: true, heroArtReady: true, dataReady: true }
    : { fontsReady, heroArtReady, dataReady };
  const target = computeLoadingTarget(flags);
  const allReady = flags.fontsReady && flags.heroArtReady && flags.dataReady;

  useEffect(() => {
    document.documentElement.classList.add('is-loading');
    const hold = window.setTimeout(() => setHeld(true), reduced ? 0 : MIN_HOLD_MS);
    const force = window.setTimeout(() => setForced(true), HARD_TIMEOUT_MS);
    return () => {
      window.clearTimeout(hold);
      window.clearTimeout(force);
      document.documentElement.classList.remove('is-loading');
    };
  }, [reduced]);

  // Ease the displayed percentage toward the target; stops when it gets there.
  useEffect(() => {
    // rAF does not run in a background tab; after the hard timeout (or with
    // reduced motion) jump straight to the target so the page never stays covered
    if (reduced || forced) {
      shownRef.current = target;
      setShown(target);
      return;
    }
    let raf = 0;
    const tick = () => {
      const prev = shownRef.current;
      if (prev >= target) return;
      const next = Math.min(target, prev + Math.max(0.9, (target - prev) * 0.12));
      shownRef.current = next;
      setShown(next);
      if (next < target) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, reduced, forced]);

  useEffect(() => {
    if (phase !== 'loading' || !allReady || !held || shown < 99.5) return;
    setPhase('open');
    document.documentElement.classList.remove('is-loading');
    onOpen();
  }, [phase, allReady, held, shown, onOpen]);

  // Separate effect: the one above re-runs when phase changes, which would cancel this timer.
  useEffect(() => {
    if (phase !== 'open') return;
    const t = window.setTimeout(() => setPhase('gone'), reduced ? 0 : REMOVE_AFTER_OPEN_MS);
    return () => window.clearTimeout(t);
  }, [phase, reduced]);

  if (phase === 'gone') return null;

  const pct = Math.round(shown);
  const style = { '--p': shown / 100 } as CSSProperties;

  return (
    <div
      className={`loader loader--${phase}`}
      role="status"
      aria-live="polite"
      aria-label={`Đang tải trang ${pct}%`}
      data-testid="ss-loading-screen"
      style={style}
    >
      <div className="loader__half loader__half--a" aria-hidden="true" />
      <div className="loader__half loader__half--b" aria-hidden="true" />
      <div className="loader__slash" aria-hidden="true" />

      <div className="loader__runes" aria-hidden="true">
        <span className="loader__rune-row">{RUNES}</span>
        <span className="loader__rune-row loader__rune-row--b">{RUNES}</span>
      </div>

      <div className="loader__hud" aria-hidden="true">
        <i className="hud hud--tl" />
        <i className="hud hud--tr" />
        <i className="hud hud--bl" />
        <i className="hud hud--br" />
        <span className="loader__tag loader__tag--l">Việt hóa miễn phí</span>
        <span className="loader__tag loader__tag--r">EN → VI · Global</span>
      </div>

      <div className="loader__core">
        <div className="loader__mark" style={LOGO_MASK}>
          <img src="./assets/brand/logo-white.webp" alt="Stella Sora" className="loader__logo" width={634} height={192} />
          <span className="loader__sheen" aria-hidden="true" />
        </div>

        <div className="road" aria-hidden="true">
          <div className="road__rail" />
          <div className="road__fill" />
          <img className="road__pin road__pin--0" src="./assets/loading/pin_point_1.png" alt="" />
          <img className="road__pin road__pin--1" src="./assets/loading/pin_sign.png" alt="" />
          <img className="road__pin road__pin--2" src="./assets/loading/pin_point_2.png" alt="" />
          <img className="road__pin road__pin--3" src="./assets/loading/pin_point_1.png" alt="" />
          <div className="road__lane">
            {/* the camper van from the game's own transition screen (ui_transitionex) */}
            <div className="van">
              <span className="van__puff van__puff--1" />
              <span className="van__puff van__puff--2" />
              <img className="van__wheel van__wheel--rear" src="./assets/loading/van_wheel.png" alt="" />
              <img className="van__wheel van__wheel--front" src="./assets/loading/van_wheel.png" alt="" />
              <img className="van__body" src="./assets/loading/van_body.png" alt="" width={167} height={92} />
            </div>
          </div>
        </div>
        <p className="loader__stage">{describeLoadingStage(flags)}</p>
      </div>

      <ul className="loader__checks" aria-hidden="true">
        {CHECKS.map((c) => (
          <li key={c.key} className={flags[c.key] ? 'is-done' : ''}>
            <i />
            {c.label}
          </li>
        ))}
      </ul>

      <p className="loader__pct" aria-hidden="true">
        {pct}
        <small>%</small>
      </p>
    </div>
  );
}
