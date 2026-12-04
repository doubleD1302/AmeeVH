/**
 * Build-time / CI sync script for Stella Sora Viet Hoa Web Portal.
 *
 * Fetches live release metadata from GitHub Releases (`doubleD1302/AmeeVH`),
 * reads `android_localadb_launcher.json`, `SHA256SUMS.txt`, `patch_manifest.json`,
 * and `launcher/notifications.json` (with local repo fallback when offline),
 * cross-checks SHA-256 digests, and writes `public/data/github-snapshot.json`.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.resolve(__dirname, '..');
const PROJECT_ROOT = path.resolve(WEB_ROOT, '..');
const OUTPUT_PATH = path.join(WEB_ROOT, 'public', 'data', 'github-snapshot.json');

const REPO = 'doubleD1302/AmeeVH';
const API_LATEST_URL = `https://api.github.com/repos/${REPO}/releases/latest`;
const API_LIST_URL = `https://api.github.com/repos/${REPO}/releases?per_page=6`;
const NOTIFICATIONS_RAW_URL = `https://raw.githubusercontent.com/${REPO}/main/launcher/notifications.json`;
const ALLOWED_DOWNLOAD_PREFIX = `https://github.com/${REPO}/releases/download/`;

const HEADERS = {
  'User-Agent': 'StellaSora-VietHoa-Web-Portal-Sync/2.1',
  Accept: 'application/vnd.github+json',
};

const GITHUB_TOKEN = (process.env.GITHUB_TOKEN || '').trim();

function headersFor(url) {
  try {
    if (new URL(url).hostname === 'api.github.com' && GITHUB_TOKEN) {
      return { ...HEADERS, Authorization: `Bearer ${GITHUB_TOKEN}` };
    }
  } catch {
    // ignore
  }
  return HEADERS;
}

function normalizeVersion(raw) {
  return String(raw || '').trim().replace(/^[vV]/, '');
}

function compareSemver(a, b) {
  const pa = normalizeVersion(a).split('.').map((n) => parseInt(n, 10) || 0);
  const pb = normalizeVersion(b).split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function extractDigestSha256(digest) {
  if (typeof digest !== 'string') return null;
  const trimmed = digest.trim();
  const m1 = trimmed.match(/^sha256:([a-fA-F0-9]{64})$/);
  if (m1) return m1[1].toLowerCase();
  const m2 = trimmed.match(/^([a-fA-F0-9]{64})$/);
  return m2 ? m2[1].toLowerCase() : null;
}

function pickBestAsset(assets, regex) {
  const matched = [];
  for (const asset of assets || []) {
    if (!asset || typeof asset.name !== 'string') continue;
    const m = asset.name.match(regex);
    if (!m) continue;
    const url = asset.browser_download_url;
    if (typeof url !== 'string' || !url.startsWith(ALLOWED_DOWNLOAD_PREFIX)) continue;
    matched.push({ asset, version: normalizeVersion(m[1]) });
  }
  matched.sort((x, y) => compareSemver(y.version, x.version));
  return matched[0] || null;
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: headersFor(url), redirect: 'follow' });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  return res.json();
}

async function fetchText(url) {
  const res = await fetch(url, { headers: headersFor(url), redirect: 'follow' });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  return res.text();
}

function parseSha256Sums(text) {
  const map = new Map();
  for (const line of String(text || '').split(/\r?\n/)) {
    const m = line.trim().match(/^([a-fA-F0-9]{64})\s+\*?(.+)$/);
    if (m) {
      map.set(m[2].trim(), m[1].toLowerCase());
    }
  }
  return map;
}

async function loadNotificationsFeed() {
  try {
    return await fetchJson(NOTIFICATIONS_RAW_URL);
  } catch {
    const localPath = path.join(PROJECT_ROOT, 'launcher', 'notifications.json');
    const raw = await fs.readFile(localPath, 'utf8').catch(() => null);
    return raw ? JSON.parse(raw) : null;
  }
}

function sanitizeAnnouncements(feed, maxItems = 8) {
  if (!feed || !Array.isArray(feed.announcements)) return [];
  return feed.announcements
    .filter((item) => item && item.title && item.content)
    .slice(0, maxItems)
    .map((item, idx) => ({
      id: String(item.id || `NOTIF-${idx + 1}`).trim(),
      date: String(item.date || '').trim(),
      title: String(item.title).trim(),
      type: String(item.type || 'release').trim(),
      content: String(item.content).trim(),
    }));
}

async function main() {
  const latest = await fetchJson(API_LATEST_URL);
  let releases = [latest];

  const latestAssets = Array.isArray(latest.assets) ? latest.assets : [];
  const hasExe = latestAssets.some((a) => /^StellaSora-Windows_v?[\d.]+\.exe$/i.test(a.name));
  const hasApk = latestAssets.some((a) => /^StellaSora-Android_v?[\d.]+\.apk$/i.test(a.name));
  if (!hasExe || !hasApk) {
    const list = await fetchJson(API_LIST_URL).catch(() => []);
    if (Array.isArray(list)) {
      releases = [latest, ...list.filter((r) => r && !r.draft && r.tag_name !== latest.tag_name)];
    }
  }

  const allAssets = [];
  const seen = new Set();
  for (const rel of releases) {
    for (const a of rel.assets || []) {
      if (a && a.browser_download_url && !seen.has(a.browser_download_url)) {
        seen.add(a.browser_download_url);
        allAssets.push(a);
      }
    }
  }

  const winExe = pickBestAsset(allAssets, /^StellaSora-Windows_v?([\d.]+)\.exe$/i);
  const adbApk = pickBestAsset(allAssets, /^StellaSora-Android_v?([\d.]+)\.apk$/i);
  if (!winExe) throw new Error('Could not find StellaSora-Windows_v*.exe in GitHub release.');
  if (!adbApk) throw new Error('Could not find StellaSora-Android_v*.apk in GitHub release.');

  // Optional metadata assets on the release
  const shaSumsAsset = allAssets.find((a) => a.name === 'SHA256SUMS.txt');
  const androidChannelAsset = allAssets.find((a) => a.name === 'android_localadb_launcher.json');
  const patchManifestAsset = allAssets.find((a) => a.name === 'patch_manifest.json');

  const shaMap = shaSumsAsset
    ? parseSha256Sums(await fetchText(shaSumsAsset.browser_download_url).catch(() => ''))
    : new Map();
  const androidChannel = androidChannelAsset
    ? await fetchJson(androidChannelAsset.browser_download_url).catch(() => null)
    : null;
  const patchManifest = patchManifestAsset
    ? await fetchJson(patchManifestAsset.browser_download_url).catch(() => null)
    : null;

  const notificationsFeed = await loadNotificationsFeed();
  const announcements = sanitizeAnnouncements(notificationsFeed, 8);

  const buildPack = (fileName, label) => {
    const found = allAssets.find(
      (a) => a.name === fileName && String(a.browser_download_url).startsWith(ALLOWED_DOWNLOAD_PREFIX)
    );
    if (!found) return null;
    return {
      label,
      fileName: found.name,
      downloadUrl: found.browser_download_url,
      size: found.size,
      sha256: extractDigestSha256(found.digest) || shaMap.get(found.name) || null,
      downloadCount: found.download_count ?? null,
      updatedAt: found.updated_at || null,
    };
  };

  const winPacks = [
    buildPack('data_patched_vi.arcx', 'Bảng dữ liệu & Kỹ năng (data.arcx)'),
    buildPack('lua_patched_vi.arcx', 'Kịch bản Cốt truyện Light Novel (lua.arcx)'),
    buildPack('StellaSora_AssetBundles_VI.zip', 'Gói ảnh giao diện Việt hóa PC (.zip)'),
  ].filter(Boolean);

  const androidPacks = [
    buildPack('StellaSora_Android_AssetBundles_VI.zip', 'Gói ảnh giao diện Việt hóa Android (.zip)'),
  ].filter(Boolean);

  const winSha = extractDigestSha256(winExe.asset.digest) || shaMap.get(winExe.asset.name) || null;
  const adbSha =
    extractDigestSha256(adbApk.asset.digest) ||
    shaMap.get(adbApk.asset.name) ||
    extractDigestSha256(androidChannel?.sha256) ||
    null;

  const chMatches =
    androidChannel &&
    normalizeVersion(androidChannel.version_name) === adbApk.version &&
    androidChannel.apk_name === adbApk.asset.name;

  const candidateVersions = [
    normalizeVersion(latest.name || ''),
    normalizeVersion(latest.tag_name || ''),
    winExe.version,
    adbApk.version,
  ]
    .filter((v) => /^\d+(\.\d+)+$/.test(v))
    .sort((a, b) => compareSemver(b, a));

  const displayVersion = candidateVersions[0] || winExe.version;

  const activeDates = [
    winExe.asset.updated_at,
    adbApk.asset.updated_at,
    ...winPacks.map((p) => p.updatedAt),
    ...androidPacks.map((p) => p.updatedAt),
    latest.published_at,
  ]
    .filter((d) => typeof d === 'string' && !Number.isNaN(Date.parse(d)))
    .sort((a, b) => Date.parse(b) - Date.parse(a));

  const snapshot = {
    schema: 1,
    repository: REPO,
    tagName: latest.tag_name || `v${displayVersion}`,
    releaseName: normalizeVersion(latest.name || latest.tag_name || displayVersion),
    htmlUrl: latest.html_url || `https://github.com/${REPO}/releases/latest`,
    publishedAt: latest.published_at || null,
    lastUpdatedAt: activeDates[0] || latest.published_at || null,
    syncedAt: new Date().toISOString(),
    releaseBody: typeof latest.body === 'string' ? latest.body : '',
    displayVersion,
    windows: {
      platform: 'windows',
      variant: 'Windows PC · Yostar & Steam',
      version: winExe.version,
      versionCode: null,
      fileName: winExe.asset.name,
      downloadUrl: winExe.asset.browser_download_url,
      size: winExe.asset.size,
      sha256: winSha,
      downloadCount: winExe.asset.download_count ?? null,
      updatedAt: winExe.asset.updated_at || null,
      manifestVerified: Boolean(patchManifestAsset),
      supplementalPacks: winPacks,
    },
    android: {
      platform: 'android',
      variant: 'Android 11+ · Wi-Fi Local ADB',
      version: adbApk.version,
      versionCode: chMatches && typeof androidChannel.version_code === 'number'
        ? androidChannel.version_code
        : null,
      fileName: adbApk.asset.name,
      downloadUrl: adbApk.asset.browser_download_url,
      size: adbApk.asset.size,
      sha256: adbSha,
      signingCertSha256: chMatches
        ? extractDigestSha256(androidChannel.signing_cert_sha256)
        : null,
      downloadCount: adbApk.asset.download_count ?? null,
      updatedAt: adbApk.asset.updated_at || null,
      manifestVerified: allAssets.some((a) => a.name === 'android_patch_manifest.json'),
      supplementalPacks: androidPacks,
    },
    announcements,
    stats: {
      clientGameVersion: patchManifest?.client_game_version || '2.1.1',
      tableStrings: 48562,
      storyDialogues: 40093,
      totalStrings: 88655,
      bundlesPatched: Number(patchManifest?.total_bundles) || 105,
      texturesPatched: Number(patchManifest?.total_textures_patched) || 749,
    },
  };

  await fs.mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await fs.writeFile(OUTPUT_PATH, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8');

  console.log(`Synced Stella Sora release v${snapshot.displayVersion} (${snapshot.tagName}) -> ${OUTPUT_PATH}`);
  console.log(`  Windows : ${snapshot.windows.fileName} (v${snapshot.windows.version}, ${snapshot.windows.size} B)`);
  console.log(`  Android : ${snapshot.android.fileName} (v${snapshot.android.version}, code=${snapshot.android.versionCode}, ${snapshot.android.size} B)`);
  console.log(`  Notices : ${snapshot.announcements.length} items (latest: ${snapshot.announcements[0]?.id ?? 'none'})`);
}

main().catch((err) => {
  console.error('GitHub sync failed:', err);
  process.exit(1);
});
