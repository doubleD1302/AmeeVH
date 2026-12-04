import { useEffect, useRef } from 'react';
import { usePrefersReducedMotion } from '../hooks/useMotion';

interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  speed: number;
  kind: 'cyan' | 'gold' | 'petal';
  rot: number;
  vrot: number;
}

function drawFourPointStar(ctx: CanvasRenderingContext2D, r: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  const inner = r * 0.28;
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : inner;
    const angle = (i * Math.PI) / 4;
    const px = Math.cos(angle) * rad;
    const py = Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

export function StarlightCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    if (reducedMotion) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let rafId = 0;
    let paused = document.hidden;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const count = width < 768 ? 16 : 30;
    const motes: Mote[] = Array.from({ length: count }, (_, i) => {
      const kind: Mote['kind'] = i % 5 === 0 ? 'gold' : i % 3 === 0 ? 'petal' : 'cyan';
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        vx: 0.16 + Math.random() * 0.28,
        vy: -0.14 - Math.random() * 0.22,
        size: kind === 'petal' ? 4.5 + Math.random() * 4 : 4 + Math.random() * 5.5,
        phase: Math.random() * Math.PI * 2,
        speed: 0.014 + Math.random() * 0.018,
        kind,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.014,
      };
    });

    const onVisibility = () => {
      paused = document.hidden;
      if (!paused && !rafId) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    const render = () => {
      if (paused) {
        rafId = 0;
        return;
      }
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        m.phase += m.speed;
        m.x += m.vx + Math.sin(m.phase * 0.7) * 0.18;
        m.y += m.vy;
        m.rot += m.vrot;

        if (m.x > width + 20) m.x = -20;
        if (m.y < -20) {
          m.y = height + 20;
          m.x = Math.random() * width;
        }

        const alpha = 0.18 + ((Math.sin(m.phase) + 1) * 0.5) * 0.34;
        ctx.save();
        ctx.translate(m.x, m.y);
        ctx.rotate(m.rot);
        ctx.globalAlpha = alpha;

        if (m.kind === 'cyan') {
          drawFourPointStar(ctx, m.size, '#0FB8C9');
        } else if (m.kind === 'gold') {
          drawFourPointStar(ctx, m.size, '#F59E0B');
        } else {
          ctx.fillStyle = 'rgba(91, 184, 245, 0.55)';
          ctx.beginPath();
          ctx.ellipse(0, 0, m.size * 1.15, m.size * 0.48, 0.3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(render);
    };

    window.addEventListener('resize', resize, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    rafId = window.requestAnimationFrame(render);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [reducedMotion]);

  if (reducedMotion) return null;

  return <canvas ref={canvasRef} className="ss-starlight-canvas" aria-hidden="true" />;
}
