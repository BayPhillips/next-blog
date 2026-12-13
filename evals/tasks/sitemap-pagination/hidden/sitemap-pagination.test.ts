import { describe, it, expect } from '@jest/globals'
import fs from 'node:fs'
import path from 'node:path'

jest.mock('next-sanity', () => require('./next-sanity-mock.cjs'))
jest.mock('@/sanity/lib/fetch', () => require('./fake-sanity.cjs'))

import { SITE_URL, absoluteUrl } from '@/lib/site'
import { POSTS_PER_PAGE, postsPageHref, totalPages } from '@/lib/pagination'
import sitemap from '@/app/sitemap'

const ROOT = path.resolve(__dirname, '../..')
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), 'utf8')

describe('lib/site', () => {
  it('defaults to the production URL', () => {
    expect(SITE_URL).toBe('https://bayphillips.com')
  })

  it('builds absolute URLs', () => {
    expect(absoluteUrl('/about')).toBe('https://bayphillips.com/about')
    expect(absoluteUrl('posts/hello')).toBe('https://bayphillips.com/posts/hello')
    expect(absoluteUrl('/')).toBe('https://bayphillips.com')
    expect(absoluteUrl('')).toBe('https://bayphillips.com')
  })
})

describe('lib/pagination', () => {
  it('keeps page size and hrefs', () => {
    expect(POSTS_PER_PAGE).toBe(10)
    expect(postsPageHref(1)).toBe('/posts')
    expect(postsPageHref(0)).toBe('/posts')
    expect(postsPageHref(3)).toBe('/posts/page/3')
  })

  it('counts pages', () => {
    expect(totalPages(0)).toBe(1)
    expect(totalPages(10)).toBe(1)
    expect(totalPages(11)).toBe(2)
    expect(totalPages(23)).toBe(3)
  })
})

describe('no duplicated config', () => {
  it('posts-list no longer defines its own pagination helpers', () => {
    const src = read('app/(blog)/posts/posts-list.tsx')
    expect(src).not.toMatch(/(const|let|function)\s+(POSTS_PER_PAGE|postsPageHref)\b/)
  })

  it('nothing under app/ hardcodes the domain', () => {
    for (const file of ['app/sitemap.ts', 'app/(blog)/posts/[slug]/page.tsx', 'app/(blog)/posts/posts-list.tsx']) {
      expect(read(file)).not.toContain('bayphillips.com')
    }
  })
})

describe('sitemap', () => {
  // The shared fixture has 23 posts, one without a slug. Add one without a date: 24 posts, 3 index pages.
  const fake = require('./fake-sanity.cjs')
  fake.setDataset([
    ...fake.dataset,
    { _id: 'p24', _type: 'post', title: 'Undated notes', slug: { _type: 'slug', current: 'undated-notes' } },
  ])

  const load = async () => {
    const entries = await sitemap()
    return { entries, urls: entries.map((e) => e.url) }
  }

  it('keeps the static pages and paginates the index', async () => {
    const { urls } = await load()
    expect(urls).toEqual(
      expect.arrayContaining([
        'https://bayphillips.com',
        'https://bayphillips.com/about',
        'https://bayphillips.com/posts',
        'https://bayphillips.com/posts/page/2',
        'https://bayphillips.com/posts/page/3',
      ]),
    )
    expect(urls).not.toContain('https://bayphillips.com/posts/page/1')
    expect(urls).not.toContain('https://bayphillips.com/posts/page/4')
  })

  it('lists every post that has a slug, and nothing else', async () => {
    const { urls } = await load()
    const postUrls = urls.filter((u) => /\/posts\/(?!page\/)[^/]+$/.test(u))
    expect(postUrls).toHaveLength(23)
    expect(postUrls).toContain('https://bayphillips.com/posts/shipping-with-ai-agents')
    for (const bad of ['slug', 'undefined', 'null', '']) {
      expect(urls).not.toContain(`https://bayphillips.com/posts/${bad}`)
    }
    expect(new Set(urls).size).toBe(urls.length)
  })

  it('sets lastModified from the post date, and omits it without one', async () => {
    const { entries } = await load()
    const byUrl = (slug: string) => entries.find((e) => e.url === `https://bayphillips.com/posts/${slug}`)!
    expect(new Date(byUrl('shipping-with-ai-agents').lastModified!).toISOString().slice(0, 10)).toBe('2026-11-20')
    expect(byUrl('undated-notes').lastModified).toBeUndefined()
  })
})
