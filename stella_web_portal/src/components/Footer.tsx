import type { CSSProperties, MouseEvent, ReactNode } from 'react';
import { scrollToSection } from '../hooks/useMotion';
import { GITHUB_REPO_URL } from '../services/githubSync';
import type { PortalReleaseData } from '../types/release';
import { NAV_ITEMS } from './Navbar';
import { SocialIcon, type SocialBrand } from './SocialIcon';

interface FooterProps {
  data: PortalReleaseData | null;
}

/** Links and roles carried over from the original site's credits bar. */
const DISCORD_URL = 'https://discord.gg/a7t5tEasu';

interface Credit {
  role: string;
  who: ReactNode;
  href?: string;
  icon?: SocialBrand;
}

/** Credits, in the order the user asked for. Facebook entries show the account name. */
const ROLL: Credit[] = [
  { role: 'Tác giả', who: 'DoubleD1302', href: 'https://www.facebook.com/datnguyen.kei', icon: 'facebook' },
  { role: 'Biên tập & Hiệu đính', who: 'H2SO4', href: 'https://www.facebook.com/DarciaLoyalServant/', icon: 'facebook' },
  { role: 'Moderator', who: 'Antithesis & Traveler', href: 'https://www.facebook.com/profile.php?id=61594070187511', icon: 'facebook' },
  { role: 'Mã nguồn', who: <>doubleD1302/<wbr />AmeeVH</>, href: GITHUB_REPO_URL, icon: 'github' },
  { role: 'Cộng đồng', who: 'Discord', href: DISCORD_URL, icon: 'discord' },
];

export function Footer({ data }: FooterProps) {
  const go = (id: string) => (e: MouseEvent) => {
    e.preventDefault();
    scrollToSection(id);
  };

  return (
    <footer className="foot">
      <div className="wrap foot__top-row">
        <div className="foot__brand">
          <img src="./assets/brand/logo-white.webp" alt="Stella Sora" width={634} height={192} loading="lazy" />
          <p>Bản Việt hóa miễn phí, do người chơi làm cho người chơi. Dành cho Stella Sora Global trên Windows và Android.</p>
        </div>
        <ul className="roll" aria-label="Đội ngũ">
          {ROLL.map((c, i) => (
            <li key={c.role} className="roll__item" style={{ '--i': i } as CSSProperties}>
              <span className="roll__role">{c.role}</span>
              <a href={c.href} target="_blank" rel="noopener noreferrer" className="roll__who">
                {c.icon && <SocialIcon brand={c.icon} size={15} />}
                <span>{c.who}</span>
                <span className="roll__go" aria-hidden="true">
                  ↗
                </span>
              </a>
            </li>
          ))}
        </ul>
      </div>

      <div className="wrap foot__bar">
        <nav className="foot__nav" aria-label="Liên kết cuối trang">
          {NAV_ITEMS.map((n) => (
            <a key={n.id} href={`#${n.id}`} onClick={go(n.id)}>
              {n.label}
            </a>
          ))}
        </nav>
        <span className="foot__ver">
          {data?.displayVersion ? `Bản v${data.displayVersion}` : 'Bản Việt hóa'} · dành cho game {data?.stats?.clientGameVersion ?? '2.1.1'}
        </span>
        <a href="#top" onClick={go('top')} className="foot__top">
          Lên đầu trang <span aria-hidden="true">↑</span>
        </a>
        <p className="foot__legal">
          © 2026 Dự án Việt Hóa Stella Sora (AmeeVH). Phi thương mại, không trực thuộc Yostar Games. Bản quyền tài nguyên &amp; nội dung gốc
          thuộc về Yostar Games &amp; nhà phát triển.
        </p>
      </div>
    </footer>
  );
}
