import { smoothScrollToSection } from '../hooks/useMotion';

interface MobileBottomNavProps {
  activeSection: string;
}

const MOBILE_NAV_ITEMS = [
  { id: 'top', label: 'Tổng quan', sprite: './assets/game/icon_home.png' },
  { id: 'download', label: 'Tải về', sprite: './assets/game/icon_download.png' },
  { id: 'guide', label: 'Cẩm nang', sprite: './assets/game/icon_handbook.png' },
  { id: 'changelog', label: 'Thông báo', sprite: './assets/game/icon_notice.png' },
  { id: 'faq', label: 'Hỏi đáp', sprite: './assets/game/icon_help.png' },
] as const;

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
              <img
                src={item.sprite}
                alt=""
                aria-hidden="true"
                className="ss-mobile-tab-sprite"
              />
              <span className="ss-mobile-tab-label">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
