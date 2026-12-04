import { useEffect, useRef, useState } from 'react';

/*
 * Motion helpers. Rule for this file: nothing here may run a continuous
 * animation loop or set React state on every scroll frame. Scroll-linked
 * visuals live in CSS (scroll-driven animations), JS only flips classes
 * when something enters the viewport.
 */

const reducedQuery = '(prefers-reduced-motion: reduce)';

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(reducedQuery).matches
    : false;
}

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(prefersReducedMotion);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia(reducedQuery);
    const onChange = () => setReduced(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

/** Native smooth scroll; offsets come from `scroll-margin-top` in CSS. */
export function scrollToSection(id: string): void {
  if (typeof window === 'undefined') return;
  const behavior: ScrollBehavior = prefersReducedMotion() ? 'auto' : 'smooth';
  if (id === 'top') {
    window.scrollTo({ top: 0, behavior });
    return;
  }
  document.getElementById(id)?.scrollIntoView({ behavior, block: 'start' });
}

/**
 * One shared IntersectionObserver for every `[data-reveal]` element.
 * Adds `is-in` once and stops watching, so it costs nothing after the reveal.
 */
let revealObserver: IntersectionObserver | null = null;

function getRevealObserver(): IntersectionObserver | null {
  if (typeof IntersectionObserver === 'undefined') return null;
  if (!revealObserver) {
    revealObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-in');
            revealObserver?.unobserve(entry.target);
          }
        }
      },
      { rootMargin: '0px 0px -12% 0px', threshold: 0.01 }
    );
  }
  return revealObserver;
}

/** Call once from the app root; picks up every `[data-reveal]` in the document. */
export function useRevealAll(deps: unknown[] = []): void {
  useEffect(() => {
    const observer = getRevealObserver();
    const nodes = document.querySelectorAll<HTMLElement>('[data-reveal]:not(.is-in)');
    if (!observer || prefersReducedMotion()) {
      nodes.forEach((n) => n.classList.add('is-in'));
      return;
    }
    nodes.forEach((n) => observer.observe(n));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/**
 * Pauses looping decoration (clouds, twinkles, the van, ticker bands) while its
 * `[data-loop]` block is off screen: CSS sees `.is-offscreen` and sets
 * `animation-play-state: paused`, so phones stop compositing frames nobody sees.
 */
export function useLoopPause(deps: unknown[] = []): void {
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) e.target.classList.toggle('is-offscreen', !e.isIntersecting);
      },
      { rootMargin: '120px 0px' }
    );
    document.querySelectorAll<HTMLElement>('[data-loop]').forEach((n) => io.observe(n));
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/** True once the element has entered the viewport (one-shot). */
export function useInView<T extends HTMLElement>(margin = '0px 0px -15% 0px') {
  const ref = useRef<T | null>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || inView) return;
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setInView(true);
          io.disconnect();
        }
      },
      { rootMargin: margin }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [inView, margin]);
  return { ref, inView };
}

/**
 * Which section is under the reading line. State only changes when the
 * section changes, never per scroll frame.
 */
export function useActiveSection(ids: readonly string[]): string {
  const [active, setActive] = useState<string>(ids[0] ?? 'top');
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const visible = new Map<string, boolean>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) visible.set(e.target.id, e.isIntersecting);
        const current = ids.find((id) => visible.get(id));
        if (current) setActive((prev) => (prev === current ? prev : current));
      },
      // a thin band 35% down the viewport acts as the reading line
      { rootMargin: '-35% 0px -64% 0px', threshold: 0 }
    );
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, [ids]);
  return active;
}

/** Eased count-up, runs once per target and only while `active`. */
export function useCountUp(target: number, active: boolean, durationMs = 1400): number {
  const [value, setValue] = useState(0);
  const doneRef = useRef<number | null>(null);

  useEffect(() => {
    if (!Number.isFinite(target) || target <= 0) {
      setValue(0);
      return;
    }
    if (!active) return;
    if (prefersReducedMotion() || doneRef.current === target) {
      doneRef.current = target;
      setValue(target);
      return;
    }
    let raf = 0;
    const from = doneRef.current ?? 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 4);
      setValue(Math.round(from + (target - from) * eased));
      if (t < 1) raf = requestAnimationFrame(step);
      else doneRef.current = target;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, active, durationMs]);

  return value;
}
