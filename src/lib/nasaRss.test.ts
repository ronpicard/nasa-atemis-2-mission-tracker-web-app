import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchNews, parseFeed, safeNasaLink } from './nasaRss'

const item = (title: string, link: string) =>
  `<item><title>${title}</title><link>${link}</link><pubDate>Mon, 28 Dec 2026 22:54:45 +0000</pubDate></item>`
const feed = (...items: string[]) => `<?xml version="1.0"?><rss version="2.0"><channel>${items.join('')}</channel></rss>`

afterEach(() => vi.unstubAllGlobals())

describe('NASA news', () => {
  it('reads titles, links and dates, up to the limit', () => {
    const xml = feed(item('One', 'https://www.nasa.gov/one/'), item('Two', 'https://www.nasa.gov/two/'))
    expect(parseFeed(xml, 1)).toEqual([{ title: 'One', link: 'https://www.nasa.gov/one/', date: 'Dec 28, 2026' }])
  })
  it('drops links that are not NASA over https', () => {
    expect(safeNasaLink('https://science.nasa.gov/x')).toBe('https://science.nasa.gov/x')
    for (const bad of ['javascript:alert(1)', 'http://www.nasa.gov/', 'https://nasa.gov.evil.test/', 'https://notnasa.gov/', ''])
      expect(safeNasaLink(bad)).toBeNull()
    expect(parseFeed(feed(item('Bad', 'javascript:alert(1)')))).toEqual([])
  })
  it('fails clearly when the feed is down or empty', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('no', { status: 503 })))
    await expect(fetchNews()).rejects.toThrow('503')
    vi.stubGlobal('fetch', vi.fn(async () => new Response(feed())))
    await expect(fetchNews()).rejects.toThrow('no posts')
  })
})
