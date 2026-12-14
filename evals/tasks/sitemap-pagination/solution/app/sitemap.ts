import type { MetadataRoute } from 'next';
import { countPostsQuery, postsQuery } from '@/sanity/lib/queries';
import { sanityFetch } from '@/sanity/lib/fetch';
import { absoluteUrl } from '@/lib/site';
import { postsPageHref, totalPages } from '@/lib/pagination';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const routes: MetadataRoute.Sitemap = [
    {
      url: absoluteUrl('/'),
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 1,
    },
    {
      url: absoluteUrl('/about'),
      lastModified: new Date(),
      changeFrequency: 'yearly',
      priority: 0.8,
    },
  ];

  // Add all blog posts
  const posts = await sanityFetch({ query: postsQuery, perspective: 'published' });
  for (const post of posts) {
    if (!post.slug) continue;
    routes.push({
      url: absoluteUrl(`/posts/${post.slug}`),
      ...(post.date ? { lastModified: new Date(post.date) } : {}),
      priority: 0.6,
    });
  }

  // Add blog index pages
  const totalPosts = await sanityFetch({ query: countPostsQuery, perspective: 'published' });
  for (let page = 1; page <= totalPages(totalPosts); page++) {
    routes.push({
      url: absoluteUrl(postsPageHref(page)),
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.6,
    });
  }

  return routes;
}
