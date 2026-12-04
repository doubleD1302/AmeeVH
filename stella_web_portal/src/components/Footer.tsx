import { type MouseEvent } from 'react';
import { smoothScrollToSection } from '../hooks/useMotion';
import { GITHUB_REPO_URL } from '../services/githubSync';
import type { PortalReleaseData } from '../types/release';
import { GameIcon } from './GameIcon';
import { PlatformIcon } from './PlatformIcon';
import { SocialIcon } from './SocialIcon';

interface FooterProps {
  data: PortalReleaseData | null;
}

export function Footer({ data }: FooterProps) {
  const jump = (id: string) => (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    smoothScrollToSection(id);
  };

  const win = data?.windows;
  const adb = data?.android;

  return (
    <footer className="ss-footer">
      <div className="ss-container">
        <div className="ss-footer-grid">
          <div>
            <img
              src="./assets/brand/logo-white.webp"
              alt="Stella Sora"
              className="ss-footer-logo"
            />
            <p className="ss-footer-lead">
              Dự án Việt hóa cộng đồng phi lợi nhuận dành cho người chơi Stella Sora (Global EN)
              trên Windows PC và điện thoại Android.
            </p>
            <img
              src="./assets/game/runes_white.png"
              alt=""
              aria-hidden="true"
              style={{ height: 14, width: 'auto', opacity: 0.7 }}
            />
          </div>

          <div>
            <h3 className="ss-footer-heading">Điều hướng</h3>
            <ul className="ss-footer-links">
              <li>
                <a href="#top" onClick={jump('top')}>
                  Tổng quan Lục địa Nova
                </a>
              </li>
              <li>
                <a href="#download" onClick={jump('download')}>
                  Tải bộ cài Windows &amp; Android
                </a>
              </li>
              <li>
                <a href="#guide" onClick={jump('guide')}>
                  Cẩm nang cài đặt chi tiết
                </a>
              </li>
              <li>
                <a href="#changelog" onClick={jump('changelog')}>
                  Bảng thông báo hệ thống
                </a>
              </li>
              <li>
                <a href="#faq" onClick={jump('faq')}>
                  Câu hỏi thường gặp
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="ss-footer-heading">Tải nhanh &amp; Kiểm chứng</h3>
            <ul className="ss-footer-links">
              {win && (
                <li>
                  <a href={win.downloadUrl} download={win.fileName}>
                    <PlatformIcon platform="windows" size={14} />
                    <span>Windows PC (v{win.version})</span>
                  </a>
                </li>
              )}
              {adb && (
                <li>
                  <a href={adb.downloadUrl} download={adb.fileName}>
                    <PlatformIcon platform="android" size={15} />
                    <span>Android APK (v{adb.version})</span>
                  </a>
                </li>
              )}
              <li>
                <a href="#download" onClick={jump('download')}>
                  <GameIcon name="shield" size={15} />
                  <span>Đối chiếu mã băm SHA-256</span>
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="ss-footer-heading">Đội ngũ &amp; Cộng đồng</h3>
            <ul className="ss-footer-links">
              <li>
                <a
                  href="https://www.facebook.com/datnguyen.kei"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <SocialIcon brand="facebook" size={15} />
                  <span>Tác giả dự án (DoubleD1302)</span>
                </a>
              </li>
              <li>
                <a
                  href="https://discord.gg/stellasoravn"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <SocialIcon brand="discord" size={15} />
                  <span>Discord cộng đồng</span>
                </a>
              </li>
              <li>
                <a href={GITHUB_REPO_URL} target="_blank" rel="noopener noreferrer">
                  <SocialIcon brand="github" size={15} />
                  <span>Kho phát hành AmeeVH</span>
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="ss-footer-bottom">
          <span>
            © 2026 Dự án Việt Hóa Stella Sora (AmeeVH) · Phi thương mại, không trực thuộc Yostar Games.
            Hình ảnh, âm nhạc và tài nguyên gốc thuộc bản quyền ©Yostar Games.
          </span>
          <button
            type="button"
            className="ss-top-btn"
            onClick={() => smoothScrollToSection('top')}
          >
            <span>VỀ ĐẦU TRANG ↑</span>
          </button>
        </div>
      </div>
    </footer>
  );
}
