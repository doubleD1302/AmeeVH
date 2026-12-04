import { smoothScrollToSection } from '../hooks/useMotion';
import { GameIcon, type GameIconName } from './GameIcon';

interface MobileBottomNavProps {
  activeSection: string;
}

const MOBILE_NAV_ITEMS: ReadonlyArray<{
  id: string;
  label: string;
  icon: GameIconName;
}> = [
  { id: 'top', label: 'Đầu trang', icon: 'home' },
  { id: 'download', label: 'Tải về', icon: 'download' },
  { id: 'guide', label: 'Hướng dẫn', icon: 'book' },
  { id: 'changelog', label: 'Bản tin', icon: 'bell' },
  { id: 'faq', label: 'Hỏi đáp', icon: 'help' },
];

export function MobileBottomNav({ activeSection }: MobileBottomNavProps) {
  return (
    <nav
      className="ss-mobile-dock"
      aria-label="Điều hướng nhanh trên điện thoại"
      data-testid="ss-mobile-dock"
    >
      <div className="ss-mobile-dock-inner">
        {MOBILE_NAV_ITEMS.map((item) => {
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`ss-mobile-tab ${isActive ? 'ss-mobile-tab--active' : ''}`}
              aria-current={isActive ? 'location' : undefined}
              onClick={() => smoothScrollToSection(item.id)}
            >
              <GameIcon name={item.icon} size={18} />
              <span className="ss-mobile-tab-label">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
