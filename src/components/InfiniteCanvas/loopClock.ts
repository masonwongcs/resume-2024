/** One page-wide clock, so every copy of a looping tile (video or Lottie) shows the same frame */
let loopEpoch: number | null = null;

export const loopClockSeconds = () => {
  loopEpoch ??= performance.now();
  return (performance.now() - loopEpoch) / 1000;
};
