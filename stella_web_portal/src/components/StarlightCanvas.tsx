import { useEffect, useRef } from 'react';
import { usePrefersReducedMotion } from '../hooks/useMotion';

type StarTone = 'cyan' | 'gold' | 'petal' | 'diamond';

interface StarParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  depth: number;
  rot: number;
  vRot: number;
  tone: StarTone;
}

function createOrbSprite(coreRgba: string, midRgba: string): HTMLCanvasElement {
  const size = 32;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const c = off.getContext('2d');
  if (!c) return off;

  const half = size / 2;
  const grad = c.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, coreRgba);
  grad.addColorStop(0.28, midRgba);
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  c.fillStyle = grad;
  c.fillRect(0, 0, size, size);
  return off;
}

function createFourPointStarSprite(coreRgba: string, glowRgba: string): HTMLCanvasElement {
  const size = 36;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const c = off.getContext('2d');
  if (!c) return off;

  const half = size / 2;
  const grad = c.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, coreRgba);
  grad.addColorStop(0.42, glowRgba);
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  c.fillStyle = grad;
  c.fillRect(0, 0, size, size);

  c.fillStyle = coreRgba;
  c.beginPath();
  c.moveTo(half, 3);
  c.quadraticCurveTo(half + 2.2, half - 2.2, size - 3, half);
  c.quadraticCurveTo(half + 2.2, half + 2.2, half, size - 3);
  c.quadraticCurveTo(half - 2.2, half + 2.2, 3, half);
  c.quadraticCurveTo(half - 2.2, half - 2.2, half, 3);
  c.closePath();
  c.fill();
  return off;
}

function createPetalSprite(): HTMLCanvasElement {
  const size = 32;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const c = off.getContext('2d');
  if (!c) return off;

  c.save();
  c.translate(size / 2, size / 2);
  const grad = c.createLinearGradient(-8, -10, 8, 10);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
  grad.addColorStop(0.7, 'rgba(224, 242, 254, 0.65)');
  grad.addColorStop(1, 'rgba(186, 230, 253, 0.1)');
  c.fillStyle = grad;
  c.beginPath();
  c.moveTo(0, -10);
  c.bezierCurveTo(7, -6, 7, 5, 0, 10);
  c.bezierCurveTo(-5, 5, -6, -5, 0, -10);
  c.closePath();
  c.fill();
  c.restore();
  return off;
}

/**
 * Full-viewport Stella Sora celestial atmosphere canvas:
 * Star Tower sky-cyan motes, 4-pointed prismatic stars, warm gold stardust,
 * and floating white Nova flower petals (matching official key art).
 * Zero per-frame shadowBlur calls (100% sprite-cached for 60fps mobile & desktop).
 */
