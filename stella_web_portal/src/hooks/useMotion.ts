import { useEffect, useRef, useState, type RefObject } from 'react';

/**
 * Tracks whether the user prefers reduced motion so canvas/WebGL/parallax effects
 * degrade gracefully without disabling core functionality.
 */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

/**
 * Custom smooth scroll to a section id with quartic ease-out deceleration and sticky navbar offset.
 * Cancels immediately if the user wheels, touches, or presses a key mid-flight.
 */
let activeScrollCancel: (() => void) | null = null;

export function smoothScrollToSection(id: string): void {
  if (typeof window === 'undefined') return;
  if (activeScrollCancel) {
    activeScrollCancel();
    activeScrollCancel = null;
  }

  const targetY = (() => {
    if (id === 'top') return 0;
    const el = document.getElementById(id);
    if (!el) return 0;
    const navOffset = window.innerWidth <= 780 ? 64 : 74;
    return Math.max(0, el.getBoundingClientRect().top + window.scrollY - navOffset);
  })();

  const reduced =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (reduced) {
    window.scrollTo(0, targetY);
    return;
  }

  const startY = window.scrollY;
  const distance = targetY - startY;
  if (Math.abs(distance) < 4) return;

  const duration = Math.min(860, Math.max(400, Math.abs(distance) * 0.4));
  const startTime = performance.now();
  let rafId = 0;

  const cancel = () => {
    if (rafId) window.cancelAnimationFrame(rafId);
    window.removeEventListener('wheel', cancel);
    window.removeEventListener('touchstart', cancel);
    window.removeEventListener('keydown', cancel);
    activeScrollCancel = null;
  };

  activeScrollCancel = cancel;
  window.addEventListener('wheel', cancel, { passive: true });
  window.addEventListener('touchstart', cancel, { passive: true });
  window.addEventListener('keydown', cancel, { passive: true });

  const step = (now: number) => {
    const elapsed = now - startTime;
    const t = Math.min(1, elapsed / duration);
    const eased = 1 - Math.pow(1 - t, 4);
    window.scrollTo(0, startY + distance * eased);
    if (t < 1) {
      rafId = window.requestAnimationFrame(step);
    } else {
      cancel();
    }
  };

  rafId = window.requestAnimationFrame(step);
}

/**
 * Triggers a one-shot visibility flag when a section scrolls into view.
 */
export function useScrollReveal<T extends HTMLElement>(threshold = 0.04) {
  const reducedMotion = usePrefersReducedMotion();
  const ref = useRef<T | null>(null);
  const [visible, setVisible] = useState(reducedMotion);

  useEffect(() => {
    if (reducedMotion) {
      setVisible(true);
      return;
    }
    const el = ref.current;
    if (!el || visible) return;

    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: Math.min(0.06, threshold), rootMargin: '0px 0px -12px 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [threshold, visible, reducedMotion]);

  return { ref, visible };
}

/* ==================== SINGLE COALESCED rAF SCROLL COORDINATOR ==================== */

interface ParallaxTarget {
  el: HTMLElement;
  onProgress?: (readingP: number) => void;
}

interface ScrollSnapshot {
  scrollY: number;
  innerHeight: number;
  scrollHeight: number;
}

type MetricsSubscriber = (snap: ScrollSnapshot) => void;

const parallaxTargets = new Set<ParallaxTarget>();
const metricsSubscribers = new Set<MetricsSubscriber>();
let coordinatorRaf = 0;
let coordinatorBound = false;

function runCoalescedFrame() {
  coordinatorRaf = 0;
  if (typeof window === 'undefined') return;

  // PASS 1 — READ ALL DOM GEOMETRY ONCE
  const vh = window.innerHeight || 1;
  const scrollY = window.scrollY;
  const scrollHeight = document.documentElement.scrollHeight || vh;

  const measured: Array<{
    target: ParallaxTarget;
    clamped: number;
    shift: number;
    readingP: number;
  }> = [];

  for (const target of parallaxTargets) {
    const rect = target.el.getBoundingClientRect();
    const total = vh + rect.height;
    const raw = total > 0 ? (vh - rect.top) / total : 0;
    const clamped = Math.min(1, Math.max(0, raw));
    const shift = (clamped - 0.5) * 2;
    const readingP = Math.min(
      1,
      Math.max(0, (vh * 0.62 - rect.top) / Math.max(1, rect.height * 0.78))
    );
    measured.push({ target, clamped, shift, readingP });
  }

  // PASS 2 — WRITE CSS CUSTOM PROPERTIES & NOTIFY SUBSCRIBERS
  for (let i = 0; i < measured.length; i++) {
    const item = measured[i];
    const style = item.target.el.style;
    style.setProperty('--sec-p', item.clamped.toFixed(4));
    style.setProperty('--sec-shift', item.shift.toFixed(4));
    style.setProperty('--sec-read', item.readingP.toFixed(4));
    item.target.onProgress?.(item.readingP);
  }

  const snap: ScrollSnapshot = { scrollY, innerHeight: vh, scrollHeight };
  for (const sub of metricsSubscribers) {
    sub(snap);
  }
}

function scheduleCoordinator() {
  if (!coordinatorRaf && typeof window !== 'undefined') {
    coordinatorRaf = window.requestAnimationFrame(runCoalescedFrame);
  }
}

function ensureCoordinatorBound() {
  if (coordinatorBound || typeof window === 'undefined') return;
  coordinatorBound = true;
  window.addEventListener('scroll', scheduleCoordinator, { passive: true });
  window.addEventListener('resize', scheduleCoordinator, { passive: true });
}

function maybeUnbindCoordinator() {
  if (
    coordinatorBound &&
    parallaxTargets.size === 0 &&
    metricsSubscribers.size === 0 &&
    typeof window !== 'undefined'
  ) {
    coordinatorBound = false;
    if (coordinatorRaf) {
      window.cancelAnimationFrame(coordinatorRaf);
      coordinatorRaf = 0;
    }
    window.removeEventListener('scroll', scheduleCoordinator);
    window.removeEventListener('resize', scheduleCoordinator);
  }
}

export function useSectionParallax(
  ref: RefObject<HTMLElement | null>,
  onProgress?: (progress: number) => void,
  resetKey?: string | number
): void {
  const reducedMotion = usePrefersReducedMotion();
  const callbackRef = useRef(onProgress);
  callbackRef.current = onProgress;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (reducedMotion) {
      el.style.setProperty('--sec-p', '1');
      el.style.setProperty('--sec-shift', '0');
      el.style.setProperty('--sec-read', '1');
      callbackRef.current?.(1);
      return;
    }

    const entry: ParallaxTarget = {
      el,
      onProgress: (p) => callbackRef.current?.(p),
    };

    parallaxTargets.add(entry);
    ensureCoordinatorBound();
    scheduleCoordinator();

    return () => {
      parallaxTargets.delete(entry);
      maybeUnbindCoordinator();
    };
  }, [ref, reducedMotion, resetKey]);
}

