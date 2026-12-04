import { useEffect, useRef } from 'react';
import { usePrefersReducedMotion } from '../hooks/useMotion';

interface StarWaveCanvasProps {
  active?: boolean;
  className?: string;
}

const VERTEX_SHADER = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

/**
 * Stella Sora Music Disc (Đĩa Nhạc) & Star Tower harmonic resonance wave shader:
 * dual intertwined celestial ribbons (sky-cyan #1FD3D9 & starlight gold #FBBF24)
 * with soft crystalline anti-aliased glow.
 */
const FRAGMENT_SHADER = `
precision highp float;
varying vec2 v_uv;
uniform float u_time;

void main() {
  float x = v_uv.x * 18.8495559;
  float y1 = 0.5 + 0.22 * sin(x - u_time * 1.65) * cos(v_uv.x * 3.14159 + u_time * 0.55);
  float y2 = 0.5 + 0.16 * sin(x * 1.35 + u_time * 1.15 + 1.4);

  float d1 = abs(v_uv.y - y1);
  float d2 = abs(v_uv.y - y2);

  float core1 = 1.0 - smoothstep(0.012, 0.042, d1);
  float halo1 = (1.0 - smoothstep(0.02, 0.20, d1)) * 0.36;

  float core2 = 1.0 - smoothstep(0.012, 0.045, d2);
  float halo2 = (1.0 - smoothstep(0.02, 0.18, d2)) * 0.28;

  vec3 cyanCol = vec3(0.122, 0.827, 0.851);
  vec3 goldCol = vec3(0.984, 0.749, 0.141);

  vec3 col = cyanCol * (core1 * 1.15 + halo1) + goldCol * (core2 * 0.95 + halo2);
  float edgeFade = smoothstep(0.0, 0.16, v_uv.x) * smoothstep(1.0, 0.84, v_uv.x);
  float alpha = clamp((core1 + halo1 + core2 * 0.8 + halo2) * edgeFade, 0.0, 1.0);

  gl_FragColor = vec4(col, alpha);
}
`;

function compileProgram(gl: WebGLRenderingContext): WebGLProgram | null {
  const vs = gl.createShader(gl.VERTEX_SHADER);
  const fs = gl.createShader(gl.FRAGMENT_SHADER);
  if (!vs || !fs) return null;

  gl.shaderSource(vs, VERTEX_SHADER);
  gl.compileShader(vs);
  if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }

  gl.shaderSource(fs, FRAGMENT_SHADER);
  gl.compileShader(fs);
  if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }

  const prog = gl.createProgram();
  if (!prog) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

export function StarWaveCanvas({ active = true, className = '' }: StarWaveCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    let rafId = 0;
    let disposed = false;
    const startTs = performance.now();

    const gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: true,
      premultipliedAlpha: false,
      powerPreference: 'low-power',
    });

    if (gl) {
      const program = compileProgram(gl);
      if (program) {
        const buffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(
          gl.ARRAY_BUFFER,
          new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
          gl.STATIC_DRAW
        );
        const posLoc = gl.getAttribLocation(program, 'a_pos');
        const uTime = gl.getUniformLocation(program, 'u_time');

        const resize = () => {
          const dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth <= 780 ? 1.5 : 2);
          const rect = canvas.getBoundingClientRect();
          const w = Math.max(1, Math.round(rect.width * dpr));
          const h = Math.max(1, Math.round(rect.height * dpr));
          if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
          }
          gl.viewport(0, 0, w, h);
        };

        const render = (now: number) => {
          rafId = 0;
          if (disposed || document.visibilityState === 'hidden') return;
          resize();
          const t = reducedMotion ? 0 : (now - startTs) * 0.001;

          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
          gl.useProgram(program);
          gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
          gl.enableVertexAttribArray(posLoc);
          gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
          gl.uniform1f(uTime, t);
          gl.drawArrays(gl.TRIANGLES, 0, 6);

          if (!reducedMotion) {
            rafId = window.requestAnimationFrame(render);
          }
        };

        const onVis = () => {
          if (document.visibilityState === 'visible' && !rafId && !reducedMotion && !disposed) {
            rafId = window.requestAnimationFrame(render);
          }
        };

        resize();
        render(performance.now());
        window.addEventListener('resize', resize, { passive: true });
        document.addEventListener('visibilitychange', onVis);

        return () => {
          disposed = true;
          if (rafId) window.cancelAnimationFrame(rafId);
          window.removeEventListener('resize', resize);
          document.removeEventListener('visibilitychange', onVis);
          if (buffer) gl.deleteBuffer(buffer);
          gl.deleteProgram(program);
        };
      }
    }

    // 2D Canvas fallback
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize2d = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw2d = (now: number) => {
      rafId = 0;
      if (disposed || document.visibilityState === 'hidden') return;
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      if (w <= 0 || h <= 0) return;

      const t = reducedMotion ? 0 : (now - startTs) * 0.001;
      ctx.clearRect(0, 0, w, h);

      const grad = ctx.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, 'rgba(31, 211, 217, 0)');
      grad.addColorStop(0.25, 'rgba(31, 211, 217, 0.85)');
      grad.addColorStop(0.75, 'rgba(251, 191, 36, 0.78)');
      grad.addColorStop(1, 'rgba(251, 191, 36, 0)');

      ctx.beginPath();
      const samples = 96;
      for (let i = 0; i <= samples; i++) {
        const u = i / samples;
        const x = u * w;
        const y = h * (0.5 + 0.22 * Math.sin(u * Math.PI * 6 - t * 1.65) * Math.cos(u * Math.PI + t * 0.55));
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(draw2d);
      }
    };

    const onVis2d = () => {
      if (document.visibilityState === 'visible' && !rafId && !reducedMotion && !disposed) {
        rafId = window.requestAnimationFrame(draw2d);
      }
    };

    resize2d();
    draw2d(performance.now());
    window.addEventListener('resize', resize2d, { passive: true });
    document.addEventListener('visibilitychange', onVis2d);

    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize2d);
      document.removeEventListener('visibilitychange', onVis2d);
    };
  }, [active, reducedMotion]);

  return <canvas ref={canvasRef} className={`ss-wave-canvas ${className}`.trim()} aria-hidden="true" />;
}
