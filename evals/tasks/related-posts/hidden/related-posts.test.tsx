import { describe, it, expect } from '@jest/globals'
import fs from 'node:fs'
import path from 'node:path'
import { render, screen } from '@testing-library/react'

jest.mock('next-sanity', () => require('./next-sanity-mock.cjs'))
jest.mock('@/sanity/lib/fetch', () => require('./fake-sanity.cjs'))
jest.mock('@/components/post-card', () => {
  const React = require('react')
  return { PostCard: ({ post }: any) => React.createElement('article', { 'data-testid': 'post-card' }, post.title) }
})

import { relatedPostsQuery } from '@/sanity/lib/queries'
import { getRelatedPosts } from '@/lib/related-posts'
import { RelatedPosts } from '@/components/related-posts'

const { runGroq } = require('./fake-sanity.cjs')
const titles = (posts: Array<{ title: string }>) => posts.map((p) => p.title)

describe('relatedPostsQuery', () => {
  it('ranks by shared tags, then date, and skips the current post and posts without slugs', () => {
    const posts = runGroq(relatedPostsQuery, { id: 'p01', tags: ['AI', 'Next.js'], limit: 3 })
    expect(titles(posts)).toEqual(['Next.js and AI in production', 'Typed GROQ in practice', 'Evaluating coding models'])
  })

  it('returns the usual post list fields', () => {
    const [post] = runGroq(relatedPostsQuery, { id: 'p01', tags: ['AI', 'Next.js'], limit: 1 })
    expect(post).toMatchObject({ _id: 'p12', slug: 'nextjs-and-ai-in-production', date: '2026-03-28', tags: ['Next.js', 'AI'] })
  })
})

describe('getRelatedPosts', () => {
  it('returns related posts when there are enough', async () => {
    const posts = await getRelatedPosts({ _id: 'p04', tags: ['AI', 'Machine Learning'] }, 2)
    expect(titles(posts)).toEqual(['Fine-tuning small models', 'Shipping with AI agents'])
  })

  it('tops up with the newest other posts', async () => {
    const posts = await getRelatedPosts({ _id: 'p02', tags: ['Sourdough'] })
    expect(titles(posts)).toEqual(['Hydration math', 'Shipping with AI agents', 'Typed GROQ in practice'])
  })

  it('handles posts without tags', async () => {
    const posts = await getRelatedPosts({ _id: 'p11', tags: null })
    expect(titles(posts)).toEqual(['Shipping with AI agents', 'Sourdough at altitude', 'Typed GROQ in practice'])
  })

  it('never repeats or includes the current post', async () => {
    const posts = await getRelatedPosts({ _id: 'p01', tags: ['AI', 'Next.js'] }, 10)
    const ids = posts.map((p: { _id: string }) => p._id)
    expect(ids).toHaveLength(10)
    expect(new Set(ids).size).toBe(10)
    expect(ids).not.toContain('p01')
    expect(ids).not.toContain('p05')
    expect(ids.slice(0, 5)).toEqual(['p12', 'p03', 'p04', 'p08', 'p02'])
  })
})

describe('RelatedPosts', () => {
  it('renders a heading and one card per post', () => {
    render(
      <RelatedPosts
        posts={[
          { _id: 'a', title: 'First', slug: 'first' },
          { _id: 'b', title: 'Second', slug: 'second' },
        ] as any}
      />,
    )
    expect(screen.getByRole('heading', { level: 2, name: 'Related posts' })).toBeInTheDocument()
    expect(screen.getAllByTestId('post-card').map((el) => el.textContent)).toEqual(['First', 'Second'])
  })

  it('renders nothing without posts', () => {
    const { container } = render(<RelatedPosts posts={[]} />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe('post page', () => {
  it('uses RelatedPosts instead of MorePosts', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../../app/(blog)/posts/[slug]/page.tsx'), 'utf8')
    expect(src).toContain('RelatedPosts')
    expect(src).toContain('getRelatedPosts')
    expect(src).not.toMatch(/function MorePosts|More articles/)
  })
})
