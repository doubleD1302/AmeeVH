import { useEffect, useRef } from 'react';
import { DEFAULT_STELLA_STATS, formatViNumber } from '../services/githubSync';
import type { PortalReleaseData } from '../types/release';

interface TickerProps {
  data: PortalReleaseData | null;
}

/**
 * Two slanted marquee bands crossing each other, running in opposite directions.
 * The motion is one CSS transform per band (compositor only) and pauses while
 * the bands are off screen.
 */
export function Ticker({ data }: TickerProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const stats = data?.stats ?? DEFAULT_STELLA_STATS;

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => el.classList.toggle('is-paused', !e?.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const front = [
    `Phiên bản ${data?.displayVersion ?? '2.1.10'}`,
    `${formatViNumber(stats.totalStrings)} dòng tiếng Việt`,
    `${formatViNumber(stats.storyDialogues)} câu thoại`,
    `${formatViNumber(stats.texturesPatched)} hình ảnh vẽ lại chữ`,
    `Dành cho game ${stats.clientGameVersion}`,
  ];

  // the cyan band behind: plain-language promises instead of numbers
  const back = [
    'Chào mừng Tuần du giả',
    'Cốt truyện tiếng Việt',
    'Windows & Android',
    'Tự cập nhật bản dịch',
    'Miễn phí, phi lợi nhuận',
    'Muốn về tiếng Anh? Một nút là xong',
  ];

  const band = (items: string[], key: string) => (
    <div className="ticker__track">
      {[0, 1].map((copy) => (
        <span className="ticker__run" key={`${key}-${copy}`} aria-hidden={copy === 1 ? 'true' : undefined}>
          {items.map((t, i) => (
            <span className="ticker__item" key={i}>
              {t}
              <img src="./assets/game/star_gold_sm.png" alt="" width={16} height={17} />
            </span>
          ))}
        </span>
      ))}
    </div>
  );

  return (
    <div className="ticker" ref={ref} data-loop>
      <div className="ticker__band ticker__band--back" aria-hidden="true">
        {band(back, 'b')}
      </div>
      <div className="ticker__band ticker__band--front">{band(front, 'f')}</div>
    </div>
  );
}
