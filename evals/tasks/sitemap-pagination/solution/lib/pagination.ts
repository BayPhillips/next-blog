export const POSTS_PER_PAGE = 10;

// Pages live at /posts and /posts/page/N rather than /posts?page=N, because
// reading searchParams would force every request to render on demand.
export function postsPageHref(page: number) {
  return page <= 1 ? "/posts" : `/posts/page/${page}`;
}

export function totalPages(postCount: number) {
  return Math.max(1, Math.ceil(postCount / POSTS_PER_PAGE));
}
