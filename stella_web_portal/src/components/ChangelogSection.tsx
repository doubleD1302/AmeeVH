import { useState } from 'react';
import { useScrollReveal, useSectionParallax } from '../hooks/useMotion';
import {
  formatViDateTime,
  GITHUB_RELEASES_URL,
  parseReleaseNotes,
  splitAnnouncementLines,
} from '../services/githubSync';
import type { SyncState } from '../types/release';
import { SafeText } from './SafeText';
import { SocialIcon } from './SocialIcon';

interface ChangelogSectionProps {
  syncState: SyncState;
}

export function ChangelogSection({ syncState }: ChangelogSectionProps) {
  const { ref, visible } = useScrollReveal<HTMLElement>(0.04);
  useSectionParallax(ref);
  const [activeTab, setActiveTab] = useState<'notices' | 'release'>('notices');

  const data = syncState.data;
  const notes = parseReleaseNotes(data?.releaseBody ?? '');
  const notices = data?.announcements ?? [];
  const displayVer = data?.displayVersion || '2.1.10';

  return (
    <section
      id="changelog"
      ref={ref}
      className={`ss-section ss-changelog-section ss-reveal ${
        visible ? 'ss-reveal--visible' : ''
      }`}
    >
      <div className="ss-changelog-bg" aria-hidden="true" />
      <div className="ss-changelog-veil" aria-hidden="true" />
      <span className="ss-changelog-ghost-ver" aria-hidden="true">
        v{displayVer}
      </span>

      <div className="ss-container" style={{ position: 'relative', zIndex: 2 }}>
        <div className="ss-section-head">
          <div className="ss-section-title-row">
            <span className="ss-accent-bar" aria-hidden="true" />
            <h2 className="ss-section-title">BẢN TIN &amp; NHẬT KÝ CẬP NHẬT</h2>
            <span className="ss-halftone-fill" aria-hidden="true" />
          </div>
          <p className="ss-section-sub">
            Đồng bộ tự động từ bảng thông báo chính thức của Launcher và trang phát hành GitHub.
          </p>
        </div>

        <div className="ss-changelog-split">
          <article className="ss-release-editorial ss-reveal-item">
            <div
              className="ss-editorial-tabs"
              role="tablist"
              aria-label="Chọn bản tin thông báo hoặc ghi chú phát hành"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'notices'}
                className={`ss-editorial-tab ${
                  activeTab === 'notices' ? 'ss-editorial-tab--active' : ''
                }`}
                onClick={() => setActiveTab('notices')}
              >
                <span>Thông báo dự án ({notices.length || 0})</span>
                <img
                  src="./assets/ui/badge_new_vi.png"
                  alt="Mới"
                  className="ss-new-sprite"
                />
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'release'}
                className={`ss-editorial-tab ${
                  activeTab === 'release' ? 'ss-editorial-tab--active' : ''
                }`}
                onClick={() => setActiveTab('release')}
              >
                <span>Ghi chú GitHub Release v{displayVer}</span>
              </button>
            </div>

            {activeTab === 'notices' ? (
              <div key="notices" className="ss-notices-stack ss-tab-fade" role="tabpanel">
                {notices.slice(0, 4).map((item) => {
                  const lines = splitAnnouncementLines(item.content);
                  return (
                    <div key={item.id} className="ss-notice-item">
                      <div className="ss-notice-head">
                        <span className="ss-notice-id">{item.id}</span>
                        {item.date && <span className="ss-notice-date">{item.date}</span>}
                      </div>
                      <h3 className="ss-notice-title">
                        <SafeText text={item.title} />
                      </h3>
                      <div className="ss-notice-lines">
                        {lines.map((line, i) => (
                          <p key={i} style={{ margin: 0 }}>
                            <SafeText text={line} />
                          </p>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div key="release" className="ss-tab-fade" role="tabpanel">
                <div className="ss-release-meta">
                  <span className="ss-meta-accent">Phát hành {data?.tagName ?? `v${displayVer}`}</span>
                  <span className="ss-ledger-dot" aria-hidden="true" />
                  <span className="ss-meta-muted">
                    Cập nhật {formatViDateTime(data?.lastUpdatedAt)}
                  </span>
                </div>

                {notes.intro.map((line, i) => (
                  <p key={i} className="ss-release-intro">
                    <SafeText text={line} />
                  </p>
                ))}

                {notes.bullets.length > 0 && (
                  <ul className="ss-release-bullets">
                    {notes.bullets.map((bullet, i) => (
                      <li key={i} className="ss-release-bullet">
                        {bullet.label ? (
                          <>
                            <strong>{bullet.label}:</strong> <SafeText text={bullet.text} />
                          </>
                        ) : (
                          <SafeText text={bullet.text} />
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </article>

          <aside
            className="ss-support-rail ss-reveal-item"
            style={{ transitionDelay: '110ms' }}
          >
            <img
              src="./assets/ui/watermark_bear.png"
              alt=""
              aria-hidden="true"
              className="ss-support-watermark"
            />
            <img
              src="./assets/brand/tyrant-wink.png"
              alt="Ma Vương Stella Sora"
              className="ss-support-mascot"
            />
            <span className="ss-support-kicker">Cộng đồng &amp; Hỗ trợ trực tiếp</span>
            <h3 className="ss-support-title">Cần trợ giúp cài đặt hoặc báo lỗi dịch thuật?</h3>
            <p className="ss-support-desc">
              Tham gia Discord cộng đồng hoặc nhắn trực tiếp kèm mã báo cáo lỗi trong Launcher để
              đội ngũ hỗ trợ xử lý nhanh nhất.
            </p>

            <div className="ss-free-pledge">
              <strong>Cam kết 100% miễn phí:</strong> Bản Việt hóa Stella Sora hoàn toàn phi lợi
              nhuận (chức năng ủng hộ hiện đang tạm đóng). Tuyệt đối cảnh giác với các bên thu phí!
            </div>

            <div className="ss-support-stack">
              <a
                href="https://discord.gg/a7t5tEasu"
                target="_blank"
                rel="noopener noreferrer"
                className="ss-capsule-link ss-capsule-link--accent"
              >
                <SocialIcon brand="discord" size={16} />
                <span>Tham gia Discord cộng đồng</span>
              </a>
              <a
                href="https://www.facebook.com/datnguyen.kei"
                target="_blank"
                rel="noopener noreferrer"
                className="ss-capsule-link"
              >
                <SocialIcon brand="facebook" size={16} />
                <span>Nhắn Facebook Tác giả</span>
              </a>
              <a
                href={data?.htmlUrl ?? GITHUB_RELEASES_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="ss-capsule-link"
              >
                <SocialIcon brand="github" size={16} />
                <span>Xem bài phát hành trên GitHub</span>
              </a>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}
