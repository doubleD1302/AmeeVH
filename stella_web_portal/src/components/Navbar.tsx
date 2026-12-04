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

interface DiscTrack {
  id: string;
  title: string;
  src: string;
  cover: string;
}

const DISC_TRACKS: readonly DiscTrack[] = [
  {
    id: 'nova-main',
    title: 'Đĩa Nhạc: Khúc Dạo Đầu Nova',
    src: './assets/audio/bgm_nova_main.mp3',
    cover: './assets/discs/disc-crisp-morning.webp',
  },
  {
    id: 'crisp-morning',
    title: '211001 · Bình Minh Trong Trẻo',
    src: './assets/audio/disc_crisp_morning.ogg',
    cover: './assets/discs/disc-crisp-morning.webp',
  },
  {
    id: 'sunny-breeze',
    title: '211002 · Gió Nắng Ban Mai',
    src: './assets/audio/disc_sunny_breeze.ogg',
    cover: './assets/discs/disc-sunny-breeze.webp',
  },
];

const NAV_ITEMS = [
  { id: 'top', label: 'Tổng quan', sprite: './assets/game/icon_home.png', wide: false },
  { id: 'download', label: 'Tải bộ cài', sprite: './assets/game/icon_download.png', wide: false },
  { id: 'guide', label: 'Hướng dẫn', sprite: './assets/game/icon_handbook.png', wide: true },
  { id: 'changelog', label: 'Thông báo', sprite: './assets/game/icon_notice.png', wide: false },
  { id: 'faq', label: 'Hỏi đáp', sprite: './assets/game/icon_help.png', wide: false },
] as const;

export function Navbar({
  syncState,
  onRefresh,
  scrollProgress,
  activeSection,
}: NavbarProps) {
  const [scrolled, setScrolled] = useState(false);
  const [trackIndex, setTrackIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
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

  const currentTrack = DISC_TRACKS[trackIndex] ?? DISC_TRACKS[0];

  const loadAndPlay = (nextIdx: number, shouldPlay: boolean) => {
    let audio = audioRef.current;
    if (!audio) {
      audio = new Audio();
      audio.loop = true;
      audio.volume = 0.52;
      audio.addEventListener('play', () => setPlaying(true));
      audio.addEventListener('pause', () => setPlaying(false));
      audioRef.current = audio;
    }
    const target = DISC_TRACKS[nextIdx] ?? DISC_TRACKS[0];
    if (!audio.src.endsWith(target.src.replace('./', '/'))) {
      audio.src = target.src;
    }
    if (shouldPlay) {
      void audio.play().catch(() => setPlaying(false));
    } else {
      audio.pause();
    }
  };

  const togglePlay = () => {
    if (playing) {
      audioRef.current?.pause();
    } else {
      loadAndPlay(trackIndex, true);
    }
  };

  const switchDisc = () => {
    const nextIdx = (trackIndex + 1) % DISC_TRACKS.length;
    setTrackIndex(nextIdx);
    loadAndPlay(nextIdx, true);
  };

  const handleNavClick = (id: string) => (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    smoothScrollToSection(id);
  };

  const versionLabel = syncState.data?.displayVersion
    ? `v${syncState.data.displayVersion}`
    : '…';

  const noticeCount = syncState.data?.announcements?.length ?? 0;

  const statusText = syncState.syncing
    ? 'Đang đồng bộ…'
    : syncState.source === 'live'
      ? 'GitHub: Sẵn sàng'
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
            src="./assets/game/star_prismatic.png"
            alt=""
            aria-hidden="true"
            className="ss-brand-star"
          />
          <img
            src="./assets/brand/logo-white.webp"
            alt="Stella Sora"
            className="ss-brand-logo"
          />
          <span className="ss-brand-tag">
            <span>Việt Hóa</span>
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
              <img
                src={item.sprite}
                alt=""
                aria-hidden="true"
                className={`ss-nav-sprite ${item.wide ? 'ss-nav-sprite--wide' : ''}`}
              />
              <span>{item.label}</span>
              {item.id === 'changelog' && noticeCount > 0 && (
                <span className="ss-nav-badge">{Math.min(noticeCount, 9)}</span>
              )}
            </a>
          ))}
        </nav>

        <div className="ss-nav-actions">
          {/* Interactive In-Game Runic Vinyl Disc Mini-Turntable */}
          <div className="ss-disc-player" role="group" aria-label="Máy phát Đĩa Nhạc Stella Sora">
            <button
              type="button"
              className="ss-disc-toggle"
              onClick={togglePlay}
              aria-pressed={playing}
              aria-label={playing ? 'Tạm dừng Đĩa Nhạc Stella Sora' : 'Phát Đĩa Nhạc Stella Sora'}
              title={`${playing ? 'Đang phát' : 'Bấm để nghe'} — ${currentTrack.title}`}
            >
              <span className="ss-disc-vinyl-wrap">
                <img
                  src="./assets/discs/vinyl-disc.webp"
                  alt=""
                  aria-hidden="true"
                  className={`ss-disc-vinyl ${playing ? 'ss-disc-vinyl--spinning' : ''}`}
                />
                <img
                  src={currentTrack.cover}
                  alt=""
                  aria-hidden="true"
                  className="ss-disc-cover-dot"
                />
              </span>
              <span className="ss-disc-title">{currentTrack.title}</span>
            </button>
            <button
              type="button"
              className="ss-disc-next"
              onClick={switchDisc}
              aria-label="Đổi Đĩa Nhạc kế tiếp"
              title="Đổi sang Đĩa Nhạc khác trong game"
            >
              <GameIcon name="music" size={13} />
            </button>
          </div>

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
              size={13}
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
            <SocialIcon brand="github" size={15} />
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
