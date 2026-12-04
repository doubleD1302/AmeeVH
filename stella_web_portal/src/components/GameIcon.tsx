import type { ReactNode } from 'react';

export type GameIconName =
  | 'home'
  | 'download'
  | 'book'
  | 'bell'
  | 'help'
  | 'check'
  | 'copy'
  | 'refresh'
  | 'shield'
  | 'wifi'
  | 'sparkle'
  | 'external_link'
  | 'info'
  | 'folder'
  | 'restore'
  | 'globe'
  | 'music';

interface GameIconProps {
  name: GameIconName;
  size?: number;
  className?: string;
}

function renderGlyph(name: GameIconName): ReactNode {
  switch (name) {
    case 'home':
      return (
        <>
          <path d="M3.5 10.6 12 3.5l8.5 7.1" />
          <path d="M5.6 9.2V19a1.5 1.5 0 0 0 1.5 1.5h9.8a1.5 1.5 0 0 0 1.5-1.5V9.2" />
          <path d="M9.8 20.5v-5.3a1.2 1.2 0 0 1 1.2-1.2h2a1.2 1.2 0 0 1 1.2 1.2v5.3" />
        </>
      );
    case 'download':
      return (
        <>
          <path d="M12 3.8v11.2" />
          <path d="m7.5 10.8 4.5 4.6 4.5-4.6" />
          <path d="M4.5 17.5v1.3A1.7 1.7 0 0 0 6.2 20.5h11.6a1.7 1.7 0 0 0 1.7-1.7v-1.3" />
        </>
      );
    case 'book':
      return (
        <>
          <path d="M4.5 5.6A2.1 2.1 0 0 1 6.6 3.5H19v15.4H6.6a2.1 2.1 0 0 0-2.1 2.1V5.6Z" />
          <path d="M4.5 19a2.1 2.1 0 0 1 2.1-2.1H19.5V20.5H6.6A2.1 2.1 0 0 1 4.5 18.4" />
          <path d="M8.8 8.2h6.4M8.8 11.8h4.8" />
        </>
      );
    case 'bell':
      return (
        <>
          <path d="M6.4 9.8a5.6 5.6 0 1 1 11.2 0c0 4.6 1.9 6.2 1.9 6.2H4.5s1.9-1.6 1.9-6.2Z" />
          <path d="M9.8 19a2.4 2.4 0 0 0 4.4 0" />
        </>
      );
    case 'help':
      return (
        <>
          <circle cx="12" cy="12" r="8.8" />
          <path d="M9.5 9.4a2.6 2.6 0 0 1 4.9.9c0 1.7-2.4 2.2-2.4 3.7" />
          <circle cx="12" cy="17.1" r="0.95" fill="currentColor" stroke="none" />
        </>
      );
    case 'check':
      return <path d="m5 12.6 4.6 4.6L19.2 7.6" />;
    case 'copy':
      return (
        <>
          <rect x="8.5" y="8.5" width="11" height="11" rx="2" />
          <path d="M6 15.5H5.2a1.7 1.7 0 0 1-1.7-1.7V5.2a1.7 1.7 0 0 1 1.7-1.7h8.6a1.7 1.7 0 0 1 1.7 1.7V6" />
        </>
      );
    case 'refresh':
      return (
        <>
          <path d="M20 11a8.1 8.1 0 0 0-14.4-4.2L4 8.5" />
          <path d="M4 4.2v4.3h4.3" />
          <path d="M4 13a8.1 8.1 0 0 0 14.4 4.2L20 15.5" />
          <path d="M20 19.8v-4.3h-4.3" />
        </>
      );
    case 'shield':
      return (
        <>
          <path d="M12 3.2 19.2 6v5.6c0 4.8-3.1 7.9-7.2 9.4-4.1-1.5-7.2-4.6-7.2-9.4V6L12 3.2Z" />
          <path d="m9.2 12.2 2 2 3.8-4" />
        </>
      );
    case 'wifi':
      return (
        <>
          <path d="M3.2 9.4a13.4 13.4 0 0 1 17.6 0" />
          <path d="M6.5 13a9 9 0 0 1 11 0" />
          <path d="M9.8 16.5a4.6 4.6 0 0 1 4.4 0" />
          <circle cx="12" cy="19.4" r="1.2" fill="currentColor" stroke="none" />
        </>
      );
    case 'sparkle':
      return (
        <>
          <path
            d="M12 2.8 14.2 9.8 21.2 12 14.2 14.2 12 21.2 9.8 14.2 2.8 12 9.8 9.8 12 2.8Z"
            fill="currentColor"
            stroke="none"
          />
        </>
      );
    case 'external_link':
      return (
        <>
          <path d="M14 4.5h5.5V10" />
          <path d="M19.5 4.5 10.8 13.2" />
          <path d="M17.5 13.8v4a1.7 1.7 0 0 1-1.7 1.7H6.2a1.7 1.7 0 0 1-1.7-1.7V8.2a1.7 1.7 0 0 1 1.7-1.7h4" />
        </>
      );
    case 'info':
      return (
        <>
          <circle cx="12" cy="12" r="8.8" />
          <path d="M12 11.2v5.2" />
          <circle cx="12" cy="7.8" r="0.95" fill="currentColor" stroke="none" />
        </>
      );
    case 'folder':
      return (
        <path d="M3.5 7.2a1.7 1.7 0 0 1 1.7-1.7h4.3l2 2.2h7.3a1.7 1.7 0 0 1 1.7 1.7v8.4a1.7 1.7 0 0 1-1.7 1.7H5.2a1.7 1.7 0 0 1-1.7-1.7V7.2Z" />
      );
    case 'restore':
      return (
        <>
          <path d="M4.5 9.2h9.8a5.2 5.2 0 1 1 0 10.4H8.5" />
          <path d="M8.5 5.4 4.5 9.2 8.5 13" />
        </>
      );
    case 'globe':
      return (
        <>
          <circle cx="12" cy="12" r="8.8" />
          <path d="M3.4 12h17.2" />
          <path d="M12 3.2c2.5 2.4 3.8 5.5 3.8 8.8s-1.3 6.4-3.8 8.8c-2.5-2.4-3.8-5.5-3.8-8.8S9.5 5.6 12 3.2Z" />
        </>
      );
    case 'music':
      return (
        <>
          <path d="M9.5 17.5V6.6l9.5-2.1v10.9" />
          <circle cx="7.2" cy="17.6" r="2.3" />
          <circle cx="16.7" cy="15.5" r="2.3" />
        </>
      );
  }
}

export function GameIcon({ name, size = 16, className = '' }: GameIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.95"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`ss-game-icon ${className}`.trim()}
      aria-hidden="true"
    >
      {renderGlyph(name)}
    </svg>
  );
}
