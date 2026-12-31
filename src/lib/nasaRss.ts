/** NASA's Artemis mission blog. It allows cross-site reads, so no proxy is needed. */
const NASA_FEED = 'https://www.nasa.gov/blogs/missions/feed/'
const TIMEOUT_MS = 10_000

export type NewsItem = { title: string; link: string; date: string }

/** Only link to NASA over https, whatever the feed says. */
export function safeNasaLink(raw: string) {
  try {
    const url = new URL(raw)
    const nasa = url.hostname === 'nasa.gov' || url.hostname.endsWith('.nasa.gov')
    return url.protocol === 'https:' && nasa ? url.href : null
  } catch {
    return null
  }
}

export function parseFeed(xml: string, limit = 5): NewsItem[] {
  const doc = new DOMParser().parseFromString(xml, 'text/xml')
  const items: NewsItem[] = []
  for (const el of doc.querySelectorAll('item')) {
    const title = el.querySelector('title')?.textContent?.trim()
    const link = safeNasaLink(el.querySelector('link')?.textContent?.trim() ?? '')
    const time = Date.parse(el.querySelector('pubDate')?.textContent ?? '')
    if (!title || !link) continue
    items.push({
      title,
      link,
      date: Number.isNaN(time)
        ? ''
        : new Date(time).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }),
    })
    if (items.length >= limit) break
  }
  return items
}

export async function fetchNews(limit = 5) {
  const res = await fetch(NASA_FEED, { signal: AbortSignal.timeout(TIMEOUT_MS) })
  if (!res.ok) throw new Error(`NASA feed returned ${res.status}`)
  const items = parseFeed(await res.text(), limit)
  if (!items.length) throw new Error('NASA feed had no posts')
  return items
}
