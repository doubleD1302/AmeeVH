import { useState } from 'react';
import { useScrollReveal } from '../hooks/useMotion';
import {
  formatViDateTime,
  GITHUB_RELEASES_URL,
  parseReleaseNotes,
  splitAnnouncementLines,
} from '../services/githubSync';
import type { SyncState } from '../types/release';
import { GameIcon } from './GameIcon';
import { SafeText } from './SafeText';

interface ChangelogSectionProps {
  syncState: SyncState;
}

export function ChangelogSection({ syncState }: ChangelogSectionProps) {
  const { ref, visible } = useScrollReveal<HTMLElement>(0.04);
  const [activeTab, setActiveTab] = useState<'notices' | 'release'>('notices');
  const [selectedIdx, setSelectedIdx] = useState(0);

  const data = syncState.data;
  const notices = data?.announcements ?? [];
  const notes = parseReleaseNotes(data?.releaseBody ?? '');
  const displayVer = data?.displayVersion || '2.1.10';
  const selectedNotice = notices[selectedIdx] ?? notices[0] ?? null;

  return (
    <section
      id="changelog"
      ref={ref}
      className={`ss-section ss-reveal ${visible ? 'ss-reveal--visible' : ''}`}
    >
      <div className="ss-container">
        <div className="ss-section-head">
          <div className="ss-ribbon-bar">
            <div className="ss-ribbon-tag">
              <img
                src="./assets/game/icon_notice.png"
                alt=""
                aria-hidden="true"
                className="ss-ribbon-icon"
              />
              <h2 className="ss-ribbon-title">Bảng Thông Báo &amp; Nhật Ký</h2>
            </div>
            <div className="ss-ribbon-halftone" aria-hidden="true" />
            <img
              src="./assets/game/runes_blue.png"
              alt=""
              aria-hidden="true"
              className="ss-ribbon-runes"
            />
          </div>
          <p className="ss-section-sub">
            Đồng bộ trực tiếp với bảng thông báo hệ thống bên trong Launcher và kênh phát hành GitHub Releases.
          </p>
        </div>

        <div className="ss-notice-layout">
          {/* Left Main Window: Authentic 2-Column In-Game Notice Board (matches 04_notifications_100.png) */}
          <div className="ss-porcelain-window">
            <div className="ss-window-bar">
              <div className="ss-window-bar-halftone" aria-hidden="true" />
              <div className="ss-window-bar-left">
                <img
                  src="./assets/game/icon_mailbox.png"
                  alt=""
                  aria-hidden="true"
                  className="ss-window-bar-icon"
                />
                <span className="ss-window-bar-title">Thông báo hệ thống</span>
                <span className="ss-window-bar-pill">
                  GitHub main · {notices.length} bản tin
                </span>
              </div>
              <img
                src="./assets/game/window_controls_runic.png"
                alt=""
                aria-hidden="true"
                className="ss-window-chrome-img"
              />
            </div>

            <div className="ss-notice-subtabs" role="tablist" aria-label="Nguồn bản tin">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'notices'}
                className={`ss-notice-subtab ${
                  activeTab === 'notices' ? 'ss-notice-subtab--active' : ''
                }`}
                onClick={() => setActiveTab('notices')}
              >
                Thông báo dự án ({notices.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'release'}
                className={`ss-notice-subtab ${
                  activeTab === 'release' ? 'ss-notice-subtab--active' : ''
                }`}
                onClick={() => setActiveTab('release')}
              >
                Ghi chú GitHub Release v{displayVer}
              </button>
            </div>

            {activeTab === 'notices' ? (
              <div className="ss-notice-split">
                <div className="ss-notice-list-pane" role="listbox" aria-label="Danh sách thông báo">
                  {notices.map((item, idx) => {
                    const active = idx === selectedIdx;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        className={`ss-notice-item-btn ${
                          active ? 'ss-notice-item-btn--active' : ''
                        }`}
                        onClick={() => setSelectedIdx(idx)}
                      >
                        <div className="ss-notice-item-meta">
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            {idx === 0 && (
                              <img
                                src="./assets/game/badge_moi_vi.png"
                                alt="MỚI!!"
                                className="ss-badge-moi"
                              />
                            )}
                            <span>PHÁT HÀNH</span>
                          </span>
                          <span className="ss-notice-item-date">{item.date}</span>
                        </div>
                        <span className="ss-notice-item-title">{item.title}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="ss-notice-detail-pane">
                  <img
                    src="./assets/game/watermark_bear.png"
                    alt=""
                    aria-hidden="true"
                    className="ss-notice-bear-watermark"
                  />
                  {selectedNotice ? (
                    <>
                      <div className="ss-notice-detail-kicker">
                        <span>PHÁT HÀNH</span>
                        <span>·</span>
                        <span>{selectedNotice.id}</span>
                        <span>·</span>
                        <span>{selectedNotice.date}</span>
                      </div>
                      <h3 className="ss-notice-detail-title">{selectedNotice.title}</h3>
                      <div className="ss-notice-detail-lines">
                        {splitAnnouncementLines(selectedNotice.content).map((line, i) => (
                          <p key={i}>
                            <SafeText text={line} />
                          </p>
                        ))}
                      </div>
                    </>
                  ) : (
                    <p>Đang tải thông báo dự án…</p>
                  )}
                </div>
              </div>
            ) : (
              <div className="ss-release-notes-pane">
                <div className="ss-notice-detail-kicker" style={{ marginBottom: 12 }}>
                  <span>TAG {data?.tagName || `v${displayVer}`}</span>
                  <span>·</span>
                  <span>CẬP NHẬT {formatViDateTime(data?.publishedAt)}</span>
                </div>
                {notes.intro.map((p, idx) => (
                  <p key={idx} style={{ margin: '0 0 10px', fontSize: 14.5, lineHeight: 1.65 }}>
                    <SafeText text={p} />
                  </p>
                ))}
                <ul className="ss-release-bullets">
                  {notes.bullets.length > 0 ? (
                    notes.bullets.map((item, idx) => (
                      <li key={idx}>
                        {item.label ? (
                          <>
                            <strong>{item.label}:</strong> <SafeText text={item.text} />
                          </>
                        ) : (
                          <SafeText text={item.text} />
                        )}
                      </li>
                    ))
                  ) : (
                    <li>Bản phát hành tích hợp tự động cập nhật trực tiếp trên Windows PC và Android.</li>
                  )}
                </ul>
              </div>
            )}
          </div>

          {/* Right Side Window: Ma Vuong Integrity & Channel Verification */}
          <aside className="ss-porcelain-window">
            <div className="ss-window-bar ss-window-bar--teal">
              <div className="ss-window-bar-left">
                <img
                  src="./assets/game/icon_verify_check.png"
                  alt=""
                  aria-hidden="true"
                  className="ss-window-bar-icon"
                />
                <span className="ss-window-bar-title">Kiểm Chứng Kênh Phân Phối</span>
              </div>
            </div>

            <div className="ss-verify-card">
              <div className="ss-verify-mascot-row">
                <img
                  src="./assets/chars/tyrant-wink.png"
                  alt="Ma Vương Stella Sora"
                  className="ss-verify-mascot"
                />
                <div>
                  <h3 className="ss-verify-title">Đồng bộ tự động 100%</h3>
                  <p className="ss-verify-desc">
                    Mọi liên kết tải về đều trỏ trực tiếp tới máy chủ GitHub Releases chính thức kèm mã SHA-256.
                  </p>
                </div>
              </div>

              <div className="ss-verify-list">
                <div className="ss-hairline-row">
                  <span className="ss-hairline-label">Kho phát hành</span>
                  <strong>doubleD1302/AmeeVH</strong>
                </div>
                <div className="ss-hairline-row">
                  <span className="ss-hairline-label">Windows EXE</span>
                  <span>v{data?.windows.version || displayVer} · SHA-256 ✓</span>
                </div>
                <div className="ss-hairline-row">
                  <span className="ss-hairline-label">Android APK</span>
                  <span>
                    v{data?.android.version || displayVer}
                    {data?.android.versionCode ? ` (#${data.android.versionCode})` : ''} · SHA-256 ✓
                  </span>
                </div>
                <div className="ss-hairline-row">
                  <span className="ss-hairline-label">Tự cập nhật</span>
                  <span>Trực tiếp trong ứng dụng</span>
                </div>
              </div>

              <a
                href={data?.htmlUrl || GITHUB_RELEASES_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="ss-sha-toggle"
                style={{ justifyContent: 'center' }}
              >
                <span>Mở trang GitHub Release {data?.tagName || `v${displayVer}`}</span>
                <GameIcon name="external_link" size={14} />
              </a>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}
