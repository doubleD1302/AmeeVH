import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Downloads } from './components/Downloads';
import { Faq } from './components/Faq';
import { Footer } from './components/Footer';
import { Guide } from './components/Guide';
import { HERO_COVER, HERO_FALLBACK, Hero } from './components/Hero';
import { LoadingScreen } from './components/LoadingScreen';
import { MobileDock } from './components/MobileDock';
import { Navbar } from './components/Navbar';
import { Notices } from './components/Notices';
import { Ticker } from './components/Ticker';
import { useActiveSection, useLoopPause, useRevealAll } from './hooks/useMotion';
import {
  detectVisitorPlatform,
  loadBaselineSnapshot,
  syncWithGitHub,
} from './services/githubSync';
import type { PortalReleaseData, SyncState } from './types/release';

const SECTION_IDS = ['top', 'download', 'guide', 'changelog', 'faq'] as const;

export function App() {
  const visitorPlatform = useMemo(() => detectVisitorPlatform(), []);
  const baselineRef = useRef<PortalReleaseData | null>(null);
  const activeId = useActiveSection(SECTION_IDS);
  const [introDone, setIntroDone] = useState(false);
  const [fontsReady, setFontsReady] = useState(false);
  const [heroArtReady, setHeroArtReady] = useState(false);

  useEffect(() => {
    let alive = true;
    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
    if (fonts?.ready) void fonts.ready.then(() => alive && setFontsReady(true));
    else setFontsReady(true);
    // the loader waits for the cover; a missing synced cover falls back to the bundled art
    const img = new Image();
    img.onload = () => alive && setHeroArtReady(true);
    img.onerror = () => {
      if (img.src.endsWith(HERO_FALLBACK.slice(1))) {
        if (alive) setHeroArtReady(true);
      } else img.src = HERO_FALLBACK;
    };
    img.src = HERO_COVER;
    return () => {
      alive = false;
    };
  }, []);

  const [syncState, setSyncState] = useState<SyncState>({
    status: 'loading',
    source: 'snapshot',
    syncing: true,
    data: null,
    lastCheckedAt: null,
    errorMessage: null,
    notModified: false,
  });

  const runSync = useCallback(async (force: boolean) => {
    setSyncState((prev) => ({ ...prev, syncing: true, errorMessage: null }));
    try {
      let baseline = baselineRef.current;
      if (!baseline) {
        baseline = await loadBaselineSnapshot();
        baselineRef.current = baseline;
        if (baseline) {
          const initial = baseline;
          setSyncState((prev) => ({
            ...prev,
            status: 'ready',
            data: prev.data ?? initial,
            lastCheckedAt: prev.lastCheckedAt ?? initial.syncedAt,
          }));
        }
      }
      const result = await syncWithGitHub(baseline, { force });
      setSyncState({
        status: 'ready',
        source: result.source,
        syncing: false,
        data: result.data,
        lastCheckedAt: result.checkedAt,
        errorMessage: null,
        notModified: result.notModified,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể đồng bộ dữ liệu phiên bản.';
      setSyncState((prev) => ({
        ...prev,
        status: prev.data ? 'ready' : 'error',
        syncing: false,
        errorMessage: msg,
      }));
    }
  }, []);

  useEffect(() => {
    void runSync(false);
  }, [runSync]);

  const hasData = syncState.data !== null;
  useRevealAll([hasData]);
  useLoopPause([hasData]);

  const onIntroDone = useCallback(() => setIntroDone(true), []);
  const refresh = useCallback(() => void runSync(true), [runSync]);

  return (
    <>
      <LoadingScreen
        fontsReady={fontsReady}
        heroArtReady={heroArtReady}
        dataReady={syncState.status !== 'loading'}
        onOpen={onIntroDone}
      />
      <Navbar activeSection={activeId} data={syncState.data} />
      <main>
        <Hero syncState={syncState} visitorPlatform={visitorPlatform} play={introDone} />
        <Ticker data={syncState.data} />
        <Downloads syncState={syncState} visitorPlatform={visitorPlatform} />
        <Guide defaultTab={visitorPlatform === 'android' ? 'android' : 'windows'} />
        <Notices syncState={syncState} onRefresh={refresh} />
        <Faq defaultTab={visitorPlatform === 'android' ? 'android' : 'windows'} />
      </main>
      <Footer data={syncState.data} />
      <MobileDock activeSection={activeId} data={syncState.data} visitorPlatform={visitorPlatform} />
    </>
  );
}

export default App;
