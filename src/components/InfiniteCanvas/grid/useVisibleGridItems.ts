import { useMemo, type RefObject } from 'react';

import {
  ensureGridItemAt,
  findCenterGridSeat,
  getRepeatLattice,
  getWorkKey,
  latticeWorkAt,
  parseGridCoords,
  pickRandomCustomCardSeat,
  pinCustomCardAt,
  pinOriginCardAt,
  type RepeatWindow
} from './gridMath';
import type { CustomCardConfig, GridItem, OriginCardConfig, Work } from '../types';

type UseVisibleGridItemsArgs = {
  outerContainerRef: RefObject<HTMLDivElement | null>;
  itemsRef: RefObject<Map<string, GridItem>>;
  workUsageCountRef: RefObject<Map<string, number>>;
  originCardIdRef: RefObject<string | null>;
  customCardIdsRef: RefObject<Map<string, string>>;
  offset: { x: number; y: number };
  zoom: number;
  works: Work[];
  originCard?: OriginCardConfig;
  originCardKey: string | null;
  customCards?: CustomCardConfig[];
  excludedWorkKeys: Set<string>;
  seedFactor: number;
  cellWidth: number;
  cellHeight: number;
  gapSize: number;
  staggerOffset: number;
  initialOffsetX: number;
  viewportPadding: number;
  /** Screen size in seats: copies of a work are spaced further apart than this */
  repeatWindow: RepeatWindow;
  /** Bump to force a recompute after a deep-link directly mutates `itemsRef` (see gridMath). */
  gridVersion?: number;
};

export const useVisibleGridItems = ({
  outerContainerRef,
  itemsRef,
  workUsageCountRef,
  originCardIdRef,
  customCardIdsRef,
  offset,
  zoom,
  works,
  originCard,
  originCardKey,
  customCards,
  excludedWorkKeys,
  seedFactor,
  cellWidth,
  cellHeight,
  gapSize,
  staggerOffset,
  initialOffsetX,
  viewportPadding,
  repeatWindow,
  gridVersion
}: UseVisibleGridItemsArgs) => {
  const metrics = { cellWidth, cellHeight, gapSize, staggerOffset };

  return useMemo(() => {
    if (!outerContainerRef.current) return [];
    const { width, height } = outerContainerRef.current.getBoundingClientRect();

    // Pin the custom center card as soon as we have a viewport (avoids a wrong-work flash)
    if (originCard && !originCardIdRef.current && width > 0 && height > 0) {
      const { originGX, originGY } = findCenterGridSeat(width, height, metrics);
      pinOriginCardAt({
        gx: originGX,
        gy: originGY,
        originCard,
        items: itemsRef.current,
        originCardIdRef,
        staggerOffset
      });
    }

    // Pin random-seat custom cards once (stable across pan/cull)
    if (customCards?.length && width > 0 && height > 0) {
      let originGX = 0;
      let originGY = 0;
      const originId = originCardIdRef.current;
      const originCoords = originId ? parseGridCoords(originId) : null;
      if (originCoords) {
        originGX = originCoords.x;
        originGY = originCoords.y;
      } else {
        const seat = findCenterGridSeat(width, height, metrics);
        originGX = seat.originGX;
        originGY = seat.originGY;
      }

      const occupied = new Set<string>();
      if (originId) occupied.add(originId);
      for (const id of customCardIdsRef.current.values()) occupied.add(id);

      const lattice = getRepeatLattice(works, excludedWorkKeys, seedFactor, repeatWindow);
      customCards.forEach((card, cardIndex) => {
        if (card.placement === 'origin' || card.placement === 'none') return;
        if (customCardIdsRef.current.has(card.id)) return;
        const cardKey = getWorkKey(card.work);
        const { gx, gy } = pickRandomCustomCardSeat({
          originGX,
          originGY,
          seedFactor,
          cardIndex,
          occupied,
          // Land on one of the card's own lattice seats so pinning adds no extra copy
          prefer: (seatX, seatY) => {
            const latticeWork = latticeWorkAt(lattice, seatX, seatY);
            return latticeWork ? getWorkKey(latticeWork) === cardKey : false;
          }
        });
        const pinned = pinCustomCardAt({
          gx,
          gy,
          customCard: card,
          items: itemsRef.current,
          customCardIdsRef,
          staggerOffset
        });
        occupied.add(pinned.id);
      });
    }

    const startX =
      Math.floor((-offset.x + initialOffsetX) / ((cellWidth + gapSize) * zoom)) - viewportPadding;
    const startY =
      Math.floor(-offset.y / ((cellHeight + gapSize) * zoom)) - viewportPadding;
    const endX =
      Math.ceil((width - offset.x + initialOffsetX) / ((cellWidth + gapSize) * zoom)) +
      viewportPadding;
    const endY =
      Math.ceil((height - offset.y) / ((cellHeight + gapSize) * zoom)) + viewportPadding;

    const items: (GridItem & { x: number; y: number })[] = [];
    for (let x = startX; x <= endX; x++) {
      for (let y = startY; y <= endY; y++) {
        items.push(
          ensureGridItemAt({
            x,
            y,
            items: itemsRef.current,
            works,
            excludedWorkKeys,
            seedFactor,
            workUsageCount: workUsageCountRef.current,
            staggerOffset,
            originCard,
            originCardIdRef,
            customCards,
            customCardIdsRef,
            repeatWindow
          })
        );
      }
    }

    // Periodically reset usage counts to allow for long-term variety
    if (items.length > works.length * 2) {
      workUsageCountRef.current.clear();
    }

    return items;
    // metrics fields listed individually for exhaustive-deps clarity
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    offset,
    zoom,
    works,
    initialOffsetX,
    originCard,
    originCardKey,
    customCards,
    excludedWorkKeys,
    seedFactor,
    cellWidth,
    cellHeight,
    gapSize,
    staggerOffset,
    viewportPadding,
    repeatWindow,
    gridVersion,
    findCenterGridSeat,
    outerContainerRef,
    itemsRef,
    workUsageCountRef,
    originCardIdRef,
    customCardIdsRef
  ]);
};
