import { useEffect, useRef } from 'react'
import { EVENTS, SOURCES, eventIndexAt } from '../lib/events'
import { formatEastern, formatMet } from '../lib/playback'

const TIME_NOTE = {
  nasa: '',
  planned: 'Planned time',
  trajectory: "Time worked out from NASA's trajectory",
} as const

export function EventList({ t, onPick }: { t: number; onPick: (t: number) => void }) {
  const current = eventIndexAt(t)
  const list = useRef<HTMLOListElement>(null)
  useEffect(() => {
    // Scroll only the list itself, never the page.
    const ol = list.current
    const li = ol?.children[current] as HTMLElement | undefined
    if (!ol || !li || ol.scrollHeight <= ol.clientHeight + 4) return
    ol.scrollTop = li.offsetTop - ol.offsetTop - ol.clientHeight / 3
  }, [current])
  return (
    <section className="events" aria-label="Key events">
      <h2>Key events</h2>
      <ol ref={list}>
        {EVENTS.map((e, i) => (
          <li key={e.id} className={i === current ? 'current' : i < current ? 'past' : ''}>
            <button type="button" onClick={() => onPick(e.t)} aria-current={i === current ? 'step' : undefined}>
              <span className="event-title">{e.title}</span>
              <span className="event-time num">{formatMet(e.t)}</span>
            </button>
            {i === current && (
              <div className="event-detail">
                <p>{e.detail}</p>
                <p className="event-source num">
                  {formatEastern(e.t)}
                  {TIME_NOTE[e.time] && <> · {TIME_NOTE[e.time]}</>} ·{' '}
                  <a href={SOURCES[e.source].href} target="_blank" rel="noreferrer">{SOURCES[e.source].label}</a>
                </p>
              </div>
            )}
          </li>
        ))}
      </ol>
    </section>
  )
}
