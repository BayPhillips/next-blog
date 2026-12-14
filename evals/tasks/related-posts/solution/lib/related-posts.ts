import { sanityFetch } from "@/sanity/lib/fetch";
import { moreStoriesQuery, relatedPostsQuery } from "@/sanity/lib/queries";
import type { PostsQueryResult } from "@/sanity.types";

export type RelatedPost = PostsQueryResult[number];

/**
 * Posts sharing the most tags with `post`, newest first among ties, topped up
 * with the newest other posts when fewer than `limit` are related.
 */
export async function getRelatedPosts(
  post: { _id: string; tags?: string[] | null },
  limit = 3,
): Promise<RelatedPost[]> {
  const related: RelatedPost[] = post.tags?.length
    ? await sanityFetch({ query: relatedPostsQuery, params: { id: post._id, tags: post.tags, limit } })
    : [];
  if (related.length >= limit) return related;

  const latest: RelatedPost[] = await sanityFetch({
    query: moreStoriesQuery,
    params: { skip: post._id, limit: limit + related.length },
  });
  const seen = new Set(related.map((p) => p._id));
  return [...related, ...latest.filter((p) => !seen.has(p._id))].slice(0, limit);
}
