import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { scrollToSection } from '../hooks/useMotion';
import { useTheme } from '../hooks/useTheme';
import { GITHUB_RELEASES_URL } from '../services/githubSync';
import type { PortalReleaseData } from '../types/release';
import { Logo } from './Logo';
import { SocialIcon } from './SocialIcon';

interface NavbarProps {
  activeSection: string;
  data: PortalReleaseData | null;
}

const TRACKS = [
  { title: 'Khúc dạo đầu Nova', src: './assets/audio/bgm_nova_main.mp3' },
  { title: 'Bình minh trong trẻo', src: './assets/audio/disc_crisp_morning.ogg' },
  { title: 'Gió nắng ban mai', src: './assets/audio/disc_sunny_breeze.ogg' },
] as const;

// game sprites set inline: CSS url() paths don't resolve the same in dev and build
const RUNES = 'url("./assets/game/runes_blue.png")';
const RUNES_MASK = { WebkitMaskImage: RUNES, maskImage: RUNES } as CSSProperties;
const CTA_SKIN = { backgroundImage: 'url("./assets/game/btn_cta_turquoise.png")' } as CSSProperties;

export const NAV_ITEMS = [
  { id: 'top', label: 'Trang chủ' },
  { id: 'download', label: 'Tải về' },
  { id: 'guide', label: 'Cài đặt' },
  { id: 'changelog', label: 'Thông báo' },
  { id: 'faq', label: 'Hỏi đáp' },
] as const;

export function Navbar({ activeSection, data }: NavbarProps) {
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const [solid, setSolid] = useState(false);
  const [track, setTrack] = useState(0);
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const { theme, toggle: toggleTheme } = useTheme();

  // Solid bar once the page leaves the very top. IntersectionObserver, no scroll listener.
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setSolid(!e?.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => () => audioRef.current?.pause(), []);

  // The cyan tab slides under whichever section is on screen: measure the active
  // link and hand its box to CSS (one transform transition, no layout animation).
  const linksRef = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const host = linksRef.current;
    if (!host) return;
    const place = () => {
      const a = host.querySelector<HTMLElement>('.nav__link.is-active');
      host.style.setProperty('--ink-x', `${a ? a.offsetLeft : 0}px`);
      host.style.setProperty('--ink-w', `${a ? a.offsetWidth : 0}px`);
      host.classList.toggle('has-ink', Boolean(a));
    };
    place();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(place);
    ro.observe(host);
    return () => ro.disconnect();
  }, [activeSection]);

  const play = (idx: number) => {
    let audio = audioRef.current;
    if (!audio) {
      audio = new Audio();
      audio.loop = true;
      audio.volume = 0.5;
      audio.addEventListener('play', () => setPlaying(true));
      audio.addEventListener('pause', () => setPlaying(false));
      audioRef.current = audio;
    }
    const src = TRACKS[idx].src;
    if (!audio.src.endsWith(src.slice(1))) audio.src = src;
    void audio.play().catch(() => setPlaying(false));
  };

  const toggle = () => (playing ? audioRef.current?.pause() : play(track));
  const next = () => {
    const n = (track + 1) % TRACKS.length;
    setTrack(n);
    play(n);
  };

  const go = (id: string) => (e: MouseEvent) => {
    e.preventDefault();
    scrollToSection(id);
  };

  return (
    <>
      <div ref={sentinelRef} className="nav-sentinel" aria-hidden="true" />
      <header className={`nav ${solid ? 'nav--solid' : ''}`}>
        <div className="wrap nav__inner">
          <a href="#top" onClick={go('top')} className="nav__brand" aria-label="Stella Sora Việt Hóa — về đầu trang">
            <Logo className="nav__logo" />
            <span className="nav__vh">
              <b>Việt Hóa</b>
              <span className="nav__runes" style={RUNES_MASK} aria-hidden="true" />
            </span>
          </a>

          <nav className="nav__links" aria-label="Điều hướng chính" ref={linksRef}>
            <span className="nav__ink" aria-hidden="true" />
            {NAV_ITEMS.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={go(item.id)}
                className={`nav__link ${activeSection === item.id ? 'is-active' : ''}`}
                aria-current={activeSection === item.id ? 'true' : undefined}
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="nav__tools">
            <div className={`disc ${playing ? 'is-playing' : ''}`}>
              <button
                type="button"
                className="disc__btn"
                onClick={toggle}
                aria-pressed={playing}
                aria-label={playing ? `Tạm dừng nhạc: ${TRACKS[track].title}` : 'Bật nhạc nền trong game'}
                title={playing ? TRACKS[track].title : 'Bật nhạc nền'}
              >
                <img src="./assets/discs/vinyl-disc.webp" alt="" className="disc__vinyl" width={36} height={36} />
                <span className="disc__eq" aria-hidden="true">
                  <i /><i /><i />
                </span>
              </button>
              {playing && (
                <button type="button" className="disc__next" onClick={next} aria-label="Bài kế tiếp" title="Bài kế tiếp">
                  ›
                </button>
              )}
            </div>

            <button
              type="button"
              className="nav__icon theme-btn"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
              title={theme === 'dark' ? 'Giao diện sáng' : 'Giao diện tối'}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
                <g className="theme-btn__sun">
                  <circle cx="12" cy="12" r="4.2" />
                  <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" />
                </g>
                <path className="theme-btn__moon" d="M20.5 14.6A8.5 8.5 0 0 1 9.4 3.5a8.5 8.5 0 1 0 11.1 11.1Z" />
              </svg>
            </button>

            <a href={GITHUB_RELEASES_URL} target="_blank" rel="noopener noreferrer" className="nav__icon" aria-label="Trang phát hành trên GitHub">
              <SocialIcon brand="github" size={18} />
            </a>

            <a href="#download" onClick={go('download')} className="nav__cta" style={CTA_SKIN}>
              <img src="./assets/game/icon_download.png" alt="" className="nav__cta-icon" width={18} height={18} />
              Tải {data?.displayVersion ? `v${data.displayVersion}` : 'ngay'}
            </a>
          </div>
          <div className="nav__progress" aria-hidden="true" />
        </div>
      </header>
    </>
  );
}
