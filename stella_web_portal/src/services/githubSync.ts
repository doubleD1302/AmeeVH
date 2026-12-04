import type {
  AndroidChannelJson,
  AnnouncementItem,
  GitHubApiAsset,
  GitHubApiRelease,
  NotificationsFeedJson,
  PackArtifact,
  PlatformArtifact,
  PortalReleaseData,
  StellaProgressStats,
  SyncSource,
} from '../types/release';

export const GITHUB_REPO = 'doubleD1302/AmeeVH';
export const GITHUB_REPO_URL = `https://github.com/${GITHUB_REPO}`;
export const GITHUB_RELEASES_URL = `${GITHUB_REPO_URL}/releases/latest`;
export const GITHUB_API_LATEST_URL = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
export const GITHUB_API_LIST_URL = `https://api.github.com/repos/${GITHUB_REPO}/releases?per_page=6`;
export const NOTIFICATIONS_RAW_URL = `https://raw.githubusercontent.com/${GITHUB_REPO}/main/launcher/notifications.json`;
export const ALLOWED_DOWNLOAD_PREFIX = `https://github.com/${GITHUB_REPO}/releases/download/`;

const CACHE_KEY = 'stella_portal_github_cache_v1';
const CACHE_TTL_MS = 5 * 60 * 1000;

export const DEFAULT_STELLA_STATS: StellaProgressStats = {
  clientGameVersion: '2.1.1',
  tableStrings: 48562,
  storyDialogues: 40093,
  totalStrings: 88655,
  bundlesPatched: 105,
  texturesPatched: 749,
};

interface CachedReleaseRecord {
  etag: string | null;
  fetchedAt: number;
  releases: GitHubApiRelease[];
  announcements: AnnouncementItem[] | null;
}

export function normalizeVersion(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/^[vV]/, '');
}

