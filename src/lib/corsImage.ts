// Hosts that send `Access-Control-Allow-Origin: *` for images. Loading their
// images in CORS mode lets the liquid glass draw them into its WebGL capture;
// a plain cross-origin load would taint the capture, so the glass skips those.
// Only list hosts known to allow it: in CORS mode, a host without the header
// fails to load at all.
const CORS_IMAGE_HOSTS = ['mzstatic.com'];

export const corsModeFor = (src: string | undefined): 'anonymous' | undefined => {
  if (!src || src.startsWith('/') || src.startsWith('data:') || src.startsWith('blob:')) return undefined;
  try {
    const { hostname } = new URL(src);
    return CORS_IMAGE_HOSTS.some((host) => hostname === host || hostname.endsWith(`.${host}`)) ? 'anonymous' : undefined;
  } catch {
    return undefined;
  }
};
