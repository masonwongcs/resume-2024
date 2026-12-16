'use client';

import styles from './LandingExperience.module.scss';
import pageStyles from '@/app/page.module.scss';

import { useCallback, useEffect, useRef, useState } from 'react';

import cx from 'classnames';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { usePathname } from 'next/navigation';

import { Background, Blob } from '@/components/Background';
import { FlyoutCSR, InfiniteCanvasCSR } from '@/components/ClientDynamicComponent';
import { GlassFrostToggle, LiquidGlass } from '@/components/Glisse';
import { Header } from '@/components/Header';
import {
  type CanvasFocusBridge,
  DiscoAtmosphere,
  ORIGIN_HERO_WORK,
  type OriginCardConfig,
  OriginHeroCard,
  type WorkHandAnnotation,
  type WorkScreen,
  type WorkTileLayer,
  type WorkTileVideo,
  listeningCustomCard,
  menuBallCustomCard,
  pulseCustomCard
} from '@/components/InfiniteCanvas';
import { Loader } from '@/components/Loader';
import { isDiscoQuery } from '@/lib/workSearch';
import { useHomeStore, usePortfolioViewStore, useSearchStore } from '@/store';
import { calculateYearDifference } from '@/utils/calculateYearDifference';

import { ReadingPortfolio } from './ReadingPortfolio';
import { useWorkUrlSync } from './workUrlSync';

export interface PortfolioWork {
  name: string;
  url?: string;
  linkLabel?: string;
  image: string;
  video?: string;
  thumbnail?: string;
  shareImage?: string;
  screens?: WorkScreen[];
  layers?: WorkTileLayer[];
  tileVideo?: WorkTileVideo;
  tile?: 'box' | 'cutout';
  tileShape?: 'landscape' | 'square' | 'portrait';
  tileFit?: number;
  description: string;
  handAnnotation?: WorkHandAnnotation;
}

interface LandingExperienceProps {
  works: PortfolioWork[];
}

const years = calculateYearDifference('2017-01-01');

const originCard: OriginCardConfig = {
  work: ORIGIN_HERO_WORK,
  render: (props) => <OriginHeroCard {...props} />,
  focusable: true
};

const customCards = [listeningCustomCard, menuBallCustomCard, pulseCustomCard];

const LandingExperience = ({ works }: LandingExperienceProps) => {
  const viewMode = usePortfolioViewStore((state) => state.viewMode);
  const hasHydrated = usePortfolioViewStore((state) => state.hasHydrated);
  const hydrate = usePortfolioViewStore((state) => state.hydrate);
  const searchQuery = useSearchStore((state) => state.query);
  const discoEnabled = useSearchStore((state) => state.discoEnabled);
  const discoPromptVisible = isDiscoQuery(searchQuery) && !discoEnabled;
  const reduceMotion = useReducedMotion();
  const [showRecenter, setShowRecenter] = useState(false);
  const recenterActionRef = useRef<(() => void) | null>(null);
  const pathname = usePathname();

  const canvasFocusBridgeRef = useRef<CanvasFocusBridge | null>(null);
  const [bridgeVersion, setBridgeVersion] = useState(0);
  const handleBridgeReady = useCallback(() => setBridgeVersion((v) => v + 1), []);
  const { handleFocusIntent } = useWorkUrlSync(canvasFocusBridgeRef, bridgeVersion);

  const handleRecenterAvailabilityChange = useCallback((visible: boolean) => {
    setShowRecenter(visible);
  }, []);

  useEffect(() => {
    // Cold load into /about, /work, or /work/[slug] always forces canvas — captured once at
    // mount so a later soft toggle to reading isn't fought by this effect re-firing.
    const isPortfolioEntry =
      pathname === '/about' || pathname === '/work' || pathname.startsWith('/work/');
    hydrate(isPortfolioEntry);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrate]);

  useEffect(() => {
    if (hasHydrated && viewMode !== 'canvas') {
      setShowRecenter(false);
    }
  }, [hasHydrated, viewMode]);

  // Reading mode never runs the canvas intro. Finish the pill in this render so a
  // mid-load switch cannot leave it stuck on a partial percent.
  if (hasHydrated && viewMode !== 'canvas') {
    const home = useHomeStore.getState();
    if (!home.loaded || !home.introComplete || home.loadingProgress < 100) {
      useHomeStore.setState({ loaded: true, loadingProgress: 100, introComplete: true });
    }
  }

  return (
    <>
      <Loader />
      <Background />
      <Header />
      <DiscoAtmosphere />

      <main className={cx(pageStyles.main, { [pageStyles.readingMode]: hasHydrated && viewMode === 'reading' })}>
        <AnimatePresence mode="wait" initial={false}>
          {!hasHydrated || viewMode === 'canvas' ? (
            <motion.div
              key="canvas"
              className={styles.canvasView}
              initial={reduceMotion ? false : { opacity: 0, scale: 0.985 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 1.015 }}
              transition={{ duration: reduceMotion ? 0 : 0.45, ease: [0.16, 1, 0.3, 1] }}
            >
              {/* Not an h1: each route's page renders its own (home, about, project name) */}
              <section className="sr-only">
                <p>
                  <strong>Mason Wong, Front-End Engineer in Singapore</strong>
                </p>
                <p>
                  I&apos;m Mason Wong, a front-end engineer with over {years} years of experience building thoughtful
                  interfaces for web and mobile.
                </p>
              </section>
              <InfiniteCanvasCSR
                works={works}
                originCard={originCard}
                customCards={customCards}
                onRecenterAvailabilityChange={handleRecenterAvailabilityChange}
                recenterActionRef={recenterActionRef}
                focusBridgeRef={canvasFocusBridgeRef}
                onBridgeReady={handleBridgeReady}
                onFocusIntent={handleFocusIntent}
              />
              {/* Outside InfiniteCanvas so the mobile edge mask doesn't fade it */}
              <AnimatePresence>
                {showRecenter && !discoPromptVisible ? (
                  <motion.div
                    key="recenter"
                    className={styles.recenterWrap}
                    initial={{ opacity: 0, y: 12, x: '-50%' }}
                    animate={{ opacity: 1, y: 0, x: '-50%' }}
                    exit={{ opacity: 0, y: 8, x: '-50%' }}
                    transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <LiquidGlass
                      as="button"
                      tone="dark"
                      type="button"
                      className={styles.recenterButton}
                      aria-label="Back to start"
                      onClick={() => recenterActionRef.current?.()}
                    >
                      Back to start
                    </LiquidGlass>
                  </motion.div>
                ) : null}
              </AnimatePresence>
              <FlyoutCSR />
              <Blob />
              <GlassFrostToggle />
            </motion.div>
          ) : (
            <motion.div
              key="reading"
              className={styles.readingView}
              initial={reduceMotion ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -12 }}
              transition={{ duration: reduceMotion ? 0 : 0.5, ease: [0.16, 1, 0.3, 1] }}
            >
              <ReadingPortfolio works={works} />
              <FlyoutCSR />
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </>
  );
};

export { LandingExperience };
