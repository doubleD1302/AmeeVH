import type { ReactNode } from 'react';

interface SectionHeadProps {
  /** Big outlined word behind the title, drifts sideways as you scroll. Latin only (runic font). */
  ghost: string;
  kicker: string;
  title: ReactNode;
  lead?: ReactNode;
  tone?: 'light' | 'dark';
}

export function SectionHead({ ghost, kicker, title, lead, tone = 'light' }: SectionHeadProps) {
  return (
    <header className={`shead shead--${tone}`}>
      <span className="shead__ghost" aria-hidden="true">
        {ghost}
      </span>
      <p className="shead__kicker" data-reveal>
        {kicker}
      </p>
      <h2 className="shead__title" data-reveal>
        {title}
      </h2>
      {lead && (
        <p className="shead__lead" data-reveal>
          {lead}
        </p>
      )}
    </header>
  );
}
