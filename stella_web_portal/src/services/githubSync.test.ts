import { describe, expect, it } from 'vitest';
import {
  ALLOWED_DOWNLOAD_PREFIX,
  compareSemver,
  extractDigestSha256,
  isSafeHttpsUrl,
  parseGitHubReleases,
  parseReleaseNotes,
  sanitizeAnnouncements,
  syncWithGitHub,
  tokenizeSafeInlineText,
} from './githubSync';
import type { GitHubApiRelease } from '../types/release';

const MOCK_RELEASE: GitHubApiRelease = {
  tag_name: 'v2.1.10',
  name: '2.1.10',
  html_url: 'https://github.com/doubleD1302/AmeeVH/releases/tag/v2.1.10',
  published_at: '2026-11-29T19:07:52Z',
  body: [
    '- Sửa lỗi "Tên chứa ký tự không hợp lệ" khi lưu thiết lập sẵn Tiềm năng.',
    '- Bản dịch cốt truyện: Cập nhật 368 câu cốt truyện sự kiện của Crim.',
    '- Lối tắt Windows: Sửa lỗi tạo lối tắt Chơi Stella VH trên Windows tiếng Anh.',
  ].join('\n'),
  assets: [
    {
      name: 'StellaSora-Windows_v2.1.10.exe',
      size: 46645771,
      download_count: 36,
      updated_at: '2026-11-30T01:55:00Z',
      browser_download_url: `${ALLOWED_DOWNLOAD_PREFIX}v2.1.10/StellaSora-Windows_v2.1.10.exe`,
      digest: 'sha256:' + 'a'.repeat(64),
    },
    {
      name: 'StellaSora-Android_v2.1.10.apk',
      size: 15243570,
      download_count: 49,
      updated_at: '2026-11-30T02:00:00Z',
      browser_download_url: `${ALLOWED_DOWNLOAD_PREFIX}v2.1.10/StellaSora-Android_v2.1.10.apk`,
      digest: 'sha256:' + 'b'.repeat(64),
    },
    {
      name: 'data_patched_vi.arcx',
      size: 25148007,
      download_count: 41,
      updated_at: '2026-11-30T01:50:00Z',
      browser_download_url: `${ALLOWED_DOWNLOAD_PREFIX}v2.1.10/data_patched_vi.arcx`,
      digest: 'sha256:' + 'c'.repeat(64),
    },
    {
      name: 'lua_patched_vi.arcx',
      size: 71004805,
      download_count: 40,
      updated_at: '2026-11-30T01:51:00Z',
      browser_download_url: `${ALLOWED_DOWNLOAD_PREFIX}v2.1.10/lua_patched_vi.arcx`,
      digest: 'sha256:' + 'd'.repeat(64),
    },
    {
      name: 'patch_manifest.json',
      size: 48531,
      browser_download_url: `${ALLOWED_DOWNLOAD_PREFIX}v2.1.10/patch_manifest.json`,
    },
    {
      name: 'android_patch_manifest.json',
      size: 26473,
      browser_download_url: `${ALLOWED_DOWNLOAD_PREFIX}v2.1.10/android_patch_manifest.json`,
    },
  ],
};