export function StarlightCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    if (reducedMotion) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const sprites: Record<StarTone, HTMLCanvasElement> = {
      cyan: createOrbSprite('rgba(224, 252, 255, 1)', 'rgba(31, 211, 217, 0.68)'),
      gold: createOrbSprite('rgba(255, 250, 224, 0.96)', 'rgba(251, 191, 36, 0.56)'),
      diamond: createFourPointStarSprite('rgba(255, 255, 255, 0.98)', 'rgba(56, 189, 248, 0.48)'),
      petal: createPetalSprite(),
    };

    let width = 0;
    let height = 0;
    let rafId = 0;
    let pointerX = 0;
    let pointerY = 0;
    let smoothPx = 0;
    let smoothPy = 0;
    let lastScrollY = window.scrollY;
    let scrollBoost = 0;

    const particles: StarParticle[] = [];

    const spawn = (randomY: boolean): StarParticle => {
      const roll = Math.random();
      const tone: StarTone =
        roll < 0.42
          ? 'cyan'
          : roll < 0.66
            ? 'gold'
            : roll < 0.84
              ? 'diamond'
              : 'petal';
      const depth = tone === 'petal' ? 0.65 + Math.random() * 0.65 : 0.45 + Math.random() * 0.85;
      const maxLife = 320 + Math.random() * 360;
      const isPetal = tone === 'petal';
      return {
        x: Math.random() * width,
        y: randomY
          ? Math.random() * height
          : isPetal
            ? -24 - Math.random() * 40
            : height + 18 + Math.random() * 50,
        vx: isPetal ? (0.18 + Math.random() * 0.28) * depth : (Math.random() - 0.42) * 0.2 * depth,
        vy: isPetal ? (0.24 + Math.random() * 0.34) * depth : -(0.14 + Math.random() * 0.36) * depth,
        size:
          tone === 'diamond'
            ? 5.5 + Math.random() * 5.5
            : isPetal
              ? 6 + Math.random() * 5
              : 4 + Math.random() * 6.5,
        alpha: isPetal ? 0.24 + Math.random() * 0.34 : 0.2 + Math.random() * 0.46,
        life: randomY ? Math.random() * maxLife : 0,
        maxLife,
        depth,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.024,
        tone,
      };
    };

    const resize = () => {
      const isMobile = window.innerWidth <= 780;
      const dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const targetCount = isMobile ? 20 : 42;
      while (particles.length < targetCount) {
        particles.push(spawn(true));
      }
      if (particles.length > targetCount) {
        particles.length = targetCount;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || width <= 0 || height <= 0) return;
      pointerX = (e.clientX / width - 0.5) * 16;
      pointerY = (e.clientY / height - 0.5) * 10;
    };

    const onScroll = () => {
      const dy = window.scrollY - lastScrollY;
      lastScrollY = window.scrollY;
      scrollBoost = Math.max(-5, Math.min(5, scrollBoost + dy * 0.036));
    };

    const draw = () => {
      rafId = 0;
      if (document.visibilityState === 'hidden') return;

      ctx.clearRect(0, 0, width, height);
      scrollBoost *= 0.9;
      smoothPx += (pointerX - smoothPx) * 0.06;
      smoothPy += (pointerY - smoothPy) * 0.06;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.life += 1;
        p.rot += p.vRot;
        p.x += p.vx + Math.sin(p.life * 0.016 + i) * 0.15 * p.depth;
        p.y += p.vy - scrollBoost * (0.2 + p.depth * 0.22);

        if (
          p.life >= p.maxLife ||
          p.y < -50 ||
          p.y > height + 90 ||
          p.x < -50 ||
          p.x > width + 50
        ) {
          particles[i] = spawn(false);
          continue;
        }

        const progress = p.life / p.maxLife;
        const fade =
          progress < 0.16
            ? progress / 0.16
            : progress > 0.76
              ? (1 - progress) / 0.24
              : 1;
        const twinkle =
          p.tone === 'diamond'
            ? 0.65 + 0.35 * Math.sin(p.life * 0.085 + i * 2.1)
            : 0.85 + 0.15 * Math.sin(p.life * 0.06 + i * 1.4);
        const opacity = p.alpha * fade * twinkle;

        const px = p.x + smoothPx * p.depth;
        const py = p.y + smoothPy * p.depth;
        const r = p.size * (0.86 + 0.14 * twinkle);

        ctx.globalAlpha = opacity;
        if (p.tone === 'petal') {
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(p.rot);
          ctx.drawImage(sprites.petal, -r, -r, r * 2, r * 2);
          ctx.restore();
        } else {
          ctx.drawImage(sprites[p.tone], px - r, py - r, r * 2, r * 2);
        }
      }

      ctx.globalAlpha = 1;
      rafId = window.requestAnimationFrame(draw);
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible' && !rafId) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    resize();
    rafId = window.requestAnimationFrame(draw);
    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [reducedMotion]);

  if (reducedMotion) return null;

  return <canvas ref={canvasRef} className="ss-starlight-canvas" aria-hidden="true" />;
}
