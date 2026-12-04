import { useState } from 'react';
import { smoothScrollToSection } from '../hooks/useMotion';
import type { PortalReleaseData } from '../types/release';
import { GameIcon } from './GameIcon';
import { PlatformIcon } from './PlatformIcon';
import { SocialIcon } from './SocialIcon';

interface CompanionWidgetProps {
  data: PortalReleaseData | null;
}

export function CompanionWidget({ data }: CompanionWidgetProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className="ss-companion-dock">
      {open && (
        <div className="ss-companion-card" role="dialog" aria-label="Lối tắt nhanh Ma Vương">
          <div className="ss-companion-head">
            <span className="ss-companion-title">Trợ lý Ma Vương</span>
            <button
              type="button"
              className="ss-companion-close"
              aria-label="Đóng lối tắt"
              onClick={() => setOpen(false)}
            >
              ×
            </button>
          </div>
          <div className="ss-companion-actions">
            {data?.windows && (
              <a
                href={data.windows.downloadUrl}
                download={data.windows.fileName}
                className="ss-companion-action"
              >
                <span>Tải Windows PC (v{data.windows.version})</span>
                <PlatformIcon platform="windows" size={15} />
              </a>
            )}
            {data?.android && (
              <a
                href={data.android.downloadUrl}
                download={data.android.fileName}
                className="ss-companion-action"
              >
                <span>Tải Android APK (v{data.android.version})</span>
                <PlatformIcon platform="android" size={17} />
              </a>
            )}
            <a
              href="#guide"
              className="ss-companion-action"
              onClick={(e) => {
                e.preventDefault();
                setOpen(false);
                smoothScrollToSection('guide');
              }}
            >
              <span>Xem cẩm nang cài đặt</span>
              <GameIcon name="book" size={15} />
            </a>
            <a
              href="https://discord.gg/stellasoravn"
              target="_blank"
              rel="noopener noreferrer"
              className="ss-companion-action"
            >
              <span>Hỗ trợ trên Discord</span>
              <SocialIcon brand="discord" size={15} />
            </a>
          </div>
        </div>
      )}

      <button
        type="button"
        className="ss-companion-fab"
        aria-expanded={open}
        aria-label="Mở lối tắt nhanh Ma Vương"
        title="Lối tắt nhanh Ma Vương"
        onClick={() => setOpen((v) => !v)}
      >
        <img
          src="./assets/game/tyrant_avatar_circle.png"
          alt="Trợ lý Ma Vương Stella Sora"
        />
      </button>
    </div>
  );
}
