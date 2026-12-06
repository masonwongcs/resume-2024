/** Matches .infiniteCanvasFocusDetail width — focused card scales to this */
export const FOCUS_DETAIL_MAX_WIDTH = 600;
export const FOCUS_DETAIL_MAX_WIDTH_XL = 700;
/** Must match .infiniteCanvasFocusScrollInner mobile side padding */
export const FOCUS_MOBILE_SIDE_PAD = 24;

export const CARD_BORDER_RADIUS_RATIO = 20 / (1440 / 4.6);

export const getFocusDetailWidth = (viewportWidth: number) => {
  // Must match .infiniteCanvasFocusDetail / wrap padding
  if (viewportWidth <= 480) {
    return viewportWidth - FOCUS_MOBILE_SIDE_PAD * 2;
  }
  const maxWidth = viewportWidth >= 1920 ? FOCUS_DETAIL_MAX_WIDTH_XL : FOCUS_DETAIL_MAX_WIDTH;
  return Math.min(viewportWidth * 0.92, maxWidth);
};

/** Cell size from the live viewport — matches InfiniteCanvas render formulas */
export const getLiveCellMetrics = () => {
  const isMobile = window.innerWidth <= 480;
  const cellWidth = isMobile ? window.innerWidth / 2.3 : window.innerWidth / 4.6;
  return {
    cellWidth,
    cellHeight: (cellWidth * 3) / 5,
    gapSize: isMobile ? window.innerWidth / 8 : window.innerWidth / 24
  };
};

/** Hero focus (Hello card) takes this share of the viewport, centred, with no copy below */
export const FOCUS_HERO_VIEWPORT_RATIO = 0.68;
/** Portrait tablets: the 0.68 desktop ratio leaves the Hello copy ~12px — open it wider */
const FOCUS_HERO_TABLET_RATIO = 0.86;
const TABLET_MAX_WIDTH = 1024;

type FocusLayoutOptions = {
  /** Card-only focus: ~50% of the viewport, vertically centred (no description column) */
  hero?: boolean;
};

const getHeroDetailWidth = (view: { width: number; height: number }, aspect: number) => {
  // Mobile keeps the fixed side inset — the swipe shell pads by exactly that amount
  if (view.width <= 480) return getFocusDetailWidth(view.width);
  const portraitTablet = view.width <= TABLET_MAX_WIDTH && view.height >= view.width;
  const ratio = portraitTablet ? FOCUS_HERO_TABLET_RATIO : FOCUS_HERO_VIEWPORT_RATIO;
  return Math.min(view.width * ratio, view.height * ratio * aspect);
};

export const computeFocusLayout = (
  view: { width: number; height: number; offsetX: number; offsetY: number; zoom: number },
  cellWidth: number,
  cellHeight: number,
  options: FocusLayoutOptions = {}
) => {
  const detailWidth = options.hero
    ? getHeroDetailWidth(view, cellWidth / cellHeight)
    : getFocusDetailWidth(view.width);
  // screenWidth = cellWidth * zoom * cardScale → match detail column
  const cardScale = detailWidth / (cellWidth * view.zoom);
  const scaledScreenHeight = cellHeight * view.zoom * cardScale;
  // Hero: centred. Mobile: fixed inset for scroll room. Desktop: % of viewport height.
  // Both are kept: the phone swipe gallery seats each panel at its own top, so a
  // card slides in exactly where it lands (Hello centred, works near the top).
  // On phones hero and work cards share the same width/height, so these line up.
  const heroCardTopScreenY = Math.max(0, (view.height - scaledScreenHeight) / 2);
  const workCardTopScreenY = view.width <= 480 ? 100 : view.height * 0.15;
  const cardTopScreenY = options.hero ? heroCardTopScreenY : workCardTopScreenY;
  const cardCenterScreenY = cardTopScreenY + scaledScreenHeight / 2;
  const contentCenterX = view.width / 2 - view.offsetX / view.zoom;
  const contentCenterY = view.height / 2 + (cardCenterScreenY - view.height / 2 - view.offsetY) / view.zoom;
  const pushDistance = (Math.hypot(view.width, view.height) / view.zoom) * 1.2;
  return {
    contentCenterX,
    contentCenterY,
    cardScale,
    detailWidth,
    scaledScreenHeight,
    cardTopScreenY,
    heroCardTopScreenY,
    workCardTopScreenY,
    pushDistance
  };
};
