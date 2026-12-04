import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { smoothScrollToSection } from '../hooks/useMotion';
import { GITHUB_RELEASES_URL } from '../services/githubSync';
import type { SyncState } from '../types/release';
import { GameIcon } from './GameIcon';
import { SocialIcon } from './SocialIcon';

interface NavbarProps {
  syncState: SyncState;
  onRefresh: () => void;
  scrollProgress: number;
  activeSection: string;
}

const NAV_ITEMS = [
  { id: 'download', label: 'Tải bộ cài' },
  { id: 'guide', label: 'Hướng dẫn' },
  { id: 'changelog', label: 'Bản cập nhật' },
  { id: 'faq', label: 'Hỏi đáp' },
] as const;

export function Navbar({
  syncState,
  onRefresh,
  scrollProgress,
  activeSection,
}: NavbarProps) {
  const [scrolled, setScrolled] = useState(false);
  const [bgmPlaying, setBgmPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  const toggleBgm = () => {
    let audio = audioRef.current;
    if (!audio) {
      audio = new Audio('./assets/audio/bgm_launch.m4a');
      audio.loop = true;
      audio.volume = 0.55;
      audio.addEventListener('play', () => setBgmPlaying(true));
      audio.addEventListener('pause', () => setBgmPlaying(false));
      audioRef.current = audio;
    }
    if (audio.paused) {
      void audio.play().catch(() => setBgmPlaying(false));
    } else {
      audio.pause();
    }
  };

  const handleNavClick = (id: string) => (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    smoothScrollToSection(id);
  };

  const versionLabel = syncState.data?.displayVersion
    ? `v${syncState.data.displayVersion}`
    : '…';

  const statusText = syncState.syncing
    ? 'Đang kiểm tra…'
    : syncState.source === 'live'
      ? 'Bản mới nhất'
      : syncState.source === 'cached'
        ? 'Đã lưu gần đây'
        : 'Bản lưu sẵn';

  const dotClass = syncState.syncing
    ? 'ss-status-dot--syncing'
    : syncState.source === 'live'
      ? 'ss-status-dot--live'
      : 'ss-status-dot--muted';

  return (
    <header className={`ss-nav ${scrolled ? 'ss-nav--scrolled' : ''}`}>
      <div className="ss-container ss-nav-inner">
        <a
          href="#top"
          onClick={handleNavClick('top')}
          className="ss-brand"
          aria-label="Stella Sora Việt Hóa"
        >
          <img
            src="./assets/brand/logo-stella-sora.webp"
            alt="Stella Sora"
            className="ss-brand-logo"
          />
          <span className="ss-brand-meta">
            <span>Việt Hóa</span>
            <span className="ss-brand-sep" aria-hidden="true" />
            <span className="ss-brand-ver">{versionLabel}</span>
          </span>
        </a>

        <nav className="ss-nav-links" aria-label="Điều hướng chính">
          {NAV_ITEMS.map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              onClick={handleNavClick(item.id)}
              className={`ss-nav-link ${activeSection === item.id ? 'ss-nav-link--active' : ''}`}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="ss-nav-actions">
          <button
            type="button"
            className={`ss-bgm-btn ${bgmPlaying ? 'ss-bgm-btn--playing' : ''}`}
            onClick={toggleBgm}
            aria-pressed={bgmPlaying}
            aria-label={bgmPlaying ? 'Tắt nhạc nền Stella Sora' : 'Bật nhạc nền Stella Sora'}
            title={bgmPlaying ? 'Tắt nhạc nền' : 'Nghe nhạc nền Stella Sora'}
          >
            {bgmPlaying ? (
              <span className="ss-eq-bars" aria-hidden="true">
                <span className="ss-eq-bar" />
                <span className="ss-eq-bar" />
                <span className="ss-eq-bar" />
                <span className="ss-eq-bar" />
              </span>
            ) : (
              <GameIcon name="music" size={16} />
            )}
          </button>

          <button
            type="button"
            className="ss-sync-pill"
            onClick={onRefresh}
            disabled={syncState.syncing}
            title="Kiểm tra lại phiên bản và thông báo mới trên GitHub"
          >
            <span className={`ss-status-dot ${dotClass}`} aria-hidden="true" />
            <span>{statusText}</span>
            <GameIcon
              name="refresh"
              size={14}
              className={syncState.syncing ? 'ss-icon-spin' : ''}
            />
          </button>

          <a
            href={GITHUB_RELEASES_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="ss-repo-btn"
            aria-label="Mở trang phát hành trên GitHub"
          >
            <SocialIcon brand="github" size={16} />
            <span className="ss-repo-btn-label">GitHub</span>
          </a>
        </div>
      </div>

      <div className="ss-nav-progress-track" aria-hidden="true">
        {syncState.syncing ? (
          <div className="ss-nav-sync-scan" />
        ) : (
          <div
            className="ss-nav-progress-bar"
            style={{ transform: `scaleX(${scrollProgress})` }}
          />
        )}
      </div>
    </header>
  );
}
