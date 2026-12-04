import { useEffect, useRef, useState } from 'react';
import { usePrefersReducedMotion } from '../hooks/useMotion';

export interface LoadingReadiness {
  fontsReady: boolean;
  heroArtReady: boolean;
  dataReady: boolean;
}

export function computeLoadingTarget({
  fontsReady,
  heroArtReady,
  dataReady,
}: LoadingReadiness): number {
  let pct = 14;
  if (fontsReady) pct += 22;
  if (heroArtReady) pct += 32;
  if (dataReady) pct += 32;
  return Math.min(100, pct);
}

export function describeLoadingStage({
  fontsReady,
  heroArtReady,
  dataReady,
}: LoadingReadiness): string {
  if (!fontsReady) return 'Đang nạp phông chữ MiSans Lục địa Nova…';
  if (!heroArtReady) return 'Đang mở khung cảnh Cự Tháp Tinh Tú…';
  if (!dataReady) return 'Đang đồng bộ gói Việt hóa từ GitHub…';
  return 'Khởi hành đến Cự Tháp Tinh Tú!';
}

interface LoadingScreenProps extends LoadingReadiness {
  onFinished: () => void;
}

const MIN_HOLD_MS = 620;
const HARD_TIMEOUT_MS = 2500;
const EXIT_REVEAL_MS = 220;
const EXIT_TOTAL_MS = 680;

