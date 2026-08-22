import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchNasaFeedPage, mergeById, type TranscriptLine } from './nasaRss'

function line(partial: Partial<TranscriptLine> & Pick<TranscriptLine, 'id'>): TranscriptLine {
  return {
    pubTs: 0,
    zulu: '',
    title: '',
    body: '',
    link: '',
    ...partial,
  }
}

const SAMPLE_FEED = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <item>
      <title>Artemis II crew practices splashdown</title>
      <link>https://www.nasa.gov/artemis-ii-splashdown</link>
      <description>Orion recovery training ahead of the mission.</description>
      <pubDate>Wed, 01 Apr 2026 12:00:00 GMT</pubDate>
    </item>
    <item>
      <title>Mars rover finds interesting rock</title>
      <link>https://www.nasa.gov/mars-rock</link>
      <description>Curiosity studies a new sample.</description>
      <pubDate>Wed, 01 Apr 2026 11:00:00 GMT</pubDate>
    </item>
    <item>
      <title>SLS stacking complete at Kennedy</title>
      <link>https://www.nasa.gov/sls-stacking</link>
      <description>Core stage and boosters stacked for Artemis.</description>
      <pubDate>Tue, 31 Mar 2026 18:00:00 GMT</pubDate>
    </item>
  </channel>
</rss>`

describe('mergeById', () => {
  it('dedupes by id and sorts newest first', () => {
    const existing = [
      line({ id: 'a', pubTs: 100, title: 'old a' }),
      line({ id: 'b', pubTs: 50, title: 'b' }),
    ]
    const incoming = [
      line({ id: 'a', pubTs: 200, title: 'new a' }),
      line({ id: 'c', pubTs: 150, title: 'c' }),
    ]
    const merged = mergeById(existing, incoming)
    expect(merged.map((x) => x.id)).toEqual(['a', 'c', 'b'])
    expect(merged[0]?.title).toBe('new a')
  })
})

describe('fetchNasaFeedPage', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('filters to Artemis-related items and reports raw count', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      text: async () => SAMPLE_FEED,
    })
    vi.stubGlobal('fetch', fetchMock)

    const { lines, rawItemCount } = await fetchNasaFeedPage(1)
    expect(fetchMock).toHaveBeenCalledWith('https://www.nasa.gov/feed/', {
      cache: 'no-store',
    })
    expect(rawItemCount).toBe(3)
    expect(lines).toHaveLength(2)
    expect(lines.map((l) => l.title)).toEqual([
      'Artemis II crew practices splashdown',
      'SLS stacking complete at Kennedy',
    ])
    expect(lines[0]?.link).toBe('https://www.nasa.gov/artemis-ii-splashdown')
    expect(lines[0]?.zulu).toMatch(/Z$/)
  })

  it('requests paged URLs for page > 1', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      text: async () => SAMPLE_FEED,
    })
    vi.stubGlobal('fetch', fetchMock)

    await fetchNasaFeedPage(3)
    expect(fetchMock).toHaveBeenCalledWith('https://www.nasa.gov/feed/?paged=3', {
      cache: 'no-store',
    })
  })

  it('throws when the feed response is not ok', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 503 }),
    )
    await expect(fetchNasaFeedPage(1)).rejects.toThrow('RSS 503')
  })
})
