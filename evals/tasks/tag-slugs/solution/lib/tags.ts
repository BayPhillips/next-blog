/** URL slug for a free-text tag: "Machine Learning" → "machine-learning", "Next.js" → "next-js". */
export function tagSlug(tag: string): string {
  return tag
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function tagHref(tag: string): string {
  return `/tags/${tagSlug(tag)}`;
}

/** The original tag whose slug is `slug`, or undefined. */
export function findTagBySlug(tags: ReadonlyArray<string | null> | null | undefined, slug: string) {
  return (tags ?? []).find((tag): tag is string => !!tag && tagSlug(tag) === slug);
}
