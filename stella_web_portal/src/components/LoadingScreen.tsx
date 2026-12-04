import { useEffect, useRef, useState } from 'react';
import { usePrefersReducedMotion } from '../hooks/useMotion';

export interface LoadingProgressInput {
  fontsReady: boolean;
  heroArtReady: boolean;
  dataReady: boolean;
}

export function computeLoadingTarget(input: LoadingProgressInput): number {
  let pct = 14;
  if (input.fontsReady) pct += 22;
  if (input.heroArtReady) pct += 32;
  if (input.dataReady) pct += 32;
  return Math.min(100, pct);
}

export function describeLoadingStage(input: LoadingProgressInput): string {
  if (!input.heroArtReady || !input.fontsReady) {
    return 'Đang nạp phông chữ & khung cảnh Lục địa Nova…';
  }
  if (!input.dataReady) {
    return 'Đang đồng bộ phiên bản mới nhất từ GitHub…';
  }
  return 'Khởi hành đến Cự Tháp Tinh Tú!';
}

interface LoadingScreenProps {
  fontsReady: boolean;
  heroArtReady: boolean;
  dataReady: boolean;
  onFinished: () => void;
}

const EXIT_REVEAL_MS = 420;
const EXIT_TOTAL_MS = 960;

/**
 * Authentic Stella Sora expedition loading curtain:
 * Porcelain-sky celestial clockwork + iconic Camper Van road-trip track
 * (Transition_Style_7_Car_01, yellow star, exhaust puffs, milestone pins),
 * paired with real asset readiness, unconditional 2.5s fail-safe timer,
 * instant release under reduced-motion, and diagonal Starlight Horizon split.
 */
export function LoadingScreen({
  fontsReady,
  heroArtReady,
  dataReady,
  onFinished,
}: LoadingScreenProps) {
  const reducedMotion = usePrefersReducedMotion();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [displayPct, setDisplayPct] = useState(reducedMotion ? 100 : 8);
  const [phase, setPhase] = useState<'loading' | 'exiting' | 'done'>('loading');
  const [minHoldPassed, setMinHoldPassed] = useState(reducedMotion);
  const [safetyUnlocked, setSafetyUnlocked] = useState(false);

  const allReady = (fontsReady && heroArtReady && dataReady) || safetyUnlocked;
  const targetPct = allReady
    ? 100
    : computeLoadingTarget({ fontsReady, heroArtReady, dataReady });
  const stageText = allReady
    ? displayPct >= 99
      ? 'Khởi hành đến Cự Tháp Tinh Tú!'
      : 'Hoàn tất chuẩn bị hành trang…'
    : describeLoadingStage({ fontsReady, heroArtReady, dataReady });

  useEffect(() => {
    if (phase !== 'loading') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [phase]);

  // Hard unconditional fail-safe cap (2.5s)
  useEffect(() => {
    const maxTimer = window.setTimeout(() => setSafetyUnlocked(true), 2500);
    return () => window.clearTimeout(maxTimer);
  }, []);

  useEffect(() => {
    if (reducedMotion) {
      setMinHoldPassed(true);
      return;
    }
    const minTimer = window.setTimeout(() => setMinHoldPassed(true), 880);
    return () => window.clearTimeout(minTimer);
  }, [reducedMotion]);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const update = () => {
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      const dy = -0.18 * h;
      const angle = (Math.atan2(dy, w) * 180) / Math.PI;
      const len = Math.sqrt(w * w + dy * dy) + 4;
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
        const delta = Math.max(0.95, (targetPct - prev) * 0.12);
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

      {/* Rotating Stella Sora Celestial Clockwork Ring */}
      <div className="ss-loader-clockwork" aria-hidden="true">
        <svg viewBox="0 0 1000 1000" className="ss-clockwork-svg">
          <circle
            cx="500"
            cy="500"
            r="436"
            stroke="rgba(56, 189, 248, 0.22)"
            strokeWidth="2"
            fill="none"
            strokeDasharray="12 10"
          />
          <circle
            cx="500"
            cy="500"
            r="360"
            stroke="rgba(255, 255, 255, 0.14)"
            strokeWidth="1.2"
            fill="none"
          />
          <circle
            cx="500"
            cy="500"
            r="286"
            stroke="rgba(251, 191, 36, 0.2)"
            strokeWidth="1.8"
            fill="none"
            strokeDasharray="20 12"
          />
          <line
            x1="500"
            y1="60"
            x2="500"
            y2="940"
            stroke="rgba(186, 230, 253, 0.12)"
            strokeWidth="1.2"
            strokeDasharray="8 8"
          />
          <line
            x1="60"
            y1="500"
            x2="940"
            y2="500"
            stroke="rgba(186, 230, 253, 0.12)"
            strokeWidth="1.2"
            strokeDasharray="8 8"
          />
        </svg>
      </div>

      <div className="ss-loader-aura" aria-hidden="true" />

      <div className="ss-loader-core">
        <img
          src="./assets/brand/logo-stella-sora.webp"
          alt="Stella Sora"
          className="ss-loader-logo"
        />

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

      {/* Starlight Horizon Beam that splits the curtain open */}
      <div className="ss-loader-beam" aria-hidden="true" />
    </div>
  );
}
