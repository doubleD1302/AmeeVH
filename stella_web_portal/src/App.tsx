import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChangelogSection } from './components/ChangelogSection';
import { CompanionWidget } from './components/CompanionWidget';
import { DownloadDeck } from './components/DownloadDeck';
import { FaqSection } from './components/FaqSection';
import { Footer } from './components/Footer';
import { GuideSection } from './components/GuideSection';
import { HeroSection } from './components/HeroSection';
import { LoadingScreen } from './components/LoadingScreen';
import { MobileBottomNav } from './components/MobileBottomNav';
import { Navbar } from './components/Navbar';
import { StarlightCanvas } from './components/StarlightCanvas';
import { useScrollMetrics } from './hooks/useMotion';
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
  const { progress: scrollProgress, activeId } = useScrollMetrics(SECTION_IDS);

  const [fontsReady, setFontsReady] = useState(false);
  const [heroArtReady, setHeroArtReady] = useState(false);
  const [introFinished, setIntroFinished] = useState(false);

  const [syncState, setSyncState] = useState<SyncState>({
    status: 'loading',
    source: 'snapshot',
    syncing: true,
    data: null,
    lastCheckedAt: null,
    errorMessage: null,
    notModified: false,
  });

  useEffect(() => {
    let active = true;

    if (typeof document !== 'undefined' && 'fonts' in document && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (active) setFontsReady(true);
      });
    } else {
      setFontsReady(true);
    }

    const isMobile = typeof window !== 'undefined' && window.innerWidth <= 780;
    const heroImg = new Image();
    heroImg.onload = () => {
      if (active) setHeroArtReady(true);
    };
    heroImg.onerror = () => {
      if (active) setHeroArtReady(true);
    };
    heroImg.src = isMobile
      ? './assets/art/hero-mobile-sky.webp'
      : './assets/art/hero-monolith-sky.webp';

    return () => {
      active = false;
    };
  }, []);

  const runSync = useCallback(async (force: boolean) => {
    setSyncState((prev) => ({ ...prev, syncing: true, errorMessage: null }));
    try {
      let baseline = baselineRef.current;
      if (!baseline) {
        baseline = await loadBaselineSnapshot();
        baselineRef.current = baseline;
        if (baseline) {
          const initialData = baseline;
          setSyncState((prev) => ({
            ...prev,
            status: 'ready',
            data: prev.data ?? initialData,
            lastCheckedAt: prev.lastCheckedAt ?? initialData.syncedAt,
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

  const handleLoaderFinished = useCallback(() => {
    setIntroFinished(true);
  }, []);

  const dataReady = syncState.status === 'ready' || syncState.status === 'error';

  return (
    <>
      <LoadingScreen
        fontsReady={fontsReady}
        heroArtReady={heroArtReady}
        dataReady={dataReady}
        onFinished={handleLoaderFinished}
      />

      <StarlightCanvas />

      <Navbar
        syncState={syncState}
        onRefresh={() => void runSync(true)}
        scrollProgress={scrollProgress}
        activeSection={activeId}
      />

      <main className="ss-page-flow">
        <HeroSection
          syncState={syncState}
          visitorPlatform={visitorPlatform}
          revealed={introFinished}
        />
        <DownloadDeck syncState={syncState} visitorPlatform={visitorPlatform} />
        <GuideSection defaultTab={visitorPlatform === 'android' ? 'android' : 'windows'} />
        <ChangelogSection syncState={syncState} />
        <FaqSection />
      </main>

      <Footer data={syncState.data} />
      <CompanionWidget data={syncState.data} />
      <MobileBottomNav activeSection={activeId} />
    </>
  );
}

export default App;
