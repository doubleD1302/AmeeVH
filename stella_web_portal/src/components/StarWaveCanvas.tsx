import { useEffect, useRef } from 'react';
import { usePrefersReducedMotion } from '../hooks/useMotion';

/**
 * Harmonic staff-wave divider inspired by Stella Sora's in-game `Common_BgDisc_01`
 * musical score lines along the Hero horizon.
 */
export function StarWaveCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w = canvas.clientWidth || 1200;
    let h = canvas.clientHeight || 56;
    let rafId = 0;
    let t = 0;
    let paused = document.hidden;

    const resize = () => {
      w = canvas.clientWidth || window.innerWidth;
      h = canvas.clientHeight || 56;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const drawWave = (
      amp: number,
      freq: number,
      phase: number,
      yOffset: number,
      stroke: string,
      lineWidth: number
    ) => {
      ctx.beginPath();
      const step = 8;
      for (let x = 0; x <= w; x += step) {
        const nx = x / Math.max(1, w);
        const envelope = Math.sin(nx * Math.PI);
        const y =
          h * yOffset +
          Math.sin(nx * freq * Math.PI * 2 + phase) * amp * envelope +
          Math.cos(nx * (freq * 1.7) * Math.PI * 2 - phase * 0.7) * (amp * 0.35) * envelope;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    };

    const render = () => {
      if (paused) {
        rafId = 0;
        return;
      }
      ctx.clearRect(0, 0, w, h);
      drawWave(9, 2.2, t * 1.4, 0.52, 'rgba(15, 196, 207, 0.65)', 1.8);
      drawWave(7, 2.8, -t * 1.1 + 1.2, 0.58, 'rgba(36, 64, 117, 0.28)', 1.2);
      drawWave(5.5, 3.4, t * 0.9 + 2.4, 0.46, 'rgba(245, 158, 11, 0.52)', 1.3);

      if (!reducedMotion) {
        t += 0.018;
        rafId = window.requestAnimationFrame(render);
      }
    };

    const onVis = () => {
      paused = document.hidden;
      if (!paused && !reducedMotion && !rafId) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    window.addEventListener('resize', resize, { passive: true });
    document.addEventListener('visibilitychange', onVis);
    render();

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [reducedMotion]);

  return (
    <div className="ss-wave-strip" aria-hidden="true">
      <canvas ref={canvasRef} className="ss-wave-canvas" />
    </div>
  );
}
