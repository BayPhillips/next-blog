import { describe, it, expect } from '@jest/globals'
import { render, screen } from '@testing-library/react'

jest.mock('next-sanity', () => require('./next-sanity-mock.cjs'))
jest.mock('@/sanity/lib/fetch', () => require('./fake-sanity.cjs'))
jest.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  redirect: jest.fn(),
  permanentRedirect: jest.fn(),
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), prefetch: jest.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}))
jest.mock('@/components/post-card', () => {
  const React = require('react')
  return { PostCard: ({ post }: any) => React.createElement('article', { 'data-testid': 'post-card' }, post.title) }
})

import { tagSlug, tagHref } from '@/lib/tags'
import PostTags from '@/app/(blog)/components/post-tags'
import TagPage, { generateMetadata, generateStaticParams } from '@/app/(blog)/tags/[tag]/page'
import sitemap from '@/app/sitemap'

const props = (tag: string) => ({ params: Promise.resolve({ tag }), searchParams: Promise.resolve({}) })
const cardTitles = () => screen.getAllByTestId('post-card').map((el) => el.textContent).sort()

describe('tagSlug / tagHref', () => {
  it('slugifies tags', () => {
    expect(tagSlug('Machine Learning')).toBe('machine-learning')
    expect(tagSlug('Next.js')).toBe('next-js')
    expect(tagSlug('  AI & ML ')).toBe('ai-ml')
    expect(tagSlug('C++ tips')).toBe('c-tips')
    expect(tagSlug('already-slugged')).toBe('already-slugged')
  })

  it('builds tag hrefs', () => {
    expect(tagHref('Next.js')).toBe('/tags/next-js')
  })
})

describe('PostTags', () => {
  it('links to slugs and shows the original text', () => {
    render(<PostTags tags={['Machine Learning', 'AI']} />)
    expect(screen.getByRole('link', { name: 'Machine Learning' })).toHaveAttribute('href', '/tags/machine-learning')
    expect(screen.getByRole('link', { name: 'AI' })).toHaveAttribute('href', '/tags/ai')
  })
})

describe('tag page', () => {
  it('prerenders slugs', async () => {
    const params = await generateStaticParams()
    expect(params).toEqual(
      expect.arrayContaining([{ tag: 'machine-learning' }, { tag: 'next-js' }, { tag: 'ai' }, { tag: 'sourdough' }]),
    )
    expect(params).not.toContainEqual({ tag: 'Machine Learning' })
  })

  it('shows the posts for a slug, titled with the original tag', async () => {
    render(await TagPage(props('machine-learning')))
    expect(cardTitles()).toEqual(['Evaluating coding models', 'Fine-tuning small models'])
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Machine Learning')
  })

  it('handles tags with punctuation', async () => {
    render(await TagPage(props('next-js')))
    expect(cardTitles()).toEqual(['Next.js and AI in production', 'Shipping with AI agents', 'Typed GROQ in practice'])
  })

  it('404s for unknown slugs', async () => {
    await expect(TagPage(props('no-such-tag'))).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('uses the original tag in metadata', async () => {
    const metadata = await generateMetadata(props('machine-learning'))
    expect(metadata.title).toBe('Posts tagged with "Machine Learning"')
  })
})

describe('sitemap', () => {
  it('lists every tag page', async () => {
    const urls = (await sitemap()).map((entry) => entry.url)
    for (const slug of ['ai', 'next-js', 'machine-learning', 'sanity', 'sourdough', 'career']) {
      expect(urls).toContain(`https://bayphillips.com/tags/${slug}`)
    }
  })
})
