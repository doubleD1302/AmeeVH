import { useRef, useState, type KeyboardEvent } from 'react';
import {
  formatViDateTime,
  GITHUB_RELEASES_URL,
  parseReleaseNotes,
  splitAnnouncementLines,
} from '../services/githubSync';
import type { AnnouncementItem, SyncState } from '../types/release';
import { SafeText } from './SafeText';
import { SectionHead } from './SectionHead';

interface NoticesProps {
  syncState: SyncState;
  onRefresh: () => void;
}

interface Kind {
  label: string;
  tone: 'cyan' | 'gold' | 'pink' | 'blue';
  art: string;
}

/** Every feed item is type "release", so the kind is read from the title. */
function kindOf(n: AnnouncementItem): Kind {
  const t = n.title.toLowerCase();
  if (t.includes('android')) return { label: 'Android', tone: 'blue', art: './assets/art/stage-android-breeze.webp' };
  if (t.includes('bản vá') || t.includes('sửa lỗi')) return { label: 'Bản vá', tone: 'gold', art: './assets/art/hero-monolith-sky.webp' };
  if (t.includes('launcher') || t.includes('lối tắt') || t.includes('windows'))
    return { label: 'Launcher', tone: 'pink', art: './assets/art/stage-pc-maptable.webp' };
  return { label: 'Bản dịch', tone: 'cyan', art: './assets/art/hero-camper-sunny.webp' };
}

function dateParts(iso: string) {
  const [y, m, d] = iso.split('-');
  return { d: d ?? '', m: m ?? '', y: y ?? '' };
}

/** Lines that start with •, - or * become list items; the rest stay paragraphs. */
function Body({ content }: { content: string }) {
  const lines = splitAnnouncementLines(content);
  const blocks: Array<{ type: 'p'; text: string } | { type: 'ul'; items: string[] }> = [];
  for (const line of lines) {
    const m = line.match(/^[•\-*]\s*(.+)$/);
    if (m) {
      const last = blocks[blocks.length - 1];
      if (last?.type === 'ul') last.items.push(m[1]);
      else blocks.push({ type: 'ul', items: [m[1]] });
    } else {
      blocks.push({ type: 'p', text: line });
    }
  }
  return (
    <>
      {blocks.map((b, i) =>
        b.type === 'p' ? (
          <p key={i}>
            <SafeText text={b.text} />
          </p>
        ) : (
          <ul key={i}>
            {b.items.map((it, j) => (
              <li key={j}>
                <SafeText text={it} />
              </li>
            ))}
          </ul>
        )
      )}
    </>
  );
}