export function LoadingScreen({
  fontsReady,
  heroArtReady,
  dataReady,
  onFinished,
}: LoadingScreenProps) {
  const reducedMotion = usePrefersReducedMotion();
  const rootRef = useRef<HTMLDivElement | null>(null);

  const [forcedReady, setForcedReady] = useState(false);
  const [minHoldPassed, setMinHoldPassed] = useState(false);
  const [displayPct, setDisplayPct] = useState(14);
  const [phase, setPhase] = useState<'loading' | 'exiting' | 'done'>('loading');

  const effectiveFlags: LoadingReadiness = forcedReady
    ? { fontsReady: true, heroArtReady: true, dataReady: true }
    : { fontsReady, heroArtReady, dataReady };

  const targetPct = computeLoadingTarget(effectiveFlags);
  const stageText = describeLoadingStage(effectiveFlags);
  const allReady =
    effectiveFlags.fontsReady && effectiveFlags.heroArtReady && effectiveFlags.dataReady;

  useEffect(() => {
    const holdTimer = window.setTimeout(
      () => setMinHoldPassed(true),
      reducedMotion ? 80 : MIN_HOLD_MS
    );
    const maxTimer = window.setTimeout(() => setForcedReady(true), HARD_TIMEOUT_MS);
    return () => {
      window.clearTimeout(holdTimer);
      window.clearTimeout(maxTimer);
    };
  }, [reducedMotion]);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const update = () => {
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      const dy = -0.16 * h;
      const angle = (Math.atan2(dy, w) * 180) / Math.PI;
      const len = Math.sqrt(w * w + dy * dy) + 6;
      el.style.setProperty('--cut-angle', `${angle.toFixed(3)}deg`);
      el.style.setProperty('--cut-len', `${len.toFixed(1)}px`);
    };
    update();
    window.addEventListener('resize', update, { passive: true });
    return () => window.removeEventListener('resize', update);
  }, []);

  useEffect(() => {
    if (reducedMotion) {
      setDisplayPct(100);
      return;
    }
    let rafId = 0;
    const tick = () => {
      setDisplayPct((prev) => {
        if (prev >= targetPct) return prev;
        const delta = Math.max(1.1, (targetPct - prev) * 0.14);
        const next = Math.min(targetPct, prev + delta);
        if (next < targetPct) rafId = window.requestAnimationFrame(tick);
        return next;
      });
    };
    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [targetPct, reducedMotion]);

  useEffect(() => {
    if (phase !== 'loading') return;
    if (allReady && minHoldPassed && displayPct >= 99.2) {
      setDisplayPct(100);
      setPhase('exiting');
    }
  }, [allReady, minHoldPassed, displayPct, phase]);

  useEffect(() => {
    if (phase !== 'exiting') return;
    const revealMs = reducedMotion ? 0 : EXIT_REVEAL_MS;
    const totalMs = reducedMotion ? 60 : EXIT_TOTAL_MS;
    const revealTimer = window.setTimeout(() => onFinished(), revealMs);
    const doneTimer = window.setTimeout(() => setPhase('done'), totalMs);
    return () => {
      window.clearTimeout(revealTimer);
      window.clearTimeout(doneTimer);
    };
  }, [phase, reducedMotion, onFinished]);

  if (phase === 'done') return null;

  const roundedPct = Math.round(displayPct);

  return (
    <div
      ref={rootRef}
      className={`ss-loader ${allReady ? 'ss-loader--ready' : ''} ${
        phase === 'exiting' ? 'ss-loader--exiting' : ''
      }`}
      role="status"
      aria-live="polite"
      aria-label={`Đang tải trang ${roundedPct}%`}
      data-testid="ss-loading-screen"
    >
      <div className="ss-loader-half ss-loader-half--top" aria-hidden="true" />
      <div className="ss-loader-half ss-loader-half--bottom" aria-hidden="true" />

      {/* Rotating Nova Runic Seal */}
      <div className="ss-loader-clockwork" aria-hidden="true">
        <svg viewBox="0 0 1000 1000" className="ss-clockwork-svg">
          <circle
            cx="500"
            cy="500"
            r="430"
            stroke="rgba(36, 64, 117, 0.14)"
            strokeWidth="1.6"
            strokeDasharray="10 12"
            fill="none"
          />
          <circle
            cx="500"
            cy="500"
            r="356"
            stroke="rgba(15, 184, 201, 0.22)"
            strokeWidth="1.4"
            fill="none"
          />
          <polygon
            points="500,126 534,466 874,500 534,534 500,874 466,534 126,500 466,466"
            stroke="rgba(15, 184, 201, 0.18)"
            strokeWidth="1.4"
            fill="rgba(255, 255, 255, 0.25)"
          />
        </svg>
      </div>

      <div className="ss-loader-core">
        <img
          src="./assets/brand/logo-stella-sora.webp"
          alt="Stella Sora"
          className="ss-loader-logo"
        />
        <span className="ss-loader-runes" aria-hidden="true">
          NOVA CONTINENT · STAR TOWER EXPEDITION
        </span>

        {/* Authentic Stella Sora Camper Van Road-Trip Track */}
        <div className="ss-van-track-wrap" aria-hidden="true">
          <div className="ss-van-rail" />
          <div
            className="ss-van-rail-fill"
            style={{ width: `${Math.max(0, Math.min(100, displayPct))}%` }}
          />

          <span className="ss-van-pin ss-van-pin--start">
            <img src="./assets/loading/pin_point_1.png" alt="" />
          </span>
          <span className="ss-van-pin ss-van-pin--mid1">
            <img src="./assets/loading/pin_sign.png" alt="" />
          </span>
          <span className="ss-van-pin ss-van-pin--mid2">
            <img src="./assets/loading/pin_point_2.png" alt="" />
          </span>
          <span className="ss-van-pin ss-van-pin--end">
            <img src="./assets/loading/pin_point_1.png" alt="" />
          </span>

          <div
            className="ss-van-actor"
            style={{ left: `${Math.max(0, Math.min(100, displayPct))}%` }}
          >
            <div className="ss-van-star">
              <img src="./assets/loading/van_star.png" alt="" />
            </div>
            <div className="ss-van-body">
              <img src="./assets/loading/van_car.png" alt="" />
            </div>
            <div className="ss-van-smoke">
              <span className="ss-smoke-puff ss-smoke-puff--1">
                <img src="./assets/loading/van_smoke.png" alt="" />
              </span>
              <span className="ss-smoke-puff ss-smoke-puff--2">
                <img src="./assets/loading/van_smoke.png" alt="" />
              </span>
            </div>
          </div>
        </div>

        <div className="ss-loader-row">
          <span className="ss-loader-stage">{stageText}</span>
          <span className="ss-loader-pct">{roundedPct}%</span>
        </div>
      </div>

      <div className="ss-loader-beam" aria-hidden="true" />
    </div>
  );
}
