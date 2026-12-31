import { useEffect, useState } from 'react'
import { About } from './components/About'
import { EventList } from './components/EventList'
import { News } from './components/News'
import { Readouts } from './components/Readouts'
import { SceneView } from './components/SceneView'
import { Transport } from './components/Transport'
import { MissionClock, useClock } from './lib/clock'
import { EVENTS, eventIndexAt, nextEvent, phaseAt } from './lib/events'
import { VIEWS, guidedView, makeLink, parseLink, type Units } from './lib/playback'

const UNITS_KEY = 'artemis-units'
function savedUnits(): Units {
  try {
    return localStorage.getItem(UNITS_KEY) === 'km' ? 'km' : 'mi'
  } catch {
    return 'mi'
  }
}
function createClock() {
  const clock = new MissionClock()
  const link = parseLink(window.location.hash)
  if (link.view) clock.setView(link.view)
  if (link.t !== undefined) clock.seek(link.t)
  return clock
}

export default function App() {
  const [clock] = useState(createClock)
  const snap = useClock(clock)
  const [units, setUnits] = useState<Units>(savedUnits)
  const [copied, setCopied] = useState('')
  const { t, view, started, playing } = snap
  const event = EVENTS[eventIndexAt(t)]!
  // Long after an event, say where the trip is instead.
  const next = t - event.t > 4 * 3600 ? nextEvent(t) : undefined
  const sceneView = view === 'guided' ? (started ? guidedView(t) : 'path') : view

  useEffect(() => {
    const onHash = () => {
      const link = parseLink(window.location.hash)
      if (link.view) clock.setView(link.view)
      if (link.t !== undefined) clock.seek(link.t)
    }
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (e.key !== ' ' || e.repeat || el.closest('button, select, a, summary')) return
      e.preventDefault()
      clock.toggle()
    }
    const onHide = () => { if (document.hidden) clock.pause() }
    window.addEventListener('hashchange', onHash)
    window.addEventListener('keydown', onKey)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      window.removeEventListener('hashchange', onHash)
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [clock])

  const changeUnits = (u: Units) => {
    setUnits(u)
    try {
      localStorage.setItem(UNITS_KEY, u)
    } catch {
      // Private mode: the choice just is not remembered.
    }
  }
  const share = async () => {
    const hash = makeLink(t, view)
    window.history.replaceState(null, '', hash)
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied('Link copied')
    } catch {
      setCopied('Link is in the address bar')
    }
    window.setTimeout(() => setCopied(''), 2500)
  }

  return (
    <>
      <div className="stage">
        <header className="top">
          <div className="brand">
            <h1>Artemis II <span>Mission Replay</span></h1>
            <p>Unofficial fan project. Not affiliated with NASA.</p>
          </div>
          <div className="views" role="group" aria-label="Camera view">
            {VIEWS.map((v) => (
              <button key={v.id} type="button" title={v.hint} aria-pressed={view === v.id} onClick={() => clock.setView(v.id)}>
                {v.label}
              </button>
            ))}
          </div>
        </header>
        <main className="viewport">
          <SceneView
            clock={clock}
            cut={sceneView}
            description={`3D view, ${VIEWS.find((v) => v.id === sceneView)?.label}. ${phaseAt(t)}: ${event.title}.`}
          />
          {!started && (
            <div className="intro">
              <p>Ride along from launch to splashdown, on the path Orion really flew.</p>
              <button type="button" className="play" onClick={() => clock.toggle()}>
                <svg viewBox="0 0 24 24" aria-hidden><path d="M7 4.500v15L20 12z" /></svg>
                Play the mission
              </button>
              <small>10 days in about 5 minutes</small>
            </div>
          )}
          {started && (
            <p className="caption" key={next ? `after-${event.id}` : event.id}>
              <b>{next ? phaseAt(t) : event.title}</b> <span>{next ? `Next: ${next.title}` : event.detail}</span>
            </p>
          )}
        </main>
        <Transport clock={clock} snap={snap} />
        <aside className="side">
          <Readouts t={t} units={units} onUnits={changeUnits} />
          <EventList t={t} onPick={(at) => clock.seek(at)} />
        </aside>
      </div>
      <div className="below">
        <div className="below-tools">
          <button type="button" onClick={share}>Copy link to this moment</button>
          <span role="status">{copied}</span>
        </div>
        <About />
        <News />
        <footer>
          <p>
            Made by <a href="https://ronpicard.com" target="_blank" rel="noreferrer">Ron Picard</a>. Not made, endorsed or
            checked by NASA. For official information see{' '}
            <a href="https://www.nasa.gov/mission/artemis-ii/" target="_blank" rel="noreferrer">NASA's Artemis II page</a>.
          </p>
          <p>
            Credits: trajectory NASA/JSC and NAIF/JPL. Moon map NASA's Scientific Visualization Studio, LRO. Earth maps NASA
            Blue Marble and Black Marble. Stars ESA, Hipparcos. Portraits NASA and CSA. Code is MIT licensed on{' '}
            <a href="https://github.com/ronpicard/nasa-atemis-2-mission-tracker-web-app" target="_blank" rel="noreferrer">GitHub</a>.
          </p>
        </footer>
      </div>
      <p className="visually-hidden" role="status">{playing ? '' : started ? `Paused at ${event.title}` : ''}</p>
    </>
  )
}