export function useScrollMetrics(sectionIds: readonly string[]) {
  const [progress, setProgress] = useState(0);
  const [activeId, setActiveId] = useState<string>('top');

  useEffect(() => {
    const onFrame: MetricsSubscriber = ({ scrollY, innerHeight, scrollHeight }) => {
      const scrollable = Math.max(1, scrollHeight - innerHeight);
      const nextProgress = Math.min(1, Math.max(0, scrollY / scrollable));
      setProgress((prev) => (Math.abs(prev - nextProgress) > 0.001 ? nextProgress : prev));

      if (scrollY < 120) {
        const first = sectionIds[0] ?? 'top';
        setActiveId((prev) => (prev === first ? prev : first));
        return;
      }

      if (scrollY + innerHeight >= scrollHeight - 40) {
        const last = sectionIds[sectionIds.length - 1] ?? 'top';
        setActiveId((prev) => (prev === last ? prev : last));
        return;
      }

      const triggerY = scrollY + innerHeight * 0.36;
      let current = sectionIds[0] ?? 'top';
      for (const id of sectionIds) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top + scrollY <= triggerY) {
          current = id;
        }
      }
      setActiveId((prev) => (prev === current ? prev : current));
    };

    metricsSubscribers.add(onFrame);
    ensureCoordinatorBound();
    scheduleCoordinator();

    return () => {
      metricsSubscribers.delete(onFrame);
      maybeUnbindCoordinator();
    };
  }, [sectionIds]);

  return { progress, activeId };
}

export function useCountUp(target: number, active: boolean, durationMs = 950): number {
  const reducedMotion = usePrefersReducedMotion();
  const [value, setValue] = useState(0);
  const completedTargetRef = useRef<number | null>(null);

  useEffect(() => {
    if (!Number.isFinite(target) || target <= 0) {
      setValue(0);
      return;
    }
    if (!active) {
      return;
    }
    if (reducedMotion || completedTargetRef.current === target) {
      completedTargetRef.current = target;
      setValue(target);
      return;
    }

    let rafId = 0;
    const from = completedTargetRef.current ?? 0;
    const start = performance.now();

    const step = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / durationMs);
      if (t >= 1) {
        completedTargetRef.current = target;
        setValue(target);
        return;
      }
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(from + (target - from) * eased));
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [target, active, durationMs, reducedMotion]);

  return value;
}
