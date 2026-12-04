import { scrollToSection } from '../hooks/useMotion';
import type { PortalReleaseData } from '../types/release';
import { PlatformIcon } from './PlatformIcon';

interface MobileDockProps {
  activeSection: string;
  data: PortalReleaseData | null;
  visitorPlatform: 'windows' | 'android' | 'other';
}

const ITEMS = [
  { id: 'top', label: 'Đầu trang' },
  { id: 'guide', label: 'Cài đặt' },
  { id: 'changelog', label: 'Tin mới' },
  { id: 'faq', label: 'Hỏi đáp' },
] as const;

export function MobileDock({ activeSection, data, visitorPlatform }: MobileDockProps) {
  const artifact = visitorPlatform === 'windows' ? data?.windows : data?.android;
  return (
    <nav className="dock" aria-label="Điều hướng nhanh" data-testid="ss-mobile-dock">
      {ITEMS.map((it) => (
        <button
          key={it.id}
          type="button"
          className={`dock__item ${activeSection === it.id ? 'is-on' : ''}`}
          aria-current={activeSection === it.id ? 'location' : undefined}
          onClick={() => scrollToSection(it.id)}
        >
          {it.label}
        </button>
      ))}
      {artifact ? (
        <a href={artifact.downloadUrl} download={artifact.fileName} className="dock__cta">
          <PlatformIcon platform={artifact.platform} size={15} />
          Tải
        </a>
      ) : (
        <button type="button" className="dock__cta" onClick={() => scrollToSection('download')}>
          Tải
        </button>
      )}
    </nav>
  );
}
