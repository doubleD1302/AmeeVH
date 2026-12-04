/**
 * Synchronizes:
 * 1) Compiled static bundle (`stella_web_portal/dist/`) -> `StellaSora_VietHoa/web/`
 *    (strictly preserving `story_translator`, `downloads`, `Mo_Trang_Web.bat`, `run_server.py`).
 * 2) Full Vite source repository (`stella_web_portal/`, excluding `node_modules` & `dist`)
 *    -> `StellaSora_VietHoa/work/Amee-Web/` (preserving `.git`) for Vercel & GitHub Pages CI.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORTAL_ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(PORTAL_ROOT, 'dist');
const TARGET_WEB_DIR = path.resolve(PORTAL_ROOT, '..', 'web');
const TARGET_AMEE_WEB_DIR = path.resolve(PORTAL_ROOT, '..', 'work', 'Amee-Web');

const PRESERVED_WEB_ENTRIES = new Set([
  'story_translator',
  'downloads',
  'Mo_Trang_Web.bat',
  'run_server.py',
]);

const SKIP_SOURCE_ENTRIES = new Set([
  'node_modules',
  'dist',
  '.git',
]);

const PRESERVED_AMEE_WEB_ENTRIES = new Set([
  '.git',
  'downloads',
]);

async function copyDirRecursive(src, dest, skipSet = null) {
  await fs.mkdir(dest, { recursive: true });
  const entries = await fs.readdir(src, { withFileTypes: true });
  for (const entry of entries) {
    if (skipSet && skipSet.has(entry.name)) continue;
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      await copyDirRecursive(srcPath, destPath);
    } else if (entry.isFile()) {
      await fs.copyFile(srcPath, destPath);
    }
  }
}

async function syncTargetDir(srcDir, targetDir, preservedSet, skipSrcSet = null) {
  await fs.mkdir(targetDir, { recursive: true });
  const existing = await fs.readdir(targetDir, { withFileTypes: true });
  for (const entry of existing) {
    if (preservedSet.has(entry.name)) continue;
    const fullPath = path.join(targetDir, entry.name);
    await fs.rm(fullPath, { recursive: true, force: true });
  }
  await copyDirRecursive(srcDir, targetDir, skipSrcSet);
}

async function main() {
  const distStat = await fs.stat(DIST_DIR).catch(() => null);
  if (!distStat || !distStat.isDirectory()) {
    throw new Error(`Missing build directory: ${DIST_DIR}. Run "npm run build" first.`);
  }

  await syncTargetDir(DIST_DIR, TARGET_WEB_DIR, PRESERVED_WEB_ENTRIES);
  console.log(
    `Synced production static build from ${DIST_DIR} -> ${TARGET_WEB_DIR} (preserved story_translator & downloads).`
  );

  const ameeGitStat = await fs.stat(path.join(TARGET_AMEE_WEB_DIR, '.git')).catch(() => null);
  if (ameeGitStat) {
    await syncTargetDir(
      PORTAL_ROOT,
      TARGET_AMEE_WEB_DIR,
      PRESERVED_AMEE_WEB_ENTRIES,
      SKIP_SOURCE_ENTRIES
    );
    console.log(
      `Synced full Vite source repo -> ${TARGET_AMEE_WEB_DIR} (preserved .git & downloads).`
    );
  }
}

main().catch((err) => {
  console.error('Failed to sync web target:', err);
  process.exit(1);
});
