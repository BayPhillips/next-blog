import { PostCard } from "@/components/post-card";
import type { Post } from "@/sanity.types";
import type { RelatedPost } from "@/lib/related-posts";

export function RelatedPosts({ posts }: { posts: RelatedPost[] }) {
  if (!posts.length) return null;

  return (
    <section aria-labelledby="related-posts-heading">
      <h2 id="related-posts-heading" className="text-2xl font-bold mbe-8">
        Related posts
      </h2>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,20rem),1fr))] gap-8">
        {posts.map((post) => (
          <PostCard key={post._id} post={post as unknown as Post} className="h-full" />
        ))}
      </div>
    </section>
  );
}
