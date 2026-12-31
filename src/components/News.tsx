import { useEffect, useState } from 'react'
import { fetchNews, type NewsItem } from '../lib/nasaRss'

export function News() {
  const [items, setItems] = useState<NewsItem[] | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    fetchNews().then((n) => alive && setItems(n), () => alive && setFailed(true))
    return () => { alive = false }
  }, [])
  return (
    <section className="block" aria-labelledby="news-title">
      <h2 id="news-title">Latest from NASA's missions blog</h2>
      {items && (
        <ul className="news">
          {items.map((n) => (
            <li key={n.link}>
              <a href={n.link} target="_blank" rel="noreferrer">{n.title}</a>
              <span className="num">{n.date}</span>
            </li>
          ))}
        </ul>
      )}
      {!items && !failed && <p role="status">Checking NASA's feed…</p>}
      {failed && (
        <p role="status">
          NASA's feed is not answering right now. Read the{' '}
          <a href="https://www.nasa.gov/blogs/missions/" target="_blank" rel="noreferrer">missions blog</a> directly.
        </p>
      )}
    </section>
  )
}