export function compareSemver(a: string, b: string): number {
  const pa = normalizeVersion(a)
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const pb = normalizeVersion(b)
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function extractDigestSha256(digest?: string | null): string | null {
  if (!digest || typeof digest !== 'string') return null;
  const trimmed = digest.trim();
  const prefixed = trimmed.match(/^sha256:([a-fA-F0-9]{64})$/);
  if (prefixed) return prefixed[1].toLowerCase();
  const bare = trimmed.match(/^([a-fA-F0-9]{64})$/);
  return bare ? bare[1].toLowerCase() : null;
}

export function isTrustedDownloadUrl(url?: string | null): boolean {
  return typeof url === 'string' && url.startsWith(ALLOWED_DOWNLOAD_PREFIX);
}

export function isSafeHttpsUrl(url?: string | null): boolean {
  if (typeof url !== 'string' || url.trim().length === 0) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

interface MatchedAsset {
  asset: GitHubApiAsset;
  version: string;
}

export function pickHighestMatchingAsset(
  assets: GitHubApiAsset[],
  pattern: RegExp,
  excludePattern?: RegExp
): MatchedAsset | null {
  const candidates: MatchedAsset[] = [];
  for (const asset of assets) {
    if (!asset || typeof asset.name !== 'string') continue;
    if (excludePattern && excludePattern.test(asset.name)) continue;
    const match = asset.name.match(pattern);
    if (!match) continue;
    if (!isTrustedDownloadUrl(asset.browser_download_url)) continue;
    candidates.push({ asset, version: normalizeVersion(match[1] ?? '') });
  }
  candidates.sort((a, b) => compareSemver(b.version, a.version));
  return candidates[0] ?? null;
}

function collectAssetsAcrossReleases(releases: GitHubApiRelease[]): GitHubApiAsset[] {
  const seen = new Set<string>();
  const combined: GitHubApiAsset[] = [];
  for (const rel of releases) {
    if (!rel || rel.draft) continue;
    for (const asset of rel.assets ?? []) {
      if (!asset || typeof asset.browser_download_url !== 'string') continue;
      if (seen.has(asset.browser_download_url)) continue;
      seen.add(asset.browser_download_url);
      combined.push(asset);
    }
  }
  return combined;
}

function buildNamedPack(
  assets: GitHubApiAsset[],
  fileName: string,
  label: string,
  fallbackList: PackArtifact[] = []
): PackArtifact | null {
  const found = assets.find(
    (a) => a.name === fileName && isTrustedDownloadUrl(a.browser_download_url)
  );
  const fallback = fallbackList.find((p) => p.fileName === fileName) ?? null;
  if (!found) return fallback;
  const sameSizeAsFallback = Boolean(fallback && fallback.size === found.size);
  return {
    label,
    fileName: found.name,
    downloadUrl: found.browser_download_url,
    size: found.size,
    sha256:
      extractDigestSha256(found.digest) ??
      (sameSizeAsFallback ? fallback?.sha256 ?? null : null),
    downloadCount: found.download_count ?? null,
    updatedAt: found.updated_at ?? null,
  };
}

export function sanitizeAnnouncements(
  rawFeed: NotificationsFeedJson | null | undefined,
  maxItems = 8
): AnnouncementItem[] {
  if (!rawFeed || !Array.isArray(rawFeed.announcements)) return [];
  const items: AnnouncementItem[] = [];
  for (const entry of rawFeed.announcements) {
    if (!entry || typeof entry !== 'object') continue;
    const title = String(entry.title ?? '').trim();
    const content = String(entry.content ?? '').trim();
    if (!title || !content) continue;
    items.push({
      id: String(entry.id ?? `NOTIF-${items.length + 1}`).trim(),
      date: String(entry.date ?? '').trim(),
      title,
      type: String(entry.type ?? 'release').trim(),
      content,
    });
    if (items.length >= maxItems) break;
  }
  return items;
}

/**
 * Parses one or more GitHub Releases of `doubleD1302/AmeeVH` (plus optional
 * `android_localadb_launcher.json` & `launcher/notifications.json`) into clean,
 * verified Windows & Android artifacts.
 */
export function parseGitHubReleases(
  releasesInput: GitHubApiRelease | GitHubApiRelease[],
  baseline: PortalReleaseData | null = null,
  extras: {
    androidChannel?: AndroidChannelJson | null;
    announcements?: AnnouncementItem[] | null;
    stats?: Partial<StellaProgressStats> | null;
  } = {}
): PortalReleaseData {
  const releases = (Array.isArray(releasesInput) ? releasesInput : [releasesInput]).filter(
    (r) => Boolean(r && !r.draft)
  );
  const primary = releases[0];
  if (!primary) {
    throw new Error('Không tìm thấy bản phát hành hợp lệ trên GitHub.');
  }

  const allAssets = collectAssetsAcrossReleases(releases);
  const primaryAssets = Array.isArray(primary.assets) ? primary.assets : [];

  const winExe =
    pickHighestMatchingAsset(primaryAssets, /^StellaSora-Windows_v?([\d.]+)\.exe$/i) ??
    pickHighestMatchingAsset(allAssets, /^StellaSora-Windows_v?([\d.]+)\.exe$/i);

  const apkFromAssets =
    pickHighestMatchingAsset(primaryAssets, /^StellaSora-Android_v?([\d.]+)\.apk$/i) ??
    pickHighestMatchingAsset(allAssets, /^StellaSora-Android_v?([\d.]+)\.apk$/i);

  if (!winExe && !baseline?.windows) {
    throw new Error('Không tìm thấy tệp bộ cài Windows (.exe) trong GitHub Release.');
  }

  const ch = extras.androidChannel;
  const channelValid = Boolean(
    ch &&
      typeof ch.version_name === 'string' &&
      typeof ch.apk_name === 'string' &&
      isTrustedDownloadUrl(ch.apk_url)
  );

  if (!apkFromAssets && !channelValid && !baseline?.android) {
    throw new Error('Không tìm thấy tệp bộ cài Android (.apk) trong GitHub Release.');
  }

  const winPacks = [
    buildNamedPack(
      primaryAssets.length ? primaryAssets : allAssets,
      'data_patched_vi.arcx',
      'Bảng dữ liệu & Kỹ năng (data.arcx)',
      baseline?.windows.supplementalPacks
    ),
    buildNamedPack(
      primaryAssets.length ? primaryAssets : allAssets,
      'lua_patched_vi.arcx',
      'Kịch bản Cốt truyện Light Novel (lua.arcx)',
      baseline?.windows.supplementalPacks
    ),
    buildNamedPack(
      primaryAssets.length ? primaryAssets : allAssets,
      'StellaSora_AssetBundles_VI.zip',
      'Gói ảnh giao diện Việt hóa PC (.zip)',
      baseline?.windows.supplementalPacks
    ),
  ].filter((p): p is PackArtifact => p !== null);

  const androidPacks = [
    buildNamedPack(
      primaryAssets.length ? primaryAssets : allAssets,
      'StellaSora_Android_AssetBundles_VI.zip',
      'Gói ảnh giao diện Việt hóa Android (.zip)',
      baseline?.android.supplementalPacks
    ),
  ].filter((p): p is PackArtifact => p !== null);

  const winSameAsBase = Boolean(
    winExe && baseline?.windows && baseline.windows.fileName === winExe.asset.name
  );

  const windows: PlatformArtifact = winExe
    ? {
        platform: 'windows',
        variant: 'Windows PC · Yostar & Steam',
        version: winExe.version,
        versionCode: null,
        fileName: winExe.asset.name,
        downloadUrl: winExe.asset.browser_download_url,
        size: winExe.asset.size,
        sha256:
          extractDigestSha256(winExe.asset.digest) ??
          (winSameAsBase ? baseline!.windows.sha256 : null),
        downloadCount: winExe.asset.download_count ?? null,
        updatedAt: winExe.asset.updated_at ?? null,
        manifestVerified: allAssets.some((a) => a.name === 'patch_manifest.json'),
        supplementalPacks: winPacks,
      }
    : baseline!.windows;

  // Prefer higher semver between release APK asset and android_localadb_launcher.json
  const useChannelOverride = Boolean(
    channelValid &&
      (!apkFromAssets ||
        compareSemver(ch!.version_name!, apkFromAssets.version) > 0)
  );

  let android: PlatformArtifact;
  if (useChannelOverride && ch) {
    const matchingAsset = allAssets.find((a) => a.browser_download_url === ch.apk_url);
    android = {
      platform: 'android',
      variant: 'Android 11+ · Wi-Fi Local ADB',
      version: normalizeVersion(ch.version_name!),
      versionCode: typeof ch.version_code === 'number' ? ch.version_code : null,
      fileName: ch.apk_name!,
      downloadUrl: ch.apk_url!,
      size: typeof ch.size === 'number' && ch.size > 0 ? ch.size : matchingAsset?.size ?? 0,
      sha256:
        extractDigestSha256(ch.sha256) ??
        extractDigestSha256(matchingAsset?.digest) ??
        null,
      signingCertSha256: extractDigestSha256(ch.signing_cert_sha256),
      downloadCount: matchingAsset?.download_count ?? null,
      updatedAt: matchingAsset?.updated_at ?? primary.published_at ?? null,
      manifestVerified: allAssets.some((a) => a.name === 'android_patch_manifest.json'),
      supplementalPacks: androidPacks,
    };
  } else if (apkFromAssets) {
    const adbSameAsBase = Boolean(
      baseline?.android && baseline.android.fileName === apkFromAssets.asset.name
    );
    const chMatchesAsset = Boolean(
      channelValid &&
        normalizeVersion(ch!.version_name!) === apkFromAssets.version &&
        ch!.apk_name === apkFromAssets.asset.name
    );
    android = {
      platform: 'android',
      variant: 'Android 11+ · Wi-Fi Local ADB',
      version: apkFromAssets.version,
      versionCode: chMatchesAsset
        ? typeof ch!.version_code === 'number'
          ? ch!.version_code
          : null
        : adbSameAsBase
          ? baseline!.android.versionCode
          : null,
      fileName: apkFromAssets.asset.name,
      downloadUrl: apkFromAssets.asset.browser_download_url,
      size: apkFromAssets.asset.size,
      sha256:
        extractDigestSha256(apkFromAssets.asset.digest) ??
        (chMatchesAsset ? extractDigestSha256(ch!.sha256) : null) ??
        (adbSameAsBase ? baseline!.android.sha256 : null),
      signingCertSha256: chMatchesAsset
        ? extractDigestSha256(ch!.signing_cert_sha256)
        : adbSameAsBase
          ? baseline!.android.signingCertSha256 ?? null
          : null,
      downloadCount: apkFromAssets.asset.download_count ?? null,
      updatedAt: apkFromAssets.asset.updated_at ?? null,
      manifestVerified: allAssets.some((a) => a.name === 'android_patch_manifest.json'),
      supplementalPacks: androidPacks,
    };
  } else {
    android = baseline!.android;
  }

  const candidateVersions = [
    normalizeVersion(primary.name || ''),
    normalizeVersion(primary.tag_name || ''),
    windows.version,
    android.version,
  ].filter((v) => /^\d+(\.\d+)+$/.test(v));
  candidateVersions.sort((a, b) => compareSemver(b, a));

  const displayVersion =
    candidateVersions[0] || baseline?.displayVersion || windows.version || '2.1.10';

  const activeDates = [
    windows.updatedAt,
    android.updatedAt,
    ...windows.supplementalPacks.map((p) => p.updatedAt),
    ...android.supplementalPacks.map((p) => p.updatedAt),
    primary.published_at,
  ]
    .filter((d): d is string => typeof d === 'string' && !Number.isNaN(Date.parse(d)))
    .sort((a, b) => Date.parse(b) - Date.parse(a));

  const lastUpdatedAt = activeDates[0] ?? baseline?.lastUpdatedAt ?? null;

  const mergedStats: StellaProgressStats = {
    ...(baseline?.stats ?? DEFAULT_STELLA_STATS),
    ...(extras.stats ?? {}),
  };

  const announcements =
    extras.announcements && extras.announcements.length > 0
      ? extras.announcements
      : baseline?.announcements ?? [];

  return {
    schema: 1,
    repository: GITHUB_REPO,
    tagName: primary.tag_name || `v${displayVersion}`,
    releaseName: normalizeVersion(primary.name || primary.tag_name || displayVersion),
    htmlUrl: isSafeHttpsUrl(primary.html_url) ? primary.html_url! : GITHUB_RELEASES_URL,
    publishedAt: primary.published_at ?? baseline?.publishedAt ?? null,
    lastUpdatedAt,
    syncedAt: new Date().toISOString(),
    releaseBody:
      typeof primary.body === 'string' && primary.body.trim().length > 0
        ? primary.body
        : baseline?.releaseBody ?? '',
    displayVersion,
    windows,
    android,
    announcements,
    stats: mergedStats,
  };
}

export type SafeInlineToken =
  | { type: 'text'; text: string }
  | { type: 'link'; label: string; href: string };

/**
 * Safely splits plain text containing Markdown `[label](url)` or bare `https://...` URLs
 * into text and verified `https://` link tokens. Rejects `javascript:`, `data:`, `http:`,
 * and raw HTML injection.
 */
export function tokenizeSafeInlineText(input: string): SafeInlineToken[] {
  const tokens: SafeInlineToken[] = [];
  const regex = /\[([^\]]+)\]\(([^)\s]+)\)|(https:\/\/[^\s<>()]+[^\s<>().,;!?])/g;
  let lastIndex = 0;

  for (const match of input.matchAll(regex)) {
    const start = match.index ?? 0;
    if (start > lastIndex) {
      tokens.push({ type: 'text', text: input.slice(lastIndex, start) });
    }
    if (match[1] !== undefined && match[2] !== undefined) {
      const label = match[1];
      const href = match[2];
      if (isSafeHttpsUrl(href)) {
        tokens.push({ type: 'link', label, href });
      } else {
        tokens.push({ type: 'text', text: label });
      }
    } else if (match[3] !== undefined) {
      const href = match[3];
      if (isSafeHttpsUrl(href)) {
        tokens.push({ type: 'link', label: href, href });
      } else {
        tokens.push({ type: 'text', text: href });
      }
    }
    lastIndex = start + match[0].length;
  }

  if (lastIndex < input.length) {
    tokens.push({ type: 'text', text: input.slice(lastIndex) });
  }
  return tokens;
}