export function Notices({ syncState, onRefresh }: NoticesProps) {
  const [view, setView] = useState<'notices' | 'release'>('notices');
  const [sel, setSel] = useState(0);
  const listRef = useRef<HTMLUListElement | null>(null);
  const data = syncState.data;
  const notices = data?.announcements ?? [];
  const current = notices[sel] ?? notices[0];
  const notes = parseReleaseNotes(data?.releaseBody ?? '');
  const ver = data?.displayVersion ?? '2.1.10';

  const status = syncState.syncing
    ? 'Đang kiểm tra GitHub…'
    : `${syncState.source === 'live' ? 'Đồng bộ GitHub' : 'Bản lưu sẵn'} · ${formatViDateTime(syncState.lastCheckedAt)}`;

  const select = (i: number) => {
    const n = Math.max(0, Math.min(notices.length - 1, i));
    setSel(n);
    listRef.current?.querySelectorAll<HTMLButtonElement>('.mail__item')[n]?.focus();
  };

  const onListKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      select(sel + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      select(sel - 1);
    }
  };

  const kind = current ? kindOf(current) : null;
  const cd = current ? dateParts(current.date) : null;

  return (
    <section id="changelog" className="section section--notices">
      <div className="wrap">
        <SectionHead
          tone="dark"
          ghost="NOTICE"
          kicker="Thông báo"
          title={<>Có gì mới.</>}
          lead={<>Giống hệt bảng tin trong ứng dụng: bản dịch mới, bản sửa lỗi, có gì mới đều ghi ở đây.</>}
        />

        <div className="mail" data-reveal>
          <div className="mail__bar">
            <div className="mail__tabs" role="tablist" aria-label="Loại tin">
              <button type="button" role="tab" aria-selected={view === 'notices'} className={view === 'notices' ? 'is-on' : ''} onClick={() => setView('notices')}>
                Bảng tin <span className="mail__count">{notices.length}</span>
              </button>
              <button type="button" role="tab" aria-selected={view === 'release'} className={view === 'release' ? 'is-on' : ''} onClick={() => setView('release')}>
                Ghi chú v{ver}
              </button>
            </div>
            <button type="button" className="mail__sync" onClick={onRefresh} disabled={syncState.syncing} title="Kiểm tra lại trên GitHub">
              <span className={`mail__dot ${syncState.syncing ? 'is-busy' : syncState.source === 'live' ? 'is-live' : ''}`} aria-hidden="true" />
              <span>{status}</span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className={syncState.syncing ? 'spin' : ''}>
                <path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" />
              </svg>
            </button>
          </div>

          {view === 'notices' ? (
            <div className="mail__split">
              <ul className="mail__list" role="listbox" aria-label="Danh sách thông báo" ref={listRef} onKeyDown={onListKey}>
                {notices.map((n, i) => {
                  const k = kindOf(n);
                  const d = dateParts(n.date);
                  return (
                    <li key={n.id}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={i === sel}
                        tabIndex={i === sel ? 0 : -1}
                        className={`mail__item ${i === sel ? 'is-on' : ''}`}
                        onClick={() => setSel(i)}
                      >
                        <span className="mail__day">
                          <b>{d.d}</b>
                          <small>Th{Number(d.m) || d.m}</small>
                        </span>
                        <span className="mail__text">
                          <span className="mail__tags">
                            <span className={`tag tag--${k.tone}`}>{k.label}</span>
                            {i === 0 && <span className="tag tag--new">Mới</span>}
                          </span>
                          <span className="mail__title">{n.title}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>

              {current && kind && cd ? (
                <article className="reader" key={current.id} aria-live="polite">
                  <div className="reader__banner" aria-hidden="true">
                    <img src={kind.art} alt="" loading="lazy" decoding="async" />
                  </div>
                  <div className="reader__head">
                    <div className="reader__chips">
                      <span className={`tag tag--${kind.tone}`}>{kind.label}</span>
                      <span className="reader__id">{current.id}</span>
                      <span className="reader__date">
                        {cd.d}.{cd.m}.{cd.y}
                      </span>
                    </div>
                    <h3 className="reader__title">{current.title}</h3>
                  </div>
                  <div className="reader__body">
                    <Body content={current.content} />
                  </div>
                  <div className="reader__nav">
                    <button type="button" onClick={() => setSel(sel + 1)} disabled={sel >= notices.length - 1}>
                      ← Tin cũ hơn
                    </button>
                    <span>
                      {sel + 1} / {notices.length}
                    </span>
                    <button type="button" onClick={() => setSel(sel - 1)} disabled={sel <= 0}>
                      Tin mới hơn →
                    </button>
                  </div>
                </article>
              ) : (
                <div className="reader reader--empty">Đang tải thông báo…</div>
              )}
            </div>
          ) : (
            <article className="reader reader--release">
              <div className="reader__head">
                <div className="reader__chips">
                  <span className="tag tag--cyan">GitHub Release</span>
                  <span className="reader__id">{data?.tagName ?? `v${ver}`}</span>
                  <span className="reader__date">{formatViDateTime(data?.publishedAt)}</span>
                </div>
                <h3 className="reader__title">Phiên bản {ver}</h3>
              </div>
              <div className="reader__body">
                {notes.intro.map((p, i) => (
                  <p key={i}>
                    <SafeText text={p} />
                  </p>
                ))}
                <ul>
                  {notes.bullets.map((b, i) => (
                    <li key={i}>
                      {b.label && <strong>{b.label}: </strong>}
                      <SafeText text={b.text} />
                    </li>
                  ))}
                </ul>
              </div>
              <div className="reader__nav">
                <a href={data?.htmlUrl || GITHUB_RELEASES_URL} target="_blank" rel="noopener noreferrer" className="link-arrow">
                  Xem bản phát hành trên GitHub →
                </a>
              </div>
            </article>
          )}
        </div>
      </div>
    </section>
  );
}
