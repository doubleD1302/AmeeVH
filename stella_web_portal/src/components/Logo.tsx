import type { CSSProperties } from 'react';

const SRC = 'url("./assets/brand/logo-white.webp")';

/**
 * The game logo recoloured with a CSS mask, so it can sit on light
 * backgrounds in navy (colour comes from `currentColor`).
 */
export function Logo({ className = '' }: { className?: string }) {
  const style = { WebkitMaskImage: SRC, maskImage: SRC } as CSSProperties;
  return <span className={`logo ${className}`} style={style} role="img" aria-label="Stella Sora" />;
}
