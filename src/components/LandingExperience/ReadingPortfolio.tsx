'use client';

import styles from './ReadingPortfolio.module.scss';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import Image from 'next/image';

import { OptionWheel } from '@/components/OptionWheel';
import { PaperCrumple } from '@/components/PaperCrumple';
import { useWorkStore } from '@/store';

import type { PortfolioWork } from './LandingExperience';

interface ReadingPortfolioProps {
  works: PortfolioWork[];
}

const fadeTransition = {
  duration: 0.95,
  ease: [0.22, 1, 0.36, 1] as const
};

const getImageSource = (work: PortfolioWork) => work.thumbnail ?? work.image;

const toFlyoutWork = (work: PortfolioWork) => ({
  name: work.name,
  url: work.url,
  linkLabel: work.linkLabel,
  image: work.image,
  video: work.video,
  description: work.description,
  type: 'work' as const
});

interface ProjectImageSlideProps {
  work: PortfolioWork;
  reduceMotion: boolean | null;
  priority?: boolean;
  live?: boolean;
  onOpen: () => void;
}

const isGif = (src: string) => /\.gif(?:$|\?)/i.test(src);

const ProjectImageSlide = ({ work, reduceMotion, priority = false, live = false, onOpen }: ProjectImageSlideProps) => {
  const imageSource = getImageSource(work);
  const animated = isGif(imageSource);
  const [ratio, setRatio] = useState<number | null>(null);

  useEffect(() => {
    if (reduceMotion || animated) return;
    let cancelled = false;
    const img = new window.Image();
    img.onload = () => {
      if (cancelled || !img.naturalWidth || !img.naturalHeight) return;
      setRatio(img.naturalWidth / img.naturalHeight);
    };
    img.src = imageSource;
    return () => {
      cancelled = true;
    };
  }, [animated, imageSource, reduceMotion]);

  const usePaper = live && !reduceMotion && !animated && ratio != null;
  const longSide = 1200;
  const paperWidth = ratio != null && ratio >= 1 ? longSide : Math.round(longSide * (ratio ?? 1));
  const paperHeight = ratio != null && ratio >= 1 ? Math.round(longSide / ratio) : longSide;

  return (
    <motion.div
      className={styles.imageFrame}
      initial={reduceMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={reduceMotion ? { duration: 0 } : fadeTransition}
    >
      {usePaper ? (
        <PaperCrumple
          src={imageSource}
          alt={`Open ${work.name} project details`}
          imageFit="contain"
          scaleToFit
          width={paperWidth}
          height={paperHeight}
          paperColor="#fffef0"
          releaseBehavior="restore"
          detail={40}
          shadow={false}
          pixelRatio={1.25}
          onActivate={onOpen}
          className={styles.paper}
          style={{ height: '100%' }}
        />
      ) : (
        <>
          <Image src={imageSource} alt="" fill priority={priority} sizes="60vw" />
          <button
            type="button"
            className={styles.imageHit}
            aria-label={`Open ${work.name} project details`}
            onClick={onOpen}
          />
        </>
      )}
    </motion.div>
  );
};

const ReadingPortfolio = ({ works }: ReadingPortfolioProps) => {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [isMobile, setIsMobile] = useState(false);
  const [paperLive, setPaperLive] = useState(false);
  const visualPanelRef = useRef<HTMLDivElement>(null);
  const experienceRef = useRef<HTMLElement>(null);
  const paperTimerRef = useRef(0);
  const reduceMotion = useReducedMotion();
  const setSelectedWork = useWorkStore((state) => state.setSelectedWork);
  const sortedWorks = useMemo(() => [...works].sort((a, b) => a.name.localeCompare(b.name)), [works]);
  const selectedWork = sortedWorks[selectedIndex] ?? sortedWorks[0];

  const openFlyout = (work: PortfolioWork) => {
    setSelectedWork(toFlyoutWork(work));
  };

  const handleItemClick = (index: number) => {
    const work = sortedWorks[index];
    if (!work) return;
    openFlyout(work);
  };

  const suspendPaper = useCallback(() => {
    setPaperLive(false);
    window.clearTimeout(paperTimerRef.current);
    paperTimerRef.current = window.setTimeout(() => setPaperLive(true), 320);
  }, []);

  useEffect(() => {
    const media = window.matchMedia('(max-width: 767px)');
    const update = () => setIsMobile(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (reduceMotion) return;
    const root = experienceRef.current;
    if (!root) return;

    paperTimerRef.current = window.setTimeout(() => setPaperLive(true), 320);
    root.addEventListener('wheel', suspendPaper, { passive: true });
    return () => {
      window.clearTimeout(paperTimerRef.current);
      root.removeEventListener('wheel', suspendPaper);
    };
  }, [reduceMotion, suspendPaper]);

  useEffect(() => {
    sortedWorks.forEach((work, index) => {
      if (Math.abs(index - selectedIndex) > 2) return;
      const img = new window.Image();
      img.src = getImageSource(work);
    });
  }, [selectedIndex, sortedWorks]);

  if (!selectedWork) return null;

  return (
    <section ref={experienceRef} className={styles.experience} aria-label="Reading portfolio">
      <div className={styles.wheelPanel}>
        <div className={styles.wheelFrame}>
          <OptionWheel
            items={sortedWorks.map((work) => work.name)}
            defaultSelected={0}
            onChange={(index) => {
              suspendPaper();
              setSelectedIndex(index);
            }}
            onItemClick={handleItemClick}
            textColor="var(--wheel-text)"
            activeColor="var(--wheel-active)"
            fontSize={isMobile ? 1.5 : 3}
            spacing={isMobile ? 2 : 1.85}
            tilt={0}
            blur={reduceMotion ? 0 : 2}
            fade={0.25}
            smoothing={reduceMotion ? 1 : 200}
            inset={48}
            scrollContainerRef={visualPanelRef}
          />
        </div>
      </div>

      <div ref={visualPanelRef} className={styles.visualPanel}>
        <div
          className={styles.imageStage}
          onClick={(event) => {
            if ((event.target as HTMLElement).closest('[data-paper-hit], button')) return;
            openFlyout(selectedWork);
          }}
        >
          <div className={styles.imageBackdrop} aria-hidden />
          <AnimatePresence initial={false}>
            <ProjectImageSlide
              key={selectedWork.name}
              work={selectedWork}
              reduceMotion={reduceMotion}
              priority={selectedIndex === 0}
              live={paperLive}
              onOpen={() => openFlyout(selectedWork)}
            />
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
};

export { ReadingPortfolio };