describe('githubSync (Stella Sora AmeeVH)', () => {
  it('compares multi-digit semver and leading v prefixes accurately', () => {
    expect(compareSemver('2.1.10', '2.1.9')).toBeGreaterThan(0);
    expect(compareSemver('v2.1.10', '2.1.10')).toBe(0);
    expect(compareSemver('2.10.0', '2.9.99')).toBeGreaterThan(0);
  });

  it('extracts valid lowercase SHA-256 digests and rejects malformed values', () => {
    expect(extractDigestSha256('sha256:' + 'AB'.repeat(32))).toBe('ab'.repeat(32));
    expect(extractDigestSha256('CD'.repeat(32))).toBe('cd'.repeat(32));
    expect(extractDigestSha256('sha256:short')).toBeNull();
    expect(extractDigestSha256(null)).toBeNull();
  });

  it('parses Windows EXE, Android APK, and supplemental .arcx packs cleanly', () => {
    const parsed = parseGitHubReleases(MOCK_RELEASE);
    expect(parsed.displayVersion).toBe('2.1.10');
    expect(parsed.windows.fileName).toBe('StellaSora-Windows_v2.1.10.exe');
    expect(parsed.windows.sha256).toBe('a'.repeat(64));
    expect(parsed.windows.manifestVerified).toBe(true);
    expect(parsed.windows.supplementalPacks.map((p) => p.fileName)).toEqual([
      'data_patched_vi.arcx',
      'lua_patched_vi.arcx',
    ]);

    expect(parsed.android.fileName).toBe('StellaSora-Android_v2.1.10.apk');
    expect(parsed.android.sha256).toBe('b'.repeat(64));
    expect(parsed.android.manifestVerified).toBe(true);
    expect(parsed.lastUpdatedAt).toBe('2026-11-30T02:00:00Z');
  });

  it('resolves missing APK from prior release when latest tag is a PC/data-only hotfix', () => {
    const dataOnlyLatest: GitHubApiRelease = {
      tag_name: 'v2.1.11',
      name: '2.1.11',
      published_at: '2026-12-01T10:00:00Z',
      body: '- Hotfix PC v2.1.11',
      assets: [
        {
          name: 'StellaSora-Windows_v2.1.11.exe',
          size: 46700000,
          browser_download_url: `${ALLOWED_DOWNLOAD_PREFIX}v2.1.11/StellaSora-Windows_v2.1.11.exe`,
          digest: 'sha256:' + '1'.repeat(64),
        },
      ],
    };

    const parsed = parseGitHubReleases([dataOnlyLatest, MOCK_RELEASE]);
    expect(parsed.windows.version).toBe('2.1.11');
    expect(parsed.android.version).toBe('2.1.10');
    expect(parsed.android.fileName).toBe('StellaSora-Android_v2.1.10.apk');
  });

  it('honors newer Android version published via android_localadb_launcher.json', () => {
    const parsed = parseGitHubReleases(MOCK_RELEASE, null, {
      androidChannel: {
        version_name: '2.1.12',
        version_code: 35,
        apk_name: 'StellaSora-Android_v2.1.12.apk',
        apk_url: `${ALLOWED_DOWNLOAD_PREFIX}v2.1.10/StellaSora-Android_v2.1.12.apk`,
        size: 15300000,
        sha256: 'f'.repeat(64),
      },
    });
    expect(parsed.android.version).toBe('2.1.12');
    expect(parsed.android.versionCode).toBe(35);
    expect(parsed.android.sha256).toBe('f'.repeat(64));
  });

  it('rejects untrusted external download domains', () => {
    const spoofed: GitHubApiRelease = {
      ...MOCK_RELEASE,
      assets: MOCK_RELEASE.assets?.map((a) =>
        a.name.endsWith('.apk')
          ? { ...a, browser_download_url: 'https://evil.example.com/StellaSora-Android_v9.9.9.apk' }
          : a
      ),
    };
    expect(() => parseGitHubReleases(spoofed)).toThrow(/Android/i);
  });

  it('never leaks stale baseline SHA-256 or versionCode when live version updates without digest', () => {
    const baseline = parseGitHubReleases(MOCK_RELEASE);
    baseline.android.versionCode = 33;

    const newerNoDigest: GitHubApiRelease = {
      ...MOCK_RELEASE,
      tag_name: 'v2.2.0',
      name: '2.2.0',
      assets: [
        {
          name: 'StellaSora-Windows_v2.2.0.exe',
          size: 47000000,
          browser_download_url: `${ALLOWED_DOWNLOAD_PREFIX}v2.2.0/StellaSora-Windows_v2.2.0.exe`,
          digest: null,
        },
        {
          name: 'StellaSora-Android_v2.2.0.apk',
          size: 15500000,
          browser_download_url: `${ALLOWED_DOWNLOAD_PREFIX}v2.2.0/StellaSora-Android_v2.2.0.apk`,
          digest: null,
        },
      ],
    };

    const parsed = parseGitHubReleases(newerNoDigest, baseline);
    expect(parsed.windows.version).toBe('2.2.0');
    expect(parsed.windows.sha256).toBeNull();
    expect(parsed.android.version).toBe('2.2.0');
    expect(parsed.android.sha256).toBeNull();
    expect(parsed.android.versionCode).toBeNull();
  });

  it('sanitizes notifications feed and parses release notes safely', () => {
    const notices = sanitizeAnnouncements({
      announcements: [
        {
          id: 'NOTIF-053',
          date: '2026-11-30',
          title: 'Bản vá dữ liệu v2.1.10',
          content: 'Sửa lỗi lưu Thiết lập Tiềm năng.',
        },
        { id: 'EMPTY', title: '', content: '' },
      ],
    });
    expect(notices).toHaveLength(1);
    expect(notices[0].id).toBe('NOTIF-053');

    const notes = parseReleaseNotes(MOCK_RELEASE.body ?? '');
    expect(notes.bullets).toHaveLength(3);
    expect(notes.bullets[1]).toEqual({
      label: 'Bản dịch cốt truyện',
      text: 'Cập nhật 368 câu cốt truyện sự kiện của Crim.',
    });
  });

  it('neutralizes XSS payloads and non-HTTPS schemes in SafeText tokenizer', () => {
    expect(isSafeHttpsUrl('https://github.com/doubleD1302/AmeeVH')).toBe(true);
    expect(isSafeHttpsUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeHttpsUrl('data:text/html,xss')).toBe(false);
    expect(isSafeHttpsUrl('http://insecure.example.com')).toBe(false);

    const malicious =
      'Tải tại [Độc hại](javascript:alert(1)) <script>alert(1)</script> hoặc https://github.com/doubleD1302/AmeeVH/releases/latest.';
    const tokens = tokenizeSafeInlineText(malicious);
    const links = tokens.filter((t) => t.type === 'link');
    expect(links).toEqual([
      {
        type: 'link',
        label: 'https://github.com/doubleD1302/AmeeVH/releases/latest',
        href: 'https://github.com/doubleD1302/AmeeVH/releases/latest',
      },
    ]);
  });

  it('syncWithGitHub returns live data on HTTP 200 and falls back to snapshot on 403 / offline', async () => {
    const baseline = parseGitHubReleases(MOCK_RELEASE);

    const liveRes = await syncWithGitHub(baseline, {
      force: true,
      skipNotifications: true,
      fetchImpl: async () =>
        new Response(JSON.stringify(MOCK_RELEASE), {
          status: 200,
          headers: { ETag: '"ss-etag-1"', 'Content-Type': 'application/json' },
        }),
    });
    expect(liveRes.source).toBe('live');
    expect(liveRes.data.windows.version).toBe('2.1.10');

    const limitedRes = await syncWithGitHub(baseline, {
      force: true,
      skipNotifications: true,
      fetchImpl: async () => new Response('rate limit', { status: 403 }),
    });
    expect(limitedRes.source).toBe('snapshot');
    expect(limitedRes.data.android.fileName).toBe('StellaSora-Android_v2.1.10.apk');
  });
});
