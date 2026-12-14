export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://bayphillips.com").replace(/\/+$/, "");

/** Absolute URL for a site path: absoluteUrl("/about") → "https://bayphillips.com/about". */
export function absoluteUrl(path: string): string {
  if (!path || path === "/") return SITE_URL;
  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}