export interface ParsedReleaseNotes {
  intro: string[];
  bullets: Array<{ label: string | null; text: string }>;
}

/**
 * Pure text parser for GitHub Release body & notification text (zero HTML injection / XSS safe).
 */
export function parseReleaseNotes(body: string): ParsedReleaseNotes {
  const intro: string[] = [];
  const bullets: Array<{ label: string | null; text: string }> = [];

  const lines = (body || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  for (const line of lines) {
    if (/^[-*•]\s+/.test(line)) {
      const cleaned = line.replace(/^[-*•]\s+/, '').replace(/\*\*/g, '').trim();
      if (!cleaned) continue;
      const colonIdx = cleaned.indexOf(':');
      if (colonIdx > 0 && colonIdx <= 52) {
        bullets.push({
          label: cleaned.slice(0, colonIdx).trim(),
          text: cleaned.slice(colonIdx + 1).trim(),
        });
      } else {
        bullets.push({ label: null, text: cleaned });
      }
    } else {
      const cleaned = line.replace(/^#+\s*/, '').replace(/\*\*/g, '').trim();
      if (cleaned) intro.push(cleaned);
    }
  }

  return { intro, bullets };
}

export function splitAnnouncementLines(content: string): string[] {
  return (content || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

export function formatViNumber(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('vi-VN').format(value);
}

export function formatViDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function detectVisitorPlatform(): 'windows' | 'android' | 'other' {
  if (typeof navigator === 'undefined') return 'other';
  const ua = navigator.userAgent || '';
  if (/Android/i.test(ua)) return 'android';
  if (/Windows/i.test(ua)) return 'windows';
  return 'other';
}

function readCache(): CachedReleaseRecord | null {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedReleaseRecord;
    if (!parsed || typeof parsed.fetchedAt !== 'number' || !Array.isArray(parsed.releases)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeCache(record: CachedReleaseRecord): void {
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage quota or private-mode errors safely
  }
}

export async function loadBaselineSnapshot(): Promise<PortalReleaseData | null> {
  try {
    const res = await fetch('./data/github-snapshot.json', { cache: 'no-cache' });
    if (!res.ok) return null;
    return (await res.json()) as PortalReleaseData;
  } catch {
    return null;
  }
}

async function fetchLiveAnnouncements(
  fetchFn: typeof fetch
): Promise<AnnouncementItem[] | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8_000);
    try {
      const res = await fetchFn(NOTIFICATIONS_RAW_URL, {
        signal: controller.signal,
        cache: 'no-store',
      });
      if (!res.ok) return null;
      const feed = (await res.json()) as NotificationsFeedJson;
      const items = sanitizeAnnouncements(feed, 8);
      return items.length > 0 ? items : null;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

export interface LiveSyncResult {
  data: PortalReleaseData;
  source: SyncSource;
  notModified: boolean;
  checkedAt: string;
}

/**
 * Syncs directly with GitHub Releases API (`doubleD1302/AmeeVH`) and `notifications.json`
 * in the visitor's browser using ETag conditional requests, falling back cleanly to
 * localStorage cache or the build-time snapshot when offline or rate-limited.
 */
export async function syncWithGitHub(
  baseline: PortalReleaseData | null,
  options: { force?: boolean; fetchImpl?: typeof fetch; skipNotifications?: boolean } = {}
): Promise<LiveSyncResult> {
  const fetchFn = options.fetchImpl ?? fetch;
  const cached = typeof window !== 'undefined' ? readCache() : null;
  const now = Date.now();
  const checkedAt = new Date(now).toISOString();

  if (!options.force && cached && !cached.etag && now - cached.fetchedAt < CACHE_TTL_MS) {
    return {
      data: parseGitHubReleases(cached.releases, baseline, {
        announcements: cached.announcements,
      }),
      source: 'cached',
      notModified: true,
      checkedAt: new Date(cached.fetchedAt).toISOString(),
    };
  }

  const requestHeaders: Record<string, string> = {
    Accept: 'application/vnd.github+json',
  };
  if (cached?.etag) {
    requestHeaders['If-None-Match'] = cached.etag;
  }

  const liveAnnouncementsPromise = options.skipNotifications
    ? Promise.resolve(null)
    : fetchLiveAnnouncements(fetchFn);

  let lastError: Error | null = null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);
    let res: Response;
    try {
      res = await fetchFn(GITHUB_API_LATEST_URL, {
        headers: requestHeaders,
        signal: controller.signal,
        cache: 'no-store',
      });
    } finally {
      clearTimeout(timer);
    }

    const liveAnnouncements = await liveAnnouncementsPromise;

    if (res.status === 304 && cached) {
      const updatedCache: CachedReleaseRecord = {
        ...cached,
        fetchedAt: now,
        announcements: liveAnnouncements ?? cached.announcements,
      };
      writeCache(updatedCache);
      return {
        data: parseGitHubReleases(cached.releases, baseline, {
          announcements: updatedCache.announcements,
        }),
        source: 'live',
        notModified: true,
        checkedAt,
      };
    }

    if (res.ok) {
      const latestRelease = (await res.json()) as GitHubApiRelease;
      let releases: GitHubApiRelease[] = [latestRelease];

      // If latest release is a data-only hotfix missing EXE or APK, also inspect recent list
      const latestAssets = latestRelease.assets ?? [];
      const hasExe = latestAssets.some((a) => /^StellaSora-Windows_v?[\d.]+\.exe$/i.test(a.name));
      const hasApk = latestAssets.some((a) => /^StellaSora-Android_v?[\d.]+\.apk$/i.test(a.name));
      if (!hasExe || !hasApk) {
        try {
          const listRes = await fetchFn(GITHUB_API_LIST_URL, {
            headers: { Accept: 'application/vnd.github+json' },
            cache: 'no-store',
          });
          if (listRes.ok) {
            const listJson = (await listRes.json()) as GitHubApiRelease[];
            if (Array.isArray(listJson) && listJson.length > 0) {
              releases = [
                latestRelease,
                ...listJson.filter((r) => r.tag_name !== latestRelease.tag_name),
              ];
            }
          }
        } catch {
          // Baseline fallback handles any missing binary gracefully
        }
      }

      const parsed = parseGitHubReleases(releases, baseline, {
        announcements: liveAnnouncements,
      });
      const etag = res.headers.get('ETag') ?? res.headers.get('etag');
      if (typeof window !== 'undefined') {
        writeCache({
          etag,
          fetchedAt: now,
          releases,
          announcements: liveAnnouncements ?? baseline?.announcements ?? null,
        });
      }
      return {
        data: parsed,
        source: 'live',
        notModified: false,
        checkedAt,
      };
    }

    lastError = new Error(`GitHub API HTTP ${res.status}`);
  } catch (err) {
    lastError = err instanceof Error ? err : new Error(String(err));
  }

  const fallbackAnnouncements = await liveAnnouncementsPromise;

  if (cached) {
    return {
      data: parseGitHubReleases(cached.releases, baseline, {
        announcements: fallbackAnnouncements ?? cached.announcements,
      }),
      source: 'cached',
      notModified: false,
      checkedAt: new Date(cached.fetchedAt).toISOString(),
    };
  }

  if (baseline) {
    return {
      data: fallbackAnnouncements
        ? { ...baseline, announcements: fallbackAnnouncements }
        : baseline,
      source: 'snapshot',
      notModified: false,
      checkedAt: baseline.syncedAt,
    };
  }

  throw lastError ?? new Error('Không thể đồng bộ dữ liệu phiên bản từ GitHub.');
}
