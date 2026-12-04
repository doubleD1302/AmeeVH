import { useRef, type MouseEvent } from 'react';
import { smoothScrollToSection, useSectionParallax } from '../hooks/useMotion';
import { GITHUB_REPO_URL } from '../services/githubSync';
import type { PortalReleaseData } from '../types/release';
import { GameIcon } from './GameIcon';
import { PlatformIcon } from './PlatformIcon';
import { SocialIcon } from './SocialIcon';

interface FooterProps {
  data: PortalReleaseData | null;
}

export function Footer({ data }: FooterProps) {
  const footerRef = useRef<HTMLElement | null>(null);
  useSectionParallax(footerRef);

  const jump = (id: string) => (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    smoothScrollToSection(id);
  };

  const win = data?.windows;
  const adb = data?.android;

  return (
    <footer ref={footerRef} className="ss-footer">
      <div className="ss-footer-art" aria-hidden="true" />
      <div className="ss-footer-veil" aria-hidden="true" />

      <div className="ss-container ss-footer-shell">
        <div className="ss-footer-ornament" aria-hidden="true">
          <span className="ss-footer-ornament-line" />
          <img
            src="./assets/ui/star_cyan.png"
            alt=""
            className="ss-footer-ornament-star"
          />
          <span className="ss-footer-ornament-line ss-footer-ornament-line--right" />
        </div>

        <div className="ss-footer-grid">
          <div className="ss-footer-col">
            <img
              src="./assets/brand/logo-stella-sora.webp"
              alt="Stella Sora"
              className="ss-footer-logo"
            />
            <p className="ss-footer-lead">
              Dự án Việt hóa cộng đồng phi lợi nhuận dành cho người chơi Stella Sora (Global EN)
              trên Windows PC và điện thoại Android.
            </p>
            <div className="ss-footer-ver-line">
              <span className="ss-footer-ver-accent">
                Phát hành {data?.displayVersion ? `v${data.displayVersion}` : '—'}
              </span>
              <span className="ss-ledger-dot" aria-hidden="true" />
              <span>PC {win ? `v${win.version}` : '—'}</span>
              <span className="ss-ledger-dot" aria-hidden="true" />
              <span>Android {adb ? `v${adb.version}` : '—'}</span>
            </div>
          </div>

          <nav className="ss-footer-col" aria-label="Điều hướng chân trang">
            <h3 className="ss-footer-heading">Điều hướng</h3>
            <ul className="ss-footer-list">
              <li>
                <a href="#top" onClick={jump('top')} className="ss-footer-nav-link">
                  <GameIcon name="home" size={14} className="ss-footer-link-icon" />
                  <span>Đầu trang</span>
                </a>
              </li>
              <li>
                <a href="#download" onClick={jump('download')} className="ss-footer-nav-link">
                  <GameIcon name="download" size={14} className="ss-footer-link-icon" />
                  <span>Tải bộ cài</span>
                </a>
              </li>
              <li>
                <a href="#guide" onClick={jump('guide')} className="ss-footer-nav-link">
                  <GameIcon name="book" size={14} className="ss-footer-link-icon" />
                  <span>Hướng dẫn cài đặt</span>
                </a>
              </li>
              <li>
                <a href="#changelog" onClick={jump('changelog')} className="ss-footer-nav-link">
                  <GameIcon name="bell" size={14} className="ss-footer-link-icon" />
                  <span>Bản tin cập nhật</span>
                </a>
              </li>
              <li>
                <a href="#faq" onClick={jump('faq')} className="ss-footer-nav-link">
                  <GameIcon name="help" size={14} className="ss-footer-link-icon" />
                  <span>Câu hỏi thường gặp</span>
                </a>
              </li>
            </ul>
          </nav>

          <div className="ss-footer-col">
            <h3 className="ss-footer-heading">Tải nhanh &amp; Kiểm chứng</h3>
            <ul className="ss-footer-list">
              <li>
                <a
                  href={win?.downloadUrl ?? '#download'}
                  download={win?.fileName}
                  className="ss-footer-nav-link"
                >
                  <PlatformIcon platform="windows" size={14} className="ss-footer-link-icon" />
                  <span>Windows PC {win ? `(v${win.version})` : '(.exe)'}</span>
                </a>
              </li>
              <li>
                <a
                  href={adb?.downloadUrl ?? '#download'}
                  download={adb?.fileName}
                  className="ss-footer-nav-link"
                >
                  <PlatformIcon platform="android" size={15} className="ss-footer-link-icon" />
                  <span>Android APK {adb ? `(v${adb.version})` : '(.apk)'}</span>
                </a>
              </li>
              <li>
                <a href="#download" onClick={jump('download')} className="ss-footer-nav-link">
                  <GameIcon name="shield" size={14} className="ss-footer-link-icon" />
                  <span>Đối chiếu mã SHA-256</span>
                </a>
              </li>
            </ul>
          </div>

          <div className="ss-footer-col">
            <h3 className="ss-footer-heading">Đội ngũ &amp; Cộng đồng</h3>
            <ul className="ss-footer-list">
              <li>
                <a
                  href="https://www.facebook.com/datnguyen.kei"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ss-footer-nav-link"
                >
                  <SocialIcon brand="facebook" size={14} className="ss-footer-link-icon" />
                  <span>Tác giả dự án</span>
                </a>
              </li>
              <li>
                <a
                  href="https://www.facebook.com/DarciaLoyalServant/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ss-footer-nav-link"
                >
                  <SocialIcon brand="editor" size={14} className="ss-footer-link-icon" />
                  <span>Biên tập &amp; hiệu đính</span>
                </a>
              </li>
              <li>
                <a
                  href="https://www.facebook.com/profile.php?id=61594070187511"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ss-footer-nav-link"
                >
                  <SocialIcon brand="moderator" size={14} className="ss-footer-link-icon" />
                  <span>Moderator</span>
                </a>
              </li>
              <li>
                <a
                  href="https://discord.gg/a7t5tEasu"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ss-footer-nav-link"
                >
                  <SocialIcon brand="discord" size={14} className="ss-footer-link-icon" />
                  <span>Discord cộng đồng</span>
                </a>
              </li>
              <li>
                <a
                  href={GITHUB_REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ss-footer-nav-link"
                >
                  <SocialIcon brand="github" size={14} className="ss-footer-link-icon" />
                  <span>Kho mã nguồn AmeeVH</span>
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="ss-footer-bottom">
          <p className="ss-footer-disclaimer">
            © 2026 Dự án Việt Hóa Stella Sora (AmeeVH) · Phi lợi nhuận, không trực thuộc Yostar
            Games. Bản quyền hình ảnh, âm nhạc &amp; nội dung gốc thuộc về ©Yostar Games &amp;
            Developers.
          </p>
          <a href="#top" onClick={jump('top')} className="ss-footer-top-btn">
            <span>Về đầu trang</span>
            <span className="ss-footer-top-arrow" aria-hidden="true">
              ↑
            </span>
          </a>
        </div>
      </div>
    </footer>
  );
}
