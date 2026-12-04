export type SocialBrand = 'facebook' | 'github' | 'discord' | 'editor' | 'moderator';

interface SocialIconProps {
  brand: SocialBrand;
  size?: number;
  className?: string;
}

export function SocialIcon({ brand, size = 16, className = '' }: SocialIconProps) {
  if (brand === 'facebook') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        className={className}
        style={{ flexShrink: 0 }}
      >
        <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
      </svg>
    );
  }

  if (brand === 'discord') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        className={className}
        style={{ flexShrink: 0 }}
      >
        <path d="M19.73 5.17a18.3 18.3 0 0 0-4.53-1.4l-.56 1.15a16.8 16.8 0 0 0-5.28 0L8.8 3.77a18.3 18.3 0 0 0-4.53 1.4C1.4 9.4.62 13.53 1.01 17.6a18.4 18.4 0 0 0 5.56 2.8l1.2-1.95a12 12 0 0 1-1.9-.92l.46-.36a13.1 13.1 0 0 0 11.34 0l.46.36c-.61.36-1.25.67-1.91.92l1.2 1.95a18.4 18.4 0 0 0 5.57-2.8c.46-4.72-.78-8.81-3.26-12.43ZM8.45 15.16c-1.09 0-1.98-1-1.98-2.23 0-1.24.87-2.24 1.98-2.24 1.1 0 1.99 1 1.97 2.24 0 1.23-.87 2.23-1.97 2.23Zm7.1 0c-1.09 0-1.98-1-1.98-2.23 0-1.24.87-2.24 1.98-2.24 1.1 0 1.99 1 1.97 2.24 0 1.23-.87 2.23-1.97 2.23Z" />
      </svg>
    );
  }

  if (brand === 'editor') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={className}
        style={{ flexShrink: 0 }}
      >
        <path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z" />
      </svg>
    );
  }

  if (brand === 'moderator') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={className}
        style={{ flexShrink: 0 }}
      >
        <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" />
        <path d="m9 12 2 2 4-4" />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
      style={{ flexShrink: 0 }}
    >
      <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.125 1.875 1.125 3.18 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z" />
    </svg>
  );
}
